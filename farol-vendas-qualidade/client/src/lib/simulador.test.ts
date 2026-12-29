import { describe, expect, it } from 'vitest';
import { ritmoAtual, simula } from './simulador';

// Números de controle medidos na gold em 29/12/2026.
const gold = {
  receitaAnoPassado: 115447392.41,
  meta: 136935000,
  valorPerdidoTrimestre: 12506591.97,
};

describe('simula', () => {
  it.each([
    [18.2, 0, -476182.17],
    [18.2, 11, -17607.13],
    [18.2, 12, 24081.51],
    [18.2, 50, 1608249.82],
    [10, 100, -5774004.36],
    [0, 0, -21487607.59],
  ])('crescimento %s%% e recuperação %s%%', (crescimentoPct, recuperacaoPct, esperado) => {
    expect(simula({ ...gold, crescimentoPct, recuperacaoPct }).diferenca).toBeCloseTo(esperado, 1);
  });

  it('o resultado é a base mais a recuperação', () => {
    const r = simula({ ...gold, crescimentoPct: 18.2, recuperacaoPct: 50 });
    expect(r.resultado).toBeCloseTo(r.base + r.recuperacao, 2);
    expect(r.perdidoPorMes).toBeCloseTo(4168863.99, 2);
  });
});

describe('ritmoAtual', () => {
  it('arredonda para uma casa', () => expect(ritmoAtual(118.2277, 100)).toBe(18.2));
  it('não sai dos limites do controle', () => {
    expect(ritmoAtual(90, 100)).toBe(0);
    expect(ritmoAtual(200, 100)).toBe(40);
  });
});
