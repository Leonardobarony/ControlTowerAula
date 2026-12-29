# Prompt 6 · O app do Farol — o projeto ganha uma URL

**Entrega:** o app **`farol-vendas-qualidade`**, com o login do Databricks e três telas: **Clientes em risco**,
**Simulador da meta** e **Perguntar**, que traz o agente do prompt 5 para dentro do app.

> **O dashboard mostra o que aconteceu. O app ajuda a decidir o que fazer.**

---

## O que mostrar antes

O agente já disse que 57 clientes pararam ou compraram menos da metade. O dono pergunta: *"Quais? E se eu
recuperar metade deles, bato a meta de novembro?"* A primeira pergunta pede uma lista. A segunda pede uma conta
que muda quando ele mexe num número. Nem o dashboard nem o agente fazem bem as duas coisas.

`databricks apps list --profile barony_free_edition`: o curso informa limite de **3 apps** na conta gratuita. Se
já houver três, decida você qual apagar.

**Enquanto ele trabalha, você explica:**

- **Quando vale um app.** Para gráfico e filtro, o dashboard é mais simples. O app entra quando a pessoa precisa
  mexer num número e ver a consequência, ou reunir coisas diferentes numa tela.
- **O app é um usuário.** Ele roda como um *service principal*, um "usuário robô" que nasce sem acesso a nada. O
  acesso ao warehouse dá o computador, não o dado: a leitura de cada tabela precisa ser liberada.
- **Duas identidades.** Nas duas primeiras telas, o robô consulta. Em Perguntar, a consulta sai com o acesso de
  quem está logado.
- **O simulador mostra a conta.** O dono não aprova caixa-preta. A tela diz de onde vem cada número e o que é
  suposição.
- **O número chega como texto** do warehouse. `Number()` antes de qualquer conta.

---

## De onde vem cada tela

| Tela | Pergunta | Fonte | Quem consulta |
|---|---|---|---|
| Clientes em risco | Quem parou ou reduziu as compras? | `receita_cliente_mensal` | o robô do app |
| Simulador da meta | O que falta para bater novembro? | `mv_receita_meta` e a lista da primeira tela | o robô do app |
| Perguntar | Qualquer outra | agente Farol · Vendas e Qualidade | a pessoa logada |

**Cliente em risco** é quem comprou de agosto a outubro de 2025 e, nos mesmos meses de 2026, **parou** ou comprou
**menos da metade**. É a mesma regra do agente.

---

## O prompt

