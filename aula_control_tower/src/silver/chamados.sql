-- Silver só tipa: mesmas linhas e mesmos textos da bronze.
CREATE TEMPORARY VIEW chamados_tipagem (
  CONSTRAINT custo_reparo_convertida EXPECT (nullif(trim(custo_reparo_bronze), '') IS NULL OR custo_reparo IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT dt_abertura_convertida EXPECT (nullif(trim(dt_abertura_bronze), '') IS NULL OR dt_abertura IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT dt_atualizacao_convertida EXPECT (nullif(trim(dt_atualizacao_bronze), '') IS NULL OR dt_atualizacao IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT dt_encerramento_convertida EXPECT (nullif(trim(dt_encerramento_bronze), '') IS NULL OR dt_encerramento IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT nota_satisfacao_convertida EXPECT (nullif(trim(nota_satisfacao_bronze), '') IS NULL OR nota_satisfacao IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT nr_item_convertida EXPECT (nullif(trim(nr_item_bronze), '') IS NULL OR nr_item IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  cod_cliente,
  cod_produto,
  try_cast(replace(custo_reparo, ',', '.') AS DECIMAL(18,2)) AS custo_reparo,
  coalesce(
    try_to_timestamp(dt_abertura, "yyyy-MM-dd'T'HH:mm:ss"),
    try_to_timestamp(dt_abertura, 'dd/MM/yyyy HH:mm')
  ) AS dt_abertura,
  coalesce(
    try_to_timestamp(dt_atualizacao, "yyyy-MM-dd'T'HH:mm:ss"),
    try_to_timestamp(dt_atualizacao, 'dd/MM/yyyy HH:mm')
  ) AS dt_atualizacao,
  coalesce(
    try_to_timestamp(dt_encerramento, "yyyy-MM-dd'T'HH:mm:ss"),
    try_to_timestamp(dt_encerramento, 'dd/MM/yyyy HH:mm')
  ) AS dt_encerramento,
  id_chamado,
  id_pedido,
  motivo,
  -- a nota vem '5.0': passa por DECIMAL antes de virar INT
  try_cast(try_cast(nota_satisfacao AS DECIMAL(18,2)) AS INT) AS nota_satisfacao,
  try_cast(nr_item AS INT) AS nr_item,
  status,
  tipo_chamado,
  _arquivo_origem,
  _ingerido_em,
  custo_reparo AS custo_reparo_bronze,
  dt_abertura AS dt_abertura_bronze,
  dt_atualizacao AS dt_atualizacao_bronze,
  dt_encerramento AS dt_encerramento_bronze,
  nota_satisfacao AS nota_satisfacao_bronze,
  nr_item AS nr_item_bronze
FROM bronze.chamados;

CREATE OR REFRESH MATERIALIZED VIEW silver.chamados
COMMENT 'Chamados de assistência, tipados a partir de bronze.chamados. Só tipagem: o mesmo id_chamado pode ter várias versões (aberto, encerrado); a contagem de linhas não é a de chamados.'
AS SELECT
  cod_cliente, cod_produto, custo_reparo, dt_abertura, dt_atualizacao, dt_encerramento,
  id_chamado, id_pedido, motivo, nota_satisfacao, nr_item, status, tipo_chamado,
  _arquivo_origem, _ingerido_em
FROM chamados_tipagem;
