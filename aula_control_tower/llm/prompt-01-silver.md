# Prompt 1 · Silver — cada coluna com o seu tipo

**Entrega:** a silver no pipeline declarativo `fde_medalhao` (o mesmo do prompt 0): as 7
tabelas da bronze **tipadas** conforme o padrão dos dados de cada coluna, com a conversão
garantida por `EXPECT`. Mesmas linhas da bronze, nenhum valor perdido. **Deploy nº 2.**

> **Tipar não é limpar. A silver deste piloto só muda o tipo: não corrige, não marca, não descarta.**

---

## Antes de colar: o Claude Code em 5 minutos

O Claude Code é uma conversa dentro do terminal: você escreve em português, ele lê os arquivos da
pasta, escreve código e roda comandos, sempre pedindo licença antes (a não ser no modo auto). Tudo
que começa com `/` é um comando dele; o resto é conversa.

| Digite | O que acontece | Exemplo |
|---|---|---|
| `/model` | abre a lista de modelos. Opus pensa melhor, Sonnet é mais rápido | `/model` → escolha com as setas → Enter |
| `Shift+Tab` | troca o **modo**. O rodapé mostra qual está ligado (veja abaixo) | aperte até aparecer `plan mode on` |
| `@` + nome do arquivo | anexa o arquivo à mensagem: ele lê antes de responder | `explique o @resources/fde_medalhao.pipeline.yml em 3 linhas` |
| `!` + comando | roda o comando **no seu terminal**, e a saída entra na conversa | `! databricks bundle validate --profile barony_free_edition` |
| `Esc` | para o que ele está fazendo agora | começou errado → `Esc` → corrija em português |
| `Esc` `Esc` (ou `/rewind`) | volta a conversa **e os arquivos** para uma mensagem anterior | desfazer um prompt inteiro |
| `/context` | quanto da "memória" da conversa já foi usada | passou de ~80%: `/clear` entre um prompt e outro |
| `/clear` | começa uma conversa nova | entre o prompt 0 e o 1, se a conversa ficou longa |
| `/help` · `/exit` | a lista de comandos · sair | |

**Os modos (o `Shift+Tab`):**

| Rodapé | Modo | Quando usar |
|---|---|---|
| (nada) | **normal**: pede licença a cada arquivo e a cada comando | para entender o que ele faz, passo a passo |
| `accept edits on` | edita arquivos sem perguntar; comando ainda pede licença | quando você já confia no plano |
| `plan mode on` | **só planeja**: lê, pensa e devolve um plano, sem mexer em nada | antes de um prompt grande (este) |
| `auto mode` | faz tudo sozinho; um verificador barra o que for perigoso | depois de aprovar o plano |

**O ritmo:**

1. **Este prompt em plan.** `Shift+Tab` até `plan mode on`, cole o prompt. Ele **mede os formatos
   primeiro** (passo 0) e devolve a tabela coluna · formatos · tipo, mais o plano. Leia com a turma:
   os 5 formatos de data de `vendas` apareceram? A vírgula decimal? Algum código (`cod_`, `id_`)
   virou número? Se faltar algo, escreva a correção antes de aprovar.
2. **Aprove e vá para auto.** Ele executa sozinho até o deploy e o run.
3. **Quando o auto recusar** um comando (apagar dado, mexer em permissão): não é erro. Leia qual
   comando foi barrado e, se fizer sentido, rode você, com `!` na frente.

---

## O que mostrar antes

Na bronze tudo é texto. Mostre por que converter "do jeito fácil" perde dado sem avisar:

```sql
-- 1 · a mesma coluna, cinco formatos de data (e 197 linhas sem data)
SELECT regexp_replace(dt_venda, '[0-9]', '9') AS formato, COUNT(*) AS linhas, MIN(dt_venda) AS exemplo
FROM fde_desafio.bronze.vendas GROUP BY 1 ORDER BY 2 DESC;

-- 2 · o try_cast direto "funciona"... e transforma 31.741 datas em nulo, sem erro nenhum
SELECT COUNT(*) AS datas_perdidas
FROM fde_desafio.bronze.vendas
WHERE dt_venda IS NOT NULL AND try_cast(dt_venda AS DATE) IS NULL;

-- 3 · com a vírgula decimal é igual: 5.453 preços somem do total
SELECT ROUND(SUM(try_cast(quantidade AS INT) * try_cast(preco_unitario AS DECIMAL(18,2))) / 1e6, 2) AS errado,
       ROUND(SUM(try_cast(quantidade AS INT) * try_cast(replace(preco_unitario, ',', '.') AS DECIMAL(18,2))) / 1e6, 2) AS certo
FROM fde_desafio.bronze.vendas;
-- 2.399,05 × 2.557,33: R$ 158 milhões a menos (valor bruto, ainda com as duplicatas da bronze)
```

