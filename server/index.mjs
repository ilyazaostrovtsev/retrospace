import { makeApp } from './app.mjs';

const app = await makeApp({
  dbPath: process.env.RETRO_DB ?? './data/retrospace.db',
  origin: process.env.RETRO_ORIGIN ?? 'http://127.0.0.1:3100',
  bootstrap: process.env.RETRO_BOOTSTRAP,
  staticDir: 'dist',
  logger: { serializers: { req: (req) => ({ method: req.method, url: req.url }) } }
});
await app.listen({ host: '127.0.0.1', port: 3100 });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void app.close(); });
