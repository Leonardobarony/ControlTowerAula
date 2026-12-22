# Prompt 2 · Gold — o produto de dados e as perguntas do dono

**Entrega:** a gold no mesmo pipeline `fde_medalhao`, com três tabelas (`receita_meta_mensal`,
`receita_cliente_mensal` e `qualidade_produto_mensal`), e a tarefa `testes_de_qualidade`, que quebra
o job se algo estiver errado. **Deploy nº 3.**

> **A silver só tipou. É aqui que as regras de negócio entram, escritas num lugar só.**

---

## O que mostrar antes

A lógica da gold é de trás para frente. Escreva no quadro:

```
pergunta do dono → KPI → grão → tabela gold → silver que ela lê
"batemos a meta?"              → receita, atingimento   → mês × canal × linha   → receita_meta_mensal
"onde e para quem vendemos?"   → receita, pedidos       → mês × cliente × canal → receita_cliente_mensal
"qual produto dá problema?"    → defeitos por mil, custo → mês × produto        → qualidade_produto_mensal
```

E a pergunta que a turma tem que responder antes do prompt: **quanto vendemos?** Somar direto da
silver dá um número, e ele está errado:

```sql
-- 1 · a soma direta: R$ 2.203,48 milhões
SELECT ROUND(SUM(quantidade * preco_unitario - valor_desconto) / 1e6, 2) AS soma_direta
FROM fde_desafio.silver.vendas;

-- 2 · sem duplicata, só faturado e só quantidade positiva: R$ 2.020,11 milhões
WITH v AS (
  SELECT DISTINCT id_pedido, nr_item, dt_venda, cod_cliente, cod_produto, cod_canal,
         quantidade, preco_unitario, valor_desconto, status_pedido
  FROM fde_desafio.silver.vendas)
SELECT ROUND(SUM(quantidade * preco_unitario - valor_desconto) / 1e6, 2) AS receita_liquida
FROM v WHERE lower(trim(status_pedido)) IN ('faturado', 'fat.') AND quantidade > 0;
-- R$ 183 milhões de diferença: venda repetida, cancelada e devolvida contada como receita

-- 3 · contar linhas de chamado também engana: 40.048 linhas, 19.987 chamados
SELECT COUNT(*) AS linhas, COUNT(DISTINCT id_chamado) AS chamados FROM fde_desafio.silver.chamados;
```

**Enquanto ele trabalha, você explica:**

- **A regra de negócio mora num arquivo só.** O que é receita, o que é defeito, qual versão do
  chamado vale: tudo em `00-tratamento.sql`. As três tabelas leem dali, então não há como uma
  somar diferente da outra.
- **Taxa não se soma nem se tira média.** A tabela guarda as partes (receita e meta, defeitos e
  unidades); a divisão acontece na consulta: `SUM(defeitos) / SUM(unidades_vendidas)`.
- **O que não tem cadastro aparece.** O `SKU-9901` e as vendas sem cliente válido viram "sem
  cadastro". Com um `JOIN` comum, R$ 11,8 milhões sumiriam sem erro nenhum.
- **Uma tabela por pergunta, nem uma a mais.** O tratamento é visão temporária: existe só dentro
  do pipeline, ninguém consulta por engano.
- **Teste que quebra o job.** `raise_error()` dentro de `CASE WHEN`. Quebrar o job avisa que há
  número errado antes de alguém tomar decisão com ele.

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco, as regras
do passo 1 e as tabelas do passo 2)
  profile do CLI ......... barony_free_edition
  catálogo ............... fde_desafio
  schema de origem ....... silver
  schema de destino ...... gold
  pipeline ............... fde_medalhao
  job .................... fde_farol
  hoje ................... 2026-10-31 (última venda da base)

Use as skills databricks-core, databricks-dabs, databricks-pipelines e
databricks-jobs. Na databricks-pipelines, leia antes de escrever: sql-basics,
materialized-view-sql, temporary-view-sql, expectations-sql e parameters-sql.
Na databricks-jobs, leia tasks/sql-file.md.
Sempre --profile barony_free_edition.

