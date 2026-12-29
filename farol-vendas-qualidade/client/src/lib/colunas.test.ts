import { expect, it } from 'vitest';
import { nomeDaColuna, valorDaCelula } from './colunas';

it.each([
  ['falta_para_meta', 'Falta para a meta'],
  ['receita_sem_meta', 'Receita sem meta'],
  ['nome_canal', 'Canal'],
  ['atingimento', 'Atingimento'],
])('nomeDaColuna(%s)', (coluna, esperado) => expect(nomeDaColuna(coluna)).toBe(esperado));

it.each([
  ['0.981456', 'numeric', 'atingimento', '98,1%'],
  ['98.1', 'numeric', 'atingimento', '98,1'],
  ['-1', 'numeric', 'variacao', '-100,0%'],
  ['17493187.61', 'numeric', 'falta_para_meta', '17.493.187,61'],
  ['2026', 'numeric', 'ano', '2026'],
  ['2026-10-01', 'date', 'mes', 'out/2026'],
  ['Sudeste', 'string', 'regiao', 'Sudeste'],
  [null, 'numeric', 'clientes', ''],
])('valorDaCelula(%s, %s, %s)', (valor, categoria, coluna, esperado) =>
  expect(valorDaCelula(valor, categoria, coluna)).toBe(esperado)
);
