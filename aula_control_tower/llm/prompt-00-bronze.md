# Prompt 0 · Bronze — tudo que cair na raw vira tabela

**Entrega:** o bundle arrumado, o pipeline declarativo `fde_medalhao` com a bronze
**dinâmica** (cada pasta que existir em `/Volumes/fde_desafio/bronze/raw/` vira uma
streaming table, seja CSV, TXT, JSON ou Parquet), o inventário do que foi lido e o job
`fde_farol` com a **conferência da bronze**. **Deploy nº 1.**

> **A base de tudo que vem depois. Se a bronze não for fiel ao arquivo, a silver limpa o dado errado.**

---

## Antes de colar: o Claude Code em 5 minutos

O Claude Code é uma conversa dentro do terminal: você escreve em português, ele lê os arquivos da
pasta, escreve código e roda comandos, sempre pedindo licença antes (a não ser no modo auto). Tudo
que começa com `/` é um comando dele; o resto é conversa.

| Digite | O que acontece | Exemplo |
|---|---|---|
| `/model` | abre a lista de modelos. Opus pensa melhor, Sonnet é mais rápido | `/model` → escolha com as setas → Enter |
| `Shift+Tab` | troca o **modo**. O rodapé mostra qual está ligado (veja abaixo) | aperte até aparecer `plan mode on` |
| `@` + nome do arquivo | anexa o arquivo à mensagem: ele lê antes de responder | `explique o @databricks.yml em 3 linhas` |
| `!` + comando | roda o comando **no seu terminal**, e a saída entra na conversa | `! databricks bundle validate --profile DEFAULT` |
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

1. **Este prompt em plan.** `Shift+Tab` até `plan mode on`, cole o prompt. Ele **olha a raw primeiro**
   (passo 0) e devolve a tabela das pastas com o formato que detectou, mais o plano. Leia com a turma:
   o formato de cada pasta bate? O TXT foi lido como delimitado ou como texto corrido? Alguma
   extensão ficou de fora? Se faltar algo, escreva a correção antes de aprovar.
2. **Aprove e vá para auto.** Ele executa sozinho até o deploy e o run.
3. **Quando o auto recusar** um comando (apagar dado, mexer em permissão): não é erro. Leia qual
   comando foi barrado e, se fizer sentido, rode você, com `!` na frente.

---

## O que mostrar antes

A raw é uma pasta de arquivos. Dá para consultar direto, mas não serve como produto. Mostre por quê:

```sql
-- 1 · o que tem na raw hoje (e amanhã pode ter mais uma pasta)
LIST '/Volumes/fde_desafio/bronze/raw/';

-- 2 · ler direto "funciona"... mas o tipo é adivinhado a cada consulta
SELECT * FROM read_files('/Volumes/fde_desafio/bronze/raw/vendas/') LIMIT 10;

-- 3 · ...e cada consulta relê TODOS os arquivos, de novo, desde o primeiro
SELECT _metadata.file_path AS arquivo, COUNT(*) AS linhas
FROM read_files('/Volumes/fde_desafio/bronze/raw/vendas/')
GROUP BY 1 ORDER BY 1;
-- quando chegar o arquivo de amanhã, quem lembra quais já foram lidos?
```

**Enquanto ele trabalha, você explica:**

- **A bronze é fiel ao arquivo.** Tudo entra como texto (string), sem limpar, sem converter, sem
  filtrar, sem tirar duplicata. Limpar é trabalho da silver. Se a bronze "conserta" algo, ninguém
  consegue provar depois o que veio no arquivo.
- **Auto Loader é incremental.** A streaming table guarda quais arquivos já leu. Arquivo novo
  entra; arquivo antigo não é relido. Rode o job duas vezes: a contagem não dobra.
- **Dinâmico é descobrir, não listar à mão.** O pipeline olha a raw na hora de montar o grafo:
  cada pasta vira uma tabela, e o formato sai da extensão (e, no TXT, da primeira linha). A pasta
  nova que aparecer amanhã vira tabela no próximo run, sem ninguém escrever código.
