import { Card } from '@databricks/appkit-ui/react';

interface Props {
  titulo: string;
  valor: string;
  detalhe: string;
  destaque?: boolean;
}

export function Cartao({ titulo, valor, detalhe, destaque = false }: Props) {
  return (
    <Card className="gap-1 px-5 py-4 shadow-none">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className={`text-3xl font-semibold ${destaque ? 'text-destaque' : ''}`}>{valor}</p>
      <p className="text-sm text-muted-foreground">{detalhe}</p>
    </Card>
  );
}
