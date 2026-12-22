-- Regras de negócio da gold, num lugar só. A silver só tipou; duplicata, grafia, versão e
-- cadastro ausente são resolvidos aqui. São visões temporárias: só existem dentro do pipeline.

-- Um produto por código: a versão mais recente, com a linha em 4 nomes.
CREATE TEMPORARY VIEW produtos_atuais (
  CONSTRAINT linha_produto_conhecida EXPECT (linha_produto IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS SELECT
  cod_produto,
  trim(nome_produto) AS nome_produto,
  CASE translate(lower(trim(linha_produto)), 'áãçé', 'aace')
    WHEN 'refrigeracao' THEN 'Refrigeração'
    WHEN 'lavanderia' THEN 'Lavanderia'
    WHEN 'coccao' THEN 'Cocção'
    WHEN 'portateis' THEN 'Portáteis'
  END AS linha_produto,
  categoria
FROM silver.produtos
QUALIFY row_number() OVER (PARTITION BY cod_produto ORDER BY dt_atualizacao DESC) = 1;

-- Um cliente por código. No empate de data, vale o nome que não está em CAIXA ALTA.
CREATE TEMPORARY VIEW clientes_atuais
AS WITH unicos AS (
  SELECT cod_cliente, trim(nome_cliente) AS nome_cliente, segmento, upper(trim(sigla_uf)) AS uf
  FROM silver.clientes
  WHERE cod_cliente IS NOT NULL
  QUALIFY row_number() OVER (
    PARTITION BY cod_cliente
    ORDER BY dt_atualizacao DESC, CASE WHEN nome_cliente = upper(nome_cliente) THEN 1 ELSE 0 END
  ) = 1
)
SELECT c.cod_cliente, c.nome_cliente, c.segmento, c.uf, coalesce(r.regiao, 'sem cadastro') AS regiao
FROM unicos c
LEFT JOIN silver.regioes r ON r.sigla_uf = c.uf;

CREATE TEMPORARY VIEW canais_atuais
AS SELECT cod_canal, max(nome_canal) AS nome_canal
FROM silver.canais
GROUP BY cod_canal;

-- Meta zerada ou negativa é erro de digitação: fica sem meta.
CREATE TEMPORARY VIEW metas_tratadas (
  CONSTRAINT linha_da_meta_conhecida EXPECT (linha_produto IS NOT NULL) ON VIOLATION FAIL UPDATE
)
AS WITH padronizadas AS (
  SELECT DISTINCT
    ano_mes AS mes,
    cod_canal,
    CASE translate(lower(trim(linha_produto)), 'áãçé', 'aace')
      WHEN 'refrigeracao' THEN 'Refrigeração'
      WHEN 'lavanderia' THEN 'Lavanderia'
      WHEN 'coccao' THEN 'Cocção'
      WHEN 'portateis' THEN 'Portáteis'
    END AS linha_produto,
    meta_receita_liquida AS meta
  FROM silver.metas
  WHERE meta_receita_liquida > 0
)
SELECT mes, cod_canal, linha_produto, meta FROM padronizadas;

-- Só venda faturada, um registro por item. Cancelado, devolvido e XPTO não são receita.
CREATE TEMPORARY VIEW vendas_tratadas (
  CONSTRAINT mes_preenchido EXPECT (mes IS NOT NULL) ON VIOLATION FAIL UPDATE,
  CONSTRAINT canal_conhecido EXPECT (cod_canal IN ('C01', 'C02', 'C03', 'C04')) ON VIOLATION FAIL UPDATE
)
AS WITH unicas AS (
  SELECT DISTINCT
    id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
    quantidade, preco_unitario, valor_desconto, status_pedido
  FROM silver.vendas
)
SELECT
  v.id_pedido,
  v.nr_item,
  -- sem data, o mês vem do código do pedido: PED-202501-C01-00105
  coalesce(CAST(date_trunc('MONTH', v.dt_venda) AS DATE), to_date(substr(v.id_pedido, 5, 6), 'yyyyMM')) AS mes,
  coalesce(c.cod_cliente, 'sem cadastro') AS cod_cliente,
  v.cod_produto,
  -- o canal do código do pedido corrige o 'C9', que não existe no cadastro
  substr(v.id_pedido, 12, 3) AS cod_canal,
  coalesce(p.linha_produto, 'sem cadastro') AS linha_produto,
  v.quantidade,
  coalesce(v.quantidade > 0, false) AS entra_na_receita,
  CASE WHEN v.quantidade > 0 THEN v.quantidade * v.preco_unitario - v.valor_desconto END AS receita_liquida
FROM unicas v
LEFT JOIN clientes_atuais c ON c.cod_cliente = v.cod_cliente
LEFT JOIN produtos_atuais p ON p.cod_produto = v.cod_produto
WHERE lower(trim(v.status_pedido)) IN ('faturado', 'fat.');

-- A última versão de cada chamado.
CREATE TEMPORARY VIEW chamados_atuais
AS SELECT
  id_chamado,
  cod_produto,
  dt_abertura,
  dt_encerramento,
  custo_reparo,
  lower(trim(status)) = 'aberto' AS em_aberto,
  lower(trim(tipo_chamado)) <> 'instalação' AS defeito,
  CASE WHEN nota_satisfacao BETWEEN 1 AND 5 THEN nota_satisfacao END AS nota_valida
FROM silver.chamados
QUALIFY row_number() OVER (
  PARTITION BY id_chamado ORDER BY dt_atualizacao DESC, dt_encerramento DESC NULLS LAST
) = 1;
