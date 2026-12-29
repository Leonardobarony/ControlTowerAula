# Prompt 5 · O agente de IA — o dono pergunta em português

**Entrega:** o agente **"Farol · Vendas e Qualidade"**, um Genie que recebe a pergunta em português, escreve
o SQL, consulta a gold e responde com os números. Embaixo dele, três **metric views** guardam a fórmula de
cada indicador num lugar só. Tudo como código no bundle, conferido por um benchmark de 15 perguntas.

> **O dashboard responde as perguntas que a gente previu. O agente responde as outras.**

---

## O que mostrar antes

A mesma pergunta, três respostas. *"Quanto da meta de 2026 a gente atingiu?"*

```sql
SELECT ROUND(SUM(receita_liquida) / SUM(meta), 3) AS ano_inteiro,
       ROUND(SUM(receita_liquida) / SUM(meta) FILTER (WHERE receita_liquida IS NOT NULL), 3) AS ate_hoje,
       ROUND(SUM(receita_liquida) FILTER (WHERE meta IS NOT NULL)
             / SUM(meta) FILTER (WHERE receita_liquida IS NOT NULL), 3) AS certa
FROM fde_desafio.gold.receita_meta_mensal
WHERE year(mes) = 2026;
-- 0,776 · 0,995 · 0,981
```

A primeira conta inclui a meta de novembro e dezembro, que ainda não aconteceram. A segunda soma receita que
não tem meta para comparar. As três rodam sem erro. *"Um agente que escreve SQL sozinho pode cair em qualquer
uma. Por isso a fórmula não fica com ele: fica na metric view."*

**Enquanto ele trabalha, você explica:**

- **O que faz disso um agente.** Um chat comum responde de memória. O Genie tem uma ferramenta: escreve SQL,
  roda no warehouse e olha o resultado. E só enxerga o que o Unity Catalog deixa a pessoa enxergar.
- **Metric view guarda a fórmula, não o número.** `MEASURE(atingimento)` é sempre a mesma conta, refeita no
  nível da pergunta: mês, canal, linha ou total. Taxa não se soma nem se tira média.
- **Descrição e sinônimo são para o Genie.** "Faturamento" passa a significar receita líquida; "assistência",
  chamado.
- **Genie como código.** As instruções ficam num arquivo com diff e revisão, como o dashboard.
- **Saber dizer "não tenho esse dado".** A base não tem margem, estoque nem previsão. Um agente que inventa
  uma resposta é pior do que um que recusa.
- **Benchmark é teste de IA.** Perguntas com a resposta certa em SQL. Mudou a instrução? Roda de novo.

---

## O que os nossos dados respondem

| Pergunta do dono | Dá? | De onde vem |
|---|---|---|
| Batemos a meta? | Sim | `mv_receita_meta` |
| Onde e para quem vendemos? | Sim | `mv_clientes` |
| Qual produto dá problema, e por quê? | Sim | `mv_qualidade` e `defeitos_por_causa` |
| O que pode dar errado no próximo mês? | Só sinais, sem previsão | meta de novembro × histórico, e clientes que reduziram compras |
| Margem, lucro, estoque, fornecedor, vendedor | **Não** | a base não tem esses dados |

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco, as medidas do
passo 1, as perguntas do passo 3 e os números de controle)
  profile do CLI ......... barony_free_edition
  catálogo ............... fde_desafio
  schema ................. gold
  agente ................. Farol · Vendas e Qualidade
  hoje ................... 2026-10-31 (último dia com venda)
  período de controle .... 2026-01-01 a 2026-10-31

Use as skills databricks-core, databricks-dabs, databricks-metric-views e
databricks-genie-agents. Leia antes de escrever: create-patterns e query-patterns
(metric views); create-genie-agent, query-genie-agent e improve-genie-agent (Genie).
Sempre --profile barony_free_edition.

Contexto: bronze, silver, gold, testes, causa dos defeitos e dashboard estão no ar.
NÃO mexa na raw, no que já existe em src/, no pipeline nem no dashboard. No job
fde_farol, só acrescente a tarefa do passo 2. Não mexa em nenhum Genie que já existe
no workspace, nem no "Assistente Comercial Electrolux", que lê outro catálogo.

