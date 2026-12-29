/** Nome e valor das colunas que o agente devolve, do jeito que se lê. */
import { percentual } from './formato';
import { mesCurto } from './periodo';

const NOMES: Record<string, string> = {
  mes: 'Mês',
  uf: 'UF',
  regiao: 'Região',
  nome_canal: 'Canal',
  nome_cliente: 'Cliente',
  nome_produto: 'Produto',
  linha_produto: 'Linha',
  clientes_ativos: 'Clientes ativos',
  meta_ate_hoje: 'Meta até hoje',
  falta_para_meta: 'Falta para a meta',
  custo_reparo: 'Custo de reparo',
  variacao: 'Variação',
};

/** Vêm como fração (0,98). Um valor maior já veio em porcentagem, e fica como está. */
const FRACOES = ['atingimento', 'variacao', 'peso_da_causa'];
const MAIOR_FRACAO = 2;

export function nomeDaColuna(coluna: string): string {
  const chave = coluna.toLowerCase();
  const texto = NOMES[chave] ?? chave.replaceAll('_', ' ').trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function valorDaCelula(valor: unknown, categoria: string, coluna: string): string {
  if (typeof valor !== 'string' && typeof valor !== 'number') return '';
  const chave = coluna.toLowerCase();
  if (chave === 'mes' && /^\d{4}-\d{2}-01/.test(String(valor))) return mesCurto(String(valor));
  // O ano é número, mas não leva ponto de milhar.
  if (categoria !== 'numeric' || chave === 'ano' || valor === '') return String(valor);
  const numero = Number(valor);
  if (FRACOES.includes(chave) && Math.abs(numero) <= MAIOR_FRACAO) return percentual(numero * 100);
  return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}
