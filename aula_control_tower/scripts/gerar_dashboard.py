"""Gera src/dashboards/torre_controle.lvdash.json, o dashboard "Torre de Controle · Farol".

Não edite o JSON nem o dashboard no workspace: mude aqui, rode este script e faça o deploy.
As consultas usam o nome puro da tabela; catálogo e schema vêm de
resources/torre_controle.dashboard.yml. Todas recebem o período (:periodo) do filtro da página.
"""

import json
from pathlib import Path

DESTINO = Path(__file__).resolve().parent.parent / "src" / "dashboards" / "torre_controle.lvdash.json"

PERIODO_INICIAL = ("2026-01-01", "2026-10-31")

# Regra 60-30-10
# Paleta Cardume, a mesma do app (farol-vendas-qualidade/client/src/index.css).
AZUL = "#0E1A2B"  # 60% · Azul Casco: fundo
BRANCO = "#E9F1F5"  # 30% · Branco Vela: texto e dados
AMARELO = "#FFC83D"  # 10% · Amarelo Boia: só destaque
CARTAO = "#16263B"  # Azul Casco mais claro
CONTORNO = "#2C425D"

NO_PERIODO = "mes BETWEEN :periodo.min AND :periodo.max"

# ---------------------------------------------------------------- consultas

CONSULTAS = {
    # Página 1. Atingimento: só receita que tem meta para comparar.
    "meta_cartoes": f"""
SELECT
  sum(receita_liquida) / 1e6 AS receita_mi,
  try_divide(sum(receita_liquida) FILTER (WHERE meta IS NOT NULL), sum(meta)) AS atingimento,
  (sum(meta) - sum(receita_liquida) FILTER (WHERE meta IS NOT NULL)) / 1e6 AS falta_mi,
  coalesce(sum(receita_liquida) FILTER (WHERE meta IS NULL), 0) / 1e6 AS sem_meta_mi
FROM receita_meta_mensal
WHERE {NO_PERIODO}""",
    "meta_mensal": f"""
SELECT mes, sum(receita_liquida) / 1e6 AS receita_mi, sum(meta) / 1e6 AS meta_mi
FROM receita_meta_mensal
WHERE {NO_PERIODO} AND meta IS NOT NULL
GROUP BY mes
ORDER BY mes""",
    "meta_canal_linha": f"""
SELECT
  nome_canal,
  linha_produto,
  sum(receita_liquida) / 1e6 AS receita_mi,
  sum(meta) / 1e6 AS meta_mi,
  try_divide(sum(receita_liquida), sum(meta)) AS atingimento,
  (sum(receita_liquida) - sum(meta)) / 1e6 AS diferenca_mi
FROM receita_meta_mensal
WHERE {NO_PERIODO} AND meta IS NOT NULL
GROUP BY nome_canal, linha_produto
ORDER BY diferenca_mi""",
    # Página 2
    "clientes_cartoes": f"""
WITH por_cliente AS (
  SELECT cod_cliente, sum(receita_liquida) AS receita, sum(pedidos) AS pedidos
  FROM receita_cliente_mensal
  WHERE {NO_PERIODO}
  GROUP BY cod_cliente
),
posicao AS (
  SELECT *, row_number() OVER (
    ORDER BY CASE WHEN cod_cliente = 'sem cadastro' THEN 1 ELSE 0 END, receita DESC NULLS LAST) AS lugar
  FROM por_cliente
)
SELECT
  count_if(cod_cliente <> 'sem cadastro' AND receita > 0) AS clientes,
  sum(pedidos) AS pedidos,
  try_divide(sum(receita) FILTER (WHERE lugar <= 10 AND cod_cliente <> 'sem cadastro'), sum(receita)) AS peso_top10
FROM posicao""",
    "receita_regiao": f"""
WITH r AS (
  SELECT regiao AS nome, sum(receita_liquida) / 1e6 AS receita_mi
  FROM receita_cliente_mensal
  WHERE {NO_PERIODO}
  GROUP BY regiao
)
SELECT nome, receita_mi, CASE WHEN receita_mi = max(receita_mi) OVER () THEN 'Maior' ELSE 'Demais' END AS destaque
FROM r
ORDER BY receita_mi DESC""",
    "receita_segmento": f"""
WITH r AS (
  SELECT segmento AS nome, sum(receita_liquida) / 1e6 AS receita_mi
  FROM receita_cliente_mensal
  WHERE {NO_PERIODO}
  GROUP BY segmento
)
SELECT nome, receita_mi, CASE WHEN receita_mi = max(receita_mi) OVER () THEN 'Maior' ELSE 'Demais' END AS destaque
FROM r
ORDER BY receita_mi DESC""",
    "maiores_clientes": f"""
SELECT cod_cliente, nome_cliente, segmento, uf, sum(receita_liquida) / 1e6 AS receita_mi, sum(pedidos) AS pedidos
FROM receita_cliente_mensal
WHERE {NO_PERIODO} AND cod_cliente <> 'sem cadastro'
GROUP BY cod_cliente, nome_cliente, segmento, uf
ORDER BY receita_mi DESC NULLS LAST
LIMIT 15""",
    # Página 3
    "defeitos_cartoes": f"""
SELECT
  sum(defeitos) AS defeitos,
  sum(custo_reparo) / 1e6 AS custo_mi,
  try_divide(1000 * sum(defeitos), sum(unidades_vendidas)) AS por_mil,
  sum(em_aberto) AS em_aberto
FROM qualidade_produto_mensal
WHERE {NO_PERIODO}""",
    "defeitos_mensal": f"""
SELECT mes, sum(defeitos) AS defeitos
FROM qualidade_produto_mensal
WHERE {NO_PERIODO}
GROUP BY mes
ORDER BY mes""",
    "custo_causa": f"""
WITH r AS (
  SELECT
    CASE causa
      WHEN 'eletrica_eletronica' THEN 'Elétrica/eletrônica'
      WHEN 'vazamento_vedacao' THEN 'Vazamento/vedação'
      WHEN 'refrigeracao_aquecimento' THEN 'Refrigeração/aquecimento'
      WHEN 'mecanica_ruido' THEN 'Mecânica/ruído'
      WHEN 'dano_fisico' THEN 'Dano físico'
      WHEN 'sem_classificacao' THEN 'Sem classificação'
      ELSE causa
    END AS nome,
    sum(custo_reparo) / 1e3 AS custo_mil
  FROM defeitos_por_causa
  WHERE {NO_PERIODO}
  GROUP BY 1
)
SELECT nome, custo_mil, CASE WHEN custo_mil = max(custo_mil) OVER () THEN 'Maior' ELSE 'Demais' END AS destaque
FROM r
ORDER BY custo_mil DESC""",
    "defeitos_produto": f"""
SELECT
  cod_produto,
  nome_produto,
  linha_produto,
  sum(defeitos) AS defeitos,
  try_divide(1000 * sum(defeitos), sum(unidades_vendidas)) AS por_mil,
  sum(custo_reparo) / 1e3 AS custo_mil,
  try_divide(sum(soma_notas), sum(qtd_notas)) AS nota,
  try_divide(sum(soma_dias_para_encerrar), sum(qtd_encerrados)) AS dias
FROM qualidade_produto_mensal
WHERE {NO_PERIODO}
GROUP BY cod_produto, nome_produto, linha_produto
HAVING sum(defeitos) > 0
ORDER BY custo_mil DESC""",
}

