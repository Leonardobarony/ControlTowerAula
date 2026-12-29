import { expect, it } from 'vitest';
import { percentual, reais } from './formato';

it.each([
  [1608249.82, 'R$ 1,61 mi'],
  [476182.17, 'R$ 476 mil'],
  [-476182.17, '-R$ 476 mil'],
  [999_900, 'R$ 1,00 mi'],
  [850, 'R$ 850'],
  [0, 'R$ 0'],
])('reais(%s)', (valor, esperado) => {
  expect(reais(valor).replaceAll('\u00a0', ' ')).toBe(esperado);
});

it('percentual com uma casa', () => expect(percentual(18.2)).toBe('18,2%'));
