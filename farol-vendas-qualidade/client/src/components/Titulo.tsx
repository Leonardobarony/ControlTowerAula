import type { ReactNode } from 'react';

/** Cabeçalho da tela: a conclusão, uma linha de contexto e, se houver, a próxima ação. */
export function Titulo({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-medium text-balance md:text-3xl">{titulo}</h1>
        <p className="max-w-3xl text-muted-foreground">{texto}</p>
      </div>
      {acao}
    </header>
  );
}
