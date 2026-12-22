# Prompt 3 · O job completo — roda sozinho e diz a causa dos defeitos

**Entrega:** o job `fde_farol` inteiro, da bronze aos testes, agendado para toda segunda às 6h, com
uma tarefa nova: `causa_com_ia`. Ela agrupa por IA o motivo dos chamados em 5 causas e grava
`gold.motivo_causa` e a view `gold.defeitos_por_causa`. **Deploy nº 4.**

> **A gold já diz qual produto dá problema. Falta dizer qual tipo de problema custa mais.**

---

## O que mostrar antes

O DAG do `fde_farol` como está agora: `medalhao`, e depois dele `conferencia_bronze` e
`testes_de_qualidade`, em paralelo. Pergunte: *"sabemos que a Lavadora 17kg é a que mais custa em
reparo. Mas o que quebra nela, e nos outros produtos? Onde isso está escrito?"*

Está no `motivo` do chamado:

```sql
-- a última versão de cada chamado, sem as instalações: 13 motivos, 11.772 defeitos
WITH atuais AS (
  SELECT * FROM fde_desafio.silver.chamados
  QUALIFY row_number() OVER (PARTITION BY id_chamado ORDER BY dt_atualizacao DESC, dt_encerramento DESC NULLS LAST) = 1)
SELECT motivo, COUNT(*) AS defeitos, SUM(custo_reparo) AS custo
FROM atuais WHERE lower(trim(tipo_chamado)) <> 'instalação'
GROUP BY motivo ORDER BY custo DESC;
-- Ruído excessivo · 2.003 · R$ 710.818,09 aparece em primeiro
-- mas "Painel não liga", "Não liga" e "Erro na placa eletrônica" são o mesmo assunto, em três linhas
```

E a IA, ao vivo:

```sql
SELECT ai_classify('Porta não veda',
         '["eletrica_eletronica","vazamento_vedacao","refrigeracao_aquecimento","mecanica_ruido","dano_fisico"]',
         map('version','2.0')):response[0]::STRING AS causa;
-- vazamento_vedacao
```

**Enquanto ele trabalha, você explica:**

- **`ai_classify` escolhe numa lista fechada.** Por isso dá para agrupar e somar. Cada causa vai com
  uma descrição curta, que ajuda a IA a decidir.
- **IA custa por texto, então classifique o texto, não a linha.** São 40.048 linhas de chamado e só
  14 motivos diferentes. A instalação sai por regra; a IA lê 13 textos.
- **A IA pode mudar de ideia.** Em 4 testes seguidos, "Queimador não acende" caiu 3 vezes em
  refrigeração/aquecimento e 1 em elétrica/eletrônica. Por isso a resposta é gravada uma vez e não é
  refeita: o número de segunda que vem não muda sozinho.
- **Quem manda é a pessoa.** Se a causa estiver errada, corrija a linha com `metodo = 'manual'`. O
  `MERGE` só insere motivo novo, então a correção fica.
- **Aqui uma lista fixa em SQL também resolveria:** são só 14 frases. O passo existe para o dia em que
  o texto for livre de verdade, com milhares de frases diferentes.
- **Falhou no meio? Repair run.** Refaz só a tarefa que falhou, sem recalcular o medalhão.

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco, a tabela e
a coluna de texto do passo 1 e a lista de causas)
  profile do CLI ......... barony_free_edition
  catálogo ............... fde_desafio
  schema de origem ....... silver
  schema de destino ...... gold
  job .................... fde_farol
  texto a classificar .... silver.chamados, coluna motivo
  agendamento ............ toda segunda às 6h, America/Sao_Paulo, ATIVO

Use as skills databricks-core, databricks-dabs, databricks-jobs e
databricks-ai-functions. Na databricks-jobs, leia tasks/sql-file.md.
Sempre --profile barony_free_edition.

Contexto: bronze, silver, gold e os testes estão no ar. O job fde_farol tem três
tarefas: medalhao e, depois dela, conferencia_bronze e testes_de_qualidade em
paralelo. NÃO mexa na raw, em src/bronze/, src/silver/, src/gold/, src/testes/
nem src/conferencia/, não crie nem apague catálogo ou schema, e não faça full
refresh.