```
PARÂMETROS DO PROJETO (para usar em outro projeto, troque este bloco, as telas dos
passos 2 a 4 e os números de controle)
  profile do CLI ......... barony_free_edition
  catálogo e schema ...... fde_desafio.gold
  app .................... farol-vendas-qualidade (título: Farol · Vendas e Qualidade)
  pasta .................. farol-vendas-qualidade/, na RAIZ do repositório
  agente ................. Farol · Vendas e Qualidade
  hoje ................... 2026-10-31
  cores .................. Azul Casco #0E1A2B, Branco Vela #E9F1F5, Amarelo Boia #FFC83D

Use as skills databricks-core, databricks-apps e databricks-app-design. Leia antes de
escrever: platform-guide, metric-views, sql-queries, frontend, genie e testing (apps);
appkit-cheatsheet e genie-ai-trust (design). Antes de usar uma API do AppKit, confira
a assinatura com npx @databricks/appkit docs. Sempre --profile barony_free_edition.

Contexto: gold, metric views, job, dashboard e agente estão no ar. O app SÓ LÊ. NÃO
mexa em nada dentro de aula_control_tower/, exceto o README no passo 7, nem em outro
app que já exista no workspace. Leitura direto no SQL warehouse, sem Lakebase.

1. Crie o app na raiz do repositório, fora de aula_control_tower/ (lá dentro, o deploy
   do bundle enviaria também os arquivos do app):
   - confira o limite com databricks apps list. Se não couber, pare e me avise. Não
     apague app nenhum.
   - pegue o id do agente com databricks bundle summary, em aula_control_tower/, e
     confira as chaves com databricks apps manifest;
   - databricks apps init --name farol-vendas-qualidade --features analytics,genie
       --set analytics.sql-warehouse.id=fb882ab40e29c502
       --set genie.genie-space.id=<id do agente>
       --set "genie.genie-space.name=Farol · Vendas e Qualidade"
       --package-manager npm --run none --profile barony_free_edition
   - o modelo pode vir com o escopo antigo dashboards.genie em databricks.yml: troque
     por genie;
   - apague as telas e consultas de exemplo. Não mude a versão do AppKit;
   - confira que .env, node_modules e .databricks estão no .gitignore: o repositório é
     público.

2. Os dados
   - client/src/lib/periodo.ts: HOJE num lugar só. Dele saem o próximo mês, o mesmo mês
     do ano passado, os últimos 3 meses e os mesmos 3 meses do ano passado. Nenhuma
     outra data escrita no código e nunca a data do sistema.
   - config/queries/clientes_em_risco.sql, com as datas como parâmetros, lendo
     fde_desafio.gold.receita_cliente_mensal (tabela, não a metric view: a regra
     compara dois períodos por cliente). Sem 'sem cadastro'. Uma linha por cliente:
     código, nome, segmento, UF, canal, receita antes, receita agora, valor perdido,
     situação ('parou' ou 'reduziu') e último mês com compra. Só quem comprou antes e
     agora tem menos da metade. Do maior valor perdido para o menor.
   - config/metric-views/definitions.json: mv_receita_meta, executor
     app_service_principal. Leia com useMetricView: receita e meta por mês.
   - As telas 1 e 2 usam a MESMA consulta de clientes. Não repita a regra.
   - Rode o typegen antes de escrever as telas. Number() em todo valor numérico.

3. Tela Clientes em risco (a inicial)
   - Título com a mensagem: "57 clientes pararam ou reduziram as compras", com o número
     vindo dos dados. Embaixo, o período e a regra em uma linha.
   - Cartões: clientes em risco, pararam, compraram menos da metade, valor perdido no
     trimestre.
   - Filtros por segmento, estado, canal e situação. Os cartões acompanham o filtro, e a
     tela diz quando há filtro ligado.
   - Tabela: cliente, segmento, UF, canal, antes, agora, perdido, última compra. A
     situação aparece por escrito, não só por cor.

4. Tela Simulador da meta
   - Referências no topo: meta de novembro de 2026, receita de novembro de 2025 e
     receita de outubro de 2026.
   - Dois controles:
     a) crescimento sobre novembro de 2025, de 0% a 40%, passo de 0,1 ponto. Começa no
        ritmo dos últimos 3 meses (receita de ago-out/2026 ÷ ago-out/2025 − 1),
        arredondado para uma casa;
     b) quanto recuperar dos clientes em risco, de 0% a 100%, passo de 1 ponto. Começa
        em 0%.
   - A conta, numa função pura em client/src/lib/simulador.ts, com teste:
       base        = receita de nov/2025 × (1 + crescimento)
       recuperação = valor perdido no trimestre ÷ 3 × percentual recuperado
       resultado   = base + recuperação
       diferença   = resultado − meta
   - Resultado em destaque: "Faltam R$ X" ou "Passa da meta em R$ X", e uma barra
     com base, recuperação e a linha da meta.
   - "Como a conta é feita", sempre visível: as quatro linhas acima com os valores do
     momento, e as suposições:
       · é uma simulação, não uma previsão;
       · supõe que o mês de novembro cresce no mesmo ritmo em todos os canais;
       · supõe que o cliente recuperado volta à média mensal de ago-out/2025, e que essa
         recuperação não está no crescimento escolhido acima.
   - Um botão para voltar aos valores iniciais. O filtro da tela 1 não vale aqui.

5. Tela Perguntar
   - Use o hook useGenieChat com alias default, e não o GenieChat pronto, que tem textos
     fixos em inglês. A área da conversa tem altura definida. As quatro perguntas do dono
     aparecem como sugestão.
   - Os cinco itens da genie-ai-trust, em português: quem está logado (rota
     /api/whoami), o SQL de cada resposta à vista, o andamento, o aviso "Resposta gerada
     por IA. Confira o SQL antes de decidir." e a frase "As consultas usam o seu acesso
     aos dados".
   - user_api_scopes com genie (dashboards.genie é o nome antigo).

   Em todas as telas: português do Brasil, R$ em milhões ou mil conforme o tamanho,
   carregando, vazio e erro tratados, e uso no celular. Cores nos tokens do tema: azul
   de fundo, branco no texto e nos dados, amarelo só no destaque. O tema do AppKit usa
   :root:not(.light) quando o computador está no modo escuro: use um seletor mais forte
   (:root.dark:not(.light)) e teste nos dois modos. Texto sobre amarelo é
   azul. Menu com as três telas.

6. Valide no computador:
   - testes com vitest para a conta do simulador, as datas e a formatação. Se o modelo
     trouxer tests/smoke.spec.ts, atualize para as três telas;
   - typecheck, lint, testes e databricks apps validate --profile barony_free_edition;
   - rode o app local (no Windows, npm run dev falha: use o Git Bash com
     NODE_ENV=development npx tsx --tsconfig ./tsconfig.server.json
     --env-file-if-exists=./.env ./server/server.ts), abra no navegador e compare com os números de controle:
       clientes em risco ....... 57 (14 pararam, 43 reduziram)
       valor perdido ........... R$ 12.506.591,97 no trimestre
       maior valor perdido ..... Grupo Cerrado Ltda, R$ 907.315,87
       por segmento ............ Médio 27, Pequeno 30
       por canal ............... Varejo Regional 30, Revendas Autorizadas 27
       meta de novembro ........ R$ 136.935.000,00
       receita de nov/2025 ..... R$ 115.447.392,41
       crescimento inicial ..... 18,2%
     e com o simulador:
       18,2% e 0% .............. faltam R$ 476 mil
       18,2% e 50% ............. passa em R$ 1,61 mi
       18,2% e 12% ............. passa: é o menor percentual inteiro que bate a meta
       10,0% e 100% ............ faltam R$ 5,77 mi
     Se algum não bater, corrija o app, não o número. Se a gold tiver mudado desde
     29/12/2026, recalcule com SQL e me avise.

   PARE AQUI: me mostre as três telas e a comparação, e espere o meu ok para publicar e
   dar a permissão de leitura.

7. Publique, nesta ordem, dentro de farol-vendas-qualidade/:
   - databricks bundle deploy --profile barony_free_edition (cria o app e o robô dele). A
     montagem falha com INSUFFICIENT_PERMISSIONS nesta primeira vez: o robô ainda não lê
     nada. É esperado, siga em frente;
   - scripts/conceder_acesso.py (só biblioteca padrão): lê o service_principal_client_id
     com databricks apps get e dá ao robô USE CATALOG em fde_desafio, USE SCHEMA em
     fde_desafio.gold e SELECT SÓ em receita_cliente_mensal e mv_receita_meta. Nada de
     SELECT no schema inteiro. Mostre SHOW GRANTS dos dois objetos;
   - databricks apps deploy --profile barony_free_edition. Me mostre a URL.

   Depois:
   - abra a URL no navegador e confira de novo as três telas. Em Perguntar, faça
     "Batemos a meta?" e veja se dá 98,1%. Se pedir login ou autorização, pare e me
     avise: quem autoriza sou eu;
   - rode databricks bundle run fde_farol --only metricas_governadas, em
     aula_control_tower/, e mostre SHOW GRANTS de mv_receita_meta outra vez. O job
     roda toda segunda e a permissão precisa continuar lá. CREATE OR REPLACE VIEW apaga
     as permissões da metric view, e COPY * não é aceito nela: metricas.sql deve usar
     CREATE VIEW IF NOT EXISTS e ALTER VIEW. Se não usar, pare e me avise;
   - atualize os dois READMEs: o app, quem consegue abrir, como publicar e, em
     Manutenção, a data HOJE em client/src/lib/periodo.ts. Não faça commit.

No fim: a URL e uma tabela com cada número de controle, o valor esperado e o valor na
tela publicada.
```

