/**
 * O "hoje" do projeto fica SÓ aqui. A base vai até outubro de 2026.
 * Quando chegar um mês novo, troque esta data (e a dos outros lugares: veja Manutenção
 * no README) e publique o app de novo. Nunca use a data do sistema.
 */
export const HOJE = '2026-10-31';

const NOMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Primeiro dia do mês que está `meses` à frente (ou atrás, se negativo) da data. */
export function somaMeses(data: string, meses: number): string {
  const [ano, mes] = data.split('-').map(Number);
  const total = ano * 12 + (mes - 1) + meses;
  const mesFinal = String((total % 12) + 1).padStart(2, '0');
  return `${Math.floor(total / 12)}-${mesFinal}-01`;
}

/** 2026-11-01 → "novembro de 2026" */
export function nomeMes(data: string): string {
  const [ano, mes] = data.split('-').map(Number);
  return `${NOMES[mes - 1]} de ${ano}`;
}

/** 2026-11-01 → "nov/2026" */
export function mesCurto(data: string): string {
  const [ano, mes] = data.split('-').map(Number);
  return `${NOMES[mes - 1].slice(0, 3)}/${ano}`;
}

/** "agosto a outubro de 2026", ou com os dois anos quando o período vira o ano. */
export function nomePeriodo(inicio: string, fim: string): string {
  if (inicio.slice(0, 4) !== fim.slice(0, 4)) return `${nomeMes(inicio)} a ${nomeMes(fim)}`;
  return `${NOMES[Number(inicio.slice(5, 7)) - 1]} a ${nomeMes(fim)}`;
}

/** Todas as datas que o app usa, calculadas a partir de um único "hoje". */
export function calculaPeriodo(hoje: string) {
  const mesAtual = somaMeses(hoje, 0);
  return {
    mesAtual,
    proximoMes: somaMeses(mesAtual, 1),
    proximoMesAnoPassado: somaMeses(mesAtual, -11),
    agoraInicio: somaMeses(mesAtual, -2),
    agoraFim: mesAtual,
    antesInicio: somaMeses(mesAtual, -14),
    antesFim: somaMeses(mesAtual, -12),
  };
}

export const PERIODO = calculaPeriodo(HOJE);
