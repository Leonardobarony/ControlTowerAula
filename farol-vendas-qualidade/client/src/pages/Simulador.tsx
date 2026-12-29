import { Button, Card, Slider } from '@databricks/appkit-ui/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Cartao } from '@/components/Cartao';
import { Carregando, Erro, Vazio } from '@/components/Estados';
import { Titulo } from '@/components/Titulo';
import { somaPerdido, useClientesEmRisco, useReferencias } from '@/lib/dados';
import type { Referencias } from '@/lib/dados';
import { numero, percentual, reais } from '@/lib/formato';
import { mesCurto, nomeMes, nomePeriodo, PERIODO } from '@/lib/periodo';
import { CRESCIMENTO_MAXIMO, ritmoAtual, simula } from '@/lib/simulador';

const alvo = nomeMes(PERIODO.proximoMes);
const anoPassado = nomeMes(PERIODO.proximoMesAnoPassado);

const ATALHOS = [
  { nome: 'Ritmo atual', recuperacao: 0 },
  { nome: 'Recuperar 25%', recuperacao: 25 },
  { nome: 'Recuperar 50%', recuperacao: 50 },
];

/** Quem vem de Clientes em risco já chega com uma recuperação escolhida. */
function recuperacaoInicial(estado: unknown): number {
  const valor = (estado as { recuperacao?: unknown } | null)?.recuperacao;
  return ATALHOS.some(({ recuperacao }) => recuperacao === valor) ? Number(valor) : 0;
}

export function Simulador() {
  const receita = useReferencias();
  const risco = useClientesEmRisco();
  const erro = receita.error ?? risco.error;

  return (
    <div className="space-y-6">
      <Titulo
        titulo={`O que falta para bater a meta de ${alvo}?`}
        texto="Mexa nos controles e veja a diferença para a meta. É uma simulação, não uma previsão."
        acao={
          <Button asChild variant="outline">
            <Link to="/perguntar" state={{ pergunta: 'O que pode dar errado no próximo mês?' }}>
              Perguntar ao Farol
              <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
            </Link>
          </Button>
        }
      />
      {erro ? (
        <Erro detalhe={erro} />
      ) : receita.referencias && risco.clientes ? (
        <Conta
          referencias={receita.referencias}
          perdido={somaPerdido(risco.clientes)}
          clientes={risco.clientes.length}
        />
      ) : receita.loading || risco.loading ? (
        <Carregando warehouse={receita.warehouseStatus ?? risco.warehouseStatus} />
      ) : (
        <Vazio
          titulo="Faltam dados para simular"
          texto={`Confira na gold a meta de ${alvo} e a receita de ${anoPassado}.`}
        />
      )}
    </div>
  );
}