---

## O que conferir

- **Clientes em risco:** 57 clientes, R$ 12,51 mi a menos no trimestre. No topo, Grupo Cerrado Ltda, que caiu de
  R$ 1,74 mi para R$ 0,84 mi. Nenhum Key Account na lista.
- **Simulador, como abre:** crescendo 18,2%, novembro daria R$ 136,46 mi para uma meta de R$ 136,94 mi. **Faltam
  R$ 0,48 mi.**
- **Simulador, com 12% de recuperação:** passa da meta. Com 50%, passa em R$ 1,61 mi.
- **Perguntar:** *"Batemos a meta?"* responde 98,1%, igual ao dashboard. Na primeira visita, o Databricks pede
  autorização para o app consultar o Genie em seu nome. Autorize uma vez.
- **Acesso do robô:** `SHOW GRANTS` mostra `SELECT` só nos dois objetos.

Na segunda tela, leia as suposições em voz alta. O ritmo de 18,2% vem de três meses, e novembro tem Black Friday:
o simulador mostra o tamanho do esforço, não o que vai acontecer.

> *"No ritmo atual, faltam 476 mil para bater novembro. Recuperar 12% do que esses 57 clientes deixaram de comprar
> resolve. O dono abre a lista, liga para os primeiros e já sabe quanto precisa conseguir."*

