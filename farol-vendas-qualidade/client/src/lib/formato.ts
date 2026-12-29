/** Formatação em português. O warehouse manda número como texto: converta com Number() antes. */

const casas = (minimo: number, maximo: number) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: minimo, maximumFractionDigits: maximo });

const inteiro = casas(0, 0);
const umaCasa = casas(1, 1);
const duasCasas = casas(2, 2);

export const numero = (valor: number): string => inteiro.format(valor);
export const percentual = (valor: number): string => `${umaCasa.format(valor)}%`;

/** R$ 1,61 mi, R$ 476 mil ou R$ 850, conforme o tamanho. Com espaço que não quebra linha. */
export function reais(valor: number): string {
  if (valor < 0) return `-${reais(-valor)}`;
  if (valor >= 999_500) return `R$\u00a0${duasCasas.format(valor / 1e6)}\u00a0mi`;
  if (valor >= 1000) return `R$\u00a0${inteiro.format(valor / 1000)}\u00a0mil`;
  return `R$\u00a0${inteiro.format(valor)}`;
}
