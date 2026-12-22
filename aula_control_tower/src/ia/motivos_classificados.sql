-- Pergunta do dono: qual causa de defeito custa mais?
-- A IA lê cada motivo distinto uma vez só e a resposta fica gravada. Parâmetro da tarefa: catalog.

-- Acumula: nunca CREATE OR REPLACE. Correção à mão: UPDATE da causa com metodo = 'manual'.
CREATE TABLE IF NOT EXISTS IDENTIFIER(:catalog || '.gold.motivo_causa') (
  motivo STRING NOT NULL COMMENT 'Texto do motivo, como está em silver.chamados (sem espaços nas pontas)',
  causa STRING NOT NULL COMMENT 'eletrica_eletronica, vazamento_vedacao, refrigeracao_aquecimento, mecanica_ruido, dano_fisico ou instalacao',
  metodo STRING NOT NULL COMMENT 'Quem decidiu a causa: regra (instalação), ia (ai_classify) ou manual (corrigida por uma pessoa)',
  _classificado_em TIMESTAMP COMMENT 'Quando a causa foi gravada'
)
COMMENT 'De-para de motivo do chamado para causa. Grão: uma linha por motivo. A tabela acumula: só motivo novo é classificado, e correção manual não é desfeita.';

-- Só motivo novo chega à IA. Se ela não responder, o motivo fica fora e a conferência 1 avisa.
MERGE INTO IDENTIFIER(:catalog || '.gold.motivo_causa') AS t
USING (
  WITH motivos AS (
    SELECT
      trim(motivo) AS motivo,
      bool_and(lower(trim(tipo_chamado)) = 'instalação') AS so_instalacao
    FROM IDENTIFIER(:catalog || '.silver.chamados')
    WHERE nullif(trim(motivo), '') IS NOT NULL
    GROUP BY trim(motivo)
  ),
  novos AS (
    SELECT m.motivo, m.so_instalacao
    FROM motivos m
    LEFT ANTI JOIN IDENTIFIER(:catalog || '.gold.motivo_causa') g ON g.motivo = m.motivo
  ),
  classificados AS (
    SELECT motivo, 'instalacao' AS causa, 'regra' AS metodo
    FROM novos
    WHERE so_instalacao
    UNION ALL
    SELECT
      motivo,
      ai_classify(
        motivo,
        '{"eletrica_eletronica":"não liga, painel ou placa eletrônica","vazamento_vedacao":"vaza água ou a porta não veda","refrigeracao_aquecimento":"não gela, não aquece, não acende ou esquenta demais","mecanica_ruido":"motor, tambor ou ruído","dano_fisico":"peça ou porta quebrada ou com defeito"}',
        map('version', '2.0')
      ):response[0]::STRING AS causa,
      'ia' AS metodo
    FROM novos
    WHERE so_instalacao IS NOT TRUE
  )
  SELECT motivo, causa, metodo FROM classificados WHERE causa IS NOT NULL
) AS n
ON t.motivo = n.motivo
WHEN NOT MATCHED THEN INSERT (motivo, causa, metodo, _classificado_em)
  VALUES (n.motivo, n.causa, n.metodo, current_timestamp());

-- Última versão do chamado e definição de defeito: as mesmas regras de chamados_atuais, em
-- src/gold/00-tratamento.sql. Se mudar lá, mude aqui (a conferência 3 acusa a diferença).
CREATE OR REPLACE VIEW IDENTIFIER(:catalog || '.gold.defeitos_por_causa') (
  mes COMMENT 'Dia 1º do mês de abertura do chamado',
  cod_produto COMMENT 'Código do produto',
  causa COMMENT 'Causa do defeito, de motivo_causa; sem_classificacao se o motivo ainda não tem causa',
  defeitos COMMENT 'Chamados que não são de instalação',
  custo_reparo COMMENT 'Soma do custo de reparo dos defeitos, em R$'
)
COMMENT 'Defeitos e custo de reparo por causa. Grão: mês da abertura × produto × causa. Conta só a última versão de cada chamado.'
AS WITH atuais AS (
  SELECT id_chamado, cod_produto, trim(motivo) AS motivo, dt_abertura, custo_reparo, tipo_chamado
  FROM IDENTIFIER(:catalog || '.silver.chamados')
  QUALIFY row_number() OVER (
    PARTITION BY id_chamado ORDER BY dt_atualizacao DESC, dt_encerramento DESC NULLS LAST
  ) = 1
)
SELECT
  CAST(date_trunc('MONTH', a.dt_abertura) AS DATE) AS mes,
  a.cod_produto,
  coalesce(c.causa, 'sem_classificacao') AS causa,
  count(*) AS defeitos,
  coalesce(sum(a.custo_reparo), 0) AS custo_reparo
