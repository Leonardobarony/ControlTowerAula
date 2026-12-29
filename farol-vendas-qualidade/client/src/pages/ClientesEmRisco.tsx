import {
  Button,
  Card,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@databricks/appkit-ui/react';
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Cartao } from '@/components/Cartao';
import { Carregando, Erro, Vazio } from '@/components/Estados';
import { Situacao } from '@/components/Situacao';
import { Titulo } from '@/components/Titulo';
import { useClientesEmRisco } from '@/lib/dados';
import type { Cliente } from '@/lib/dados';
import { numero, percentual, reais } from '@/lib/formato';
import { buscaPorNome, ordena, ORDEM_INICIAL, proximaOrdem, queda, resume, SITUACAO } from '@/lib/lista';
import type { Coluna, Ordem } from '@/lib/lista';
import { mesCurto, nomePeriodo, PERIODO } from '@/lib/periodo';

const TODOS = 'todos';
const FILTROS = [
  { campo: 'situacao', nome: 'Situação' },
  { campo: 'segmento', nome: 'Segmento' },
  { campo: 'uf', nome: 'Estado' },
  { campo: 'nome_canal', nome: 'Canal' },
] as const;

type Campo = (typeof FILTROS)[number]['campo'];
const SEM_FILTRO: Record<Campo, string> = { segmento: TODOS, uf: TODOS, nome_canal: TODOS, situacao: TODOS };

const CONTEXTO = `Compraram de ${nomePeriodo(PERIODO.antesInicio, PERIODO.antesFim)} e, de ${nomePeriodo(PERIODO.agoraInicio, PERIODO.agoraFim)}, pararam ou compraram menos da metade.`;

export function ClientesEmRisco() {
  const { clientes, loading, error, warehouseStatus } = useClientesEmRisco();
  if (clientes && clientes.length > 0 && !error) return <Lista clientes={clientes} />;

  return (
    <div className="space-y-6">
      <Titulo titulo="Clientes em risco" texto={CONTEXTO} />
      {error ? (
        <Erro detalhe={error} />
      ) : clientes ? (
        <Vazio titulo="Nenhum cliente em risco" texto="Ninguém parou ou caiu mais da metade no período." />
      ) : loading ? (
        <Carregando warehouse={warehouseStatus} />
      ) : (
        <Vazio titulo="Sem dados" texto="A consulta não devolveu resultado. Recarregue a página." />
      )}
    </div>
  );
}

function conclusao(quantidade: number, perdido: number): string {
  if (quantidade === 0) return 'Nenhum cliente com esse filtro';
  const quem = quantidade === 1 ? '1 cliente comprou' : `${numero(quantidade)} clientes compraram`;
  return `${quem} ${reais(perdido)} a menos no trimestre`;
}