1. src/ia/motivos_classificados.sql (sql_task no warehouse ${var.warehouse_id},
   com o parâmetro catalog; use IDENTIFIER(:catalog || '.gold.<tabela>')).
   Nesta ordem:
   a. CREATE TABLE IF NOT EXISTS gold.motivo_causa, com COMMENT na tabela e em
      cada coluna: motivo, causa, metodo ('regra', 'ia' ou 'manual') e
      _classificado_em. Uma linha por motivo.
      NÃO é CREATE OR REPLACE: a tabela acumula, e a IA não é refeita a cada
      execução.
   b. MERGE INTO gold.motivo_causa, por motivo, só com WHEN NOT MATCHED THEN
      INSERT. A origem são os trim(motivo) DISTINTOS e preenchidos da
      silver.chamados que ainda não estão na tabela: tire os que já estão com
      LEFT ANTI JOIN ANTES de chamar a IA. Para cada motivo novo:
      - se todos os chamados dele têm lower(trim(tipo_chamado)) = 'instalação':
        causa = 'instalacao', metodo = 'regra';
      - senão, metodo = 'ia' e causa = ai_classify(motivo, <causas>,
        map('version','2.0')):response[0]::STRING, com estas causas e descrições:
          {"eletrica_eletronica":"não liga, painel ou placa eletrônica",
           "vazamento_vedacao":"vaza água ou a porta não veda",
           "refrigeracao_aquecimento":"não gela, não aquece, não acende ou esquenta demais",
           "mecanica_ruido":"motor, tambor ou ruído",
           "dano_fisico":"peça ou porta quebrada ou com defeito"}
      Se a IA devolver causa nula, NÃO insira o motivo: ele fica para a próxima
      execução, e o passo d avisa.
   c. CREATE OR REPLACE VIEW gold.defeitos_por_causa, com COMMENT.
      Grão: mês da abertura × produto × causa. Colunas: mes, cod_produto, causa,
      defeitos, custo_reparo.
      Chamado: só a última versão de cada id_chamado (row_number por
      dt_atualizacao DESC, dt_encerramento DESC NULLS LAST).
      Defeito: lower(trim(tipo_chamado)) <> 'instalação'. São as mesmas regras de
      chamados_atuais em src/gold/00-tratamento.sql, que é visão do pipeline e
      não pode ser lida daqui. LEFT JOIN com motivo_causa; sem causa =
      'sem_classificacao', para nenhum defeito sumir.
   d. Conferência que quebra a tarefa (CASE WHEN <certo> THEN 'ok' ELSE
      raise_error('<qual, esperado e obtido>') END), um SELECT para cada:
       1 nenhum motivo da silver está sem causa
       2 motivo_causa não repete motivo
       3 defeitos da defeitos_por_causa = defeitos da qualidade_produto_mensal
       4 custo_reparo só dos defeitos: igual ao recalculado direto da silver
   e. No fim, um SELECT de leitura: motivo, causa e metodo.

2. O job, em resources/fde_farol.job.yml
   - tarefa nova causa_com_ia, depois de medalhao, em paralelo com as outras duas
   - agendamento "0 0 6 ? * MON", America/Sao_Paulo, com pause_status: UNPAUSED
     escrito no job. O preset do target dev (trigger_pause_status: PAUSED) fica
     como está: o valor escrito no job vale mais que ele.
   - max_concurrent_runs: 1 já existe; mantenha
   - um comentário no topo com as 4 tarefas e o que cada uma faz
   As outras tarefas continuam como estão.

Se algo falhar, leia o PRIMEIRO erro e corrija a regra (nunca a conferência).
Nunca dispare um run com outro ainda ativo: o Free Edition tem limite de compute
serverless (RESOURCE_EXHAUSTED).

Rode e me mostre a saída:
  databricks bundle validate --profile barony_free_edition
  databricks bundle deploy --profile barony_free_edition
  databricks bundle run fde_farol --profile barony_free_edition
Depois que ele terminar, rode só a IA de novo e confirme que o MERGE inseriu zero:
  databricks bundle run fde_farol --only causa_com_ia --profile barony_free_edition
No fim: uma tabela com cada tarefa, quanto tempo levou e o resultado; a tabela
motivo × causa, para eu revisar; e o agendamento lido do workspace (databricks
jobs get), com a frequência e se está ativo.
```

---

## O que conferir

No workspace, o `fde_farol` com **quatro caixas**: `medalhao` e, depois dela, as outras três em
paralelo. O agendamento mostra segunda às 6h, ativo.

```sql
-- 1 · leia as 14 linhas: a causa faz sentido para cada motivo?
SELECT causa, motivo, metodo FROM fde_desafio.gold.motivo_causa ORDER BY causa, motivo;

-- 2 · a pergunta do dono: qual tipo de defeito custa mais?
SELECT causa, SUM(defeitos) AS defeitos, SUM(custo_reparo) AS custo
FROM fde_desafio.gold.defeitos_por_causa GROUP BY causa ORDER BY custo DESC;

