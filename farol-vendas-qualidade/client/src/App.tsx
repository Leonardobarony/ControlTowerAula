import { CircleUser } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createBrowserRouter, Link, NavLink, Outlet, RouterProvider } from 'react-router';
import { Marca } from './components/Marca';
import { mesCurto, PERIODO } from './lib/periodo';
import { ClientesEmRisco } from './pages/ClientesEmRisco';
import { Perguntar } from './pages/Perguntar';
import { Simulador } from './pages/Simulador';

const TELAS = [
  { caminho: '/', nome: 'Clientes em risco' },
  { caminho: '/simulador', nome: 'Simulador da meta' },
  { caminho: '/perguntar', nome: 'Perguntar' },
];

function Layout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 px-4 md:px-6">
          <Link to="/" className="flex h-14 items-center gap-2 rounded-md font-semibold">
            <Marca />
            Farol · Vendas e Qualidade
          </Link>
          <nav className="order-last -mx-3 flex w-full overflow-x-auto lg:order-none lg:w-auto" aria-label="Telas">
            {TELAS.map(({ caminho, nome }) => (
              <NavLink
                key={caminho}
                to={caminho}
                end
                className={({ isActive }) =>
                  `flex h-11 items-center border-b-2 px-3 text-sm whitespace-nowrap transition-colors lg:h-14 ${
                    isActive
                      ? 'border-foreground font-medium'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`
                }
              >
                {nome}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm text-muted-foreground">
            <span className="hidden sm:inline">Dados até {mesCurto(PERIODO.mesAtual)}</span>
            <Usuario />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}

/** Quem está logado: em Perguntar, as consultas usam o acesso desta pessoa. */
function Usuario() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/whoami')
      .then((resposta) => resposta.json())
      .then((dados: { email: string | null }) => setEmail(dados.email))
      .catch(() => setEmail(null));
  }, []);
  const nome = email ?? 'Usuário não identificado';
  return (
    <span className="flex items-center gap-2" title={nome}>
      <CircleUser className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
      <span className="hidden max-w-52 truncate md:block">{nome}</span>
    </span>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <ClientesEmRisco /> },
      { path: '/simulador', element: <Simulador /> },
      { path: '/perguntar', element: <Perguntar /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