---

## Quem consegue abrir

O app exige login no workspace, e a pessoa precisa de permissão no app. **As duas primeiras telas mostram os dados
a qualquer pessoa que abrir o app**, porque quem consulta é o robô. Em Perguntar, cada um precisa também de acesso
ao agente, às fontes que ele lê e ao warehouse. Compartilhar é uma decisão sua.

A conta gratuita tem cota de uso. Se ela acabar, o Databricks desliga o compute até a cota voltar, e o app para
junto. Os dados não se perdem. Se não estiver usando, pare o app com
`databricks apps stop farol-vendas-qualidade`.

---

## Como usar em outro projeto

1. Troque o bloco **PARÂMETROS DO PROJETO**.
2. Escolha a decisão que o app ajuda a tomar. Se for só olhar número, fique no dashboard.
3. Uma tela com a lista de onde agir, uma com a conta do que acontece se agir, e o agente para o resto.
4. Escreva a conta do simulador e as suposições **antes** de pedir a tela, com resultados calculados por fora.

---

## Se der errado

| Sintoma | Causa | Correção |
|---|---|---|
| `reached the maximum limit of ... apps` | Limite de apps da conta | Decida você qual app apagar, ou use um que já existe |
| O deploy do app falha com `INSUFFICIENT_PERMISSIONS` | O robô ainda não lê a gold | Rode `scripts/conceder_acesso.py` e `databricks apps deploy` de novo |
| O Simulador parou depois de segunda-feira | Um `CREATE OR REPLACE VIEW` recriou a metric view e apagou a permissão | Rode `conceder_acesso.py` e use `ALTER VIEW` em `metricas.sql` |
| Funciona no computador e falha publicado | No computador ele usa o seu acesso; publicado, o do robô | Confira `SHOW GRANTS` dos dois objetos |
| As cores ficam pretas em alguns computadores | O modo escuro do sistema venceu o tema | Seletor `:root.dark:not(.light)` no `index.css` |
| Valores grudados ou `NaN` | O número veio como texto | `Number()` antes da conta |
| Mostra 349 clientes em vez de 57 | Faltou a regra de menos da metade | Confira o filtro em `clientes_em_risco.sql` |
| O simulador começa em 18,6% | Usou o crescimento que falta, não o ritmo atual | Receita de ago-out/2026 ÷ ago-out/2025 − 1 |
| Perguntar responde `does not have required scopes: genie` | Faltou a permissão de API | `user_api_scopes` com `genie` e publique de novo |
| Perguntar não aparece ou fica sem altura | A área do chat não tem altura | Defina a altura do bloco em volta da conversa |
| `pnpm is unavailable` ao criar o app | O modelo usa pnpm por padrão | `--package-manager npm` |
| `'NODE_ENV' não é reconhecido` | O `npm run dev` do modelo não roda no Windows | Rode pelo Git Bash, com o comando do passo 6 |
| O app foi criado, mas está parado | Só o `bundle deploy` rodou | `databricks apps deploy` |
| Chegou mês novo e o app ainda fala de novembro | HOJE está fixo no código | Atualize `client/src/lib/periodo.ts` e publique de novo |