# ---------------------------------------------------------------- formatos


def numero(casas):
    """Número por extenso, com separador de milhar (sem abreviar 7.961 para 7,96 mil)."""
    return {
        "type": "number-plain",
        "abbreviation": "none",
        "decimalPlaces": {"type": "exact", "places": casas},
        "hideGroupSeparator": False,
    }


PORCENTO = {"type": "number-percent", "decimalPlaces": {"type": "exact", "places": 1}}

# ---------------------------------------------------------------- peças


def intervalo():
    inicio, fim = PERIODO_INICIAL
    return {"range": {"dataType": "DATE", "min": {"value": inicio}, "max": {"value": fim}}}


def conjunto(nome, sql):
    return {
        "name": nome,
        "displayName": nome,
        "queryLines": [linha + "\n" for linha in sql.strip().splitlines()],
        "parameters": [
            {
                "displayName": "Período",
                "keyword": "periodo",
                "dataType": "DATE",
                "complexType": "RANGE",
                "defaultSelection": intervalo(),
            }
        ],
    }


def consulta(dados, campos):
    return [
        {
            "name": "main_query",
            "query": {
                "datasetName": dados,
                "fields": [{"name": c, "expression": f"`{c}`"} for c in campos],
                "disaggregated": True,
            },
        }
    ]


