import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@databricks/appkit-ui/react';
import type { WarehouseStatus } from '@databricks/appkit-ui/react';
import type { ReactNode } from 'react';

export function Carregando({ warehouse }: { warehouse: WarehouseStatus | null }) {
  const ligando = warehouse !== null && warehouse.state !== 'RUNNING';
  return (
    <div className="space-y-4" role="status">
      <p className="text-sm text-muted-foreground">
        {ligando ? 'Ligando o SQL warehouse. Isso pode levar alguns segundos.' : 'Buscando os dados.'}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

export function Erro({ detalhe }: { detalhe: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Não foi possível buscar os dados</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>Tente de novo. Se continuar, confira se o warehouse está ligado e se o app tem leitura na gold.</p>
        <p className="font-mono text-xs">{detalhe}</p>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          Tentar de novo
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>{titulo}</EmptyTitle>
        <EmptyDescription>{texto}</EmptyDescription>
      </EmptyHeader>
      {acao && <EmptyContent>{acao}</EmptyContent>}
    </Empty>
  );
}
