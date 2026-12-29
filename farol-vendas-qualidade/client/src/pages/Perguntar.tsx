import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  GenieChatMessage,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  transformGenieData,
  useGenieChat,
} from '@databricks/appkit-ui/react';
import { useEffect, useRef, useState } from 'react';
import { numero } from '@/lib/formato';
import { nomeMes, PERIODO } from '@/lib/periodo';

const PERGUNTAS = [
  'Batemos a meta?',
  'Onde e para quem vendemos?',
  'Qual produto dá problema, e por quê?',
  'O que pode dar errado no próximo mês?',
];

const ANDAMENTO: Record<string, string> = {
  ASKING_AI: 'Escrevendo a consulta',
  PENDING_WAREHOUSE: 'Ligando o SQL warehouse',
  EXECUTING_QUERY: 'Consultando os dados',
  FILTERING_RESULTS: 'Lendo o resultado',
  COMPLETED: 'Trazendo a tabela do resultado',
};

const LIMITE_DE_LINHAS = 50;

type Mensagem = ReturnType<typeof useGenieChat>['messages'][number];

export function Perguntar() {
  const { messages, status, error, sendMessage, reset } = useGenieChat({ alias: 'default' });
  const ocupado = status === 'streaming' || status === 'loading-history';
  const ultima = messages.at(-1);
  const conversa = useRef<HTMLDivElement>(null);
  const quantidade = messages.length;

  useEffect(() => {
    // Deixa a última pergunta no alto, para a resposta ser lida desde o começo.
    const perguntas = conversa.current?.querySelectorAll<HTMLElement>('[data-pergunta]');
    const ultimaPergunta = perguntas?.[perguntas.length - 1];
    if (ultimaPergunta) conversa.current?.scrollTo({ top: ultimaPergunta.offsetTop - 20 });
  }, [quantidade, status]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">Pergunte ao Farol</h1>
          <p className="text-muted-foreground">
            Vendas, metas, clientes, produtos e chamados até {nomeMes(PERIODO.mesAtual)}.
          </p>
        </div>
        <Identidade />
      </header>

      <Card className="h-[min(44rem,72dvh)] gap-0 overflow-hidden py-0 shadow-none">
        <div ref={conversa} className="relative min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {messages.length === 0 && !ocupado && (
            <div className="space-y-3">
              <p className="font-medium">Comece por uma destas perguntas ou escreva a sua.</p>
              <div className="flex flex-col items-start gap-2">
                {PERGUNTAS.map((pergunta) => (
                  <Button
                    key={pergunta}
                    variant="outline"
                    className="h-auto py-2 text-left whitespace-normal"
                    onClick={() => sendMessage(pergunta)}
                  >
                    {pergunta}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((mensagem, indice) => (
            <Balao key={mensagem.id || indice} mensagem={mensagem} />
          ))}
          {ocupado && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Spinner className="size-4" />
              {status === 'loading-history'
                ? 'Abrindo a conversa'
                : (ANDAMENTO[ultima?.status ?? ''] ?? 'Pensando na resposta')}
            </p>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertTitle>O agente não conseguiu responder</AlertTitle>
              <AlertDescription>
                <p>Escreva a pergunta de outro jeito ou tente de novo.</p>
                <p className="font-mono text-xs">{error}</p>
              </AlertDescription>
            </Alert>
          )}
        </div>
        <Entrada
          ocupado={ocupado}
          onEnviar={sendMessage}
          onNova={messages.length > 0 && !ocupado ? reset : undefined}
        />
      </Card>
      <p className="text-sm text-muted-foreground">
        As consultas usam o seu acesso aos dados. Respostas geradas por IA pelo agente Farol · Vendas e Qualidade.
      </p>
    </div>
  );
}

function Identidade() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/whoami')
      .then((resposta) => resposta.json())
      .then((dados: { email: string | null }) => setEmail(dados.email))
      .catch(() => setEmail(null));
  }, []);
  return <Badge variant="secondary">{email ?? 'Usuário não identificado'}</Badge>;
}