def moldura(titulo):
    return {"showTitle": True, "title": titulo}


def texto(nome, *linhas):
    return {"name": nome, "multilineTextboxSpec": {"lines": list(linhas)}}


def cartao(nome, dados, campo, titulo, formato, modelo=None):
    valor = {"fieldName": campo, "displayName": titulo, "format": formato}
    if modelo:
        valor["formatTemplate"] = modelo
    return {
        "name": nome,
        "queries": consulta(dados, [campo]),
        "spec": {"version": 2, "widgetType": "counter", "encodings": {"value": valor}, "frame": moldura(titulo)},
    }


def linha(nome, dados, titulo, eixo, series):
    """series: (campo, nome na legenda, cor)"""
    y = {
        "scale": {"type": "quantitative"},
        "axis": {"title": eixo},
        "fields": [{"fieldName": campo, "displayName": rotulo} for campo, rotulo, _ in series],
    }
    return {
        "name": nome,
        "queries": consulta(dados, ["mes"] + [s[0] for s in series]),
        "spec": {
            "version": 3,
            "widgetType": "line",
            "encodings": {
                "x": {"fieldName": "mes", "scale": {"type": "temporal"}, "axis": {"hideTitle": True}},
                "y": y,
                "color": {
                    "scale": {
                        "type": "categorical",
                        "mappings": [{"value": rotulo, "color": cor} for _, rotulo, cor in series],
                    },
                    "legend": {"hide": len(series) == 1},
                },
            },
            "frame": moldura(titulo),
        },
    }


def barras(nome, dados, titulo, campo, eixo):
    """Barras horizontais, da maior para a menor; só a maior em amarelo."""
    return {
        "name": nome,
        "queries": consulta(dados, ["nome", campo, "destaque"]),
        "spec": {
            "version": 3,
            "widgetType": "bar",
            "encodings": {
                "x": {"fieldName": campo, "scale": {"type": "quantitative"}, "axis": {"title": eixo}, "displayName": eixo},
                "y": {
                    "fieldName": "nome",
                    "scale": {"type": "categorical", "sort": {"by": "x-reversed"}},
                    "axis": {"hideTitle": True},
                },
                "color": {
                    "fieldName": "destaque",
                    "scale": {
                        "type": "categorical",
                        "mappings": [{"value": "Maior", "color": AMARELO}, {"value": "Demais", "color": BRANCO}],
                    },
                    "legend": {"hide": True},
                },
                "label": {"show": True},
            },
            "frame": moldura(titulo),
        },
    }


def mapa(nome, dados, titulo):
    return {
        "name": nome,
        "queries": consulta(dados, ["linha_produto", "nome_canal", "atingimento"]),
        "spec": {
            "version": 3,
            "widgetType": "heatmap",
            "encodings": {
                "x": {"fieldName": "linha_produto", "scale": {"type": "categorical"}, "axis": {"hideTitle": True}},
                "y": {"fieldName": "nome_canal", "scale": {"type": "categorical"}, "axis": {"hideTitle": True}},
                "color": {
                    "fieldName": "atingimento",
                    "displayName": "Atingimento",
                    "format": PORCENTO,
                    "scale": {
                        "type": "quantitative",
                        "colorRamp": {"mode": "custom-sequential", "colors": {"start": AMARELO, "end": BRANCO}},
                    },
                },
            },
            "frame": moldura(titulo),
        },
    }


def tabela(nome, dados, titulo, colunas):
    """colunas: (campo, título, formato ou None)"""
    return {
        "name": nome,
        "queries": consulta(dados, [c[0] for c in colunas]),
        "spec": {
            "version": 2,
            "widgetType": "table",
            "encodings": {
                "columns": [
                    {"fieldName": campo, "displayName": rotulo, **({"format": formato} if formato else {})}
                    for campo, rotulo, formato in colunas
                ]
            },
            "frame": moldura(titulo),
        },
    }