function Conta({ referencias, perdido, clientes }: { referencias: Referencias; perdido: number; clientes: number }) {
  const ritmo = ritmoAtual(referencias.receitaAgora, referencias.receitaAntes);
  const estado: unknown = useLocation().state;
  const [crescimento, setCrescimento] = useState(ritmo);
  const [recuperacao, setRecuperacao] = useState(recuperacaoInicial(estado));
  const { meta, receitaAnoPassado, receitaMesAtual } = referencias;
  const r = simula({
    receitaAnoPassado,
    meta,
    valorPerdidoTrimestre: perdido,
    crescimentoPct: crescimento,
    recuperacaoPct: recuperacao,
  });
  const bateu = r.diferenca >= 0;
  const crescimentoDaMeta = (meta / receitaAnoPassado - 1) * 100;

  return (
    <>
      <Card className="gap-6 px-6 py-6 shadow-none lg:grid lg:grid-cols-[auto_1fr] lg:items-center lg:gap-12">
        <div className="lg:min-w-72" aria-live="polite">
          <p className="text-muted-foreground">{bateu ? 'Passa da meta em' : 'Faltam'}</p>
          <p className="text-5xl font-medium text-destaque">{reais(Math.abs(r.diferenca))}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {reais(r.resultado)} simulados para uma meta de {reais(meta)}
          </p>
        </div>
        <Barra base={r.base} recuperacao={r.recuperacao} meta={meta} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="gap-6 px-6 py-6 shadow-none">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Atalhos">
            {ATALHOS.map((atalho) => {
              const ligado = crescimento === ritmo && recuperacao === atalho.recuperacao;
              return (
                <Button
                  key={atalho.nome}
                  variant={ligado ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={ligado}
                  onClick={() => {
                    setCrescimento(ritmo);
                    setRecuperacao(atalho.recuperacao);
                  }}
                >
                  {atalho.nome}
                </Button>
              );
            })}
          </div>
          <Controle
            nome={`Crescimento sobre ${mesCurto(PERIODO.proximoMesAnoPassado)}`}
            valor={crescimento}
            texto={percentual(crescimento)}
            maximo={CRESCIMENTO_MAXIMO}
            passo={0.1}
            ajuda={`O ritmo de ${nomePeriodo(PERIODO.agoraInicio, PERIODO.agoraFim)} foi ${percentual(ritmo)}.`}
            onChange={(valor) => setCrescimento(Math.round(valor * 10) / 10)}
          />
          <Controle
            nome="Quanto recuperar dos clientes em risco"
            valor={recuperacao}
            texto={`${numero(recuperacao)}%`}
            maximo={100}
            passo={1}
            ajuda={`Os ${numero(clientes)} clientes deixaram de comprar ${reais(r.perdidoPorMes)} por mês, em média.`}
            onChange={setRecuperacao}
          />
        </Card>

        <Card className="gap-2 px-6 py-6 shadow-none">
          <h2 className="text-lg font-medium">Como a conta é feita</h2>
          <dl className="divide-y">
            <Linha
              nome="Base"
              conta={`${reais(receitaAnoPassado)} de ${mesCurto(PERIODO.proximoMesAnoPassado)}, mais ${percentual(crescimento)}`}
              valor={reais(r.base)}
            />
            <Linha
              nome="Recuperação"
              conta={`${reais(perdido)} perdidos no trimestre ÷ 3 meses × ${numero(recuperacao)}%`}
              valor={reais(r.recuperacao)}
            />
            <Linha nome="Resultado" conta="Base mais recuperação" valor={reais(r.resultado)} />
            <Linha nome="Diferença" conta={`Resultado menos a meta de ${reais(meta)}`} valor={reais(r.diferenca)} />
          </dl>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Cartao
          titulo={`Meta de ${alvo}`}
          valor={reais(meta)}
          detalhe={`${percentual(crescimentoDaMeta)} acima de ${mesCurto(PERIODO.proximoMesAnoPassado)}`}
        />
        <Cartao
          titulo={`Receita de ${anoPassado}`}
          valor={reais(receitaAnoPassado)}
          detalhe="Ponto de partida da conta"
        />
        <Cartao
          titulo={`Receita de ${nomeMes(PERIODO.mesAtual)}`}
          valor={reais(receitaMesAtual)}
          detalhe="Último mês com vendas"
        />
      </div>

      <section className="space-y-2 text-sm text-muted-foreground">
        <h2 className="text-base font-medium text-foreground">O que a conta supõe</h2>
        <ul className="max-w-3xl list-disc space-y-1 pl-5">
          <li>O mês cresce no mesmo ritmo em todos os canais.</li>
          <li>O cliente recuperado volta à média mensal de {nomePeriodo(PERIODO.antesInicio, PERIODO.antesFim)}.</li>
          <li>Essa recuperação não está incluída no crescimento escolhido acima.</li>
        </ul>
        <p className="pt-2">
          Dados até {mesCurto(PERIODO.mesAtual)}. Fontes: gold.mv_receita_meta e gold.receita_cliente_mensal.
        </p>
      </section>
    </>
  );
}

interface ControleProps {
  nome: string;
  valor: number;
  texto: string;
  maximo: number;
  passo: number;
  ajuda: string;
  onChange: (valor: number) => void;
}

function Controle({ nome, valor, texto, maximo, passo, ajuda, onChange }: ControleProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-medium">{nome}</span>
        <span className="text-2xl font-medium">{texto}</span>
      </div>
      <Slider
        value={[valor]}
        min={0}
        max={maximo}
        step={passo}
        onValueChange={([novo]) => onChange(novo)}
        // O nome precisa ir no botão deslizante, que é quem recebe o foco.
        ref={(raiz) => {
          raiz?.querySelector('[role="slider"]')?.setAttribute('aria-label', nome);
        }}
      />
      <p className="text-sm text-muted-foreground">{ajuda}</p>
    </div>
  );
}

function Barra({ base, recuperacao, meta }: { base: number; recuperacao: number; meta: number }) {
  // Escala fixa a partir do zero: a barra não muda de tamanho quando só a meta está perto.
  const maximo = meta * 1.25;
  const largura = (valor: number) => `${Math.min(100, (valor / maximo) * 100)}%`;
  return (
    <div>
      <div
        className="relative h-12 rounded-sm bg-muted"
        role="img"
        aria-label={`Base ${reais(base)}, recuperação ${reais(recuperacao)}, meta ${reais(meta)}`}
      >
        <div className="flex h-full overflow-hidden rounded-sm">
          <div className="bg-foreground" style={{ width: largura(base) }} />
          <div className="border-l border-background bg-muted-foreground" style={{ width: largura(recuperacao) }} />
        </div>
        <div className="absolute -inset-y-2 w-0.5 bg-destaque" style={{ left: largura(meta) }} />
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Legenda cor="bg-foreground" texto={`Base ${reais(base)}`} />
        <Legenda cor="bg-muted-foreground" texto={`Recuperação ${reais(recuperacao)}`} />
        <Legenda cor="bg-destaque" texto={`Meta ${reais(meta)}`} />
      </ul>
    </div>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`size-3 rounded-xs ${cor}`} aria-hidden />
      {texto}
    </li>
  );
}

function Linha({ nome, conta, valor }: { nome: string; conta: string; valor: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4 py-3 sm:grid-cols-[9rem_1fr_auto]">
      <dt className="font-medium">{nome}</dt>
      <dd className="order-last col-span-2 text-muted-foreground sm:order-none sm:col-span-1">{conta}</dd>
      <dd className="text-right font-medium">{valor}</dd>
    </div>
  );
}