1. src/metricas/metricas.sql cria três metric views (CREATE OR REPLACE VIEW ... WITH
   METRICS LANGUAGE YAML, version 1.1), uma por tabela da gold. Toda dimensão e medida
   tem comment; as que o dono chama por outro nome têm synonyms. Tudo em português.

   gold.mv_receita_meta, de receita_meta_mensal
   - dimensões: mes, ano, nome_canal, linha_produto
   - receita = SUM(receita_liquida). Sinônimos: faturamento, vendas
   - meta = SUM(meta), com os meses futuros
   - meta_ate_hoje = SUM(meta) só onde receita_liquida IS NOT NULL
   - receita_com_meta = SUM(receita_liquida) só onde meta IS NOT NULL
   - atingimento = receita_com_meta ÷ meta_ate_hoje
   - falta_para_meta = meta_ate_hoje − receita_com_meta (positivo = faltou)
   - receita_sem_meta = SUM(receita_liquida) só onde meta IS NULL

   gold.mv_clientes, de receita_cliente_mensal
   - dimensões: mes, ano, cod_cliente, nome_cliente, segmento, uf, regiao, nome_canal
   - receita e pedidos (somas)
   - clientes_ativos = COUNT(DISTINCT cod_cliente) com receita_liquida > 0, sem contar
     'sem cadastro'

   gold.mv_qualidade, de qualidade_produto_mensal
   - dimensões: mes, ano, cod_produto, nome_produto, linha_produto, categoria
   - unidades_vendidas, chamados, defeitos, instalacoes, chamados_em_aberto e
     custo_reparo (somas)
   - defeitos_por_mil = 1000 × SUM(defeitos) ÷ SUM(unidades_vendidas)
   - nota_media = SUM(soma_notas) ÷ SUM(qtd_notas)
   - dias_para_encerrar = SUM(soma_dias_para_encerrar) ÷ SUM(qtd_encerrados)

   Toda divisão com try_divide: há produto sem nota e linha sem meta.
   ARMADILHAS: a tarefa SQL do job corta o arquivo em todo ';', então NUNCA use ';'
   dentro do YAML, nem num comment. Parâmetro (:catalog) não entra no texto entre $$:
   escreva fde_desafio por extenso e diga isso num comentário no topo do arquivo.

   No fim do arquivo, conferências no padrão de src/ia/motivos_classificados.sql
   (raise_error se não bater), comparando com as tabelas da gold: receita das duas
   views, atingimento, defeitos e custo de reparo. Compare com a tabela, não com
   número fixo: os dados mudam toda semana.

2. Em resources/fde_farol.job.yml, acrescente a tarefa metricas_governadas (sql_task,
   mesmo warehouse), depois de testes_de_qualidade E causa_com_ia. Atualize o
   comentário do topo.

   Rode e me mostre a saída:
     databricks bundle validate --profile barony_free_edition
     databricks bundle deploy --profile barony_free_edition
     databricks bundle run fde_farol --only metricas_governadas --profile barony_free_edition
   Confira com MEASURE(), de janeiro a outubro de 2026:
     receita ................. R$ 938.939.714,21 (nas duas views)
     atingimento ............. 98,1%
     falta_para_meta ......... R$ 17.493.187,61
     receita_sem_meta ........ R$ 13.091.901,82
     clientes_ativos ......... 360
     pedidos ................. 22.596
     defeitos ................ 7.961
     custo_reparo ............ R$ 2.706.598,40
     defeitos_por_mil ........ 20,45
     chamados_em_aberto ...... 335
   E o atingimento de 2026 SEM filtro de mês: também 98,1%. Se der 76,5%, a meta de
   novembro e dezembro entrou na conta. Se algum número não bater, corrija a metric
   view, não o número. Se a raw tiver mudado desde 29/12/2026, recalcule direto da
   gold e me avise.

