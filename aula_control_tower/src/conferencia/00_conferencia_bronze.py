# Databricks notebook source
# MAGIC %md
# MAGIC # Conferência da bronze
# MAGIC
# MAGIC Para cada tabela que o pipeline `fde_medalhao` ingeriu, compara a tabela com o volume
# MAGIC (relido com as **mesmas opções** gravadas em `controle_inventario_raw`) e com o run anterior.
# MAGIC Grava o resultado em `bronze.controle_conferencia` (append): o primeiro run cria a régua.

# COMMAND ----------

import json
from datetime import datetime, timezone

from pyspark.sql import functions as F

dbutils.widgets.text("catalog", "fde_desafio")
CATALOGO = dbutils.widgets.get("catalog")
INVENTARIO = f"`{CATALOGO}`.bronze.controle_inventario_raw"
CONFERENCIA = f"`{CATALOGO}`.bronze.controle_conferencia"

spark.sql(f"""
    CREATE TABLE IF NOT EXISTS {CONFERENCIA} (
        execucao_em         TIMESTAMP,
        tabela              STRING,
        formato             STRING,
        arquivos_volume     BIGINT,
        arquivos_tabela     BIGINT,
        linhas_volume       BIGINT,
        linhas_tabela       BIGINT,
        linhas_resgatadas   BIGINT,
        linhas_run_anterior BIGINT,
        status              STRING
    )
    COMMENT 'Conferência da bronze, run a run: tabela x volume x run anterior (job fde_farol).'
""")

inventario = spark.read.table(INVENTARIO).orderBy("pasta", "tabela").collect()
execucao_em = datetime.now(timezone.utc)

# COMMAND ----------

avisos, erros, linhas = [], [], []

for item in inventario:
    if item.situacao != "ingerida":
        avisos.append(f"[{item.situacao}] pasta raw/{item.pasta}: {item.arquivos} arquivo(s) "
                      f"{item.extensoes or ''} sem tabela na bronze.")
        continue

    nome = f"`{CATALOGO}`.bronze.`{item.tabela}`"
    opcoes = json.loads(item.opcoes)

    tabela = spark.read.table(nome)
    tem_resgate = "_rescued_data" in tabela.columns
    m = tabela.agg(
        F.count(F.lit(1)).alias("linhas"),
        F.countDistinct("_arquivo_origem").alias("arquivos"),
        (F.count("_rescued_data") if tem_resgate else F.lit(0)).alias("resgatadas"),
    ).first()

    # releitura direta do volume, com as MESMAS opções do pipeline
    # (recursiveFileLookup: o Auto Loader também lê as subpastas)
    leitor = spark.read.format(item.formato).options(**opcoes).option("recursiveFileLookup", "true")
    linhas_volume = leitor.load(item.caminho).count()

    anterior = (
        spark.read.table(CONFERENCIA)
        .where(F.col("tabela") == item.tabela)
        .orderBy(F.col("execucao_em").desc())
        .select("linhas_tabela")
        .first()
    )
    linhas_anterior = anterior.linhas_tabela if anterior else None

    divergente = m.linhas != linhas_volume or m.arquivos != item.arquivos
    if divergente:
        status = "divergente"
        erros.append(
            f"{item.tabela}: tabela {m.linhas} linhas/{m.arquivos} arquivos x volume "
            f"{linhas_volume} linhas/{item.arquivos} arquivos"
        )
    elif linhas_anterior is not None and m.linhas < linhas_anterior:
        status = "aviso_menos_linhas"
        avisos.append(f"{item.tabela}: {m.linhas} linhas, menos que no run anterior "
                      f"({linhas_anterior}). Alguém apagou arquivo da raw?")
    else:
        status = "ok"

    linhas.append((execucao_em, item.tabela, item.formato, int(item.arquivos), int(m.arquivos),
                   int(linhas_volume), int(m.linhas), int(m.resgatadas), linhas_anterior, status))

# COMMAND ----------

schema = spark.read.table(CONFERENCIA).schema
resultado = spark.createDataFrame(linhas, schema)
resultado.write.mode("append").saveAsTable(CONFERENCIA)

display(resultado.orderBy("tabela"))

for aviso in avisos:
    print("AVISO:", aviso)

if erros:
    raise RuntimeError(
        "Conferência da bronze falhou: tabela diferente do volume.\n  - "
        + "\n  - ".join(erros)
        + "\nOnde olhar: o evento do último update do pipeline fde_medalhao "
        "(databricks pipelines list-updates <pipeline_id> / get-update). Se chegou arquivo "
        "novo entre o pipeline e a conferência, rode o job de novo."
    )

print(f"Conferência ok: {len(linhas)} tabela(s) batem com o volume.")
