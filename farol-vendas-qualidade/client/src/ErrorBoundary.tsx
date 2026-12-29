import { Button } from '@databricks/appkit-ui/react';
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface State {
  erro: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { erro: null };

  static getDerivedStateFromError(erro: Error): State {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error('Erro na tela:', erro, info.componentStack);
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="mx-auto max-w-xl space-y-4 p-8">
        <h1 className="text-2xl font-semibold">O app encontrou um erro</h1>
        <p>Recarregue a página. Se continuar, veja o registro com databricks apps logs.</p>
        <pre className="overflow-auto rounded-md bg-muted p-3 text-sm">{this.state.erro.message}</pre>
        <Button onClick={() => window.location.reload()}>Recarregar</Button>
      </div>
    );
  }
}
