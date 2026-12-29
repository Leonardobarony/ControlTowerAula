# Torre de Controle · Farol

Projeto de estudo em Databricks que transforma arquivos brutos de vendas, metas e assistência técnica
de uma empresa de eletrodomésticos em um dashboard que responde a três perguntas do dono, e em um agente de
IA que responde às outras em português:

1. **Batemos a meta?**
2. **Onde e para quem vendemos?**
3. **Qual produto dá problema?**

Tudo é código: pipeline, job, testes, dashboard e agente são publicados juntos por um
[Declarative Automation Bundle](https://docs.databricks.com/dev-tools/bundles/index.html). O job roda
sozinho toda segunda-feira às 6h (horário de São Paulo).

**Neste documento:** [Como funciona](#como-funciona) · [Dados de origem](#dados-de-origem) ·
[Camadas](#as-camadas) · [Regras de negócio](#regras-de-negócio) · [Job](#o-job-fde_farol) ·
[Testes](#testes-e-conferências) · [Dashboard](#o-dashboard) · [Agente](#o-agente) · [App](#o-app) · [Como rodar](#como-rodar) ·
[Manutenção](#manutenção) · [Estrutura](#estrutura-do-repositório)

## Como funciona

```mermaid
flowchart LR
    raw[("Volume raw<br/>CSV e JSON")] --> bronze

    subgraph pipeline["Pipeline fde_medalhao"]
        bronze["Bronze<br/>fiel ao arquivo"] --> silver["Silver<br/>só tipagem"]
        silver --> gold["Gold<br/>regras de negócio"]
    end

    silver --> ia["Causa dos defeitos<br/>por IA"]
    gold --> dash["Dashboard<br/>Torre de Controle · Farol"]
    ia --> dash
    gold --> mv["Metric views<br/>fórmula dos indicadores"]
    mv --> agente["Agente<br/>Farol · Vendas e Qualidade"]
    ia --> agente
    mv --> app["App<br/>farol-vendas-qualidade"]
    gold --> app
    agente --> app
```

Cada camada tem uma responsabilidade só:

| Camada | O que faz | O que não faz |
|---|---|---|
| **Bronze** | Copia cada arquivo como veio, tudo em texto | Não converte, filtra nem remove duplicatas |
| **Silver** | Dá a cada coluna o tipo certo (data, número) | Não corrige nem descarta linhas |
| **Gold** | Aplica as regras de negócio e responde às perguntas | — |

> **Não some receita direto da silver.** Ela ainda tem vendas duplicadas, canceladas e devolvidas. A soma
> direta dá R$ 2.203 milhões; a receita correta é R$ 2.020 milhões.

## Dados de origem

Os arquivos ficam no volume `/Volumes/fde_desafio/bronze/raw`, uma subpasta por assunto. **Eles não estão
neste repositório.**

| Pasta | Conteúdo | Formato | Arquivos | Linhas |
|---|---|---|---:|---:|
| `vendas` | Itens de pedido | CSV | 22 | 91.265 |
| `chamados` | Chamados de assistência (várias versões de cada um) | JSON | 22 | 40.048 |
| `metas` | Meta mensal de receita por canal e linha de produto | CSV | 2 | 385 |
| `clientes` | Cadastro de clientes | CSV | 1 | 364 |
| `produtos` | Catálogo de produtos (várias versões de cada um) | CSV | 4 | 82 |
| `regioes` | Estados e regiões do Brasil | CSV | 1 | 27 |
| `canais` | Canais de venda | CSV | 1 | 5 |

As vendas vão de janeiro de 2025 a outubro de 2026. Todos os números deste documento são da carga de
22/12/2026.

## As camadas

### Bronze · `src/bronze/ingestao_raw.py`

A ingestão é **dinâmica**: o pipeline lista o volume, descobre o formato de cada pasta (CSV, TXT, JSON ou
Parquet) e cria uma tabela para cada uma. Uma pasta nova vira tabela na próxima execução, sem código novo.

- Usa Auto Loader: arquivo que já foi lido não é lido de novo.
- Toda linha guarda a origem em `_arquivo_origem`, `_arquivo_modificado_em` e `_ingerido_em`.
- `controle_inventario_raw` registra o que foi encontrado, inclusive pastas vazias e formatos não suportados.

### Silver · `src/silver/*.sql`

Uma tabela por assunto, com as **mesmas linhas da bronze**. As vendas, por exemplo, chegam com cinco formatos
de data e com decimais escritos ora com vírgula, ora com ponto.

Cada coluna convertida tem uma regra `EXPECT ... ON VIOLATION FAIL UPDATE`. Se um valor preenchido não puder
ser convertido, o pipeline para em vez de gravar nulo sem avisar.

### Gold · `src/gold/*.sql`

As regras ficam em um arquivo só, `00-tratamento.sql`, como visões temporárias. As três tabelas leem dele:

| Tabela | Pergunta | Uma linha por |
|---|---|---|
| `gold.receita_meta_mensal` | Batemos a meta? | mês × canal × linha de produto |
| `gold.receita_cliente_mensal` | Onde e para quem vendemos? | mês × cliente × canal |
| `gold.qualidade_produto_mensal` | Qual produto dá problema? | mês × produto |

### Causa dos defeitos por IA · `src/ia/motivos_classificados.sql`

O motivo do chamado é um texto. A função `ai_classify` agrupa esses textos em cinco causas:
elétrica/eletrônica, vazamento/vedação, refrigeração/aquecimento, mecânica/ruído e dano físico.

- `gold.motivo_causa` guarda a causa de cada motivo. Só motivo **novo** vai para a IA; os demais já estão gravados.
- `gold.defeitos_por_causa` é uma view com os defeitos e o custo de reparo por mês, produto e causa.

### Metric views · `src/metricas/metricas.sql`

Guardam a fórmula de cada indicador num lugar só. Quem consulta escreve `MEASURE(atingimento)`, e a conta sai
certa em qualquer recorte: mês, canal, linha ou total.

| Metric view | Lê | Indicadores |
|---|---|---|
| `gold.mv_receita_meta` | `receita_meta_mensal` | receita, meta, atingimento, quanto faltou, receita sem meta |
| `gold.mv_clientes` | `receita_cliente_mensal` | receita, pedidos, clientes ativos |
| `gold.mv_qualidade` | `qualidade_produto_mensal` | defeitos, defeitos por mil, custo de reparo, nota, prazo |

O dashboard ainda faz as próprias contas, com as mesmas regras.

## Regras de negócio

| Tema | Regra |
|---|---|
| **Receita líquida** | `quantidade × preço unitário − desconto`, só de itens faturados |
| **Fora da receita** | Pedidos cancelados, devolvidos ou com status desconhecido |
| **Quantidade vazia, zero ou negativa** | Não entra na receita, mas é contada em `itens_fora_da_receita` |
| **Duplicatas** | Vendas idênticas contam uma vez. De clientes, produtos e chamados vale a versão mais recente |
| **Venda sem data** | O mês vem do código do pedido (`PED-202501-C01-00105`) |
| **Canal** | Vem sempre do código do pedido, o que corrige um canal que não existe no cadastro |
| **Cliente ou produto não cadastrado** | Aparece como `sem cadastro`, para a receita não sumir |
| **Meta zerada ou negativa** | É tratada como "sem meta" |
| **Defeito** | Todo chamado que não é de instalação |
| **Hoje** | Data fixa, 31/10/2026 (variável `hoje`), nunca a data do sistema |

**Como calcular as taxas.** Não some nem tire média de percentuais; divida as somas:

```sql
-- Atingimento: só linhas com meta e só meses que já aconteceram
SELECT SUM(receita_liquida) / SUM(meta) AS atingimento
FROM fde_desafio.gold.receita_meta_mensal
WHERE meta IS NOT NULL
  AND mes BETWEEN DATE'2026-01-01' AND DATE'2026-10-31';
-- 0,981

-- Defeitos por mil unidades vendidas
SELECT nome_produto, 1000 * SUM(defeitos) / SUM(unidades_vendidas) AS por_mil
FROM fde_desafio.gold.qualidade_produto_mensal
GROUP BY nome_produto
ORDER BY por_mil DESC;
```

Sem o filtro `meta IS NOT NULL`, o atingimento de 2026 subiria para 99,5%, porque R$ 13,09 milhões de receita
sem meta entrariam na conta.

## O job `fde_farol`

```mermaid
flowchart LR
    medalhao["medalhao<br/>bronze, silver e gold"] --> conf["conferencia_bronze"]
    medalhao --> testes["testes_de_qualidade"]
    medalhao --> causa["causa_com_ia"]
    testes --> metricas["metricas_governadas"]
    causa --> metricas
```

| Tarefa | O que faz |
|---|---|
| `medalhao` | Atualiza as três camadas pelo pipeline `fde_medalhao` |
| `conferencia_bronze` | Compara cada tabela da bronze com os arquivos do volume |
| `testes_de_qualidade` | Roda os 10 testes da gold |
| `causa_com_ia` | Classifica os motivos novos e confere o resultado |
| `metricas_governadas` | Atualiza as metric views e confere se batem com a gold |

As três do meio rodam em paralelo; `metricas_governadas` só roda se os testes e a causa passarem. Se uma encontrar um número errado, o job falha. Nesse momento a gold já foi
atualizada: a falha **avisa** do erro, mas não impede que o dashboard mostre os dados novos.

## Testes e conferências

- **Bronze:** número de linhas e de arquivos igual ao do volume. O histórico fica em
  `bronze.controle_conferencia`.
- **Silver:** as regras `EXPECT` de conversão, dentro do próprio pipeline.
- **Gold** (`src/testes/testes.sql`): 10 testes que recalculam o valor esperado a partir da silver. Verificam se
  receita, meta, unidades e chamados batem, se nenhum item se perdeu, se não há linha repetida e se não há
  receita depois de "hoje".
- **IA:** nenhum motivo sem causa, nenhum motivo repetido, e total de defeitos e custo iguais aos da origem.
- **Metric views:** receita, atingimento, defeitos e custo iguais aos das tabelas da gold.
- **Agente:** 15 perguntas com resposta conhecida, rodadas à mão (veja [O agente](#o-agente)).

Os testes rodam no Databricks, dentro do job. Ainda não há testes locais: a pasta `tests/` só tem a
configuração do pytest que veio do template.

## O dashboard

**Torre de Controle · Farol** tem uma página por pergunta, cada uma com filtro de período. Resultados de janeiro
a outubro de 2026:

| Página | Principais resultados |
|---|---|
| **Batemos a meta?** | Receita de R$ 938,94 mi · atingimento de **98,1%** · faltaram R$ 17,49 mi |
| **Onde e para quem vendemos?** | 360 clientes ativos · 22.596 pedidos · os 10 maiores são 38,2% da receita |
| **Qual produto dá problema?** | 7.961 defeitos · R$ 2,71 mi em reparos · 20,45 defeitos por mil unidades |

O dashboard é publicado sem credencial embutida: quem abre precisa ter acesso às tabelas da gold e ao SQL
warehouse.

**Para mudar o dashboard**, edite `scripts/gerar_dashboard.py`, gere o JSON e faça o deploy. O que for alterado
na tela do Databricks ou direto no JSON se perde.

```bash
python scripts/gerar_dashboard.py
```

## O agente

**Farol · Vendas e Qualidade** é um Genie: recebe a pergunta em português, escreve o SQL, consulta a gold e
responde com o número e o período. Ele lê as três metric views e `defeitos_por_causa`.

- **Responde:** meta, receita, clientes, defeitos e custo de reparo. Em "O que pode dar errado no próximo mês?",
  mostra sinais, não previsão.
- **Recusa:** margem, lucro, estoque, fornecedor, vendedor e previsão. A base não tem esses dados.

Quem pergunta precisa de acesso ao agente, às fontes que ele lê e ao SQL warehouse.

**Para mudar o agente**, edite `scripts/gerar_genie.py`, gere o JSON e faça o deploy. O benchmark de 15 perguntas
está no mesmo script e no [prompt 5](llm/prompt-05-agente.md#o-benchmark); rode-o de novo depois de cada mudança.

```bash
python scripts/gerar_genie.py
```

## O app

**farol-vendas-qualidade** fica em [`../farol-vendas-qualidade`](../farol-vendas-qualidade/README.md), com deploy
próprio, separado deste bundle. Só lê os dados.

| Tela | O que mostra |
|---|---|
| **Clientes em risco** | 57 clientes que pararam ou compraram menos da metade: R$ 12,51 mi a menos no trimestre |
| **Simulador da meta** | Quanto falta para a meta de novembro, com a conta à mostra. É simulação, não previsão |
| **Perguntar** | O agente, com o SQL de cada resposta |

Quem abre o app vê os dados das duas primeiras telas, mesmo sem acesso às tabelas: quem consulta é o app. Em
Perguntar, cada pessoa usa o próprio acesso.

## Como rodar

### Pré-requisitos

- Workspace Databricks com Unity Catalog, compute serverless e AI Functions.
- Catálogo `fde_desafio` com os schemas `bronze`, `silver` e `gold`. O bundle não os cria.
- Volume `fde_desafio.bronze.raw` com os arquivos, nas pastas listadas em [Dados de origem](#dados-de-origem).
- [Databricks CLI](https://docs.databricks.com/dev-tools/cli/install) 1.0 ou mais recente.
- Python 3.12, só para gerar o dashboard e o agente.

### 1. Ajuste o `databricks.yml` ao seu ambiente

| O que trocar | Onde |
|---|---|
| Endereço do workspace | `targets.*.workspace.host` |
| ID do SQL warehouse | `variables.warehouse_id` |
| Usuário (só para `prod`) | `root_path` e `permissions` |
| Catálogo e volume, se forem outros | `variables.catalog` e `variables.raw_path`, e de novo em `targets.prod.variables` |

O catálogo também está escrito em `src/metricas/metricas.sql` e em `GOLD`, no `scripts/gerar_genie.py`.

### 2. Publique e execute

> **Primeira vez num ambiente novo:** o agente não pode ser criado antes das metric views. Tire
> `farol.genie.yml` da pasta `resources`, faça o deploy e rode o job. Depois devolva o arquivo e faça o deploy de
> novo.

Rode os comandos nesta pasta (`aula_control_tower`):

```bash
databricks auth login --host https://<seu-workspace> --profile <seu-perfil>

databricks bundle validate --profile <seu-perfil>
databricks bundle deploy   --profile <seu-perfil>
databricks bundle run fde_farol --profile <seu-perfil>

# links do job, do pipeline, do dashboard e do agente
databricks bundle summary  --profile <seu-perfil>
```

O destino padrão é `dev`.

> **Atenção**
> - O deploy já **ativa o agendamento** de segunda-feira, inclusive em `dev`.
> - `dev` e `prod` usam o mesmo workspace e gravam nas mesmas tabelas. Não publique os dois ao mesmo tempo.

## Manutenção

**Chegaram vendas de um mês novo.** O teste 9 falha de propósito, para avisar que "hoje" ficou para trás:

1. Atualize a variável `hoje` no `databricks.yml`.
2. Atualize `PERIODO_INICIAL` em `scripts/gerar_dashboard.py` e rode o script.
3. Atualize `HOJE` em `scripts/gerar_genie.py` e rode o script.
4. Faça o deploy e execute o job.
5. Atualize `HOJE` em `farol-vendas-qualidade/client/src/lib/periodo.ts` e publique o app.

**O Simulador da meta parou de abrir.** O app perdeu a leitura de `mv_receita_meta`, o que acontece se a view for
apagada ou recriada com `CREATE OR REPLACE`. O job usa `ALTER VIEW`, que mantém as permissões. Para devolver, rode `python scripts/conceder_acesso.py` na pasta `farol-vendas-qualidade`.

**A IA classificou um motivo errado.** Corrija na tabela; as próximas execuções não desfazem a correção:

```sql
UPDATE fde_desafio.gold.motivo_causa
SET causa = 'refrigeracao_aquecimento', metodo = 'manual'
WHERE motivo = 'Queimador não acende';
```

**O job falhou.** O Databricks manda um e-mail para quem publicou o job. Abra a execução pelo link e veja a tarefa
em vermelho. Para avisar mais pessoas, inclua os e-mails em `on_failure`, em `resources/fde_farol.job.yml`, e faça o
deploy.

**Pausar o agendamento.** Troque para `pause_status: PAUSED` em `resources/fde_farol.job.yml` e faça o deploy.
Se pausar só pela tela, o próximo deploy ativa de novo.

**Mudou a regra de chamados.** "Última versão do chamado" e "defeito" estão escritos em dois lugares:
`src/gold/00-tratamento.sql` e `src/ia/motivos_classificados.sql`. Mude nos dois.

## Estrutura do repositório

```text
aula_control_tower/
├── databricks.yml              configuração do bundle: variáveis e destinos
├── resources/
│   ├── fde_medalhao.pipeline.yml     pipeline bronze → silver → gold
│   ├── fde_farol.job.yml             job semanal
│   ├── torre_controle.dashboard.yml  dashboard
│   └── farol.genie.yml               agente
├── src/
│   ├── bronze/                 ingestão dinâmica dos arquivos
│   ├── silver/                 tipagem, um arquivo por tabela
│   ├── gold/                   regras de negócio e as três tabelas finais
│   ├── ia/                     causa dos defeitos com ai_classify
│   ├── metricas/               metric views com a fórmula dos indicadores
│   ├── conferencia/            bronze × arquivos do volume
│   ├── testes/                 10 testes da gold
│   ├── dashboards/             JSON gerado; não edite à mão
│   └── genie/                  JSON gerado; não edite à mão
├── scripts/gerar_dashboard.py  fonte do dashboard
├── scripts/gerar_genie.py      fonte do agente e do benchmark
├── llm/                        prompts usados para construir cada etapa
├── tests/, fixtures/           estrutura do template, ainda sem testes
└── .claude/skills/             skills de Databricks para o Claude Code
```

## Como foi construído

O projeto foi feito em etapas com o Claude Code. Cada prompt em `llm/` traz o pedido, a explicação dos conceitos,
o que conferir e o que fazer se der errado:

| Etapa | Prompt | Entrega |
|---|---|---|
| 0 | [Bronze](llm/prompt-00-bronze.md) | Ingestão dinâmica e conferência |
| 1 | [Silver](llm/prompt-01-silver.md) | Sete tabelas tipadas |
| 2 | [Gold](llm/prompt-02-gold.md) | Regras de negócio, três tabelas e testes |
| 3 | [Job completo](llm/prompt-03-job-completo.md) | Agendamento e causa dos defeitos por IA |
| 4 | [Dashboard](llm/prompt-04-dashboard.md) | Torre de Controle · Farol |
| 5 | [Agente](llm/prompt-05-agente.md) | Metric views e Farol · Vendas e Qualidade |
| 6 | [App](llm/prompt-06-app.md) | Clientes em risco, simulador da meta e o agente num app |