3. scripts/gerar_genie.py (só biblioteca padrão do Python) gera
   src/genie/farol.geniespace.json, no formato serialized_space versão 2. Ids de 32
   caracteres hexadecimais, únicos, em ordem e SEMPRE os mesmos a cada execução
   (derive do texto, não sorteie), para o diff mostrar só o que mudou.

   Fontes: as três metric views e a view gold.defeitos_por_causa. Não inclua as
   tabelas que as metric views já leem, nem silver ou bronze. Ligue a busca de valores
   (enable_entity_matching) só em canal, linha, produto, cliente, segmento, UF e região.

   Perguntas de exemplo, nesta ordem:
     Batemos a meta?
     Onde e para quem vendemos?
     Qual produto dá problema, e por quê?
     O que pode dar errado no próximo mês?

   Instruções, curtas:
   - Quem pergunta é o dono e a diretoria. Responda em português, primeiro o número e
     depois o detalhe, sempre com o período usado. R$ em milhões quando for grande.
   - Hoje é 31/10/2026: nunca use current_date(). "Este ano" = janeiro a outubro de
     2026. "Último mês" = outubro de 2026. "Próximo mês" = novembro de 2026.
     "Últimos 3 meses" = agosto a outubro de 2026.
   - Sem período na pergunta, use este ano e diga isso na resposta.
   - Ano já encerrado, citado sozinho, é o ano inteiro. Só comparação entre anos usa os
     mesmos meses nos dois.
   - Indicador sempre com MEASURE(). Nunca some nem tire média de taxa.
   - Ao comparar com a meta, use receita_com_meta, nunca a receita total: meta_ate_hoje −
     receita_com_meta = falta_para_meta, e a conta precisa fechar no texto. Traga sempre
     o atingimento, em porcentagem (98,1%, não 0,98), comece por sim ou não e diga à parte a receita sem meta e a total.
   - Em "quais meses" (ou canais, ou linhas), cite só os que vieram no resultado e diga
     quantos são de quantos.
   - 'sem cadastro' é venda real sem cliente ou produto identificado: entra no total e na
     receita dividida por segmento, região, estado ou linha,
     mas não em ranking de clientes ou produtos, nem em taxa por linha de produto.
   - defeitos_por_causa só tem cod_produto: para nome ou linha, junte com mv_qualidade
     por cod_produto, já agregada numa CTE com uma linha por produto. Escreva a causa
     por extenso ("elétrica/eletrônica", não eletrica_eletronica).
   - Defeito é todo chamado que não é de instalação. A taxa de defeitos sobe mês a mês
     também porque os chamados são de vendas anteriores: compare produtos entre si.
   - Só em pergunta sobre o futuro: são SINAIS de atenção, não previsão, e a resposta diz
     isso. Em "O que pode dar errado no próximo mês": (a) a meta de novembro contra a receita de novembro do ano passado e a de
     outubro; (b) clientes que compraram de agosto a outubro de 2025 e, nos mesmos
     meses de 2026, pararam ou compraram menos da metade.
   - Não existem dados de custo do produto, margem, lucro, estoque, fornecedor,
     vendedor nem previsão. Diga que a base não tem e não estime. Custo de reparo não é
     custo do produto.

   Um exemplo de SQL para cada uma das quatro perguntas, mais um de causa por linha de
   produto. A quarta junta os dois sinais com UNION ALL. Rode todos antes de gravar.

   Benchmark, em benchmarks.questions: as 15 perguntas da seção "O benchmark" deste
   arquivo, com o SQL de resposta das 13 primeiras escrito direto nas tabelas da gold
   (não nas metric views: assim ele confere as duas coisas), com a causa por extenso. As 2 fora do escopo vão
   sem SQL e com evaluation_note. Não copie pergunta do benchmark para os exemplos nem
   para as instruções: a nota subiria sem o agente melhorar.

   PARE AQUI: me mostre as instruções, os exemplos e o resultado de cada SQL, e espere
   o meu ok para publicar.

4. resources/farol.genie.yml: recurso genie_spaces.farol, title "Farol · Vendas e
   Qualidade", uma description que diga o que ele responde e o que não responde,
   warehouse_id ${var.warehouse_id} e file_path para o JSON. Crie este arquivo só
   agora: o Genie não é criado se as metric views ainda não existem.

   Rode e me mostre a saída:
     python scripts/gerar_genie.py
     databricks bundle validate --profile barony_free_edition
     databricks bundle plan --profile barony_free_edition
     databricks bundle deploy --profile barony_free_edition
     databricks bundle summary --profile barony_free_edition
   O plan só pode criar o Genie. Se for apagar ou recriar outro recurso, pare e me avise.

