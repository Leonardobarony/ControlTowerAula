-- Silver só tipa: mesmas linhas e mesmos textos da bronze.
CREATE TEMPORARY VIEW clientes_tipagem (
  CONSTRAINT dt_cadastro_convertida EXPECT (nullif(trim(dt_cadastro_bronze), '') IS NULL OR dt_cadastro IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT dt_atualizacao_convertida EXPECT (nullif(trim(dt_atualizacao_bronze), '') IS NULL OR dt_atualizacao IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  cod_cliente,
  nome_cliente,
  tipo_cliente,
  segmento,
  cod_canal,
  sigla_uf,
  try_to_date(dt_cadastro, 'yyyy-MM-dd') AS dt_cadastro,
  try_to_date(dt_atualizacao, 'yyyy-MM-dd') AS dt_atualizacao,
  _arquivo_origem,
  _ingerido_em,
  dt_cadastro AS dt_cadastro_bronze,
  dt_atualizacao AS dt_atualizacao_bronze
FROM bronze.clientes;

CREATE OR REFRESH MATERIALIZED VIEW silver.clientes
COMMENT 'Cadastro de clientes, tipado a partir de bronze.clientes. Só tipagem: mantém cadastros duplicados e um cliente sem código.'
AS SELECT
  cod_cliente, nome_cliente, tipo_cliente, segmento, cod_canal, sigla_uf,
  dt_cadastro, dt_atualizacao, _arquivo_origem, _ingerido_em
FROM clientes_tipagem;