**Enquanto ele trabalha, você explica:**

- **O tipo sai do dado, não do nome.** Antes de escrever código, ele mede os formatos que existem
  em cada coluna. A regra é a mesma em qualquer projeto; só a tabela de colunas muda.
- **Declarativo é dizer O QUE, não COMO.** Cada arquivo diz "a silver.vendas é isto". O Lakeflow
  lê os `FROM`, descobre que a silver depende da bronze e desenha o grafo.
- **`EXPECT ... ON VIOLATION FAIL UPDATE` é contrato.** Se amanhã chegar um sexto formato de data,
  o pipeline para e diz qual coluna, em vez de gravar nulo. Vazio na origem continua nulo: isso não
  é falha de conversão.
- **Código não é número.** `cod_cliente`, `id_pedido` e afins ficam texto: ninguém soma um código,
  e virar número comeria zeros à esquerda.
- **O que a silver NÃO faz aqui.** As vendas duplicadas, as várias versões do mesmo chamado, o
  status escrito de vários jeitos e as quantidades negativas continuam lá, de propósito. Tratar
  isso é regra de negócio, da próxima etapa. **Somar direto da silver infla a receita.**

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco e a lista
de tabelas e colunas do passo 1)
  profile do CLI ......... barony_free_edition
  catálogo ............... fde_desafio
  schema de origem ....... bronze
  schema de destino ...... silver
  pipeline ............... fde_medalhao
  job .................... fde_farol

Use as skills databricks-core, databricks-dabs, databricks-pipelines e
databricks-jobs. Na databricks-pipelines, leia antes de escrever: sql-basics,
materialized-view-sql, temporary-view-sql e expectations-sql.
Sempre --profile barony_free_edition.

Contexto: o prompt 0 já está no ar. O bundle aula_control_tower tem o pipeline
fde_medalhao (Python, src/bronze/), o job fde_farol e a conferência da bronze.
O catálogo fde_desafio e os schemas bronze, silver e gold JÁ EXISTEM: não crie
nem apague catálogo, schema ou volume. NÃO mexa na raw, em src/bronze/ nem em
src/conferencia/, e não faça full refresh da bronze.

Objetivo: a silver SÓ TIPA. Cada tabela da bronze vira uma tabela na silver com
o MESMO nome, as MESMAS linhas e as MESMAS colunas de negócio, cada uma no tipo
que o dado pede. NÃO remova duplicata, não filtre linha, não padronize texto
(nem trim, nem maiúscula), não preencha vazio, não crie coluna de flag.

0. Antes de escrever código, meça os formatos (só leitura, no warehouse):
   - para cada coluna de cada tabela da bronze, agrupe por
     regexp_replace(coluna, '[0-9]', '9') (números: '[0-9]+' por '9') e conte;
   - me devolva UMA tabela: tabela · coluna · formatos encontrados · vazios ·
     tipo proposto. Se algo divergir do passo 1, me avise antes de continuar.
   Regras para propor o tipo:
     código ou identificador (cod_, id_, sigla_)  → STRING, mesmo se só dígitos
     data sem hora (ou com hora sempre 00:00:00)  → DATE
     data com hora                                → TIMESTAMP
     ano e mês                                    → DATE, no dia 1º do mês
     número sempre inteiro (inclui '5.0')         → INT
     valor em dinheiro                            → DECIMAL(18,2), nunca DOUBLE
     texto                                        → STRING, idêntico à bronze
     vazio ('' ou só espaços) em coluna convertida → NULL

