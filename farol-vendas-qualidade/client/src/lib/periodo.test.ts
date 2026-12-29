import { describe, expect, it } from 'vitest';
import { calculaPeriodo, mesCurto, nomePeriodo } from './periodo';

describe('calculaPeriodo', () => {
  it('com hoje em 31/10/2026', () => {
    expect(calculaPeriodo('2026-10-31')).toEqual({
      mesAtual: '2026-10-01',
      proximoMes: '2026-11-01',
      proximoMesAnoPassado: '2025-11-01',
      agoraInicio: '2026-08-01',
      agoraFim: '2026-10-01',
      antesInicio: '2025-08-01',
      antesFim: '2025-10-01',
    });
  });

  it('quando o período vira o ano', () => {
    const p = calculaPeriodo('2026-12-31');
    expect(p.proximoMes).toBe('2027-01-01');
    expect(p.proximoMesAnoPassado).toBe('2026-01-01');
    expect(calculaPeriodo('2027-01-31').agoraInicio).toBe('2026-11-01');
  });
});

describe('textos', () => {
  it('escreve o mês e o período em português', () => {
    expect(mesCurto('2026-11-01')).toBe('nov/2026');
    expect(nomePeriodo('2026-08-01', '2026-10-01')).toBe('agosto a outubro de 2026');
    expect(nomePeriodo('2026-11-01', '2027-01-01')).toBe('novembro de 2026 a janeiro de 2027');
  });
});
