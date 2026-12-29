/** A conta do simulador. Percentuais em pontos: 18,2% é 18.2. */

export interface Entrada {
  receitaAnoPassado: number;
  meta: number;
  /** Receita que os clientes em risco deixaram de comprar, somada nos 3 meses. */
  valorPerdidoTrimestre: number;
  crescimentoPct: number;
  recuperacaoPct: number;
}

export interface Resultado {
  base: number;
  perdidoPorMes: number;
  recuperacao: number;
  resultado: number;
  diferenca: number;
}

export const CRESCIMENTO_MAXIMO = 40;

export function simula(entrada: Entrada): Resultado {
  const base = entrada.receitaAnoPassado * (1 + entrada.crescimentoPct / 100);
  const perdidoPorMes = entrada.valorPerdidoTrimestre / 3;
  const recuperacao = perdidoPorMes * (entrada.recuperacaoPct / 100);
  const resultado = base + recuperacao;
  return { base, perdidoPorMes, recuperacao, resultado, diferenca: resultado - entrada.meta };
}

/** Ritmo recente, com uma casa e dentro dos limites do controle. */
export function ritmoAtual(receitaAgora: number, receitaAntes: number): number {
  const pct = Math.round((receitaAgora / receitaAntes - 1) * 1000) / 10;
  return Math.min(CRESCIMENTO_MAXIMO, Math.max(0, pct));
}