1. A silver, em SQL, um arquivo por tabela em src/silver/ (vendas.sql,
   chamados.sql, ...). Colunas convertidas; TODAS as outras ficam STRING:
   - vendas: dt_venda DATE (yyyy-MM-dd, dd/MM/yyyy, yyyyMMdd, dd-MM-yyyy e
     yyyy-MM-dd'T'HH:mm:ss); nr_item e quantidade INT; preco_unitario e
     valor_desconto DECIMAL(18,2), com vírgula ou ponto decimal.
   - chamados: dt_abertura, dt_atualizacao e dt_encerramento TIMESTAMP
     (yyyy-MM-dd'T'HH:mm:ss e dd/MM/yyyy HH:mm); nr_item INT; nota_satisfacao
     INT (vem '5.0'); custo_reparo DECIMAL(18,2).
   - clientes: dt_cadastro e dt_atualizacao DATE (yyyy-MM-dd).
   - produtos: dt_atualizacao DATE (yyyy-MM-dd); preco_lista DECIMAL(18,2);
     garantia_meses INT.
   - metas: ano_mes DATE no dia 1º (yyyy-MM e MM/yyyy); meta_receita_liquida
     DECIMAL(18,2).
   - canais e regioes: todas as colunas STRING.
   Leve junto _arquivo_origem e _ingerido_em (a linhagem). As outras colunas
   técnicas (_rescued_data, _arquivo_modificado_em) ficam só na bronze.

   Como converter:
   - data: coalesce de um try_to_date(coluna, 'formato') por formato; com hora,
     try_to_timestamp (para DATE, to_date(try_to_timestamp(...)));
   - ano e mês: complete o dia antes de converter:
     try_to_date(concat(ano_mes, '-01'), 'yyyy-MM-dd') e
     try_to_date(concat('01/', ano_mes), 'dd/MM/yyyy');
   - decimal: try_cast(replace(coluna, ',', '.') AS DECIMAL(18,2)), porque não
     há separador de milhar nestes dados (confirme no passo 0);
   - inteiro: try_cast(coluna AS INT); se vier '5.0', passe antes por DECIMAL.
   Nunca use try_ sem o EXPECT abaixo: sozinho, ele perde dado em silêncio.

   O contrato, em duas peças por arquivo (o EXPECT só enxerga as colunas do
   próprio dataset, por isso o texto original precisa estar na visão):
   - CREATE TEMPORARY VIEW <tabela>_tipagem: as colunas já convertidas e, para
     cada uma, o texto original em <coluna>_bronze. Aqui ficam os EXPECT, um
     por coluna convertida, todos ON VIOLATION FAIL UPDATE:
       CONSTRAINT dt_venda_convertida EXPECT
         (nullif(trim(dt_venda_bronze), '') IS NULL OR dt_venda IS NOT NULL)
         ON VIOLATION FAIL UPDATE
   - CREATE OR REFRESH MATERIALIZED VIEW silver.<tabela>: seleciona da visão só
     as colunas finais, sem as _bronze, na ordem da bronze. COMMENT na tabela.
   canais e regioes não convertem nada: só a materialized view.

   ATENÇÃO aos nomes: o schema padrão do pipeline é bronze e as tabelas têm o
   mesmo nome nas duas camadas. Escreva SEMPRE bronze.<tabela> e
   silver.<tabela>; só a visão temporária vai sem schema. Não escreva o
   catálogo no SQL: ele vem do pipeline (${var.catalog}). Nunca CREATE OR
   REPLACE.

