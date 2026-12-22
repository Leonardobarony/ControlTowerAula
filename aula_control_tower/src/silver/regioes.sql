-- Nenhuma coluna a converter: tudo é código ou texto.
CREATE OR REFRESH MATERIALIZED VIEW silver.regioes
COMMENT 'Estados e regiões do Brasil, a partir de bronze.regioes.'
AS SELECT
  sigla_uf, nome_uf, regiao, _arquivo_origem, _ingerido_em
FROM bronze.regioes;
