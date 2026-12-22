"""Bronze dinâmica: cada pasta de raw_path vira uma streaming table (Auto Loader).

A descoberta roda na montagem do grafo: o pipeline lista a raw, decide o formato de
cada pasta pela extensão (e, no TXT, pela 1ª linha) e declara uma tabela por pasta
(ou por pasta × formato, quando a pasta mistura formatos). Nada é decorado aqui:
pasta nova na raw vira tabela no próximo update.

Bronze = fiel ao arquivo: tudo string, sem CAST, filtro, dedup ou rename.
"""

import codecs
import json
import os
import re
import unicodedata
from datetime import datetime, timezone

from pyspark import pipelines as dp
from pyspark.sql import functions as F
from pyspark.sql import types as T

RAW_PATH = spark.conf.get("raw_path", "/Volumes/fde_desafio/bronze/raw").rstrip("/")  # noqa: F821

# extensão (minúscula) -> família. A família define o nome <pasta>_<familia> quando a
# pasta tem mais de um formato e agrupa as extensões que caem no mesmo leitor.
FAMILIAS = {
    ".csv": "csv",
    ".txt": "txt",
    ".tsv": "txt",
    ".json": "json",
    ".jsonl": "json",
    ".ndjson": "json",
    ".parquet": "parquet",
}
SEPARADORES = [";", "|", "\t", ","]
AMOSTRA_BYTES = 64 * 1024
LINHAS_AMOSTRA_TXT = 5


# ---------------------------------------------------------------------------
# Descoberta (Python puro, roda uma vez na montagem do grafo)
# ---------------------------------------------------------------------------
def _ignorar(nome: str) -> bool:
    return nome.startswith("_") or nome.startswith(".")


def _listar(caminho: str):
    """Devolve [(nome, eh_pasta, bytes, caminho_completo)]. os.scandir, com dbutils de reserva."""
    try:
        with os.scandir(caminho) as it:
            return [
                (e.name, e.is_dir(), 0 if e.is_dir() else e.stat().st_size, e.path)
                for e in it
            ]
    except OSError:
        from pyspark.dbutils import DBUtils

        dbutils = DBUtils(spark)  # noqa: F821
        saida = []
        for f in dbutils.fs.ls(caminho):
            nome = f.name.rstrip("/")
            saida.append((nome, f.name.endswith("/"), f.size, f.path.replace("dbfs:", "", 1)))
        return saida


def _arquivos_recursivos(pasta: str):
    """Arquivos da pasta e subpastas (como o Auto Loader enxerga), sem _ e . ."""
    arquivos = []
    for nome, eh_pasta, tamanho, caminho in _listar(pasta):
        if _ignorar(nome):
            continue
        if eh_pasta:
            arquivos.extend(_arquivos_recursivos(caminho))
        else:
            arquivos.append((nome, tamanho, caminho))
    return arquivos


def _amostra(caminho: str) -> bytes:
    with open(caminho, "rb") as f:
        return f.read(AMOSTRA_BYTES)


def _eh_utf8(amostra: bytes) -> bool:
    try:
        # final=False: a amostra pode cortar um caractere multibyte no fim
        codecs.getincrementaldecoder("utf-8")().decode(amostra, final=False)
        return True
    except UnicodeDecodeError:
        return False


def _linhas(amostra: bytes, encoding: str, n: int):
    texto = amostra.decode(encoding, errors="replace").lstrip("\ufeff")
    return [l for l in texto.splitlines() if l.strip()][:n]


def _sep_consistente(linhas):
    """Separador que aparece (>0) com a MESMA contagem em todas as linhas da amostra."""
    if not linhas:
        return None
    candidatos = []
    for sep in SEPARADORES:
        contagens = {l.count(sep) for l in linhas}
        if len(contagens) == 1 and contagens.pop() > 0:
            candidatos.append((linhas[0].count(sep), sep))
    if not candidatos:
        return None
    return max(candidatos, key=lambda c: c[0])[1]  # empate: ordem de SEPARADORES


def _sep_primeira_linha(linha: str) -> str:
    contagens = [(linha.count(s), s) for s in SEPARADORES]
    melhor = max(contagens, key=lambda c: c[0])
    return melhor[1] if melhor[0] > 0 else ","


def _normalizar(nome: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]", "_", sem_acento.lower())


def _glob(extensoes) -> str:
    exts = sorted({e.lstrip(".") for e in extensoes})
    return f"*.{exts[0]}" if len(exts) == 1 else "*.{" + ",".join(exts) + "}"


def _detectar(familia: str, arquivos):
    """Decide formato do cloudFiles e opções de leitura a partir das amostras."""
    amostras = [_amostra(c) for _, _, c in arquivos]
    encoding = "UTF-8" if all(_eh_utf8(a) for a in amostras) else "ISO-8859-1"
    primeira = amostras[0]

    if familia == "parquet":
        return "parquet", {}

    if familia == "json":
        opcoes = {"multiLine": "true" if primeira.lstrip()[:1] == b"[" else "false"}
        if encoding != "UTF-8":
            opcoes["encoding"] = encoding
        return "json", opcoes

    if familia == "csv":
        linhas = _linhas(primeira, encoding, 1)
        sep = _sep_primeira_linha(linhas[0]) if linhas else ","
        return "csv", {"header": "true", "sep": sep, "multiLine": "false", "encoding": encoding}

    # txt / tsv: delimitado se a 1ª linha tiver um separador consistente; senão texto corrido
    sep = _sep_consistente(_linhas(primeira, encoding, LINHAS_AMOSTRA_TXT))
    if sep:
        return "csv", {"header": "true", "sep": sep, "multiLine": "false", "encoding": encoding}
    return "text", {}


