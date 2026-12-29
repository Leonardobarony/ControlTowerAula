# Prompt 4 · O dashboard — o dono vê a Torre

**Entrega:** o dashboard **"Torre de Controle · Farol"**, com 3 páginas (Batemos a meta? · Onde e para
quem vendemos? · Qual produto dá problema?), como código no bundle, lendo a gold que o job recalcula
toda segunda. **Deploy nº 5.**

> **A gold já responde as perguntas do dono. Aqui ele vê as respostas sem escrever SQL.**

---

## O que mostrar antes

A mesma pergunta, duas respostas. *"Batemos a meta em 2026?"*

```sql
-- janeiro a outubro de 2026
SELECT ROUND(SUM(receita_liquida) / SUM(meta), 3)                                AS conta_errada,
       ROUND(SUM(receita_liquida) FILTER (WHERE meta IS NOT NULL) / SUM(meta), 3) AS conta_certa,
       ROUND(SUM(receita_liquida) FILTER (WHERE meta IS NULL) / 1e6, 2)           AS receita_sem_meta_mi
FROM fde_desafio.gold.receita_meta_mensal
WHERE mes BETWEEN DATE'2026-01-01' AND DATE'2026-10-31';
-- 0,995 · 0,981 · R$ 13,09 mi
```

A primeira conta soma receita que não tem meta para comparar: a Refrigeração do Varejo Regional em
janeiro (R$ 9,94 mi, a meta de -1) e o produto sem cadastro (R$ 3,15 mi). *"Faltou meio por cento ou
faltaram dois? Se cada gráfico fizer a sua conta, o dono recebe duas respostas."*

**Enquanto ele trabalha, você explica:**

- **Dashboard como código.** O JSON fica no Git, dentro do bundle: tem diff, revisão e volta atrás. Um
  script Python escreve o JSON, porque à mão é pedir para errar uma vírgula.
- **Nome de tabela puro.** As consultas dizem `FROM receita_meta_mensal`. Catálogo e schema vêm do
  bundle, então o mesmo dashboard serve para outro ambiente sem mudar uma linha.
- **Taxa é soma dividida por soma.** Atingimento, defeitos por mil: nunca média de taxas. E a divisão só
  usa o que dá para comparar.
- **Cor é informação.** Azul de fundo, branco no texto e nos dados, amarelo só no que merece atenção. Se
  tudo é destaque, nada é.
- **Não edite no workspace.** A mudança vai para o script, o script gera o JSON e o deploy publica.

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco, as páginas
do passo 1 e os números de controle do passo 3)
  profile do CLI ......... barony_free_edition
  catálogo ............... fde_desafio
  schema de origem ....... gold
  dashboard .............. Torre de Controle · Farol
  período inicial ........ 2026-01-01 a 2026-10-31
  fundo (60%) ............ Azul Casco #0E1A2B
  texto e dados (30%) .... Branco Vela #E9F1F5
  destaque (10%) ......... Amarelo Boia #FFC83D

Use as skills databricks-core, databricks-dabs e databricks-aibi-dashboards. Na
última, leia antes de escrever: 1-widget-specifications, a seção Heatmap de
2-advanced-widget-specifications, 3-filters, 4-examples, 7-dashboard-design e
8-dataset-measures. Sempre --profile barony_free_edition.

Contexto: bronze, silver, gold, testes e a causa dos defeitos estão no ar. O
dashboard SÓ LÊ a gold. NÃO mexa na raw, em nada que já existe em src/, no
pipeline nem no job fde_farol, e não rode o job.