- **Linhagem em toda linha.** `_arquivo_origem`, `_arquivo_modificado_em` e `_ingerido_em`
  respondem "de onde veio esta linha?". O `_rescued_data` guarda o que não coube no schema em
  vez de jogar fora.
- **Na bronze o `EXPECT` avisa, não barra.** A regra registra quantas linhas vieram com
  `_rescued_data`, mas não descarta nem para o pipeline. Quem barra (`FAIL UPDATE`) é a silver.
- **A conferência cria a régua.** Não temos a contagem "certa" de antemão. O primeiro run grava
  o que foi lido (arquivos e linhas por pasta); os próximos comparam a tabela com o volume e com
  esse histórico.

---

## O prompt

```
Use as skills databricks-core, databricks-dabs, databricks-pipelines,
databricks-jobs e databricks-data-discovery. Na databricks-pipelines, leia
antes de escrever: auto-loader-python, auto-loader-schema, streaming-table-python,
expectations-python, materialized-view-python e as auto-loader-options-* dos
formatos que você encontrar.
Sempre --profile DEFAULT.

Contexto: o bundle aula_control_tower está na raiz (criado com bundle init
default-python, ainda sem recursos). Os arquivos brutos estão no volume
/Volumes/fde_desafio/bronze/raw/, uma subpasta por assunto. O catálogo
fde_desafio e os schemas bronze, silver e gold JÁ EXISTEM: não crie nem apague
catálogo, schema ou volume, e NÃO mova, renomeie nem apague nada da raw.

0. Antes de escrever código, olhe a raw (só leitura):
   - liste as subpastas de /Volumes/fde_desafio/bronze/raw/ e, em cada uma,
     os arquivos (databricks fs ls dbfs:/Volumes/... ou LIST no warehouse);
   - leia o começo de um arquivo de cada extensão encontrada;
   - me devolva UMA tabela: pasta · nº de arquivos · extensões · formato
     detectado · opções (sep, header, multiLine, encoding) · tabela que será
     criada. NÃO decore esta tabela no código: ela é só para eu conferir a
     regra de detecção. O código descobre tudo sozinho a cada run.

Antes de tudo, arrume o bundle:
- databricks.yml: tire o mode: development do target dev (ele prefixa os
  nomes) e ponha presets: trigger_pause_status: PAUSED. Variáveis catalog
  (default fde_desafio), raw_path (default /Volumes/fde_desafio/bronze/raw) e
  warehouse_id (descubra com databricks warehouses list); saem as variáveis
  catalog/schema do template. O target prod pode ficar, ajustado às mesmas
  variáveis. Deixe fixtures/, tests/ e pyproject.toml onde estão.

A bronze: um pipeline Lakeflow Spark Declarative Pipelines em PYTHON (precisa
ser Python: as tabelas são criadas num laço sobre as pastas, o que SQL não faz).
resources/fde_medalhao.pipeline.yml com name fde_medalhao, catalog
${var.catalog}, schema bronze, serverless: true, photon: true,
configuration com raw_path: ${var.raw_path}, e libraries com um glob em
../src/bronze/** (o próximo prompt vai acrescentar ../src/silver/**).

src/bronze/ingestao_raw.py (from pyspark import pipelines as dp):
- Descoberta, na montagem do grafo: leia raw_path de spark.conf, liste as
  subpastas (os.scandir no caminho /Volumes funciona no serverless; se não,
  dbutils.fs.ls). Ignore arquivos e pastas que começam com '_' ou '.'.
- Formato por extensão (minúscula), olhando os arquivos da pasta:
    .csv                  → csv, header true, sep detectado na 1ª linha
    .txt / .tsv           → leia a 1ª linha: se tiver ; | \t ou , de forma
                            consistente, é csv com esse sep e header true;
                            senão é text (uma coluna value por linha)
    .json .jsonl .ndjson  → json; multiLine true se o primeiro caractere
                            não-branco do arquivo for '['
    .parquet              → parquet
    qualquer outra        → NÃO cria tabela: entra no inventário como
                            'nao_suportado'
  Encoding: se os primeiros bytes não decodificarem em UTF-8, use
  ISO-8859-1. Pasta vazia é ignorada (e aparece no inventário).
- Nome da tabela = nome da pasta normalizado (minúsculas, sem acento, o que
  não for [a-z0-9] vira '_'). Se a pasta tiver MAIS de uma extensão
  suportada, crie uma tabela por formato: <pasta>_<formato>, cada uma com
  pathGlobFilter da sua extensão.
- Para cada tabela, uma função de fábrica (def criar_tabela(...): @dp.table
  ... dentro, para não cair na armadilha da closure do laço) que devolve:
    spark.readStream.format("cloudFiles")
      .option("cloudFiles.format", formato)
      .option("cloudFiles.inferColumnTypes", "false")   # bronze = string
      + as opções detectadas
      .load(caminho_da_pasta)
      + _arquivo_origem (_metadata.file_path),
        _arquivo_modificado_em (_metadata.file_modification_time),
        _ingerido_em (current_timestamp())
  Não informe schemaLocation nem checkpoint (o pipeline cuida).
  table_properties com delta.columnMapping.mode = name (cabeçalho com espaço
  ou acento não quebra a tabela). comment dizendo pasta, formato e opções.
  @dp.expect("sem_dado_resgatado", "_rescued_data IS NULL") nas tabelas que
  têm _rescued_data (o text não tem): só avisa, NUNCA expect_or_drop nem
  expect_or_fail na bronze.
  Nada de CAST, filtro, dedup ou rename de coluna de negócio.
- Inventário: @dp.materialized_view controle_inventario_raw, montada com
  spark.createDataFrame a partir do que a descoberta achou: pasta, tabela,
  formato, opcoes (JSON em string), extensoes, arquivos, bytes, situacao
  ('ingerida', 'vazia', 'nao_suportado'), descoberto_em. É a fonte única que
  a conferência usa para reler o volume.

A conferência (sem contagem esperada fixa: ela é que vai gerar a régua):
src/conferencia/00_conferencia_bronze.py, notebook Python no serverless.
- Lê fde_desafio.bronze.controle_inventario_raw.
- Para cada tabela 'ingerida': linhas na tabela, linhas lidas direto do
  volume com spark.read e as MESMAS opções do inventário, arquivos distintos
  em _arquivo_origem × arquivos no inventário, linhas com _rescued_data.
- Grava (append) em fde_desafio.bronze.controle_conferencia: execucao_em,
  tabela, formato, arquivos_volume, arquivos_tabela, linhas_volume,
  linhas_tabela, linhas_resgatadas, linhas_run_anterior, status. Crie a
  tabela se não existir (CREATE TABLE IF NOT EXISTS).
- Mostra a tabela do run (display) e, se alguma tabela tiver linhas_tabela
  ≠ linhas_volume ou arquivos diferentes, termina com erro (raise) dizendo
  qual tabela e onde olhar (o evento do update do pipeline fde_medalhao).
  Pasta 'nao_suportado' ou 'vazia' é aviso na saída, não erro.
  Tabela com menos linhas que no run anterior também é aviso (alguém
  apagou arquivo da raw?).

O job: resources/fde_farol.job.yml, chave e name fde_farol, schedule
diário às 6h (America/Sao_Paulo) com pause_status: PAUSED, e as tarefas:
  bronze             pipeline_task → ${resources.pipelines.fde_medalhao.id}
  conferencia_bronze notebook_task (serverless), depends_on bronze

Trabalhe direto, sem testar cada trecho antes do deploy: o pipeline e a
conferência são o teste. Se o pipeline falhar, leia o PRIMEIRO erro do evento
(databricks pipelines list-updates / get-update), corrija e rode de novo.
Nunca dispare um run com outro ainda ativo: o Free Edition tem limite de
compute serverless (RESOURCE_EXHAUSTED).

Rode e me mostre a saída:
  databricks bundle validate --profile DEFAULT
  databricks bundle deploy --profile DEFAULT
  databricks bundle run fde_farol --profile DEFAULT
Depois rode o job de novo, uma única vez, para provar que é incremental
(as contagens não podem mudar).
No fim, numa tabela: cada tarefa dos dois runs, quanto tempo levou e o
resultado; e, numa segunda tabela, o controle_conferencia do último run.
```