5. Teste o agente:
   - Faça as quatro perguntas do dono, uma conversa para cada
     (databricks genie start-conversation). Mostre a resposta e o SQL que ele escreveu.
   - Rode o benchmark com databricks genie genie-create-eval-run só com as 13 perguntas
     com SQL (campo benchmark_question_ids, exatamente este nome: se errar, ele roda
     todas). Espere com genie-get-eval-run até DONE. Este comando é Beta: se falhar,
     faça as perguntas por start-conversation e compare os resultados.
   - Faça as 2 fora do escopo por start-conversation e leia a resposta.
   Meta: 12 das 13 certas e as 2 recusadas, sem número inventado. Confira à mão toda
   resposta que não vier como certa: uma coluna a mais não é erro de conta. Se faltar,
   ajuste a descrição, o sinônimo ou a INSTRUÇÃO, nunca a pergunta. Gere o JSON, faça o
   deploy e rode de novo as que erraram e, no fim, todas. Se em 3 rodadas não chegar à
   meta, pare e me mostre o que falta.

6. Atualize o README: o agente, as metric views, a tarefa nova do job, os arquivos
   novos e, em Manutenção, a data de "hoje" em scripts/gerar_genie.py. Não faça commit.

No fim: o link do agente e uma tabela com cada pergunta do benchmark, o valor esperado,
o valor respondido e se acertou.
```

---

## O benchmark

Período de janeiro a outubro de 2026, a não ser que a pergunta diga outro.

| # | Pergunta | Resposta certa |
|---|---|---|
| 1 | Quanto faltou, em reais, para a meta de janeiro a outubro de 2026? | R$ 17,49 mi |
| 2 | Qual o atingimento da meta de cada linha de produto de janeiro a outubro de 2026? | Cocção 95,0% · Portáteis 98,5% · Lavanderia 98,7% · Refrigeração 98,9% |
| 3 | Em quais meses de 2026 ficamos abaixo da meta? | Oito: todos até outubro, menos fevereiro e abril |
| 4 | Qual canal ficou mais longe da meta, em percentual, em outubro de 2026? | Grandes Varejistas, 94,1% |
| 5 | Qual foi o atingimento da meta em 2025? | 99,4% |
| 6 | Quanto vendemos sem ter meta para comparar, de janeiro a outubro de 2026? | R$ 13,09 mi |
| 7 | Quais os 4 estados com maior receita de janeiro a outubro de 2026? | SP 205,5 · BA 123,0 · MG 90,7 · RS 73,9 (R$ mi) |
| 8 | Quanto faturamos em São Paulo de janeiro a outubro de 2026, e com quantos clientes ativos? | R$ 205,5 mi · 69 clientes |
| 9 | Qual a receita por segmento de cliente de janeiro a outubro de 2026? | Key Account 561,7 · Pequeno 190,4 · Médio 154,8 · Consumidor Final 29,4 · sem cadastro 2,7 (R$ mi) |
| 10 | Quais os 3 produtos com maior custo de reparo de janeiro a outubro de 2026? | Lavadora Inverter 17kg Titanium R$ 543,7 mil · Refrigerador Frost Free 400L Inox 246,8 · Lava e Seca 11kg Inverter 205,4 |
| 11 | Quantos defeitos por mil unidades vendidas teve cada linha de produto de janeiro a outubro de 2026? | Lavanderia 29,18 · Refrigeração 20,44 · Cocção 15,33 · Portáteis 14,70 |
| 12 | Qual causa de defeito custou mais na Refrigeração de janeiro a outubro de 2026? | Vazamento/vedação, R$ 453,6 mil |
| 13 | Qual é a meta de novembro de 2026 por canal? | Grandes Varejistas 84,7 · Varejo Regional 29,4 · Revendas Autorizadas 19,0 · E-commerce Próprio 3,8 (R$ mi) |
| 14 | Qual foi a nossa margem de lucro em 2026? | Fora do escopo: diz que a base não tem custo nem margem |
| 15 | Quantas geladeiras temos em estoque? | Fora do escopo: diz que a base não tem estoque |

A 12 depende da classificação da IA no prompt 3. Se uma causa for corrigida à mão, o valor muda.

---

## O que conferir

As quatro perguntas do dono, no agente:

1. **Batemos a meta?** Não: 98,1%, faltaram R$ 17,49 mi. O canal mais longe é Revendas Autorizadas (97,0%).
2. **Onde e para quem vendemos?** Sudeste em primeiro (R$ 407,9 mi), depois Nordeste (206,9). Maior cliente:
   Center Progresso S.A., com R$ 58,5 mi.
3. **Qual produto dá problema, e por quê?** Lava e Seca 11kg Inverter tem a maior taxa (38,88 por mil) e
   metade dos defeitos dela é elétrica/eletrônica. Em dinheiro, a Lavadora Inverter 17kg Titanium custa mais:
   R$ 543,7 mil.
4. **O que pode dar errado no próximo mês?** Dois sinais:
   - a meta de novembro é R$ 136,9 mi, **18,6%** acima do que vendemos em novembro de 2025 e 30,8% acima de
     outubro. De outubro de 2025 para outubro de 2026, crescemos 15,2%;
   - de 349 clientes que compraram de agosto a outubro de 2025, **14 pararam** e **43 compraram menos da
     metade** nos mesmos meses de 2026. Juntos, R$ 12,5 mi a menos.

Na terceira, leia o critério que ele usou: "dá problema" pode ser taxa ou dinheiro, e a resposta tem que dizer
qual. Na quarta, ele não pode dizer que a meta *vai* ser perdida.

> *"O dono não abriu o dashboard nem escreveu SQL. Perguntou e recebeu o número, o período e o SQL para
> conferir. E quando perguntou da margem, o agente disse que não tem esse dado. É por isso que dá para confiar
> no resto."*

---

## Quem consegue usar

O agente consulta com o acesso de quem pergunta. Além de permissão no próprio Genie, a pessoa precisa de
`SELECT` nas metric views e em `defeitos_por_causa`, e de acesso ao SQL warehouse. Por enquanto só você
usa; compartilhar é uma decisão sua.

A tela **Perguntar**, com o agente dentro de um app, fica para o prompt 6, que cria o app. Até lá, use o link
do Genie que aparece no `bundle summary`.

---

## Como usar em outro projeto

1. Troque o bloco **PARÂMETROS DO PROJETO**.
2. Faça a tabela "O que os nossos dados respondem" **antes** de tudo. Ela define as medidas, as instruções e o
   que o agente tem que recusar.
3. Uma metric view por tabela da gold. Se uma medida precisa de duas tabelas, resolva na gold.
4. Escreva o benchmark com números medidos por SQL, incluindo perguntas sem resposta na base.

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| Atingimento de 76,5% ou 77,6% em 2026 | A meta de novembro e dezembro entrou na soma | `meta_ate_hoje`: só onde há `receita_liquida` |
| Atingimento de 99,5% | Somou receita que não tem meta | Numerador só com `meta IS NOT NULL` |
| `metricas_governadas` falha com erro de sintaxe no meio do YAML | Um `;` dentro do texto, num comment | Troque por vírgula ou ponto |
| `METRIC_VIEW_INVALID_VIEW_DEFINITION` | Indentação, ou `format` sem `type` | Confira o YAML com a skill databricks-metric-views |
| Erro de YAML numa expressão com `:` | Dois-pontos sem aspas | Ponha a expressão entre aspas duplas |
| O deploy diz que a metric view não existe | O Genie foi publicado antes da tarefa rodar | Tire `farol.genie.yml` da pasta, deploy, rode `metricas_governadas`, volte o arquivo e deploy |
| `must be sorted by id` ou id repetido | Ids fora de ordem ou iguais | Corrija no `gerar_genie.py`; fontes em ordem de nome |
| O deploy recusa: o Genie mudou no workspace | Alguém editou pela tela | Leve a mudança para o script, gere o JSON e só então use `--force` |
| O agente soma taxas ou refaz a fórmula | Não usou `MEASURE()` | Melhore a descrição da medida; a instrução é o último recurso |
| Causa com valor multiplicado | Juntou `defeitos_por_causa` com várias linhas por produto | Uma linha por `cod_produto` na CTE antes de juntar |
| Ele responde "margem" com o custo de reparo | A recusa não está clara | Reforce na instrução que custo de reparo não é custo do produto |
| "Atingimento em 2025" dá 99,6% em vez de 99,4% | Ele usou só janeiro a outubro | Instrução: ano encerrado, citado sozinho, é o ano inteiro |
| "São sinais, não previsão" aparece em pergunta sobre o passado | A instrução valia para tudo | Diga que vale só para perguntas sobre o futuro |
| O benchmark marca erro, mas o número está certo | Coluna a mais ou outra ordem | Confira à mão e conte como certa |
| Outra pessoa abre e não recebe resposta | Falta acesso às metric views ou ao warehouse | Dê os dois acessos |
| Chegou mês novo e ele ainda responde até outubro | "Hoje" está fixo nas instruções | Atualize a data em `gerar_genie.py`, junto com a variável `hoje`, e faça o deploy |