2. O pipeline: em resources/fde_medalhao.pipeline.yml, acrescente em libraries
   um segundo glob, ../src/silver/** (o prompt 2 vai acrescentar
   ../src/gold/**). Não mude name, catalog, schema nem configuration.

3. O job: em resources/fde_farol.job.yml, a tarefa bronze agora atualiza a
   bronze E a silver: renomeie a task_key para medalhao e ajuste o depends_on
   de conferencia_bronze. O agendamento continua PAUSED.

São 7 tabelas na silver, nem uma a mais: vendas, chamados, clientes, produtos,
metas, canais e regioes. As controle_* da bronze não vão para a silver.

Trabalhe direto depois do passo 0, sem testar cada SELECT antes do deploy: o
EXPECT e o pipeline são o teste. Se o pipeline falhar, leia o PRIMEIRO erro do
evento, corrija e rode de novo. Se a falha for de um EXPECT, corrija a conversão
(faltou um formato), nunca o EXPECT. Nunca dispare um run com outro ainda ativo:
o Free Edition tem limite de compute serverless (RESOURCE_EXHAUSTED).

Rode e me mostre a saída:
  databricks bundle validate --profile barony_free_edition
  databricks bundle deploy --profile barony_free_edition
  databricks bundle run fde_farol --profile barony_free_edition
(a bronze é incremental: sem arquivo novo na raw, ela não relê nada)
No fim, duas tabelas: cada tarefa, quanto tempo levou e o resultado; e, por
tabela, linhas na bronze × linhas na silver (têm que ser iguais).
```

---

## O que conferir

```sql
-- mesmas linhas nas duas camadas: a silver não tirou nem criou nada
SELECT 'vendas' AS tabela, (SELECT COUNT(*) FROM fde_desafio.bronze.vendas) AS bronze, (SELECT COUNT(*) FROM fde_desafio.silver.vendas) AS silver
UNION ALL SELECT 'chamados', (SELECT COUNT(*) FROM fde_desafio.bronze.chamados), (SELECT COUNT(*) FROM fde_desafio.silver.chamados)
UNION ALL SELECT 'clientes', (SELECT COUNT(*) FROM fde_desafio.bronze.clientes), (SELECT COUNT(*) FROM fde_desafio.silver.clientes)
UNION ALL SELECT 'produtos', (SELECT COUNT(*) FROM fde_desafio.bronze.produtos), (SELECT COUNT(*) FROM fde_desafio.silver.produtos)
UNION ALL SELECT 'metas', (SELECT COUNT(*) FROM fde_desafio.bronze.metas), (SELECT COUNT(*) FROM fde_desafio.silver.metas)
UNION ALL SELECT 'canais', (SELECT COUNT(*) FROM fde_desafio.bronze.canais), (SELECT COUNT(*) FROM fde_desafio.silver.canais)
UNION ALL SELECT 'regioes', (SELECT COUNT(*) FROM fde_desafio.bronze.regioes), (SELECT COUNT(*) FROM fde_desafio.silver.regioes);
-- vendas 91.265 · chamados 40.048 · clientes 364 · produtos 82 · metas 385 · canais 5 · regioes 27

-- só ficou nulo o que já vinha vazio na bronze
SELECT COUNT_IF(dt_venda IS NULL) AS sem_data, COUNT_IF(quantidade IS NULL) AS sem_quantidade,
       COUNT_IF(preco_unitario IS NULL) AS sem_preco, COUNT_IF(valor_desconto IS NULL) AS sem_desconto
FROM fde_desafio.silver.vendas;                                        -- 197 · 175 · 0 · 0
SELECT COUNT_IF(dt_encerramento IS NULL) FROM fde_desafio.silver.chamados;   -- 20.204

-- os tipos de cada coluna
SELECT table_name, column_name, data_type
FROM fde_desafio.information_schema.columns
WHERE table_schema = 'silver' AND NOT startswith(table_name, '__')   -- as '__' são internas do Databricks
ORDER BY table_name, ordinal_position;

-- o total bruto agora sai certo sem replace nem cast (as duplicatas continuam: NÃO é a receita)
SELECT ROUND(SUM(quantidade * preco_unitario) / 1e6, 2) FROM fde_desafio.silver.vendas;   -- 2.557,33
```

As contagens são as da raw de 22/12/2026. Se chegar arquivo novo, os números mudam, mas bronze e
silver têm que continuar iguais.

Abra o pipeline no workspace: o grafo mostra cada tabela da bronze desaguando na sua silver, e as
visões `_tipagem` mostram quantas linhas cada `EXPECT` avaliou.

> *"Cinco formatos de data e dois de número viraram um tipo só em cada coluna. Nenhuma linha saiu,
> nenhum valor se perdeu, e se amanhã chegar um formato novo o pipeline avisa. É esse o teste."*

---

## Para usar em outro projeto

1. Troque o bloco **PARÂMETROS DO PROJETO** e os nomes que aparecem no restante do prompt.
2. Rode só o passo 0 e use a tabela que ele devolver para reescrever a lista de colunas do passo 1.
3. Mantenha as regras de tipo, as duas peças por arquivo e o `EXPECT`: elas não dependem do projeto.

Pasta nova na raw vira tabela na bronze sozinha, mas **não** na silver: ela precisa de um arquivo em
`src/silver/`, porque o tipo de cada coluna é uma decisão que alguém confere.

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| `RESOURCE_EXHAUSTED: You've hit the limit for serverless compute` | Dois runs ao mesmo tempo (o pipeline tenta de novo sozinho depois de uma falha) | Espere o run ativo terminar (`databricks pipelines list-updates`) e rode uma vez só |
| Pipeline falha em `<coluna>_convertida` | Chegou um formato que a conversão não conhece | É o `EXPECT` funcionando: rode o passo 0 naquela coluna e acrescente o formato ao `coalesce` |
| `UNRESOLVED_COLUMN` num `EXPECT` | O `EXPECT` cita uma coluna `_bronze` que não está naquele dataset | O `EXPECT` fica na visão `<tabela>_tipagem`, que tem o texto original |
| Tabela definida duas vezes, ou referência circular em `vendas` | Nome sem schema: o padrão do pipeline é `bronze` | Escreva `bronze.vendas` e `silver.vendas`, sempre |
| Silver com menos linhas que a bronze | Entrou um filtro, `DISTINCT` ou `DROP ROW` | A silver só tipa: tire o filtro |
| `CANNOT_PARSE_TIMESTAMP` ou `CAST_INVALID_INPUT` | Usou `to_date` ou `CAST` em vez de `try_to_date` ou `try_cast` | Use a versão `try_`, com o `EXPECT` cuidando da falha |
| `CREATE OR REPLACE ... not supported` | Sintaxe de SQL comum dentro do pipeline | `CREATE OR REFRESH MATERIALIZED VIEW` / `CREATE TEMPORARY VIEW` |
| `Update is WAITING_FOR_RESOURCES` por 1 min | Serverless acordando | Normal na primeira execução |