---

## O que conferir

```sql
-- o que o pipeline descobriu na raw
SELECT pasta, tabela, formato, arquivos, situacao, opcoes
FROM fde_desafio.bronze.controle_inventario_raw ORDER BY pasta;

-- a régua: tabela × volume, run a run
SELECT execucao_em, tabela, linhas_volume, linhas_tabela, linhas_resgatadas, status
FROM fde_desafio.bronze.controle_conferencia
ORDER BY execucao_em DESC, tabela;

-- incremental: o 2º run não pode ter mudado nenhuma contagem
SELECT tabela, COUNT(DISTINCT linhas_tabela) AS contagens_diferentes
FROM fde_desafio.bronze.controle_conferencia
GROUP BY tabela HAVING COUNT(DISTINCT linhas_tabela) > 1;   -- vazio = certo

-- linhagem: toda linha sabe de que arquivo veio
SELECT _arquivo_origem, COUNT(*) FROM fde_desafio.bronze.vendas GROUP BY 1;
```

**O teste do dinâmico (ao vivo):** pelo Catalog Explorer, crie uma pasta nova em
`/Volumes/fde_desafio/bronze/raw/` (ex.: `teste_ao_vivo`), suba um CSV ou um JSON qualquer
e rode `databricks bundle run fde_farol --profile DEFAULT` de novo. A tabela
`bronze.teste_ao_vivo` aparece sem ninguém ter escrito uma linha de código. Depois apague a
pasta e a tabela de teste.

