-- Silver só tipa: mesmas linhas e mesmos textos da bronze.
CREATE TEMPORARY VIEW metas_tipagem (
  CONSTRAINT ano_mes_convertida EXPECT (nullif(trim(ano_mes_bronze), '') IS NULL OR ano_mes IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT meta_receita_liquida_convertida EXPECT (nullif(trim(meta_receita_liquida_bronze), '') IS NULL OR meta_receita_liquida IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  -- ano e mês viram o dia 1º do mês
  coalesce(
    try_to_date(concat(ano_mes, '-01'), 'yyyy-MM-dd'),
    try_to_date(concat('01/', ano_mes), 'dd/MM/yyyy')
  ) AS ano_mes,
  cod_canal,
  linha_produto,
  try_cast(replace(meta_receita_liquida, ',', '.') AS DECIMAL(18,2)) AS meta_receita_liquida,
  _arquivo_origem,
  _ingerido_em,
  ano_mes AS ano_mes_bronze,
  meta_receita_liquida AS meta_receita_liquida_bronze
FROM bronze.metas;

CREATE OR REFRESH MATERIALIZED VIEW silver.metas
COMMENT 'Metas mensais de receita líquida por canal e linha, tipadas a partir de bronze.metas. ano_mes é o dia 1º do mês. Só tipagem: mantém duplicata e meta negativa.'
AS SELECT
  ano_mes, cod_canal, linha_produto, meta_receita_liquida, _arquivo_origem, _ingerido_em
FROM metas_tipagem;