function Balao({ mensagem }: { mensagem: Mensagem }) {
  if (mensagem.role === 'user') {
    return (
      <p
        data-pergunta
        className="ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-4 py-2 whitespace-pre-wrap text-primary-foreground"
      >
        {mensagem.content}
      </p>
    );
  }
  const consultas = mensagem.attachments.filter((anexo) => anexo.query?.query);
  if (!mensagem.content && !mensagem.error && consultas.length === 0) return null;

  return (
    <div className="space-y-3">
      {(mensagem.content || mensagem.error) && (
        // Componente oficial só para o texto. O SQL e a tabela vêm abaixo, em português.
        <GenieChatMessage
          message={{ ...mensagem, attachments: [] }}
          className="[&_[data-slot=avatar]]:hidden [&>div]:max-w-full"
        />
      )}
      {consultas.map((anexo, indice) => (
        <div key={anexo.attachmentId ?? indice} className="space-y-3">
          <Resultado dados={anexo.attachmentId ? mensagem.queryResults.get(anexo.attachmentId) : undefined} />
          <details open className="rounded-md border px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">SQL usado nesta resposta</summary>
            <pre className="mt-3 overflow-x-auto font-mono text-xs whitespace-pre-wrap">{anexo.query?.query}</pre>
          </details>
        </div>
      ))}
      <p className="text-sm text-muted-foreground">Resposta gerada por IA. Confira o SQL antes de decidir.</p>
    </div>
  );
}

function Resultado({ dados }: { dados: Parameters<typeof transformGenieData>[0] }) {
  if (!dados) return null;
  const tabela = transformGenieData(dados);
  if (!tabela || tabela.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">A consulta não encontrou nenhuma linha.</p>;
  }
  return (
    <div className="max-h-80 overflow-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {tabela.columns.map((coluna) => (
              <TableHead key={coluna.name} className={coluna.category === 'numeric' ? 'text-right' : ''}>
                {coluna.name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {tabela.rows.slice(0, LIMITE_DE_LINHAS).map((linha, indice) => (
            <TableRow key={indice}>
              {tabela.columns.map((coluna) => (
                <TableCell key={coluna.name} className={coluna.category === 'numeric' ? 'text-right' : ''}>
                  {celula(linha[coluna.name], coluna.category, coluna.name)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {tabela.rows.length > LIMITE_DE_LINHAS && (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          Mostrando {LIMITE_DE_LINHAS} de {numero(tabela.rows.length)} linhas.
        </p>
      )}
    </div>
  );
}

function celula(valor: unknown, categoria: string, coluna: string): string {
  if (typeof valor !== 'string' && typeof valor !== 'number') return '';
  // O ano é número, mas não leva ponto de milhar.
  if (categoria !== 'numeric' || coluna.toLowerCase() === 'ano') return String(valor);
  return Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
}

interface EntradaProps {
  ocupado: boolean;
  onEnviar: (texto: string) => void;
  onNova?: () => void;
}

function Entrada({ ocupado, onEnviar, onNova }: EntradaProps) {
  const [texto, setTexto] = useState('');
  const enviar = () => {
    if (!texto.trim() || ocupado) return;
    onEnviar(texto.trim());
    setTexto('');
  };
  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t p-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        enviar();
      }}
    >
      <Textarea
        aria-label="Sua pergunta"
        placeholder="Escreva sua pergunta"
        rows={1}
        className="max-h-32 min-h-10 min-w-48 flex-1 resize-none"
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter' && !evento.shiftKey) {
            evento.preventDefault();
            enviar();
          }
        }}
      />
      <Button type="submit" className="h-10" disabled={ocupado || !texto.trim()}>
        Perguntar
      </Button>
      {onNova && (
        <Button type="button" variant="outline" className="h-10" onClick={onNova}>
          Nova conversa
        </Button>
      )}
    </form>
  );
}
