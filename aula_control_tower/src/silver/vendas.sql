-- Silver só tipa: mesmas linhas e mesmos textos da bronze.
-- A visão guarda o texto original (_bronze) para o EXPECT provar que nada se perdeu na conversão.
CREATE TEMPORARY VIEW vendas_tipagem (
  CONSTRAINT nr_item_convertida EXPECT (nullif(trim(nr_item_bronze), '') IS NULL OR nr_item IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT dt_venda_convertida EXPECT (nullif(trim(dt_venda_bronze), '') IS NULL OR dt_venda IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT quantidade_convertida EXPECT (nullif(trim(quantidade_bronze), '') IS NULL OR quantidade IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT preco_unitario_convertida EXPECT (nullif(trim(preco_unitario_bronze), '') IS NULL OR preco_unitario IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT valor_desconto_convertida EXPECT (nullif(trim(valor_desconto_bronze), '') IS NULL OR valor_desconto IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  id_pedido,
  try_cast(nr_item AS INT) AS nr_item,
  coalesce(
    try_to_date(dt_venda, 'yyyy-MM-dd'),
    try_to_date(dt_venda, 'dd/MM/yyyy'),
    try_to_date(dt_venda, 'yyyyMMdd'),
    try_to_date(dt_venda, 'dd-MM-yyyy'),
    to_date(try_to_timestamp(dt_venda, "yyyy-MM-dd'T'HH:mm:ss"))
  ) AS dt_venda,
  cod_cliente,
  cod_produto,
  cod_canal,
  try_cast(quantidade AS INT) AS quantidade,
  try_cast(replace(preco_unitario, ',', '.') AS DECIMAL(18,2)) AS preco_unitario,
  try_cast(replace(valor_desconto, ',', '.') AS DECIMAL(18,2)) AS valor_desconto,
  status_pedido,
  _arquivo_origem,
  _ingerido_em,
  nr_item AS nr_item_bronze,
  dt_venda AS dt_venda_bronze,
  quantidade AS quantidade_bronze,
  preco_unitario AS preco_unitario_bronze,
  valor_desconto AS valor_desconto_bronze
FROM bronze.vendas;

CREATE OR REFRESH MATERIALIZED VIEW silver.vendas
COMMENT 'Itens de pedido de venda, tipados a partir de bronze.vendas. Só tipagem: mantém duplicatas, grafias de status e quantidades negativas ou vazias; não somar direto como receita.'
AS SELECT
  id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal, quantidade,
  preco_unitario, valor_desconto, status_pedido, _arquivo_origem, _ingerido_em
FROM vendas_tipagem;
