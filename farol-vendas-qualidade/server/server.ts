import { analytics, createApp, genie, server } from '@databricks/appkit';

createApp({
  plugins: [analytics(), genie(), server()],
  onPluginsReady(appkit) {
    appkit.server.extend((app) => {
      // Quem está logado, para a tela Perguntar. O Databricks preenche estes cabeçalhos no
      // app publicado; no computador eles não existem.
      app.get('/api/whoami', (req, res) => {
        res.json({ email: req.header('x-forwarded-email') ?? null });
      });
    });
  },
}).catch(console.error);
