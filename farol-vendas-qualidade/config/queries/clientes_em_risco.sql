-- Clientes em risco: compraram nos meses de referência do ano passado e, nos mesmos
-- meses deste ano, pararam ou compraram menos da metade.
-- É a mesma regra do agente Farol. As telas 1 e 2 usam esta consulta: não repita a regra.
-- As datas são o primeiro dia de cada mês (coluna mes) e vêm de client/src/lib/periodo.ts.
-- @param antes_inicio DATE
-- @param antes_fim DATE
-- @param agora_inicio DATE
-- @param agora_fim DATE
WITH clientes AS (
  SELECT
    cod_cliente,
    max(nome_cliente) AS nome_cliente,
    max(segmento) AS segmento,
    max(uf) AS uf,
    max_by(nome_canal, mes) AS nome_canal,
    coalesce(sum(receita_liquida) FILTER (WHERE mes BETWEEN :antes_inicio AND :antes_fim), 0) AS receita_antes,
    coalesce(sum(receita_liquida) FILTER (WHERE mes BETWEEN :agora_inicio AND :agora_fim), 0) AS receita_agora,
    max(mes) FILTER (WHERE receita_liquida > 0 AND mes <= :agora_fim) AS ultima_compra
  FROM fde_desafio.gold.receita_cliente_mensal
  WHERE cod_cliente <> 'sem cadastro'
  GROUP BY cod_cliente
)
SELECT
  cod_cliente,
  nome_cliente,
  segmento,
  uf,
  nome_canal,
  receita_antes,
  receita_agora,
  receita_antes - receita_agora AS valor_perdido,
  CASE WHEN receita_agora <= 0 THEN 'parou' ELSE 'reduziu' END AS situacao,
  date_format(ultima_compra, 'yyyy-MM-dd') AS ultima_compra
FROM clientes
WHERE receita_antes > 0
  AND receita_agora < 0.5 * receita_antes
ORDER BY valor_perdido DESC