Contexto: a bronze e a silver estão no ar no pipeline fde_medalhao. A silver SÓ
TIPOU: ainda tem venda duplicada, várias versões do mesmo chamado, status com
grafias diferentes e quantidade negativa. Tratar isso é trabalho DESTE prompt.
NÃO mexa na raw, em src/bronze/, src/silver/ nem src/conferencia/, não crie nem
apague catálogo ou schema, e não faça full refresh.

Agora a gold, no MESMO pipeline: acrescente o glob ../src/gold/** em libraries.
O "hoje" é fixo: variável hoje no databricks.yml (default "2026-10-31"), passada
ao pipeline em parameters: hoje: ${var.hoje} e lida no SQL com
CAST(:hoje AS DATE). Nunca current_date().
Nomes: o schema padrão do pipeline é bronze, então escreva SEMPRE silver.<tabela>
e gold.<tabela>; só as visões temporárias vão sem schema. Não escreva o catálogo
no SQL do pipeline. CREATE OR REFRESH MATERIALIZED VIEW, nunca CREATE OR
REPLACE. COMMENT em toda tabela, dizendo o grão e o que não se pode somar.

1. src/gold/00-tratamento.sql — as regras de negócio, em CREATE TEMPORARY VIEW.
   - produtos_atuais: uma linha por cod_produto, a de maior dt_atualizacao.
     linha_produto em 4 nomes: compare por lower(trim()) sem acento e devolva
     'Refrigeração', 'Lavanderia', 'Cocção' ou 'Portáteis'.
     EXPECT linha_produto IS NOT NULL, FAIL UPDATE.
   - clientes_atuais: uma linha por cod_cliente (ignore o cadastro sem código);
     no empate de dt_atualizacao, prefira o nome que NÃO está em CAIXA ALTA.
     trim no nome, UF em maiúsculas, regiao de silver.regioes por LEFT JOIN
     (a UF 'XX' não existe: regiao = 'sem cadastro').
   - canais_atuais: uma linha por cod_canal.
   - metas_tratadas: uma linha por mês, canal e linha (com a mesma linha
     padronizada). Meta <= 0 é erro de digitação: trate como sem meta (não
     entra na visão).
   - vendas_tratadas: só venda FATURADA, um registro por item:
       a) SELECT DISTINCT das colunas de negócio (sem _arquivo_origem e
          _ingerido_em, que podem diferir entre cópias);
       b) só lower(trim(status_pedido)) IN ('faturado', 'fat.'). Cancelado,
          devolvido e XPTO ficam fora;
       c) mes = dia 1º do mês de dt_venda; sem data, o mês do id_pedido:
          to_date(substr(id_pedido, 5, 6), 'yyyyMM');
       d) cod_canal = substr(id_pedido, 12, 3) (o canal 'C9' não existe; no
          resto da base o canal do pedido é igual ao da coluna);
       e) cliente ou produto fora do cadastro: LEFT JOIN, e cod_cliente /
          linha_produto = 'sem cadastro'. O cod_produto original fica;
       f) entra_na_receita = quantidade preenchida e > 0;
          receita_liquida = quantidade * preco_unitario - valor_desconto só
          quando entra_na_receita; senão NULL. A linha NÃO é descartada.
     EXPECT mes IS NOT NULL e cod_canal IN ('C01','C02','C03','C04'), FAIL UPDATE.
   - chamados_atuais: a última versão de cada id_chamado (row_number por
     dt_atualizacao DESC, dt_encerramento DESC NULLS LAST).
     defeito = lower(trim(tipo_chamado)) <> 'instalação'.
     nota_valida = a nota só se estiver entre 1 e 5; senão NULL.

2. As três tabelas, um arquivo cada:
   src/gold/01-receita-meta-mensal.sql → gold.receita_meta_mensal
     Grão: mês × canal × linha. FULL JOIN de vendas_tratadas (agregada) com
     metas_tratadas, para não perder meta sem venda nem venda sem meta.
     Colunas: mes, cod_canal, nome_canal, linha_produto, receita_liquida, meta,
     diferenca (receita - meta), atingimento (try_divide, 4 casas), itens,
     itens_fora_da_receita. Mês depois de hoje: receita_liquida NULL (ainda não
     aconteceu), não zero.
   src/gold/02-receita-cliente-mensal.sql → gold.receita_cliente_mensal
     Grão: mês × cliente × canal. Colunas: mes, cod_cliente, nome_cliente,
     segmento, uf, regiao, cod_canal, nome_canal, receita_liquida, itens,
     itens_fora_da_receita, pedidos (distintos, só itens que entram na
     receita). Cliente fora do cadastro: 'sem cadastro' nos textos.
   src/gold/03-qualidade-produto-mensal.sql → gold.qualidade_produto_mensal
     Grão: mês × produto. FULL JOIN das unidades vendidas (mês da venda) com os
     chamados (mês da abertura). Colunas: mes, cod_produto, nome_produto,
     linha_produto, categoria, unidades_vendidas, chamados, defeitos,
     instalacoes, em_aberto, custo_reparo, soma_notas, qtd_notas,
     soma_dias_para_encerrar, qtd_encerrados. NÃO grave taxa nem média: guarde
     as partes, e a consulta divide. Diga isso no COMMENT.
     Produto fora do cadastro (SKU-9901): 'sem cadastro' nos textos.
   Em cada tabela, EXPECT do grão preenchido (mes e as chaves IS NOT NULL),
   FAIL UPDATE.
São 3 tabelas na gold, nem uma a mais.

3. src/testes/testes.sql (sql_task no warehouse ${var.warehouse_id}, com os
   parâmetros catalog e hoje; use IDENTIFIER(:catalog || '.gold.<tabela>')).
   Um SELECT por teste, CASE WHEN <certo> THEN 'ok' ELSE raise_error('<qual teste,
   esperado e obtido>') END. O lado "esperado" é recalculado direto da silver,
   sem usar as visões do pipeline:
    1 receita total da receita_meta_mensal = receita recalculada da silver
    2 receita total da receita_cliente_mensal = a da receita_meta_mensal
    3 itens + itens_fora_da_receita = itens faturados distintos da silver, nas
      duas tabelas de receita
    4 meta total = metas positivas da silver, sem duplicata
    5 chamados da qualidade_produto_mensal = id_chamado distintos da silver
    6 unidades vendidas = soma das quantidades positivas faturadas da silver
    7 nenhuma das 3 tabelas repete o grão
    8 a receita só tem os 4 canais, e as linhas são as 4 mais 'sem cadastro'
    9 nenhum mês depois de hoje tem receita
   10 todo produto com venda que entra na receita ou com chamado está na
      qualidade_produto_mensal (o SKU-1099 está no cadastro mas não tem
      nenhum dos dois: não aparece, e está certo)

4. O job fde_farol: acrescente a tarefa testes_de_qualidade, depois de medalhao.
   conferencia_bronze continua como está. O agendamento continua PAUSED.

Trabalhe direto, sem testar cada SELECT antes do deploy: o EXPECT e os testes
são a conferência. Se algo falhar, leia o PRIMEIRO erro, corrija a regra (nunca
o teste nem o EXPECT) e rode de novo. Nunca dispare um run com outro ainda ativo:
o Free Edition tem limite de compute serverless (RESOURCE_EXHAUSTED).

Rode e me mostre a saída (só o medalhão e os testes; a raw não mudou):
  databricks bundle validate --profile barony_free_edition
  databricks bundle deploy --profile barony_free_edition
  databricks bundle run fde_farol --only medalhao,testes_de_qualidade --profile barony_free_edition
No fim, duas tabelas: cada tarefa, quanto tempo levou e o resultado; e os 10
testes, com esperado e obtido.
```

---

## O que conferir

```sql
-- pergunta 1 do dono: batemos a meta? Só até hoje (a meta de nov e dez/2026 ainda não venceu) e só
-- onde há meta: receita sem meta não tem com o que comparar
SELECT YEAR(mes) AS ano, ROUND(SUM(receita_liquida) / 1e6, 2) AS receita_mi, ROUND(SUM(meta) / 1e6, 2) AS meta_mi,
       ROUND(SUM(receita_liquida) / SUM(meta), 3) AS atingimento
FROM fde_desafio.gold.receita_meta_mensal
WHERE mes <= DATE'2026-10-31' AND meta IS NOT NULL GROUP BY 1 ORDER BY 1;
-- 2025: 1.079,48 × 1.086,25 (99,4%) | 2026: 925,85 × 943,34 (98,1%). Não batemos, e 2026 está pior.
-- sem o filtro da meta, 2026 daria 99,5%: R$ 13,09 mi de receita sem meta entrariam na conta

-- onde está o buraco em 2026
SELECT nome_canal, linha_produto, ROUND(SUM(receita_liquida) / SUM(meta), 3) AS atingimento,
       ROUND(SUM(diferenca) / 1e6, 2) AS diferenca_mi
FROM fde_desafio.gold.receita_meta_mensal
WHERE mes BETWEEN DATE'2026-01-01' AND DATE'2026-10-31' AND meta IS NOT NULL
GROUP BY ALL ORDER BY atingimento LIMIT 3;
-- Cocção nos três primeiros: Varejo Regional 0,940 · Revendas 0,949 · Grandes Varejistas 0,953

-- pergunta 2: onde vendemos?
SELECT regiao, ROUND(SUM(receita_liquida) / 1e6, 2) AS receita_mi
FROM fde_desafio.gold.receita_cliente_mensal GROUP BY 1 ORDER BY 2 DESC;
-- Sudeste 896,48 · Nordeste 442,67 · Sul 307,81 · Centro-Oeste 222,58 · Norte 138,75 · sem cadastro 11,82

-- pergunta 3: qual produto dá problema?
SELECT nome_produto, SUM(defeitos) AS defeitos, ROUND(1000 * SUM(defeitos) / SUM(unidades_vendidas), 2) AS por_mil,
       ROUND(SUM(custo_reparo) / 1e3, 0) AS custo_mil
FROM fde_desafio.gold.qualidade_produto_mensal GROUP BY 1 ORDER BY por_mil DESC LIMIT 5;
-- maior taxa: Lava e Seca 11kg, 25,75 por mil | maior custo: Lavadora 17kg, 2.148 defeitos e R$ 839 mil
```

Os números são os da raw de 22/12/2026. Linhas esperadas: `receita_meta_mensal` 456,
`receita_cliente_mensal` 6.517 e `qualidade_produto_mensal` 792.

> *"O dono perguntou se batemos a meta. Em 2026 faltaram quase dois por cento, e o pior é Cocção. Perguntou qual
> produto dá problema. Depende: a Lava e Seca quebra mais, a Lavadora 17kg custa mais. São duas
> decisões diferentes, e agora as duas têm número."*

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| Receita dá ~R$ 2.203 mi em vez de 2.020 | A tabela leu `silver.vendas` direto | Leia `vendas_tratadas` |
| Teste 1 falha por alguns milhões a menos | `JOIN` comum tirou o que não tem cadastro | `LEFT JOIN`, com 'sem cadastro' |
| Teste 2 falha, ou receita maior que a esperada | O cadastro tem mais de uma linha por código e o `JOIN` multiplicou | Use `clientes_atuais` e `produtos_atuais` (uma linha por código) |
| Teste 5 falha com o dobro de chamados | Contou todas as versões do chamado | `chamados_atuais`, com `row_number` por `id_chamado` |
| Atingimento de 2026 em 99,5% em vez de 98,1% | A receita sem meta entrou na conta | Filtre `meta IS NOT NULL` |
| Atingimento de 2026 muito abaixo de 98% | A soma da meta incluiu nov e dez, que ainda não aconteceram | Filtre `mes <= hoje` |
| Taxa de defeito absurda num mês | Defeito é do mês do chamado e unidade é do mês da venda | Compare períodos longos, não um mês isolado |
| Parâmetro `:hoje` não encontrado | Faltou `parameters` no pipeline (é recurso Beta) | Declare `parameters: hoje` no yml; se não for aceito, `configuration` com `hoje` e `DATE'${hoje}'` no SQL |
| Tabela não encontrada, ou lida da bronze | Nome sem schema: o padrão do pipeline é `bronze` | `silver.<tabela>` e `gold.<tabela>`, sempre |
| `window function inside an aggregate function` | `row_number()` e `SUM` no mesmo SELECT | CTE (ou visão) com a janela, depois a conta |
| `Failed to read dataset ... could not be resolved` | Erro numa tabela anterior do grafo | Leia o primeiro ERROR do evento, não o último |
| `RESOURCE_EXHAUSTED` | Dois runs ao mesmo tempo | Espere o run ativo terminar e rode uma vez só |
