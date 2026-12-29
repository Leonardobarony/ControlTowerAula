# Control Tower Aula

Projeto de estudo em Databricks. Arquivos brutos de vendas, metas e assistência técnica de uma empresa de
eletrodomésticos viram um dashboard, um agente que responde em português e um app para decidir o que fazer.

O projeto responde a quatro perguntas do dono da empresa:

| Pergunta | Resposta com os dados de janeiro a outubro de 2026 |
|---|---|
| **Batemos a meta?** | Não: 98,1% da meta. Faltaram R$ 17,5 milhões |
| **Onde e para quem vendemos?** | R$ 938,9 milhões para 360 clientes. O Sudeste é a maior região |
| **Qual produto dá problema?** | A Lava e Seca 11kg Inverter tem a maior taxa: 38,9 defeitos por mil unidades |
| **O que pode dar errado no próximo mês?** | 57 clientes pararam ou compraram menos da metade: R$ 12,5 milhões a menos em três meses |

## O que foi construído

| Entrega | Para que serve |
|---|---|
| **Dashboard** · Torre de Controle · Farol | Acompanhar meta, vendas e qualidade, uma página por pergunta |
| **Agente** · Farol · Vendas e Qualidade | Perguntar em português e receber o número, o período e o SQL usado |
| **App** · farol-vendas-qualidade | Ver os clientes em risco, simular a meta de novembro e conversar com o agente |

## Como funciona

```mermaid
flowchart LR
    raw[("Arquivos<br/>CSV e JSON")] --> bronze["Bronze<br/>cópia fiel"]
    bronze --> silver["Silver<br/>tipos corretos"]
    silver --> gold["Gold<br/>regras de negócio"]
    silver --> ia["Causa dos defeitos<br/>por IA"]
    gold --> mv["Metric views<br/>fórmula dos indicadores"]
    gold --> dash["Dashboard"]
    ia --> dash
    mv --> agente["Agente"]
    ia --> agente
    gold --> app["App"]
    mv --> app
    agente --> app
```

- **Tudo é código.** Pipeline, job, testes, dashboard, agente e app são publicados a partir deste repositório.
- **Atualização semanal.** Um job roda toda segunda-feira, às 6h, e testa os dados antes de atualizar as métricas.
- **"Hoje" é fixo em 31/10/2026**, o último dia com vendas. Os números não mudam com a data em que você abre.

## Onde está cada coisa

| Pasta | Conteúdo | Documentação |
|---|---|---|
| [`aula_control_tower`](aula_control_tower) | Pipeline, job, testes, metric views, dashboard e agente | [README](aula_control_tower/README.md) |
| [`farol-vendas-qualidade`](farol-vendas-qualidade) | App em React e TypeScript, com AppKit | [README](farol-vendas-qualidade/README.md) |
| [`aula_control_tower/llm`](aula_control_tower/llm) | Os prompts usados para construir cada etapa com o Claude Code | [Etapas](aula_control_tower/README.md#como-foi-construído) |

## Como rodar

Você precisa de um workspace Databricks com Unity Catalog e do Databricks CLI. Os arquivos de dados **não estão
neste repositório**.

1. Publique os dados, o dashboard e o agente: [Como rodar](aula_control_tower/README.md#como-rodar).
2. Publique o app, que depende do passo anterior: [Publicar](farol-vendas-qualidade/README.md#publicar).
