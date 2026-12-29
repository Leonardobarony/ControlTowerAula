import { createBrowserRouter, NavLink, Outlet, RouterProvider } from 'react-router';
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
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 md:px-6">
          <span className="font-semibold">Farol · Vendas e Qualidade</span>
          <nav className="-mx-3 flex flex-wrap" aria-label="Telas">
            {TELAS.map(({ caminho, nome }) => (
              <NavLink
                key={caminho}
                to={caminho}
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm ${
                    isActive
                      ? 'bg-secondary font-medium text-secondary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`
                }
              >
                {nome}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
        <Outlet />
      </main>
    </div>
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