FROM atuais a
LEFT JOIN IDENTIFIER(:catalog || '.gold.motivo_causa') c ON c.motivo = a.motivo
WHERE lower(trim(a.tipo_chamado)) <> 'instalação'
GROUP BY ALL;

-- Conferência: cada SELECT quebra a tarefa se o obtido não for o esperado.

-- 1 · nenhum motivo sem causa
WITH conta AS (
  SELECT 0 AS esperado, count(DISTINCT s.motivo) AS obtido
  FROM IDENTIFIER(:catalog || '.silver.chamados') s
  LEFT ANTI JOIN IDENTIFIER(:catalog || '.gold.motivo_causa') c ON c.motivo = trim(s.motivo)
  WHERE nullif(trim(s.motivo), '') IS NOT NULL
)
SELECT 1 AS conferencia, 'nenhum motivo sem causa' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 1 (nenhum motivo sem causa): esperado ', esperado, ', obtido ', obtido))
  END AS resultado
FROM conta;

-- 2 · motivo_causa não repete motivo
WITH conta AS (
  SELECT count(DISTINCT motivo) AS esperado, count(*) AS obtido
  FROM IDENTIFIER(:catalog || '.gold.motivo_causa')
)
SELECT 2 AS conferencia, 'motivo_causa não repete motivo' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 2 (motivo_causa não repete motivo): esperado ', esperado, ', obtido ', obtido))
  END AS resultado
FROM conta;

-- 3 · defeitos por causa = defeitos por produto
WITH conta AS (
  SELECT
    (SELECT sum(defeitos) FROM IDENTIFIER(:catalog || '.gold.qualidade_produto_mensal')) AS esperado,
    (SELECT sum(defeitos) FROM IDENTIFIER(:catalog || '.gold.defeitos_por_causa')) AS obtido
)
SELECT 3 AS conferencia, 'defeitos por causa = defeitos por produto' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 3 (defeitos por causa = defeitos por produto): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- 4 · custo dos defeitos bate com a silver
WITH ultima AS (
  SELECT id_chamado, max_by(struct(custo_reparo, tipo_chamado), struct(dt_atualizacao, dt_encerramento)) AS c
  FROM IDENTIFIER(:catalog || '.silver.chamados')
  GROUP BY id_chamado
),
conta AS (
  SELECT
    (SELECT CAST(sum(c.custo_reparo) AS DECIMAL(20,2)) FROM ultima WHERE lower(trim(c.tipo_chamado)) <> 'instalação') AS esperado,
    (SELECT CAST(sum(custo_reparo) AS DECIMAL(20,2)) FROM IDENTIFIER(:catalog || '.gold.defeitos_por_causa')) AS obtido
)
SELECT 4 AS conferencia, 'custo dos defeitos bate com a silver' AS regra, esperado, obtido,
  CASE WHEN esperado <=> obtido THEN 'ok'
       ELSE raise_error(concat('Conferência 4 (custo dos defeitos bate com a silver): esperado ', coalesce(CAST(esperado AS STRING), 'NULL'), ', obtido ', coalesce(CAST(obtido AS STRING), 'NULL')))
  END AS resultado
FROM conta;

-- Para uma pessoa revisar
SELECT motivo, causa, metodo, _classificado_em
FROM IDENTIFIER(:catalog || '.gold.motivo_causa')
ORDER BY causa, motivo;
