import { after } from 'node:test';
import { createServer } from 'vite';

export const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
});
after(() => server.close());
