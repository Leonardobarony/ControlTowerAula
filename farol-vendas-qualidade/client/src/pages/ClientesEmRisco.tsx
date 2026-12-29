import {
  Badge,
  Button,
  Card,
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
import { useState } from 'react';
import { Cartao } from '@/components/Cartao';
import { Carregando, Erro, Vazio } from '@/components/Estados';
import { somaPerdido, useClientesEmRisco } from '@/lib/dados';
import type { Cliente } from '@/lib/dados';
import { numero, percentual, reais } from '@/lib/formato';
import { mesCurto, nomePeriodo, PERIODO } from '@/lib/periodo';

const TODOS = 'todos';
const FILTROS = [
  { campo: 'segmento', nome: 'Segmento' },
  { campo: 'uf', nome: 'Estado' },
  { campo: 'nome_canal', nome: 'Canal' },
  { campo: 'situacao', nome: 'Situação' },
] as const;

type Campo = (typeof FILTROS)[number]['campo'];
const SEM_FILTRO: Record<Campo, string> = { segmento: TODOS, uf: TODOS, nome_canal: TODOS, situacao: TODOS };

const SITUACAO: Record<string, string> = { parou: 'Parou', reduziu: 'Reduziu' };

export function ClientesEmRisco() {
  const { clientes, loading, error, warehouseStatus } = useClientesEmRisco();
  const agora = nomePeriodo(PERIODO.agoraInicio, PERIODO.agoraFim);
  const antes = nomePeriodo(PERIODO.antesInicio, PERIODO.antesFim);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-balance">
          {clientes ? `${numero(clientes.length)} clientes pararam ou reduziram as compras` : 'Clientes em risco'}
        </h1>
        <p className="max-w-3xl text-muted-foreground">
          Compraram de {antes} e, de {agora}, pararam ou compraram menos da metade.
        </p>
      </header>
      {error ? (
        <Erro detalhe={error} />
      ) : clientes ? (
        <Lista clientes={clientes} />
      ) : loading ? (
        <Carregando warehouse={warehouseStatus} />
      ) : (
        <Vazio titulo="Sem dados" texto="A consulta não devolveu resultado. Recarregue a página." />
      )}
    </div>
  );
}

function Lista({ clientes }: { clientes: Cliente[] }) {
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const visiveis = clientes.filter((cliente) =>
    FILTROS.every(({ campo }) => filtro[campo] === TODOS || cliente[campo] === filtro[campo])
  );
  const filtrado = FILTROS.some(({ campo }) => filtro[campo] !== TODOS);
  const pararam = visiveis.filter((cliente) => cliente.situacao === 'parou').length;
  const perdido = somaPerdido(visiveis);
  const receitaAntes = visiveis.reduce((total, cliente) => total + cliente.receita_antes, 0);
  const parte = (quantidade: number) =>
    visiveis.length ? `${percentual((quantidade / visiveis.length) * 100)} da lista` : 'Nenhum cliente';
  const limpar = (
    <Button variant="outline" onClick={() => setFiltro(SEM_FILTRO)}>
      Limpar filtros
    </Button>
  );

  if (clientes.length === 0) {
    return <Vazio titulo="Nenhum cliente em risco" texto="Ninguém parou ou caiu mais da metade no período." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          titulo="Valor perdido no trimestre"
          valor={reais(perdido)}
          detalhe={`De ${reais(receitaAntes)} para ${reais(receitaAntes - perdido)}`}
          destaque
        />
        <Cartao
          titulo="Clientes em risco"
          valor={numero(visiveis.length)}
          detalhe={filtrado ? `De ${numero(clientes.length)} no total` : 'Sem filtro ligado'}
        />
        <Cartao titulo="Pararam de comprar" valor={numero(pararam)} detalhe={parte(pararam)} />
        <Cartao
          titulo="Compraram menos da metade"
          valor={numero(visiveis.length - pararam)}
          detalhe={parte(visiveis.length - pararam)}
        />
      </div>

      <div className="flex flex-wrap items-end gap-4">
        {FILTROS.map(({ campo, nome }) => (
          <div key={campo} className="min-w-36 flex-1 space-y-1.5 sm:flex-none">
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
        <p className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {filtrado
            ? `Filtro ligado: ${numero(visiveis.length)} de ${numero(clientes.length)} clientes`
            : `Mostrando os ${numero(clientes.length)} clientes`}
        </p>
      </div>

      {visiveis.length === 0 ? (
        <Vazio titulo="Nenhum cliente com esse filtro" texto="Tire um dos filtros para ver a lista." acao={limpar} />
      ) : (
        <Tabela clientes={visiveis} />
      )}
      <p className="text-sm text-muted-foreground">
        Receita líquida, do maior valor perdido para o menor. Dados até {mesCurto(PERIODO.agoraFim)}. Fonte:
        gold.receita_cliente_mensal.
      </p>
    </>
  );
}

function Tabela({ clientes }: { clientes: Cliente[] }) {
  return (
    <Card className="py-0 shadow-none">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Cliente</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Perdido</TableHead>
            <TableHead className="text-right">{`Antes (${mesCurto(PERIODO.antesFim).slice(4)})`}</TableHead>
            <TableHead className="text-right">{`Agora (${mesCurto(PERIODO.agoraFim).slice(4)})`}</TableHead>
            <TableHead>Última compra</TableHead>
            <TableHead>Segmento</TableHead>
            <TableHead>UF</TableHead>
            <TableHead className="pr-5">Canal</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {clientes.map((cliente) => (
            <TableRow key={cliente.cod_cliente}>
              <TableCell className="pl-5 font-medium">{cliente.nome_cliente}</TableCell>
              <TableCell>
                <Badge variant={cliente.situacao === 'parou' ? 'default' : 'outline'}>
                  {SITUACAO[cliente.situacao] ?? cliente.situacao}
                </Badge>
              </TableCell>
              <TableCell className="text-right font-semibold">{reais(cliente.valor_perdido)}</TableCell>
              <TableCell className="text-right">{reais(cliente.receita_antes)}</TableCell>
              <TableCell className="text-right">{reais(cliente.receita_agora)}</TableCell>
              <TableCell>{cliente.ultima_compra ? mesCurto(cliente.ultima_compra) : 'Sem registro'}</TableCell>
              <TableCell>{cliente.segmento}</TableCell>
              <TableCell>{cliente.uf}</TableCell>
              <TableCell className="pr-5">{cliente.nome_canal}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
