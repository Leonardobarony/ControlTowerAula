-- A fórmula de cada indicador, num lugar só. O Genie, e quem mais precisar, usa MEASURE(nome).
-- O catálogo está escrito por extenso porque parâmetro (:catalog) não entra no texto entre $$.
-- Não use ponto e vírgula dentro do YAML: a tarefa SQL do job corta o arquivo nesse caractere.
-- Cada view é criada uma vez, numa versão mínima, e o ALTER VIEW traz a definição completa. Não troque
-- por CREATE OR REPLACE: ele recria a view e apaga as permissões, e o app para de ler.

-- Pergunta do dono: batemos a meta?
CREATE VIEW IF NOT EXISTS fde_desafio.gold.mv_receita_meta
WITH METRICS
LANGUAGE YAML
AS $$
version: 1.1
source: fde_desafio.gold.receita_meta_mensal
measures:
  - name: linhas
    expr: COUNT(1)
$$;

ALTER VIEW fde_desafio.gold.mv_receita_meta
AS $$
version: 1.1
source: fde_desafio.gold.receita_meta_mensal
comment: "Receita líquida e meta por mês, canal e linha de produto. Use para meta, atingimento e quanto faltou. Tem a meta de meses que ainda não aconteceram."
dimensions:
  - name: mes
    expr: mes
    comment: "Dia 1º do mês da venda"
    synonyms: ["mês", "período"]
  - name: ano
    expr: year(mes)
    comment: "Ano da venda. 2026 inclui novembro e dezembro, que só têm meta"
  - name: nome_canal
    expr: nome_canal
    comment: "Canal de venda"
    synonyms: ["canal", "canal de venda"]
  - name: linha_produto
    expr: linha_produto
    comment: "Linha do produto: Refrigeração, Lavanderia, Cocção, Portáteis ou 'sem cadastro'"
    synonyms: ["linha", "linha de produto"]
measures:
  - name: receita
    expr: SUM(receita_liquida)
    comment: "Receita líquida faturada, em R$. Inclui a receita que não tem meta"
    synonyms: ["faturamento", "vendas", "receita líquida", "quanto vendemos"]
  - name: meta
    expr: SUM(meta)
    comment: "Meta de receita, em R$, com os meses futuros. Use para a meta de um mês que ainda não aconteceu"
    synonyms: ["objetivo", "alvo"]
  - name: meta_ate_hoje
    expr: SUM(meta) FILTER (WHERE receita_liquida IS NOT NULL)
    comment: "Meta de receita, em R$, só dos meses que já aconteceram. É a base do atingimento"
  - name: receita_com_meta
    expr: SUM(receita_liquida) FILTER (WHERE meta IS NOT NULL)
    comment: "Receita, em R$, só de onde existe meta para comparar. É a base do atingimento"
  - name: atingimento
    expr: try_divide(MEASURE(receita_com_meta), MEASURE(meta_ate_hoje))
    comment: "Quanto da meta foi atingido, de 0 a 1 (0,98 = 98%). Já ignora meses futuros e receita sem meta. Abaixo de 1 não bateu a meta"
    synonyms: ["percentual da meta", "atingimento da meta", "batemos a meta"]
  - name: falta_para_meta
    expr: MEASURE(meta_ate_hoje) - MEASURE(receita_com_meta)
    comment: "Quanto faltou para a meta, em R$. Positivo quando faltou, negativo quando passou da meta"
    synonyms: ["quanto faltou", "diferença para a meta", "gap"]
  - name: receita_sem_meta
    expr: SUM(receita_liquida) FILTER (WHERE meta IS NULL)
    comment: "Receita, em R$, que não tem meta para comparar. Fica fora do atingimento"
$$;

-- Pergunta do dono: onde e para quem vendemos?
CREATE VIEW IF NOT EXISTS fde_desafio.gold.mv_clientes
WITH METRICS
LANGUAGE YAML
AS $$
version: 1.1
source: fde_desafio.gold.receita_cliente_mensal
measures:
  - name: linhas
    expr: COUNT(1)
$$;

