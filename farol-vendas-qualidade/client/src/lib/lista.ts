/** Busca, ordenação e resumo da lista de clientes em risco. Só contas, sem tela. */
import type { Cliente } from './dados';

export const SITUACAO: Record<string, string> = { parou: 'Parou', reduziu: 'Reduziu' };

export type Coluna =
  | 'nome_cliente'
  | 'situacao'
  | 'valor_perdido'
  | 'queda'
  | 'receita_antes'
  | 'receita_agora'
  | 'ultima_compra'
  | 'segmento'
  | 'uf'
  | 'nome_canal';

export interface Ordem {
  coluna: Coluna;
  crescente: boolean;
}

export const ORDEM_INICIAL: Ordem = { coluna: 'valor_perdido', crescente: false };

const COLUNAS_DE_NUMERO: Coluna[] = ['valor_perdido', 'queda', 'receita_antes', 'receita_agora'];

/** Quanto o cliente deixou de comprar, de 0 a 100. Quem parou é 100. */
export function queda({ receita_antes, valor_perdido }: Pick<Cliente, 'receita_antes' | 'valor_perdido'>): number {
  return receita_antes > 0 ? Math.min(100, (valor_perdido / receita_antes) * 100) : 0;
}

const semAcento = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function buscaPorNome(clientes: Cliente[], busca: string): Cliente[] {
  const procurado = semAcento(busca.trim());
  return procurado ? clientes.filter(({ nome_cliente }) => semAcento(nome_cliente).includes(procurado)) : clientes;
}

/** Clicar na coluna atual inverte. Coluna nova começa pelo maior número ou pela letra A. */
export function proximaOrdem(atual: Ordem, coluna: Coluna): Ordem {
  if (atual.coluna === coluna) return { coluna, crescente: !atual.crescente };
  return { coluna, crescente: !COLUNAS_DE_NUMERO.includes(coluna) };
}

export function ordena(clientes: Cliente[], { coluna, crescente }: Ordem): Cliente[] {
  const valor = (cliente: Cliente) => (coluna === 'queda' ? queda(cliente) : (cliente[coluna] ?? ''));
  return [...clientes].sort((a, b) => {
    const [x, y] = [valor(a), valor(b)];
    const diferenca =
      typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR');
    // Empate (todos os que pararam têm queda de 100%): o maior valor perdido vem antes.
    return (crescente ? diferenca : -diferenca) || b.valor_perdido - a.valor_perdido;
  });
}

export function resume(clientes: Cliente[]) {
  const grupo = (situacao: string) => {
    const lista = clientes.filter((cliente) => cliente.situacao === situacao);
    return { clientes: lista.length, perdido: lista.reduce((total, { valor_perdido }) => total + valor_perdido, 0) };
  };
  const parou = grupo('parou');
  const reduziu = grupo('reduziu');
  const perdido = parou.perdido + reduziu.perdido;
  const parte = (valor: number) => (perdido > 0 ? (valor / perdido) * 100 : 0);
  return {
    perdido,
    receitaAntes: clientes.reduce((total, { receita_antes }) => total + receita_antes, 0),
    parou: { ...parou, parte: parte(parou.perdido) },
    reduziu: { ...reduziu, parte: parte(reduziu.perdido) },
  };
}