-- 3 · o total tem que bater com a tabela de qualidade: 11.772
SELECT (SELECT SUM(defeitos) FROM fde_desafio.gold.defeitos_por_causa)       AS por_causa,
       (SELECT SUM(defeitos) FROM fde_desafio.gold.qualidade_produto_mensal) AS por_produto;
```

Resultado esperado da consulta 2, com os dados de 22/12/2026:

| Causa | Defeitos | Custo de reparo |
|---|---|---|
| eletrica_eletronica | 3.501 | R$ 1.222.463,93 |
| mecanica_ruido | 2.912 | R$ 1.072.222,54 |
| vazamento_vedacao | 2.291 | R$ 997.583,59 |
| refrigeracao_aquecimento | 2.153 | R$ 606.690,55 |
| dano_fisico | 915 | R$ 149.599,08 |
| **Total** | **11.772** | **R$ 4.048.559,69** |

O total é sempre este. A divisão pode variar: se "Queimador não acende" cair em elétrica/eletrônica,
507 defeitos e R$ 116.802,92 mudam de grupo. A ordem das causas continua a mesma.

Para corrigir uma causa, e a correção ficar:

```sql
UPDATE fde_desafio.gold.motivo_causa
SET causa = 'refrigeracao_aquecimento', metodo = 'manual'
WHERE motivo = 'Queimador não acende';
```

> *"Na lista de motivos, o campeão era ruído. Juntando os motivos que falam da mesma coisa, o que mais
> custa é a parte elétrica: R$ 1,2 milhão. E toda segunda às 6h essa conta se atualiza sozinha."*

---

## Antes de deixar o agendamento ativo

- **O "hoje" é fixo em 31/10/2026** (variável `hoje` no `databricks.yml`). Sem arquivo novo na raw, cada
  segunda repete os mesmos números.
- **Se entrar venda de novembro, `testes_de_qualidade` falha** (teste 9: receita depois de hoje). É o
  aviso para atualizar a variável `hoje` e fazer o deploy.
- **Para pausar:** troque para `pause_status: PAUSED` no job e faça o deploy. Se pausar só pela tela, o
  próximo deploy ativa de novo.

---

## Como usar em outro projeto

1. Troque o bloco **PARÂMETROS DO PROJETO** e os nomes que aparecem no restante do prompt.
2. Conte os textos antes: `SELECT COUNT(*), COUNT(DISTINCT <coluna>) FROM <tabela>`. Poucos distintos,
   como aqui: classifique o texto distinto. Quase um por linha: comece pelos últimos 90 dias, porque a
   IA cobra por texto.
3. Troque a lista de causas e as descrições. Teste com um `SELECT`, mais de uma vez, antes de gravar.
4. Se o texto trouxer prazo, valor ou responsável, `ai_extract` tira esses campos. Aqui as frases são
   curtas demais para isso.

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| A tarefa da IA leva vários minutos | A IA rodou por chamado, não por motivo | `SELECT DISTINCT` e `LEFT ANTI JOIN` antes do `ai_classify` |
| Rodou de novo e classificou tudo outra vez | `CREATE OR REPLACE` na tabela, ou faltou o `LEFT ANTI JOIN` | `CREATE TABLE IF NOT EXISTS`, e só o motivo novo vai para a IA |
| `causa` nula | Leu o resultado sem `:response[0]`, ou a IA devolveu erro | `ai_classify(...):response[0]::STRING`; se persistir, veja o `:error_message` |
| Conferência 1 falha | A IA não respondeu para algum motivo | **Repair run**: só os que faltam são classificados |
| Conferência 3 falha com o dobro de defeitos | Contou todas as versões do chamado | `row_number` por `id_chamado`, só a última |
| Uma causa não faz sentido | A IA errou ou o motivo é ambíguo | `UPDATE` com `metodo = 'manual'` |
| O agendamento subiu pausado | `pause_status` não foi escrito no job, e o preset do dev pausou | `pause_status: UNPAUSED` no `schedule` do job |
| `testes_de_qualidade` falhou e a IA rodou mesmo assim | As duas dependem só do medalhão | É o desenho: uma não lê a outra |
| `RESOURCE_EXHAUSTED` | Dois runs ao mesmo tempo | Espere o run ativo terminar e rode uma vez só |

**Tempo de referência:** sem a tarefa da IA, o job completo levou 6 min 9 s (22/12/2026). A
classificação dos 13 motivos, medida em consulta, levou menos de 40 s e roda em paralelo com as outras.
