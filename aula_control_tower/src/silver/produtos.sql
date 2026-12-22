-- Silver só tipa: mesmas linhas e mesmos textos da bronze.
CREATE TEMPORARY VIEW produtos_tipagem (
  CONSTRAINT dt_atualizacao_convertida EXPECT (nullif(trim(dt_atualizacao_bronze), '') IS NULL OR dt_atualizacao IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT preco_lista_convertida EXPECT (nullif(trim(preco_lista_bronze), '') IS NULL OR preco_lista IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT garantia_meses_convertida EXPECT (nullif(trim(garantia_meses_bronze), '') IS NULL OR garantia_meses IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  try_to_date(dt_atualizacao, 'yyyy-MM-dd') AS dt_atualizacao,
  cod_produto,
  nome_produto,
  linha_produto,
  categoria,
  try_cast(replace(preco_lista, ',', '.') AS DECIMAL(18,2)) AS preco_lista,
  status_produto,
  try_cast(garantia_meses AS INT) AS garantia_meses,
  _arquivo_origem,
  _ingerido_em,
  dt_atualizacao AS dt_atualizacao_bronze,
  preco_lista AS preco_lista_bronze,
  garantia_meses AS garantia_meses_bronze
FROM bronze.produtos;

CREATE OR REFRESH MATERIALIZED VIEW silver.produtos
COMMENT 'Catálogo de produtos, tipado a partir de bronze.produtos. Só tipagem: uma linha por versão do produto (dt_atualizacao), não por produto; junção só por cod_produto multiplica linhas.'
AS SELECT
  dt_atualizacao, cod_produto, nome_produto, linha_produto, categoria, preco_lista,
  status_produto, garantia_meses, _arquivo_origem, _ingerido_em
FROM produtos_tipagem;