def descobrir(raw_path: str):
    """Monta o inventário: uma entrada por (pasta, família) ou por pasta vazia/não suportada."""
    agora = datetime.now(timezone.utc)
    inventario = []
    nomes_usados = set()

    pastas = sorted(
        (nome, caminho)
        for nome, eh_pasta, _, caminho in _listar(raw_path)
        if eh_pasta and not _ignorar(nome)
    )
    for pasta, caminho_pasta in pastas:
        arquivos = _arquivos_recursivos(caminho_pasta)
        base = {"pasta": pasta, "caminho": caminho_pasta, "descoberto_em": agora}

        if not arquivos:
            inventario.append({**base, "tabela": None, "formato": None, "opcoes": None,
                               "extensoes": None, "arquivos": 0, "bytes": 0, "situacao": "vazia"})
            continue

        por_familia, nao_suportados = {}, {}
        for nome, tamanho, caminho in arquivos:
            ext = os.path.splitext(nome)[1]
            alvo = por_familia.setdefault(FAMILIAS[ext.lower()], []) if ext.lower() in FAMILIAS \
                else nao_suportados.setdefault(ext.lower() or "(sem extensão)", [])
            alvo.append((nome, tamanho, caminho))

        for ext, lista in sorted(nao_suportados.items()):
            inventario.append({**base, "tabela": None, "formato": ext.lstrip(".") or None,
                               "opcoes": None, "extensoes": ext, "arquivos": len(lista),
                               "bytes": sum(t for _, t, _ in lista), "situacao": "nao_suportado"})

        for familia, lista in sorted(por_familia.items()):
            lista.sort(key=lambda a: a[0])
            tabela = _normalizar(pasta) if len(por_familia) == 1 else f"{_normalizar(pasta)}_{familia}"
            candidato, i = tabela, 2
            while candidato in nomes_usados:  # duas pastas que normalizam igual
                candidato, i = f"{tabela}_{i}", i + 1
            nomes_usados.add(candidato)

            extensoes = sorted({os.path.splitext(n)[1] for n, _, _ in lista})
            formato, opcoes = _detectar(familia, lista)
            opcoes["pathGlobFilter"] = _glob(extensoes)
            inventario.append({**base, "tabela": candidato, "formato": formato,
                               "opcoes": json.dumps(opcoes, ensure_ascii=False),
                               "extensoes": ",".join(extensoes), "arquivos": len(lista),
                               "bytes": sum(t for _, t, _ in lista), "situacao": "ingerida"})
    return inventario


INVENTARIO = descobrir(RAW_PATH)


# ---------------------------------------------------------------------------
# Uma streaming table por entrada 'ingerida' (função de fábrica: sem closure do laço)
# ---------------------------------------------------------------------------
def criar_tabela(tabela: str, caminho: str, formato: str, opcoes: dict, pasta: str):
    comentario = (
        f"Bronze fiel ao arquivo da pasta raw/{pasta} | formato={formato} | "
        f"opcoes={json.dumps(opcoes, ensure_ascii=False)} | tudo string, sem limpeza."
    )

    def ler():
        leitor = (
            spark.readStream.format("cloudFiles")  # noqa: F821
            .option("cloudFiles.format", formato)
            .option("cloudFiles.inferColumnTypes", "false")  # bronze = string
        )
        for chave, valor in opcoes.items():
            leitor = leitor.option(chave, valor)
        return leitor.load(caminho).select(
            "*",
            F.col("_metadata.file_path").alias("_arquivo_origem"),
            F.col("_metadata.file_modification_time").alias("_arquivo_modificado_em"),
            F.current_timestamp().alias("_ingerido_em"),
        )

    ler.__name__ = tabela
    if formato != "text":  # text tem schema fixo (value), sem _rescued_data
        ler = dp.expect("sem_dado_resgatado", "_rescued_data IS NULL")(ler)
    dp.table(
        name=tabela,
        comment=comentario,
        table_properties={"delta.columnMapping.mode": "name"},
    )(ler)


for item in INVENTARIO:
    if item["situacao"] == "ingerida":
        criar_tabela(item["tabela"], item["caminho"], item["formato"],
                     json.loads(item["opcoes"]), item["pasta"])


# ---------------------------------------------------------------------------
# Inventário: o que a descoberta achou neste update (fonte única da conferência)
# ---------------------------------------------------------------------------
SCHEMA_INVENTARIO = T.StructType([
    T.StructField("pasta", T.StringType()),
    T.StructField("caminho", T.StringType()),
    T.StructField("tabela", T.StringType()),
    T.StructField("formato", T.StringType()),
    T.StructField("opcoes", T.StringType()),
    T.StructField("extensoes", T.StringType()),
    T.StructField("arquivos", T.LongType()),
    T.StructField("bytes", T.LongType()),
    T.StructField("situacao", T.StringType()),
    T.StructField("descoberto_em", T.TimestampType()),
])


@dp.materialized_view(
    name="controle_inventario_raw",
    comment=f"Inventário da raw ({RAW_PATH}) feito pela descoberta do pipeline fde_medalhao a cada update.",
)
def controle_inventario_raw():
    linhas = [tuple(item[c.name] for c in SCHEMA_INVENTARIO.fields) for item in INVENTARIO]
    return spark.createDataFrame(linhas, SCHEMA_INVENTARIO)  # noqa: F821
