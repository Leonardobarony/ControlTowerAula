import { expect, it } from 'vitest';
import type { Cliente } from './dados';
import { buscaPorNome, ordena, ORDEM_INICIAL, proximaOrdem, queda, resume } from './lista';

const cliente = (nome_cliente: string, receita_antes: number, receita_agora: number): Cliente => ({
  cod_cliente: nome_cliente,
  nome_cliente,
  segmento: 'Médio',
  uf: 'SP',
  nome_canal: 'Varejo Regional',
  receita_antes,
  receita_agora,
  valor_perdido: receita_antes - receita_agora,
  situacao: receita_agora <= 0 ? 'parou' : 'reduziu',
  ultima_compra: '2026-08-01',
});

const LISTA = [cliente('Órion', 100, 0), cliente('Casa União', 1000, 250), cliente('Bem Viver', 300, 0)];
const nomes = (lista: Cliente[]) => lista.map(({ nome_cliente }) => nome_cliente);

it('queda em porcentagem', () => expect(LISTA.map(queda)).toEqual([100, 75, 100]));

it('devolução depois de parar não passa de 100%', () => expect(queda(cliente('x', 100, -20))).toBe(100));

it('busca ignora acento, maiúscula e espaço nas pontas', () => {
  expect(nomes(buscaPorNome(LISTA, ' uniao '))).toEqual(['Casa União']);
  expect(buscaPorNome(LISTA, '  ')).toHaveLength(3);
  expect(buscaPorNome(LISTA, 'zzz')).toHaveLength(0);
});

it('começa pelo maior valor perdido', () =>
  expect(nomes(ordena(LISTA, ORDEM_INICIAL))).toEqual(['Casa União', 'Bem Viver', 'Órion']));

it('empate na queda: o maior valor perdido primeiro', () =>
  expect(nomes(ordena(LISTA, { coluna: 'queda', crescente: false }))).toEqual(['Bem Viver', 'Órion', 'Casa União']));

it('nome em ordem alfabética, com acento no lugar certo', () =>
  expect(nomes(ordena(LISTA, { coluna: 'nome_cliente', crescente: true }))).toEqual([
    'Bem Viver',
    'Casa União',
    'Órion',
  ]));

it('ordenar não muda a lista original', () => {
  ordena(LISTA, { coluna: 'nome_cliente', crescente: true });
  expect(nomes(LISTA)).toEqual(['Órion', 'Casa União', 'Bem Viver']);
});

it('clicar de novo inverte; coluna nova começa pelo maior número ou pela letra A', () => {
  expect(proximaOrdem(ORDEM_INICIAL, 'valor_perdido').crescente).toBe(true);
  expect(proximaOrdem(ORDEM_INICIAL, 'queda').crescente).toBe(false);
  expect(proximaOrdem(ORDEM_INICIAL, 'nome_cliente').crescente).toBe(true);
});

it('resume a perda por situação', () => {
  const resumo = resume(LISTA);
  expect(resumo.perdido).toBe(1150);
  expect(resumo.parou).toMatchObject({ clientes: 2, perdido: 400 });
  expect(resumo.reduziu).toMatchObject({ clientes: 1, perdido: 750 });
  expect(resumo.parou.parte + resumo.reduziu.parte).toBeCloseTo(100);
});

it('lista vazia não divide por zero', () => expect(resume([]).parou.parte).toBe(0));
