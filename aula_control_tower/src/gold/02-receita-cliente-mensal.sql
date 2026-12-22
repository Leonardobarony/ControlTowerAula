-- Pergunta do dono: onde e para quem vendemos?
CREATE OR REFRESH MATERIALIZED VIEW gold.receita_cliente_mensal (
  CONSTRAINT grao_preenchido EXPECT (mes IS NOT NULL AND cod_cliente IS NOT NULL AND cod_canal IS NOT NULL) ON VIOLATION FAIL UPDATE
)
COMMENT 'Receita líquida faturada por cliente. Grão: mês × cliente × canal. Venda sem cliente válido fica em "sem cadastro". Somar pedidos entre clientes pode contar duas vezes o pedido que tem itens sem cliente.'
AS WITH receita AS (
  SELECT
    mes, cod_cliente, cod_canal,
    sum(receita_liquida) AS receita_liquida,
    count_if(entra_na_receita) AS itens,
    count_if(NOT entra_na_receita) AS itens_fora_da_receita,
    count(DISTINCT CASE WHEN entra_na_receita THEN id_pedido END) AS pedidos
  FROM vendas_tratadas
  GROUP BY ALL
)
SELECT
  r.mes,
  r.cod_cliente,
  coalesce(c.nome_cliente, 'sem cadastro') AS nome_cliente,
  coalesce(c.segmento, 'sem cadastro') AS segmento,
  coalesce(c.uf, 'sem cadastro') AS uf,
  coalesce(c.regiao, 'sem cadastro') AS regiao,
  r.cod_canal,
  n.nome_canal,
  coalesce(r.receita_liquida, 0) AS receita_liquida,
  r.itens,
  r.itens_fora_da_receita,
  r.pedidos
FROM receita r
LEFT JOIN clientes_atuais c ON c.cod_cliente = r.cod_cliente
LEFT JOIN canais_atuais n ON n.cod_canal = r.cod_canal;
