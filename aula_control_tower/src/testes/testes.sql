-- Testes de qualidade da gold: cada um quebra o job (raise_error) se o obtido não for o esperado.
-- O esperado é recalculado direto da silver, sem usar as visões do pipeline.
-- Parâmetros da tarefa: catalog e hoje.

-- 1 · receita total bate com a silver
WITH faturadas AS (
  SELECT DISTINCT id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
         quantidade, preco_unitario, valor_desconto, status_pedido
  FROM IDENTIFIER(:catalog || '.silver.vendas')
  WHERE lower(trim(status_pedido)) IN ('faturado', 'fat.')
),
conta AS (
  SELECT
    (SELECT CAST(sum(quantidade * preco_unitario - valor_desconto) AS DECIMAL(20,2)) FROM faturadas WHERE quantidade > 0) AS esperado,
    (SELECT CAST(sum(receita_liquida) AS DECIMAL(20,2)) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal')) AS obtido
)
SELECT 1 AS teste, 'receita total bate com a silver' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 1 (receita total bate com a silver): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 2 · as duas tabelas de receita somam igual
WITH conta AS (
  SELECT
    (SELECT CAST(sum(receita_liquida) AS DECIMAL(20,2)) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal')) AS esperado,
    (SELECT CAST(sum(receita_liquida) AS DECIMAL(20,2)) FROM IDENTIFIER(:catalog || '.gold.receita_cliente_mensal')) AS obtido
)
SELECT 2 AS teste, 'as duas tabelas de receita somam igual' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 2 (as duas tabelas de receita somam igual): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 3 · nenhum item faturado se perdeu (meta | cliente)
WITH faturadas AS (
  SELECT DISTINCT id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
         quantidade, preco_unitario, valor_desconto, status_pedido
  FROM IDENTIFIER(:catalog || '.silver.vendas')
  WHERE lower(trim(status_pedido)) IN ('faturado', 'fat.')
),
conta AS (
  SELECT
    (SELECT concat(count(*), ' | ', count(*)) FROM faturadas) AS esperado,
    (SELECT concat((SELECT sum(itens + itens_fora_da_receita) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal')), ' | ', (SELECT sum(itens + itens_fora_da_receita) FROM IDENTIFIER(:catalog || '.gold.receita_cliente_mensal')))) AS obtido
)
SELECT 3 AS teste, 'nenhum item faturado se perdeu (meta | cliente)' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 3 (nenhum item faturado se perdeu (meta | cliente)): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 4 · meta total bate com a silver
WITH conta AS (
  SELECT
    (SELECT CAST(sum(meta_receita_liquida) AS DECIMAL(20,2)) FROM (SELECT DISTINCT ano_mes, cod_canal, lower(trim(linha_produto)), meta_receita_liquida FROM IDENTIFIER(:catalog || '.silver.metas') WHERE meta_receita_liquida > 0)) AS esperado,
    (SELECT CAST(sum(meta) AS DECIMAL(20,2)) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal')) AS obtido
)
SELECT 4 AS teste, 'meta total bate com a silver' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 4 (meta total bate com a silver): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 5 · cada chamado conta uma vez
WITH conta AS (
  SELECT
    (SELECT count(DISTINCT id_chamado) FROM IDENTIFIER(:catalog || '.silver.chamados')) AS esperado,
    (SELECT sum(chamados) FROM IDENTIFIER(:catalog || '.gold.qualidade_produto_mensal')) AS obtido
)
SELECT 5 AS teste, 'cada chamado conta uma vez' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 5 (cada chamado conta uma vez): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 6 · unidades vendidas batem com a silver
WITH faturadas AS (
  SELECT DISTINCT id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
         quantidade, preco_unitario, valor_desconto, status_pedido
  FROM IDENTIFIER(:catalog || '.silver.vendas')
  WHERE lower(trim(status_pedido)) IN ('faturado', 'fat.')
),
conta AS (
  SELECT
    (SELECT sum(quantidade) FROM faturadas WHERE quantidade > 0) AS esperado,
    (SELECT sum(unidades_vendidas) FROM IDENTIFIER(:catalog || '.gold.qualidade_produto_mensal')) AS obtido
)
SELECT 6 AS teste, 'unidades vendidas batem com a silver' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 6 (unidades vendidas batem com a silver): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 7 · grãos repetidos nas 3 tabelas
WITH conta AS (
  SELECT
    (0) AS esperado,
    (SELECT (SELECT count(*) FROM (SELECT 1 FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal') GROUP BY mes, cod_canal, linha_produto HAVING count(*) > 1))
      + (SELECT count(*) FROM (SELECT 1 FROM IDENTIFIER(:catalog || '.gold.receita_cliente_mensal') GROUP BY mes, cod_cliente, cod_canal HAVING count(*) > 1))
      + (SELECT count(*) FROM (SELECT 1 FROM IDENTIFIER(:catalog || '.gold.qualidade_produto_mensal') GROUP BY mes, cod_produto HAVING count(*) > 1))) AS obtido
)
SELECT 7 AS teste, 'grãos repetidos nas 3 tabelas' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 7 (grãos repetidos nas 3 tabelas): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 8 · só os 4 canais e as 4 linhas mais sem cadastro
WITH conta AS (
  SELECT
    ('C01,C02,C03,C04 | Cocção,Lavanderia,Portáteis,Refrigeração,sem cadastro') AS esperado,
    (SELECT concat(array_join(array_sort(collect_set(cod_canal)), ','), ' | ', array_join(array_sort(collect_set(linha_produto)), ',')) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal')) AS obtido
)
SELECT 8 AS teste, 'só os 4 canais e as 4 linhas mais sem cadastro' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 8 (só os 4 canais e as 4 linhas mais sem cadastro): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 9 · linhas com receita em mês depois de hoje
WITH conta AS (
  SELECT
    (0) AS esperado,
    (SELECT (SELECT count(*) FROM IDENTIFIER(:catalog || '.gold.receita_meta_mensal') WHERE mes > CAST(:hoje AS DATE) AND receita_liquida IS NOT NULL)
      + (SELECT count(*) FROM IDENTIFIER(:catalog || '.gold.receita_cliente_mensal') WHERE mes > CAST(:hoje AS DATE))) AS obtido
)
SELECT 9 AS teste, 'linhas com receita em mês depois de hoje' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 9 (linhas com receita em mês depois de hoje): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 10 · produtos com venda ou chamado que faltam na gold
WITH faturadas AS (
  SELECT DISTINCT id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
         quantidade, preco_unitario, valor_desconto, status_pedido
  FROM IDENTIFIER(:catalog || '.silver.vendas')
  WHERE lower(trim(status_pedido)) IN ('faturado', 'fat.')
),
conta AS (
  SELECT
    (0) AS esperado,
    (SELECT count(*) FROM (
      SELECT cod_produto FROM faturadas WHERE quantidade > 0
      UNION SELECT cod_produto FROM IDENTIFIER(:catalog || '.silver.chamados')
      EXCEPT SELECT cod_produto FROM IDENTIFIER(:catalog || '.gold.qualidade_produto_mensal'))) AS obtido
)
SELECT 10 AS teste, 'produtos com venda ou chamado que faltam na gold' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Teste 10 (produtos com venda ou chamado que faltam na gold): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;