def filtro(nome, dados):
    """O mesmo período para todas as consultas da página."""
    return {
        "name": nome,
        "queries": [
            {
                "name": f"periodo_{d}",
                "query": {
                    "datasetName": d,
                    "parameters": [{"name": "periodo", "keyword": "periodo"}],
                    "disaggregated": False,
                },
            }
            for d in dados
        ],
        "spec": {
            "version": 2,
            "widgetType": "filter-date-range-picker",
            "encodings": {"fields": [{"parameterName": "periodo", "queryName": f"periodo_{d}"} for d in dados]},
            "selection": {"defaultSelection": intervalo()},
            "frame": moldura("Período"),
        },
    }


def pagina(nome, titulo, pecas):
    """pecas: (widget, x, y, largura, altura)"""
    return {
        "name": nome,
        "displayName": titulo,
        "pageType": "PAGE_TYPE_CANVAS",
        "layoutVersion": "GRID_V1",
        "layout": [
            {"widget": w, "position": {"x": x, "y": y, "width": larg, "height": alt}} for w, x, y, larg, alt in pecas
        ],
    }


# ---------------------------------------------------------------- páginas

MI = "R$ {{ @formatted }} mi"

PAGINA_META = pagina(
    "meta",
    "Batemos a meta?",
    [
        (texto("meta_titulo", "## Batemos a meta?\n", "\n",
               "O atingimento compara só a receita que tem meta. A receita sem meta fica fora dessa conta e tem um cartão próprio."),
         0, 0, 8, 2),
        (filtro("meta_periodo", ["meta_cartoes", "meta_mensal", "meta_canal_linha"]), 8, 0, 4, 2),
        (cartao("meta_receita", "meta_cartoes", "receita_mi", "Receita total", numero(2), MI), 0, 2, 3, 3),
        (cartao("meta_atingimento", "meta_cartoes", "atingimento", "Atingimento da meta", PORCENTO), 3, 2, 3, 3),
        (cartao("meta_falta", "meta_cartoes", "falta_mi", "Faltou para a meta", numero(2), MI), 6, 2, 3, 3),
        (cartao("meta_sem_meta", "meta_cartoes", "sem_meta_mi", "Receita sem meta", numero(2), MI), 9, 2, 3, 3),
        (linha("meta_linha", "meta_mensal", "Receita × meta por mês", "R$ milhões",
               [("receita_mi", "Receita", BRANCO), ("meta_mi", "Meta", AMARELO)]), 0, 5, 7, 6),
        (mapa("meta_mapa", "meta_canal_linha", "Atingimento por canal e linha: mais amarelo, mais longe da meta"),
         7, 5, 5, 6),
        (tabela("meta_tabela", "meta_canal_linha", "Onde faltou mais, da maior falta para a menor", [
            ("nome_canal", "Canal", None),
            ("linha_produto", "Linha", None),
            ("receita_mi", "Receita (R$ mi)", numero(2)),
            ("meta_mi", "Meta (R$ mi)", numero(2)),
            ("atingimento", "Atingimento", PORCENTO),
            ("diferenca_mi", "Diferença (R$ mi)", numero(2)),
        ]), 0, 11, 12, 10),
    ],
)