function Lista({ clientes }: { clientes: Cliente[] }) {
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState(ORDEM_INICIAL);
  const visiveis = ordena(
    buscaPorNome(clientes, busca).filter((cliente) =>
      FILTROS.every(({ campo }) => filtro[campo] === TODOS || cliente[campo] === filtro[campo])
    ),
    ordem
  );
  const filtrado = busca.trim() !== '' || FILTROS.some(({ campo }) => filtro[campo] !== TODOS);
  const resumo = resume(visiveis);
  const limpar = (
    <Button
      variant="outline"
      onClick={() => {
        setFiltro(SEM_FILTRO);
        setBusca('');
      }}
    >
      Limpar filtros
    </Button>
  );

  return (
    <div className="space-y-6">
      <Titulo
        titulo={conclusao(visiveis.length, resumo.perdido)}
        texto={CONTEXTO}
        acao={
          <Button asChild>
            <Link to="/simulador" state={{ recuperacao: 50 }}>
              Simular a recuperação
              <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
            </Link>
          </Button>
        }
      />

      {visiveis.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao
            titulo="Valor perdido no trimestre"
            valor={reais(resumo.perdido)}
            detalhe={`De ${reais(resumo.receitaAntes)} para ${reais(resumo.receitaAntes - resumo.perdido)}`}
          />
          <Cartao
            titulo="Clientes em risco"
            valor={numero(visiveis.length)}
            detalhe={`Perda média de ${reais(resumo.perdido / visiveis.length)} por cliente`}
          />
          <Divisao resumo={resumo} />
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full space-y-2 sm:w-56">
          <Label htmlFor="busca">Cliente</Label>
          <Input
            id="busca"
            type="search"
            placeholder="Buscar por nome"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
          />
        </div>
        {FILTROS.map(({ campo, nome }) => (
          <div key={campo} className="min-w-36 flex-1 space-y-2 sm:flex-none">
            <Label htmlFor={`filtro-${campo}`}>{nome}</Label>
            <Select value={filtro[campo]} onValueChange={(valor) => setFiltro({ ...filtro, [campo]: valor })}>
              <SelectTrigger id={`filtro-${campo}`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos</SelectItem>
                {[...new Set(clientes.map((cliente) => cliente[campo]))].sort().map((opcao) => (
                  <SelectItem key={opcao} value={opcao}>
                    {campo === 'situacao' ? (SITUACAO[opcao] ?? opcao) : opcao}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        {filtrado && limpar}
        <p className="py-2 text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {filtrado
            ? `${numero(visiveis.length)} de ${numero(clientes.length)} clientes`
            : `${numero(clientes.length)} clientes`}
        </p>
      </div>

      {visiveis.length === 0 ? (
        <Vazio titulo="Nenhum cliente com esse filtro" texto="Tire um dos filtros para ver a lista." acao={limpar} />
      ) : (
        <Tabela clientes={visiveis} ordem={ordem} onOrdenar={(coluna) => setOrdem(proximaOrdem(ordem, coluna))} />
      )}
      <p className="text-sm text-muted-foreground">
        Receita líquida. A barra em Perdido compara os clientes da lista. Dados até {mesCurto(PERIODO.agoraFim)}. Fonte:
        gold.receita_cliente_mensal.
      </p>
    </div>
  );
}

/** Onde está a perda: em quem parou ou em quem ainda compra. */
function Divisao({ resumo }: { resumo: ReturnType<typeof resume> }) {
  const { parou, reduziu } = resumo;
  const mensagem =
    reduziu.clientes === 0
      ? 'Nesta lista, todos pararam de comprar'
      : parou.clientes === 0
        ? 'Nesta lista, todos ainda compram, mas menos da metade'
        : reduziu.parte >= parou.parte
          ? `${numero(reduziu.parte)}% da perda está em clientes que ainda compram`
          : `${numero(parou.parte)}% da perda está em clientes que pararam`;
  return (
    <Card className="gap-3 px-5 py-4 shadow-none sm:col-span-2">
      <p className="font-medium">{mensagem}</p>
      <div className="flex h-3 gap-0.5" aria-hidden>
        {parou.parte > 0 && <div className="rounded-xs bg-destaque" style={{ width: `${parou.parte}%` }} />}
        {reduziu.parte > 0 && (
          <div className="rounded-xs border border-destaque/60 bg-destaque/15" style={{ width: `${reduziu.parte}%` }} />
        )}
      </div>
      <dl className="mt-auto flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
        {parou.clientes > 0 && <Grupo situacao="parou" {...parou} />}
        {reduziu.clientes > 0 && <Grupo situacao="reduziu" {...reduziu} />}
      </dl>
    </Card>
  );
}

function Grupo({ situacao, clientes, perdido }: { situacao: string; clientes: number; perdido: number }) {
  return (
    <div className="flex items-center gap-2">
      <dt>
        <Situacao situacao={situacao} />
      </dt>
      <dd>
        <span className="font-medium">{reais(perdido)}</span>
        <span className="text-muted-foreground">
          {' '}
          em {numero(clientes)} {clientes === 1 ? 'cliente' : 'clientes'}
        </span>
      </dd>
    </div>
  );
}

const COLUNAS: { coluna: Coluna; nome: string; numero?: boolean }[] = [
  { coluna: 'nome_cliente', nome: 'Cliente' },
  { coluna: 'situacao', nome: 'Situação' },
  { coluna: 'valor_perdido', nome: 'Perdido', numero: true },
  { coluna: 'queda', nome: 'Queda', numero: true },
  { coluna: 'receita_antes', nome: `Antes (${PERIODO.antesFim.slice(0, 4)})`, numero: true },
  { coluna: 'receita_agora', nome: `Agora (${PERIODO.agoraFim.slice(0, 4)})`, numero: true },
  { coluna: 'ultima_compra', nome: 'Última compra' },
  { coluna: 'segmento', nome: 'Segmento' },
  { coluna: 'uf', nome: 'UF' },
  { coluna: 'nome_canal', nome: 'Canal' },
];

interface TabelaProps {
  clientes: Cliente[];
  ordem: Ordem;
  onOrdenar: (coluna: Coluna) => void;
}

function Tabela({ clientes, ordem, onOrdenar }: TabelaProps) {
  const maior = Math.max(...clientes.map(({ valor_perdido }) => valor_perdido));
  return (
    // A rolagem fica dentro do cartão: é o que mantém o cabeçalho e o nome do cliente à vista.
    <Card className="overflow-hidden py-0 shadow-none [&_[data-slot=table-container]]:max-h-[70dvh] [&_[data-slot=table-container]]:overflow-auto">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {COLUNAS.map(({ coluna, nome, numero: direita }, indice) => {
              const ativa = ordem.coluna === coluna;
              const Seta = ordem.crescente ? ArrowUp : ArrowDown;
              return (
                <TableHead
                  key={coluna}
                  aria-sort={ativa ? (ordem.crescente ? 'ascending' : 'descending') : 'none'}
                  className={`sticky top-0 bg-card px-2 shadow-[inset_0_-1px_0_var(--border)] ${
                    indice === 0 ? 'left-0 z-20 pl-5' : 'z-10'
                  } ${direita ? 'text-right' : ''} ${coluna === 'ultima_compra' ? 'pl-5' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => onOrdenar(coluna)}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring ${
                      ativa ? '' : 'text-muted-foreground'
                    } ${direita ? 'flex-row-reverse' : ''}`}
                  >
                    {nome}
                    <Seta className={`size-4 ${ativa ? '' : 'invisible'}`} strokeWidth={1.5} aria-hidden />
                  </button>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {clientes.map((cliente) => (
            <TableRow key={cliente.cod_cliente} className="group hover:bg-secondary [&>td]:px-2">
              <TableCell className="sticky left-0 bg-card pl-5! font-medium transition-colors group-hover:bg-secondary">
                {cliente.nome_cliente}
              </TableCell>
              <TableCell>
                <Situacao situacao={cliente.situacao} />
              </TableCell>
              <TableCell className="min-w-28 text-right font-medium">
                {reais(cliente.valor_perdido)}
                <div className="mt-1 h-1 rounded-xs bg-muted" aria-hidden>
                  <div
                    className="ml-auto h-full rounded-xs bg-muted-foreground"
                    style={{ width: `${(cliente.valor_perdido / maior) * 100}%` }}
                  />
                </div>
              </TableCell>
              <TableCell className="text-right">{percentual(queda(cliente))}</TableCell>
              <TableCell className="text-right text-muted-foreground">{reais(cliente.receita_antes)}</TableCell>
              <TableCell className="text-right text-muted-foreground">{reais(cliente.receita_agora)}</TableCell>
              <TableCell className="pl-5!">
                {cliente.ultima_compra ? mesCurto(cliente.ultima_compra) : 'Sem registro'}
              </TableCell>
              <TableCell>{cliente.segmento}</TableCell>
              <TableCell>{cliente.uf}</TableCell>
              <TableCell className="pr-5!">{cliente.nome_canal}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
