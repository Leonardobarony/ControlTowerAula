-- Nenhuma coluna a converter: tudo é código ou texto.
CREATE OR REFRESH MATERIALIZED VIEW silver.canais
COMMENT 'Canais de venda, a partir de bronze.canais. Só tipagem: mantém o canal duplicado.'
AS SELECT
  cod_canal, nome_canal, tipo_canal, _arquivo_origem, _ingerido_em
FROM bronze.canais;
