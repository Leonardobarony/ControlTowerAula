-- Pergunta do dono: batemos a meta?
CREATE OR REFRESH MATERIALIZED VIEW gold.receita_meta_mensal (
  CONSTRAINT grao_preenchido EXPECT (mes IS NOT NULL AND cod_canal IS NOT NULL AND linha_produto IS NOT NULL) ON VIOLATION FAIL UPDATE
)
COMMENT 'Receita líquida faturada × meta. Grão: mês × canal × linha de produto. Não some nem tire média de atingimento: use SUM(receita_liquida) / SUM(meta) só nas linhas com meta (WHERE meta IS NOT NULL) e só com meses até hoje; receita sem meta entraria na conta e inflaria o resultado. receita_liquida é NULL em mês que ainda não aconteceu.'
AS WITH receita AS (
  SELECT
    mes, cod_canal, linha_produto,
    sum(receita_liquida) AS receita_liquida,
    count_if(entra_na_receita) AS itens,
    count_if(NOT entra_na_receita) AS itens_fora_da_receita
  FROM vendas_tratadas
  GROUP BY ALL
),
juntas AS (
  -- FULL JOIN: não perde meta sem venda nem venda sem meta
  SELECT
    coalesce(r.mes, m.mes) AS mes,
    coalesce(r.cod_canal, m.cod_canal) AS cod_canal,
    coalesce(r.linha_produto, m.linha_produto) AS linha_produto,
    CASE WHEN coalesce(r.mes, m.mes) <= CAST(:hoje AS DATE) THEN coalesce(r.receita_liquida, 0) END AS receita_liquida,
    m.meta,
    coalesce(r.itens, 0) AS itens,
    coalesce(r.itens_fora_da_receita, 0) AS itens_fora_da_receita
  FROM receita r
  FULL JOIN metas_tratadas m
    ON m.mes = r.mes AND m.cod_canal = r.cod_canal AND m.linha_produto = r.linha_produto
)
SELECT
  j.mes,
  j.cod_canal,
  c.nome_canal,
  j.linha_produto,
  j.receita_liquida,
  j.meta,
  j.receita_liquida - j.meta AS diferenca,
  CAST(try_divide(j.receita_liquida, j.meta) AS DECIMAL(10,4)) AS atingimento,
  j.itens,
  j.itens_fora_da_receita
FROM juntas j
LEFT JOIN canais_atuais c ON c.cod_canal = j.cod_canal;