PAGINA_CLIENTES = pagina(
    "clientes",
    "Onde e para quem vendemos?",
    [
        (texto("clientes_titulo", "## Onde e para quem vendemos?\n", "\n",
               "Receita líquida faturada. \"Sem cadastro\" é venda cujo cliente não está no cadastro."), 0, 0, 8, 2),
        (filtro("clientes_periodo", ["clientes_cartoes", "receita_regiao", "receita_segmento", "maiores_clientes"]),
         8, 0, 4, 2),
        (cartao("clientes_ativos", "clientes_cartoes", "clientes", "Clientes ativos", numero(0)), 0, 2, 4, 3),
        (cartao("clientes_pedidos", "clientes_cartoes", "pedidos", "Pedidos", numero(0)), 4, 2, 4, 3),
        (cartao("clientes_top10", "clientes_cartoes", "peso_top10", "Peso dos 10 maiores clientes na receita", PORCENTO),
         8, 2, 4, 3),
        (barras("clientes_regiao", "receita_regiao", "Receita por região", "receita_mi", "R$ milhões"), 0, 5, 6, 6),
        (barras("clientes_segmento", "receita_segmento", "Receita por segmento", "receita_mi", "R$ milhões"), 6, 5, 6, 6),
        (tabela("clientes_tabela", "maiores_clientes", "Os 15 maiores clientes", [
            ("nome_cliente", "Cliente", None),
            ("segmento", "Segmento", None),
            ("uf", "UF", None),
            ("receita_mi", "Receita (R$ mi)", numero(2)),
            ("pedidos", "Pedidos", numero(0)),
        ]), 0, 11, 12, 10),
    ],
)

PAGINA_PRODUTOS = pagina(
    "produtos",
    "Qual produto dá problema?",
    [
        (texto("produtos_titulo", "## Qual produto dá problema?\n", "\n",
               "Defeito é todo chamado que não é de instalação."), 0, 0, 8, 2),
        (filtro("produtos_periodo", ["defeitos_cartoes", "defeitos_mensal", "custo_causa", "defeitos_produto"]),
         8, 0, 4, 2),
        (cartao("produtos_defeitos", "defeitos_cartoes", "defeitos", "Defeitos", numero(0)), 0, 2, 3, 3),
        (cartao("produtos_custo", "defeitos_cartoes", "custo_mi", "Custo de reparo", numero(2), MI), 3, 2, 3, 3),
        (cartao("produtos_por_mil", "defeitos_cartoes", "por_mil", "Defeitos por mil unidades vendidas", numero(2)),
         6, 2, 3, 3),
        (cartao("produtos_abertos", "defeitos_cartoes", "em_aberto", "Chamados em aberto", numero(0)), 9, 2, 3, 3),
        (linha("produtos_linha", "defeitos_mensal", "Defeitos por mês", "Defeitos", [("defeitos", "Defeitos", BRANCO)]),
         0, 5, 6, 6),
        (barras("produtos_causa", "custo_causa", "Custo de reparo por causa", "custo_mil", "R$ mil"), 6, 5, 6, 6),
        (texto("produtos_nota",
               "**Como ler:** a taxa sobe mês a mês também porque os chamados são de produtos vendidos em meses "
               "anteriores. Compare produtos entre si, não o começo com o fim do período."), 0, 11, 12, 1),
        (tabela("produtos_tabela", "defeitos_produto", "Produtos, do maior custo de reparo para o menor", [
            ("nome_produto", "Produto", None),
            ("linha_produto", "Linha", None),
            ("defeitos", "Defeitos", numero(0)),
            ("por_mil", "Defeitos por mil", numero(2)),
            ("custo_mil", "Custo (R$ mil)", numero(1)),
            ("nota", "Nota média", numero(1)),
            ("dias", "Dias para encerrar", numero(1)),
        ]), 0, 12, 12, 9),
    ],
)


def cor(valor):
    """A mesma cor no modo claro e no escuro."""
    return {"light": valor, "dark": valor}


DASHBOARD = {
    "datasets": [conjunto(nome, sql) for nome, sql in CONSULTAS.items()],
    "pages": [PAGINA_META, PAGINA_CLIENTES, PAGINA_PRODUTOS],
    "uiSettings": {
        "theme": {
            "canvasBackgroundColor": cor(AZUL),
            "widgetBackgroundColor": cor(CARTAO),
            "widgetBorderColor": cor(CONTORNO),
            "fontColor": cor(BRANCO),
            "selectionColor": cor(AMARELO),
            "visualizationColors": [BRANCO, AMARELO, "#AFC0CE", "#6F8BA6"],
            "widgetHeaderAlignment": "LEFT",
        }
    },
}


if __name__ == "__main__":
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(json.dumps(DASHBOARD, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"{DESTINO.name}: {len(DASHBOARD['pages'])} páginas, {len(CONSULTAS)} consultas")