Abra o pipeline no workspace: o grafo com uma caixa por pasta e, em cada tabela, a aba
**Data quality** com o `sem_dado_resgatado` (avisa, não barra).

> *"Eu não disse ao pipeline quais arquivos existem. Ele olhou a pasta, descobriu o formato
> de cada um e trouxe tudo como veio, com a origem de cada linha. Rodei duas vezes e nada
> duplicou. É esse o teste."*

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| `RESOURCE_EXHAUSTED: You've hit the limit for serverless compute` | Dois runs ao mesmo tempo (o pipeline tenta de novo sozinho depois de uma falha) | Espere o run ativo terminar (`databricks pipelines list-updates`) e rode uma vez só |
| Grafo vazio / nenhuma tabela criada | A descoberta não conseguiu listar o volume | Confira o `raw_path` no `configuration` do pipeline; troque `os.scandir` por `dbutils.fs.ls` |
| Todas as tabelas iguais à última pasta | Closure do laço: o `@dp.table` foi declarado direto no `for` | Uma função de fábrica que recebe pasta/formato/opções como parâmetro |
| `Found invalid character(s) among ' ,;{}()\n\t='` | Cabeçalho com espaço ou acento | `delta.columnMapping.mode = name` nas `table_properties` |
| TXT virou uma coluna só com `a;b;c` | O sep não foi detectado e caiu no formato `text` | Ajuste a detecção da 1ª linha (`;`, `|`, `\t`, `,`) |
| Acentos viraram `�` | Arquivo em Latin-1 lido como UTF-8 | `encoding = ISO-8859-1` quando a amostra não decodificar em UTF-8 |
| JSON com uma linha só com `_corrupt_record` | Arquivo é um array `[...]` | `multiLine = true` quando o 1º caractere for `[` |
| `UNRESOLVED_COLUMN` na conferência | A releitura do volume usou opções diferentes do pipeline | Ela tem que usar as opções gravadas no `controle_inventario_raw` |
| Conferência: `linhas_tabela` < `linhas_volume` | Arquivo novo chegou entre o pipeline e a conferência, ou o pipeline falhou no meio | Rode o job de novo; se persistir, leia o evento do update |
| Mudou o formato de uma pasta e o pipeline quebrou | Uma streaming table não troca de schema/formato sozinha | Full refresh **só daquela tabela** (`databricks pipelines start-update --full-refresh-selection <tabela>`) |
| `CREATE OR REPLACE ... not supported` | SQL comum dentro do pipeline | Aqui é Python: `@dp.table` / `@dp.materialized_view` |
| `Update is WAITING_FOR_RESOURCES` por 1 min | Serverless acordando | Normal na primeira execução |
