import { useAnalyticsQuery, useMetricView } from '@databricks/appkit-ui/react';
import { sql } from '@databricks/appkit-ui/js';
import { useMemo } from 'react';
import { PERIODO } from './periodo';

const PARAMETROS = {
  antes_inicio: sql.date(PERIODO.antesInicio),
  antes_fim: sql.date(PERIODO.antesFim),
  agora_inicio: sql.date(PERIODO.agoraInicio),
  agora_fim: sql.date(PERIODO.agoraFim),
};

/** Fonte única da lista de risco: as telas 1 e 2 leem daqui. */
export function useClientesEmRisco() {
  const consulta = useAnalyticsQuery('clientes_em_risco', PARAMETROS);
  const clientes = useMemo(
    () =>
      consulta.data?.map((linha) => ({
        ...linha,
        receita_antes: Number(linha.receita_antes),
        receita_agora: Number(linha.receita_agora),
        valor_perdido: Number(linha.valor_perdido),
      })) ?? null,
    [consulta.data]
  );
  return { ...consulta, clientes };
}

export type Cliente = NonNullable<ReturnType<typeof useClientesEmRisco>['clientes']>[number];

export function somaPerdido(clientes: Cliente[]): number {
  return clientes.reduce((total, cliente) => total + cliente.valor_perdido, 0);
}

export interface Referencias {
  meta: number;
  receitaAnoPassado: number;
  receitaMesAtual: number;
  receitaAntes: number;
  receitaAgora: number;
}

/** Receita e meta por mês, pela metric view, e os números que o simulador usa. */
export function useReferencias() {
  const consulta = useMetricView('receita_meta', {
    measures: ['receita', 'meta'],
    dimensions: ['mes'],
    filter: {
      and: [
        { member: 'mes', operator: 'gte', values: [PERIODO.antesInicio] },
        { member: 'mes', operator: 'lte', values: [PERIODO.proximoMes] },
      ],
    },
  });

  const referencias = useMemo((): Referencias | null => {
    if (!consulta.data) return null;
    const meses = consulta.data.map((linha) => ({
      mes: (linha.mes ?? '').slice(0, 10),
      receita: Number(linha.receita ?? 0),
      meta: Number(linha.meta ?? 0),
    }));
    const doMes = (mes: string) => meses.find((linha) => linha.mes === mes);
    const soma = (inicio: string, fim: string) =>
      meses.filter(({ mes }) => mes >= inicio && mes <= fim).reduce((total, { receita }) => total + receita, 0);

    const resultado = {
      meta: doMes(PERIODO.proximoMes)?.meta ?? 0,
      receitaAnoPassado: doMes(PERIODO.proximoMesAnoPassado)?.receita ?? 0,
      receitaMesAtual: doMes(PERIODO.mesAtual)?.receita ?? 0,
      receitaAntes: soma(PERIODO.antesInicio, PERIODO.antesFim),
      receitaAgora: soma(PERIODO.agoraInicio, PERIODO.agoraFim),
    };
    // Sem um destes números a conta sairia errada: melhor avisar do que simular com zero.
    return Object.values(resultado).every((valor) => valor > 0) ? resultado : null;
  }, [consulta.data]);

  return { ...consulta, referencias };
}