ALTER VIEW fde_desafio.gold.mv_clientes
AS $$
version: 1.1
source: fde_desafio.gold.receita_cliente_mensal
comment: "Receita líquida, pedidos e clientes ativos por mês, cliente e canal. Use para região, estado, segmento e cliente. Não tem meta nem produto."
dimensions:
  - name: mes
    expr: mes
    comment: "Dia 1º do mês da venda"
    synonyms: ["mês", "período"]
  - name: ano
    expr: year(mes)
    comment: "Ano da venda"
  - name: cod_cliente
    expr: cod_cliente
    comment: "Código do cliente. 'sem cadastro' é venda real sem cliente identificado, fora de ranking de clientes"
  - name: nome_cliente
    expr: nome_cliente
    comment: "Nome do cliente"
    synonyms: ["cliente", "comprador"]
  - name: segmento
    expr: segmento
    comment: "Porte do cliente: Key Account, Médio, Pequeno, Consumidor Final ou 'sem cadastro'"
    synonyms: ["porte", "tipo de cliente"]
  - name: uf
    expr: uf
    comment: "Sigla do estado do cliente, como SP"
    synonyms: ["estado", "sigla do estado"]
  - name: regiao
    expr: regiao
    comment: "Região do Brasil onde está o cliente"
    synonyms: ["região"]
  - name: nome_canal
    expr: nome_canal
    comment: "Canal de venda"
    synonyms: ["canal", "canal de venda"]
measures:
  - name: receita
    expr: SUM(receita_liquida)
    comment: "Receita líquida faturada, em R$"
    synonyms: ["faturamento", "vendas", "receita líquida", "quanto vendemos"]
  - name: pedidos
    expr: SUM(pedidos)
    comment: "Quantidade de pedidos. O pedido que tem parte dos itens sem cliente identificado pode contar duas vezes"
    synonyms: ["quantidade de pedidos", "número de pedidos"]
  - name: clientes_ativos
    expr: COUNT(DISTINCT cod_cliente) FILTER (WHERE receita_liquida > 0 AND cod_cliente <> 'sem cadastro')
    comment: "Clientes diferentes que compraram no período, sem contar 'sem cadastro'. Não some entre meses ou canais: o mesmo cliente contaria mais de uma vez"
    synonyms: ["quantos clientes", "clientes que compraram", "número de clientes"]
$$;

-- Pergunta do dono: qual produto dá problema?
CREATE VIEW IF NOT EXISTS fde_desafio.gold.mv_qualidade
WITH METRICS
LANGUAGE YAML
AS $$
version: 1.1
source: fde_desafio.gold.qualidade_produto_mensal
measures:
  - name: linhas
    expr: COUNT(1)
$$;

ALTER VIEW fde_desafio.gold.mv_qualidade
AS $$
version: 1.1
source: fde_desafio.gold.qualidade_produto_mensal
comment: "Unidades vendidas e chamados de assistência por mês e produto. Use para defeitos, custo de reparo, nota e prazo. A unidade conta no mês da venda e o chamado no mês da abertura. A causa do defeito está em defeitos_por_causa."
dimensions:
  - name: mes
    expr: mes
    comment: "Dia 1º do mês da venda, para unidades, ou da abertura, para chamados"
    synonyms: ["mês", "período"]
  - name: ano
    expr: year(mes)
    comment: "Ano da venda ou da abertura do chamado"
  - name: cod_produto
    expr: cod_produto
    comment: "Código do produto. Liga com defeitos_por_causa"
  - name: nome_produto
    expr: nome_produto
    comment: "Nome do produto"
    synonyms: ["produto", "modelo"]
  - name: linha_produto
    expr: linha_produto
    comment: "Linha do produto: Refrigeração, Lavanderia, Cocção, Portáteis ou 'sem cadastro'"
    synonyms: ["linha", "linha de produto"]
  - name: categoria
    expr: categoria
    comment: "Categoria do produto dentro da linha"
