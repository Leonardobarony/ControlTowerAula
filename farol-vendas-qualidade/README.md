# App Farol · Vendas e Qualidade

App do projeto [`aula_control_tower`](../aula_control_tower/README.md), feito com Databricks AppKit (React e
TypeScript). Só lê os dados: não grava nada.

- **Clientes em risco:** quem parou ou comprou menos da metade em relação aos mesmos meses do ano passado.
- **Simulador da meta:** quanto falta para a meta do próximo mês, com a conta à mostra. Não é previsão.
- **Perguntar:** o agente Farol · Vendas e Qualidade, com o SQL de cada resposta.

As duas primeiras telas consultam com o acesso do app. A tela Perguntar consulta com o acesso de quem está logado.

## Rodar no computador

Copie `.env.example` para `.env`, preencha e, no Git Bash:

```bash
npm install
NODE_ENV=development npx tsx --tsconfig ./tsconfig.server.json --env-file-if-exists=./.env ./server/server.ts
```

Abra http://localhost:8000. No Windows, `npm run dev` não funciona.

## Conferir

```bash
npm test
npm run lint
databricks apps validate --profile barony_free_edition
```

## Publicar

```bash
databricks apps deploy --profile barony_free_edition
```

Num workspace novo, o primeiro envio falha com `INSUFFICIENT_PERMISSIONS`, porque o usuário robô do app nasce
junto com ele e ainda não lê nada. Rode `python scripts/conceder_acesso.py` e publique de novo.

Quem abre precisa de permissão no app. As duas primeiras telas mostram os dados a qualquer pessoa que abrir.

## Visual

- **Amarelo é destaque, com um sentido por tela.** Em Clientes em risco, marca a situação: cheio para "Parou", contorno
  para "Reduziu". No simulador, marca a diferença e a linha da meta.
- O título de Clientes em risco é a conclusão, calculada dos dados e dos filtros. Não escreva números à mão nas telas.
- As cores ficam em `client/src/index.css`. Busca, ordenação e resumo da lista ficam em `client/src/lib/lista.ts`.

## Quando chegar um mês novo

Atualize `HOJE` em `client/src/lib/periodo.ts` e publique de novo. Todas as outras datas saem dela.