1. scripts/gerar_dashboard.py (só biblioteca padrão do Python) gera
   src/dashboards/torre_controle.lvdash.json. Páginas em GRID_V1, 12 colunas, sem
   buracos. Consultas com nome de tabela PURO, sem catálogo nem schema.
   Cada página começa com um texto: a pergunta do dono como título e uma linha
   dizendo como ler. Textos, títulos e nomes de coluna em português; R$ em
   milhões nos gráficos de receita; nada de nome técnico na tela
   ("eletrica_eletronica" aparece como "Elétrica/eletrônica").

   Regras de cálculo, em todas as páginas:
   - taxa é SEMPRE soma ÷ soma, nunca média de taxas nem soma da coluna
     atingimento;
   - atingimento = SUM(receita_liquida só onde meta IS NOT NULL) / SUM(meta).
     Receita sem meta fica fora da divisão e aparece num cartão próprio;
   - "sem cadastro" não é escondido.

   Página 1 · Batemos a meta? (receita_meta_mensal)
   - cartões: receita total, atingimento, quanto faltou para a meta, receita sem
     meta
   - linha mensal: receita × meta, só onde há meta
   - mapa de calor canal × linha com o atingimento
   - tabela com as combinações de canal e linha: receita, meta, atingimento e
     diferença, da maior falta para a menor. É ela que mostra o número exato do
     mapa.

   Página 2 · Onde e para quem vendemos? (receita_cliente_mensal)
   - cartões: clientes ativos (cod_cliente distintos com receita, sem contar
     'sem cadastro'), pedidos, peso dos 10 maiores clientes na
     receita total (com o "sem cadastro" no total)
   - barras horizontais: receita por região e receita por segmento
   - tabela dos 15 maiores clientes: cliente, segmento, UF, receita e pedidos.
     Agrupe por cod_cliente: pode haver nomes iguais.

   Página 3 · Qual produto dá problema? (qualidade_produto_mensal e
   defeitos_por_causa)
   - cartões: defeitos, custo de reparo, defeitos por mil unidades vendidas,
     chamados em aberto
   - linha mensal de defeitos
   - barras horizontais: custo de reparo por causa
   - tabela por produto: linha, defeitos, defeitos por mil, custo, nota média
     (soma_notas ÷ qtd_notas) e dias para encerrar (soma ÷ qtd_encerrados), do
     maior custo para o menor
   - uma nota na página: "A taxa sobe mês a mês também porque os chamados são de
     produtos vendidos em meses anteriores. Compare produtos entre si, não o
     começo com o fim do período."

   Filtro de período (mes) em cada página, abrindo no período inicial dos
   parâmetros. Ele tem que afetar TODOS os widgets da página. Quando a consulta
   já vem agregada (10 maiores, 15 maiores, clientes distintos), use parâmetro de
   intervalo de datas no SQL e ligue o mesmo filtro a ele.

2. As cores, na regra 60-30-10, em uiSettings.theme, com o MESMO valor em light e
   dark:
   - canvasBackgroundColor: Azul Casco · widgetBackgroundColor: #16263B
   - fontColor: Branco Vela · widgetBorderColor: #2C425D (contorno discreto)
   - selectionColor: Amarelo Boia
   - visualizationColors: Branco Vela, Amarelo Boia e, só se um gráfico
     precisar de mais séries, tons intermediários entre o azul e o branco que
     apareçam bem sobre o fundo
   Nos gráficos: série principal em branco; amarelo só no destaque (a linha da meta, a
   barra de maior valor). Mapa de calor em degradê do amarelo (mais longe da meta)
   ao branco (mais perto). Sem vermelho nem outra cor fora da paleta.
   Nunca texto amarelo sobre branco, nem texto branco sobre amarelo: ficam ilegíveis.
   Sobre o amarelo, o texto é Azul Casco. Não ponha cor em cartão (counter): o
   Databricks não aceita.

3. Antes do deploy, rode TODAS as consultas do dashboard, em paralelo, com o
   período inicial (acrescente fde_desafio.gold. só no teste). Mostre quantas
   linhas cada uma trouxe e compare com os números de controle:
     receita total ........... R$ 938.939.714,21
     atingimento ............. 98,1%
     faltou para a meta ...... R$ 17.493.187,61
     receita sem meta ........ R$ 13.091.901,82
     clientes ativos ......... 360
     pedidos ................. 22.596
     peso dos 10 maiores ..... 38,2%
     defeitos ................ 7.961
     custo de reparo ......... R$ 2.706.598,40
     defeitos por mil ........ 20,45
     chamados em aberto ...... 335
   Se algum não bater, corrija a consulta, não o número. Se a raw tiver mudado
   desde 22/12/2026, recalcule direto da gold e me avise.

4. resources/torre_controle.dashboard.yml: recurso torre_controle, display_name
   "Torre de Controle · Farol", file_path para o JSON, warehouse_id
   ${var.warehouse_id}, dataset_catalog ${var.catalog}, dataset_schema gold,
   embed_credentials: false (cada pessoa vê com o próprio acesso às tabelas).

Rode e me mostre a saída:
  python scripts/gerar_dashboard.py
  databricks bundle validate --profile barony_free_edition
  databricks bundle deploy --profile barony_free_edition
  databricks bundle summary --profile barony_free_edition
O deploy já publica o dashboard. Confirme com databricks lakeview get-published
que ele está publicado e sem credencial embutida.

5. Confira a tela, não só o SQL: abra o dashboard no navegador e veja as 3
   páginas. Todo gráfico tem que aparecer, sem mensagem de erro, com texto legível
   e os cartões iguais aos números de controle. Mude o período uma vez e veja se
   tudo na página acompanha. Se o navegador não estiver disponível ou pedir login,
   pare e me diga o que ficou sem conferir.