measures:
  - name: unidades_vendidas
    expr: SUM(unidades_vendidas)
    comment: "Unidades vendidas e faturadas"
    synonyms: ["unidades", "quantidade vendida"]
  - name: chamados
    expr: SUM(chamados)
    comment: "Todos os chamados de assistência, inclusive instalação"
    synonyms: ["assistência", "atendimentos"]
  - name: defeitos
    expr: SUM(defeitos)
    comment: "Chamados que não são de instalação"
    synonyms: ["problemas", "reclamações"]
  - name: instalacoes
    expr: SUM(instalacoes)
    comment: "Chamados de instalação. Não são defeito"
    synonyms: ["instalações"]
  - name: chamados_em_aberto
    expr: SUM(em_aberto)
    comment: "Chamados abertos no período que ainda não foram encerrados"
    synonyms: ["em aberto", "chamados pendentes"]
  - name: custo_reparo
    expr: SUM(custo_reparo)
    comment: "Custo de reparo na assistência, em R$. Não é o custo do produto e não serve para margem"
    synonyms: ["custo de reparo", "gasto com assistência", "custo dos defeitos"]
  - name: defeitos_por_mil
    expr: try_divide(1000 * SUM(defeitos), SUM(unidades_vendidas))
    comment: "Defeitos por mil unidades vendidas. Serve para comparar produtos. Sobe mês a mês também porque os chamados são de vendas anteriores"
    synonyms: ["taxa de defeito", "índice de defeitos"]
  - name: nota_media
    expr: try_divide(SUM(soma_notas), SUM(qtd_notas))
    comment: "Nota média de satisfação com o atendimento, de 1 a 5"
    synonyms: ["satisfação", "nota de satisfação"]
  - name: dias_para_encerrar
    expr: try_divide(SUM(soma_dias_para_encerrar), SUM(qtd_encerrados))
    comment: "Média de dias entre a abertura e o encerramento, só dos chamados encerrados"
    synonyms: ["prazo de atendimento", "tempo de atendimento"]
$$;

-- Conferência: cada SELECT quebra a tarefa se a metric view não bater com a tabela da gold.

-- 1 · receita de mv_receita_meta
WITH conta AS (
  SELECT
    (SELECT CAST(sum(receita_liquida) AS DECIMAL(20,2)) FROM fde_desafio.gold.receita_meta_mensal) AS esperado,
    (SELECT CAST(MEASURE(receita) AS DECIMAL(20,2)) FROM fde_desafio.gold.mv_receita_meta) AS obtido
)
SELECT 1 AS conferencia, 'receita de mv_receita_meta' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 1 (receita de mv_receita_meta): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 2 · receita de mv_clientes é a mesma de receita_meta_mensal
WITH conta AS (
  SELECT
    (SELECT CAST(sum(receita_liquida) AS DECIMAL(20,2)) FROM fde_desafio.gold.receita_meta_mensal) AS esperado,
    (SELECT CAST(MEASURE(receita) AS DECIMAL(20,2)) FROM fde_desafio.gold.mv_clientes) AS obtido
)
SELECT 2 AS conferencia, 'receita de mv_clientes' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 2 (receita de mv_clientes): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 3 · atingimento sem mês futuro e sem receita que não tem meta
WITH conta AS (
  SELECT
    (SELECT CAST(try_divide(sum(receita_liquida), sum(meta)) AS DECIMAL(10,4))
     FROM fde_desafio.gold.receita_meta_mensal
     WHERE meta IS NOT NULL AND receita_liquida IS NOT NULL) AS esperado,
    (SELECT CAST(MEASURE(atingimento) AS DECIMAL(10,4)) FROM fde_desafio.gold.mv_receita_meta) AS obtido
)
SELECT 3 AS conferencia, 'atingimento' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 3 (atingimento): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 4 · defeitos
WITH conta AS (
  SELECT
    (SELECT sum(defeitos) FROM fde_desafio.gold.qualidade_produto_mensal) AS esperado,
    (SELECT MEASURE(defeitos) FROM fde_desafio.gold.mv_qualidade) AS obtido
)
SELECT 4 AS conferencia, 'defeitos' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 4 (defeitos): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 5 · custo de reparo
WITH conta AS (
  SELECT
    (SELECT CAST(sum(custo_reparo) AS DECIMAL(20,2)) FROM fde_desafio.gold.qualidade_produto_mensal) AS esperado,
    (SELECT CAST(MEASURE(custo_reparo) AS DECIMAL(20,2)) FROM fde_desafio.gold.mv_qualidade) AS obtido
)
SELECT 5 AS conferencia, 'custo de reparo' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 5 (custo de reparo): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;
