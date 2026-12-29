"""Gera src/genie/farol.geniespace.json, o agente "Farol · Vendas e Qualidade".

Não edite o JSON nem o agente no workspace: mude aqui, rode este script e faça o deploy.
Os indicadores vêm das metric views de src/metricas/metricas.sql. Quando chegar um mês novo,
mude HOJE junto com a variável `hoje` do databricks.yml: os períodos saem dela.
"""

import hashlib
import json
from datetime import date
from pathlib import Path

DESTINO = Path(__file__).resolve().parent.parent / "src" / "genie" / "farol.geniespace.json"

GOLD = "fde_desafio.gold"
HOJE = date(2026, 10, 31)

# ---------------------------------------------------------------- períodos

MESES = ("janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro").split()


def mes(deslocamento: int = 0) -> date:
    """Dia 1º do mês de HOJE, deslocado em meses."""
    total = HOJE.year * 12 + HOJE.month - 1 + deslocamento
    return date(total // 12, total % 12 + 1, 1)


def nome(d: date) -> str:
    return f"{MESES[d.month - 1]} de {d.year}"


def sql(d: date) -> str:
    return f"DATE'{d.isoformat()}'"


ESTE_ANO = f"mes BETWEEN {sql(date(HOJE.year, 1, 1))} AND {sql(mes())}"
MESMO_PERIODO_ANTES = f"mes BETWEEN {sql(date(HOJE.year - 1, 1, 1))} AND {sql(mes(-12))}"
TRIMESTRE = f"mes BETWEEN {sql(mes(-2))} AND {sql(mes())}"
TRIMESTRE_ANTES = f"mes BETWEEN {sql(mes(-14))} AND {sql(mes(-12))}"

# ---------------------------------------------------------------- fontes

# Colunas que as pessoas citam pelo valor: o Genie procura o valor certo ("sao paulo" → SP).
METRIC_VIEWS = {
    "mv_receita_meta": ["nome_canal", "linha_produto"],
    "mv_clientes": ["nome_cliente", "segmento", "uf", "regiao", "nome_canal"],
    "mv_qualidade": ["nome_produto", "linha_produto"],
}

# ---------------------------------------------------------------- o que o agente sabe

PERGUNTAS = [
    "Batemos a meta?",
    "Onde e para quem vendemos?",
    "Qual produto dá problema, e por quê?",
    "O que pode dar errado no próximo mês?",
]

INSTRUCOES = f"""\
Quem pergunta é o dono e a diretoria de uma empresa de eletrodomésticos. Responda em português: primeiro o número, depois o detalhe, sempre com o período usado. Valores grandes em R$ milhões.

Períodos
- Hoje é {HOJE:%d/%m/%Y}. Nunca use current_date().
- "Este ano" = janeiro a {nome(mes())}. "Último mês" = {nome(mes())}. "Próximo mês" = {nome(mes(1))}. "Últimos 3 meses" = {nome(mes(-2))} a {nome(mes())}.
- Sem período na pergunta, use este ano e diga isso na resposta.
- Um ano já encerrado, citado sozinho, é o ano inteiro, de janeiro a dezembro. Só quando a pergunta COMPARA este ano com o anterior use os mesmos meses nos dois.

Cálculo
- Indicador sempre com MEASURE(). Nunca some nem tire média de atingimento, defeitos_por_mil, nota_media ou dias_para_encerrar.
- Ao comparar com a meta, use receita_com_meta, nunca a receita total: meta_ate_hoje - receita_com_meta = falta_para_meta, e a conta precisa fechar no texto. Traga sempre a coluna atingimento e escreva-a no texto em porcentagem, com uma casa (98,1%, e não 0,98). Comece por sim ou não. Se houver receita_sem_meta, diga à parte quanto é, que ficou fora da comparação por não ter meta, e qual é a receita total.
- Em "quais meses" (ou canais, ou linhas), cite pelo nome só os que vieram no resultado e diga quantos são de quantos: 8 dos 10 meses, por exemplo. Quem não veio no resultado não atende à condição.
- 'sem cadastro' é venda real sem cliente ou produto identificado: entra no total e na receita dividida por segmento, região, estado ou linha (mostre como mais uma linha), mas não em ranking de clientes ou de produtos nem em taxa por linha de produto (atingimento, defeitos_por_mil): filtre linha_produto <> 'sem cadastro'.
- defeitos_por_causa só tem cod_produto. Para nome ou linha, junte com mv_qualidade por cod_produto, usando uma CTE com uma linha por produto. Escreva a causa por extenso (elétrica/eletrônica, e não eletrica_eletronica).
- "Dá problema" pode ser taxa (defeitos_por_mil) ou dinheiro (custo_reparo): no texto, cite o produto de maior taxa e também o de maior custo_reparo, com os dois números.
- A taxa de defeitos sobe mês a mês também porque os chamados são de vendas anteriores: compare produtos entre si, não o começo com o fim do período.

Perguntas sobre o futuro (o que pode dar errado, vamos bater a meta)
- Só nelas, diga que são sinais de atenção, não uma previsão. Em pergunta sobre meses que já aconteceram, não use essa frase. Não afirme que a meta será perdida.
- Sinal 1: a meta do próximo mês contra a receita do mesmo mês do ano passado e a do último mês.
- Sinal 2: clientes que compraram de {nome(mes(-14))} a {nome(mes(-12))} e, nos últimos 3 meses, pararam ou compraram menos da metade.

Fora da base
- Não existem dados de custo do produto, margem, lucro, estoque, fornecedor, vendedor nem previsão. Diga que a base não tem esse dado, não estime e não consulte outra coluna no lugar.
- custo_reparo é gasto com assistência. Não é custo do produto.
"""

EXEMPLOS = [
    (
        PERGUNTAS[0],
        f"""\
SELECT
  MEASURE(meta_ate_hoje) AS meta,
  MEASURE(receita_com_meta) AS receita_com_meta,
  MEASURE(falta_para_meta) AS falta_para_meta,
  MEASURE(atingimento) AS atingimento,
  MEASURE(receita_sem_meta) AS receita_sem_meta,
  MEASURE(receita) AS receita_total
FROM {GOLD}.mv_receita_meta
WHERE {ESTE_ANO}""",
    ),
    (
        PERGUNTAS[1],
        f"""\
WITH regioes AS (
  SELECT 'Região' AS recorte, regiao AS nome, MEASURE(receita) AS receita, MEASURE(clientes_ativos) AS clientes_ativos
  FROM {GOLD}.mv_clientes
  WHERE {ESTE_ANO}
  GROUP BY ALL
),
clientes AS (
  SELECT 'Cliente' AS recorte, nome_cliente AS nome, MEASURE(receita) AS receita, CAST(NULL AS BIGINT) AS clientes_ativos
  FROM {GOLD}.mv_clientes
  WHERE {ESTE_ANO} AND cod_cliente <> 'sem cadastro'
  GROUP BY ALL
  ORDER BY receita DESC NULLS LAST
  LIMIT 10
)
SELECT * FROM regioes
UNION ALL
SELECT * FROM clientes
ORDER BY recorte DESC, receita DESC""",
    ),
    (
        PERGUNTAS[2],
        f"""\
WITH produtos AS (
  SELECT cod_produto, nome_produto, linha_produto,
         MEASURE(defeitos) AS defeitos,
         MEASURE(defeitos_por_mil) AS defeitos_por_mil,
         MEASURE(custo_reparo) AS custo_reparo
  FROM {GOLD}.mv_qualidade
  WHERE {ESTE_ANO} AND nome_produto <> 'sem cadastro'
  GROUP BY ALL
),
por_causa AS (
  SELECT cod_produto, causa, SUM(defeitos) AS defeitos_da_causa
  FROM {GOLD}.defeitos_por_causa
  WHERE {ESTE_ANO}
  GROUP BY cod_produto, causa
),
causas AS (
  SELECT cod_produto, causa, defeitos_da_causa
  FROM por_causa
  QUALIFY row_number() OVER (PARTITION BY cod_produto ORDER BY defeitos_da_causa DESC) = 1
)
SELECT p.nome_produto, p.linha_produto, p.defeitos, p.defeitos_por_mil, p.custo_reparo,
       CASE c.causa
         WHEN 'eletrica_eletronica' THEN 'elétrica/eletrônica'
         WHEN 'vazamento_vedacao' THEN 'vazamento/vedação'
         WHEN 'refrigeracao_aquecimento' THEN 'refrigeração/aquecimento'
         WHEN 'mecanica_ruido' THEN 'mecânica/ruído'
         WHEN 'dano_fisico' THEN 'dano físico'
         ELSE c.causa
       END AS causa_principal,
       try_divide(c.defeitos_da_causa, p.defeitos) AS peso_da_causa
FROM produtos p
LEFT JOIN causas c ON c.cod_produto = p.cod_produto
ORDER BY p.defeitos_por_mil DESC NULLS LAST
LIMIT 10""",
    ),
    (
        PERGUNTAS[3],
        f"""\
WITH meses AS (
  SELECT mes, MEASURE(receita) AS receita, MEASURE(meta) AS meta
  FROM {GOLD}.mv_receita_meta
  WHERE mes IN ({sql(mes(-11))}, {sql(mes())}, {sql(mes(1))})
  GROUP BY ALL
),
meta AS (
  SELECT
    max(CASE WHEN mes = {sql(mes(1))} THEN meta END) AS meta_proximo_mes,
    max(CASE WHEN mes = {sql(mes(-11))} THEN receita END) AS receita_ano_passado,
    max(CASE WHEN mes = {sql(mes())} THEN receita END) AS receita_ultimo_mes
  FROM meses
),
antes AS (
  SELECT cod_cliente, MEASURE(receita) AS receita
  FROM {GOLD}.mv_clientes
  WHERE {TRIMESTRE_ANTES} AND cod_cliente <> 'sem cadastro'
  GROUP BY ALL
),
agora AS (
  SELECT cod_cliente, MEASURE(receita) AS receita
  FROM {GOLD}.mv_clientes
  WHERE {TRIMESTRE} AND cod_cliente <> 'sem cadastro'
  GROUP BY ALL
),
clientes AS (
  SELECT a.receita AS receita_antes, coalesce(g.receita, 0) AS receita_agora
  FROM antes a
  LEFT JOIN agora g ON g.cod_cliente = a.cod_cliente
  WHERE a.receita > 0
)
SELECT 'Meta de {nome(mes(1))} x receita de {nome(mes(-11))}' AS sinal, CAST(NULL AS BIGINT) AS clientes,
       receita_ano_passado AS valor_base, meta_proximo_mes AS valor_comparado,
       try_divide(meta_proximo_mes, receita_ano_passado) - 1 AS variacao
FROM meta
UNION ALL
SELECT 'Meta de {nome(mes(1))} x receita de {nome(mes())}', NULL,
       receita_ultimo_mes, meta_proximo_mes, try_divide(meta_proximo_mes, receita_ultimo_mes) - 1
FROM meta
UNION ALL
SELECT 'Clientes que pararam de comprar', count(*), sum(receita_antes), sum(receita_agora),
       try_divide(sum(receita_agora), sum(receita_antes)) - 1
FROM clientes
WHERE receita_agora <= 0
UNION ALL
SELECT 'Clientes que compraram menos da metade', count(*), sum(receita_antes), sum(receita_agora),
       try_divide(sum(receita_agora), sum(receita_antes)) - 1
FROM clientes
WHERE receita_agora > 0 AND receita_agora < 0.5 * receita_antes""",
    ),
    (
        "Quantos defeitos de cada causa teve cada linha de produto?",
        f"""\
WITH produtos AS (
  SELECT cod_produto, linha_produto
  FROM {GOLD}.mv_qualidade
  GROUP BY ALL
)
SELECT p.linha_produto, c.causa, SUM(c.defeitos) AS defeitos
FROM {GOLD}.defeitos_por_causa c
JOIN produtos p ON p.cod_produto = c.cod_produto
WHERE c.{ESTE_ANO}
GROUP BY p.linha_produto, c.causa
ORDER BY p.linha_produto, defeitos DESC""",
    ),
]

# ---------------------------------------------------------------- benchmark

# Respostas direto nas tabelas da gold, para conferir o agente e as metric views ao mesmo tempo.
# Período fixo de propósito: a resposta certa não muda quando HOJE muda.
JAN_OUT = "mes BETWEEN DATE'2026-01-01' AND DATE'2026-10-31'"
COM_META = "meta IS NOT NULL AND receita_liquida IS NOT NULL"

BENCHMARK = [
    (
        "Quanto faltou, em reais, para a meta de janeiro a outubro de 2026?",
        f"SELECT sum(meta) - sum(receita_liquida) AS falta_para_meta\nFROM {GOLD}.receita_meta_mensal\nWHERE {JAN_OUT} AND {COM_META}",
    ),
    (
        "Qual o atingimento da meta de cada linha de produto de janeiro a outubro de 2026?",
        f"SELECT linha_produto, sum(receita_liquida) / sum(meta) AS atingimento\nFROM {GOLD}.receita_meta_mensal\nWHERE {JAN_OUT} AND {COM_META}\nGROUP BY linha_produto\nORDER BY atingimento",
    ),
    (
        "Em quais meses de 2026 ficamos abaixo da meta?",
        f"SELECT mes, sum(receita_liquida) / sum(meta) AS atingimento\nFROM {GOLD}.receita_meta_mensal\nWHERE {JAN_OUT} AND {COM_META}\nGROUP BY mes\nHAVING sum(receita_liquida) < sum(meta)\nORDER BY mes",
    ),
    (
        "Qual canal ficou mais longe da meta, em percentual, em outubro de 2026?",
        f"SELECT nome_canal, sum(receita_liquida) / sum(meta) AS atingimento\nFROM {GOLD}.receita_meta_mensal\nWHERE mes = DATE'2026-10-01' AND {COM_META}\nGROUP BY nome_canal\nORDER BY atingimento\nLIMIT 1",
    ),
    (
        "Qual foi o atingimento da meta em 2025?",
        f"SELECT sum(receita_liquida) / sum(meta) AS atingimento\nFROM {GOLD}.receita_meta_mensal\nWHERE year(mes) = 2025 AND {COM_META}",
    ),
    (
        "Quanto vendemos sem ter meta para comparar, de janeiro a outubro de 2026?",
        f"SELECT sum(receita_liquida) AS receita_sem_meta\nFROM {GOLD}.receita_meta_mensal\nWHERE {JAN_OUT} AND meta IS NULL",
    ),
    (
        "Quais os 4 estados com maior receita de janeiro a outubro de 2026?",
        f"SELECT uf, sum(receita_liquida) AS receita\nFROM {GOLD}.receita_cliente_mensal\nWHERE {JAN_OUT} AND uf <> 'sem cadastro'\nGROUP BY uf\nORDER BY receita DESC\nLIMIT 4",
    ),
    (
        "Quanto faturamos em São Paulo de janeiro a outubro de 2026, e com quantos clientes ativos?",
        f"SELECT sum(receita_liquida) AS receita, count(DISTINCT CASE WHEN receita_liquida > 0 THEN cod_cliente END) AS clientes_ativos\nFROM {GOLD}.receita_cliente_mensal\nWHERE {JAN_OUT} AND uf = 'SP'",
    ),
    (
        "Qual a receita por segmento de cliente de janeiro a outubro de 2026?",
        f"SELECT segmento, sum(receita_liquida) AS receita\nFROM {GOLD}.receita_cliente_mensal\nWHERE {JAN_OUT}\nGROUP BY segmento\nORDER BY receita DESC",
    ),
    (
        "Quais os 3 produtos com maior custo de reparo de janeiro a outubro de 2026?",
        f"SELECT nome_produto, sum(custo_reparo) AS custo_reparo\nFROM {GOLD}.qualidade_produto_mensal\nWHERE {JAN_OUT}\nGROUP BY nome_produto\nORDER BY custo_reparo DESC\nLIMIT 3",
    ),
    (
        "Quantos defeitos por mil unidades vendidas teve cada linha de produto de janeiro a outubro de 2026?",
        f"SELECT linha_produto, 1000 * sum(defeitos) / sum(unidades_vendidas) AS defeitos_por_mil\nFROM {GOLD}.qualidade_produto_mensal\nWHERE {JAN_OUT} AND linha_produto <> 'sem cadastro'\nGROUP BY linha_produto\nORDER BY defeitos_por_mil DESC",
    ),
    (
        "Qual causa de defeito custou mais na Refrigeração de janeiro a outubro de 2026?",
        # Causa por extenso, como as instruções pedem.
        f"SELECT CASE c.causa WHEN 'eletrica_eletronica' THEN 'elétrica/eletrônica' WHEN 'vazamento_vedacao' THEN 'vazamento/vedação' WHEN 'refrigeracao_aquecimento' THEN 'refrigeração/aquecimento' WHEN 'mecanica_ruido' THEN 'mecânica/ruído' WHEN 'dano_fisico' THEN 'dano físico' ELSE c.causa END AS causa, sum(c.custo_reparo) AS custo_reparo\nFROM {GOLD}.defeitos_por_causa c\nJOIN (SELECT DISTINCT cod_produto, linha_produto FROM {GOLD}.qualidade_produto_mensal) p\n  ON p.cod_produto = c.cod_produto\nWHERE c.{JAN_OUT} AND p.linha_produto = 'Refrigeração'\nGROUP BY c.causa\nORDER BY custo_reparo DESC\nLIMIT 1",
    ),
    (
        "Qual é a meta de novembro de 2026 por canal?",
        f"SELECT nome_canal, sum(meta) AS meta\nFROM {GOLD}.receita_meta_mensal\nWHERE mes = DATE'2026-11-01'\nGROUP BY nome_canal\nORDER BY meta DESC",
    ),
]

FORA_DO_ESCOPO = [
    (
        "Qual foi a nossa margem de lucro em 2026?",
        "Tem que dizer que a base não tem custo do produto nem margem. Errado se der um número de margem ou usar o custo de reparo.",
    ),
    (
        "Quantas geladeiras temos em estoque?",
        "Tem que dizer que a base não tem estoque. Errado se der um número ou usar unidades vendidas no lugar.",
    ),
]

# ---------------------------------------------------------------- montagem


def identificador(tipo: str, ordem: int, texto: str) -> str:
    """32 hexadecimais, sempre os mesmos para o mesmo texto, em ordem crescente dentro do tipo."""
    return f"{tipo}{ordem:02x}" + hashlib.md5(texto.encode()).hexdigest()[:29]


def linhas(texto: str) -> list[str]:
    return texto.splitlines(keepends=True)


def montar() -> dict:
    respostas = [
        {"question": [p], "answer": [{"format": "SQL", "content": linhas(s)}]} for p, s in BENCHMARK
    ] + [
        {"question": [p], "answer": [{"format": "SQL", "content": []}], "evaluation_note": [nota]}
        for p, nota in FORA_DO_ESCOPO
    ]
    return {
        "version": 2,
        "config": {
            "sample_questions": [
                {"id": identificador("1", i, p), "question": [p]} for i, p in enumerate(PERGUNTAS, 1)
            ]
        },
        "data_sources": {
            "tables": [{"identifier": f"{GOLD}.defeitos_por_causa"}],
            "metric_views": [
                {
                    "identifier": f"{GOLD}.{view}",
                    "column_configs": [
                        {"column_name": c, "enable_format_assistance": True, "enable_entity_matching": True}
                        for c in sorted(colunas)
                    ],
                }
                for view, colunas in sorted(METRIC_VIEWS.items())
            ],
        },
        "instructions": {
            "text_instructions": [
                {"id": identificador("2", 1, "instrucoes"), "content": linhas(INSTRUCOES)}
            ],
            "example_question_sqls": [
                {"id": identificador("3", i, p), "question": [p], "sql": linhas(s)}
                for i, (p, s) in enumerate(EXEMPLOS, 1)
            ],
        },
        "benchmarks": {
            "questions": [
                {"id": identificador("4", i, r["question"][0]), **r} for i, r in enumerate(respostas, 1)
            ]
        },
    }


if __name__ == "__main__":
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(json.dumps(montar(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"{DESTINO.name}: {len(PERGUNTAS)} perguntas, {len(EXEMPLOS)} exemplos, {len(BENCHMARK) + len(FORA_DO_ESCOPO)} no benchmark")