No fim: o link do dashboard e uma tabela com cada cartão, o valor esperado e o
valor na tela.
```

---

## O que conferir

`bundle summary` mostra o link. Com o período de janeiro a outubro de 2026:

| Página | Cartão | Valor |
|---|---|---|
| Batemos a meta? | Receita total | R$ 938,94 mi |
| | Atingimento | **98,1%** |
| | Faltou para a meta | R$ 17,49 mi |
| | Receita sem meta | R$ 13,09 mi |
| Onde e para quem? | Clientes ativos · pedidos | 360 · 22.596 |
| | Peso dos 10 maiores clientes | 38,2% |
| Qual produto? | Defeitos · custo de reparo | 7.961 · R$ 2,71 mi |
| | Defeitos por mil | 20,45 |
| | Chamados em aberto | 335 |

E o que cada gráfico tem que mostrar:

- **Mapa canal × linha:** as 16 combinações estão abaixo da meta. A mais longe é Cocção no Varejo Regional
  (94,0%); a que mais faltou em dinheiro é Cocção nos Grandes Varejistas (R$ 4,43 mi).
- **Regiões:** Sudeste R$ 407,9 mi, Nordeste 206,9, Sul 147,7, Centro-Oeste 105,6, Norte 66,0 e "sem
  cadastro" 4,8.
- **Maiores clientes:** Center Progresso S.A. em primeiro, com R$ 58,5 mi.
- **Causas:** elétrica/eletrônica em primeiro, com R$ 814,8 mil. Este valor depende da classificação da IA
  no prompt 3.
- **Maior taxa de defeito:** Lava e Seca 11kg, 38,88 por mil.

> *"O dono abre uma tela e vê: faltaram dois por cento da meta, em todos os canais e linhas. Dez clientes
> são 38% da receita. E o defeito que mais custa é elétrico. Toda segunda às 6h isso se atualiza
> sozinho."*

---

## Quem consegue abrir

O dashboard é publicado **sem credencial embutida**: quem abre precisa ter acesso às tabelas da gold e ao
SQL warehouse. Para mostrar a quem não tem esse acesso, seria preciso embutir a sua credencial
(`embed_credentials: true`), e aí todos com o link liberado veem os dados com a sua permissão. É uma
decisão sua, não um ajuste técnico.

---

## Como usar em outro projeto

1. Troque o bloco **PARÂMETROS DO PROJETO**, com as cores do cliente. Confira o contraste: a cor do texto e
   a do destaque precisam aparecer bem sobre o fundo.
2. Troque as páginas: uma por pergunta do dono, cada uma lendo a tabela da gold que a responde.
3. Meça os números de controle com SQL **antes** de pedir o dashboard. Sem eles não dá para saber se a tela
   está certa.

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| Atingimento de 99,5% em vez de 98,1% | Somou receita que não tem meta | Só linhas com `meta IS NOT NULL` no numerador |
| Atingimento muito abaixo de 98% | A meta de nov e dez entrou na soma | Confira se o filtro de período chega à consulta |
| "no selected fields to visualize" | `fields[].name` diferente de `encodings.fieldName` | Os dois nomes têm que ser idênticos |
| "unsupported widget definition" num cartão | Cor no `value` do counter | Tire a cor: ela vem do `fontColor` do tema |
| Gráfico vazio ou `TABLE_OR_VIEW_NOT_FOUND` | Faltou `dataset_catalog` ou `dataset_schema` | Nome puro no SQL, catálogo e schema no yml |
| O filtro muda um gráfico e outro não | A consulta não tem `mes` nem o parâmetro | Ligue o filtro ao campo ou ao parâmetro de cada consulta |
| O mapa de calor sai azul, fora da paleta | As cores do degradê estão soltas no `colorRamp` | `"colors": {"start": ..., "end": ...}` dentro dele |
| O cartão mostra "7,96 mil" em vez de 7.961 | Formato `number` abrevia sozinho | `number-plain` com `"abbreviation": "none"` |
| Título e texto na mesma linha | `lines[]` é juntado sem quebra | Termine cada linha com `\n` |
| Tela clara, ou cores trocadas | Tema só com `light` ou só com `dark` | O mesmo valor nos dois |
| O deploy recusa: dashboard mudou no workspace | Alguém editou pela tela | Leve a mudança para o script, gere o JSON e só então use `--force` |
| Outra pessoa abre e não vê dados | Ela não tem acesso à gold | Dê acesso às tabelas, ou decida embutir a credencial |
| Causas não aparecem | A tarefa `causa_com_ia` não rodou | Rode o job (prompt 3) e recarregue |
