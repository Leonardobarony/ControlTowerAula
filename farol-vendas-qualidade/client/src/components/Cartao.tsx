import { Card } from '@databricks/appkit-ui/react';

export function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return (
    <Card className="gap-1 px-5 py-4 shadow-none">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="text-3xl font-medium">{valor}</p>
      <p className="mt-auto pt-1 text-sm text-muted-foreground">{detalhe}</p>
    </Card>
  );
}
