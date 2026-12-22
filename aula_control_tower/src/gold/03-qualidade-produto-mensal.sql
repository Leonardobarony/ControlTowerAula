-- Pergunta do dono: qual produto dá problema?
CREATE OR REFRESH MATERIALIZED VIEW gold.qualidade_produto_mensal (
  CONSTRAINT grao_preenchido EXPECT (mes IS NOT NULL AND cod_produto IS NOT NULL) ON VIOLATION FAIL UPDATE
)
COMMENT 'Unidades vendidas × chamados por produto. Grão: mês × produto (unidade no mês da venda, chamado no mês da abertura). Guarda só as partes; divida na consulta: defeitos por mil = 1000 * SUM(defeitos) / SUM(unidades_vendidas); nota = SUM(soma_notas) / SUM(qtd_notas); dias = SUM(soma_dias_para_encerrar) / SUM(qtd_encerrados). Defeito é todo chamado que não é de instalação.'
AS WITH vendidas AS (
  SELECT mes, cod_produto, sum(quantidade) AS unidades_vendidas
  FROM vendas_tratadas
  WHERE entra_na_receita
  GROUP BY ALL
),
atendidos AS (
  SELECT
    CAST(date_trunc('MONTH', dt_abertura) AS DATE) AS mes,
    cod_produto,
    count(*) AS chamados,
    count_if(defeito) AS defeitos,
    count_if(NOT defeito) AS instalacoes,
    count_if(em_aberto) AS em_aberto,
    sum(custo_reparo) AS custo_reparo,
    sum(nota_valida) AS soma_notas,
    count(nota_valida) AS qtd_notas,
    sum(CAST(timestampdiff(SECOND, dt_abertura, dt_encerramento) / 86400 AS DECIMAL(10,2))) AS soma_dias_para_encerrar,
    count(dt_encerramento) AS qtd_encerrados
  FROM chamados_atuais
  GROUP BY ALL
),
juntos AS (
  SELECT
    coalesce(v.mes, a.mes) AS mes,
    coalesce(v.cod_produto, a.cod_produto) AS cod_produto,
    coalesce(v.unidades_vendidas, 0) AS unidades_vendidas,
    coalesce(a.chamados, 0) AS chamados,
    coalesce(a.defeitos, 0) AS defeitos,
    coalesce(a.instalacoes, 0) AS instalacoes,
    coalesce(a.em_aberto, 0) AS em_aberto,
    coalesce(a.custo_reparo, 0) AS custo_reparo,
    coalesce(a.soma_notas, 0) AS soma_notas,
    coalesce(a.qtd_notas, 0) AS qtd_notas,
    coalesce(a.soma_dias_para_encerrar, 0) AS soma_dias_para_encerrar,
    coalesce(a.qtd_encerrados, 0) AS qtd_encerrados
  FROM vendidas v
  FULL JOIN atendidos a ON a.mes = v.mes AND a.cod_produto = v.cod_produto
)
SELECT
  j.mes,
  j.cod_produto,
  coalesce(p.nome_produto, 'sem cadastro') AS nome_produto,
  coalesce(p.linha_produto, 'sem cadastro') AS linha_produto,
  coalesce(p.categoria, 'sem cadastro') AS categoria,
  j.* EXCEPT (mes, cod_produto)
FROM juntos j
LEFT JOIN produtos_atuais p ON p.cod_produto = j.cod_produto;
