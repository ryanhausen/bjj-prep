import fs from 'node:fs/promises';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function poseSavePlugin(): Plugin {
  return {
    name: 'bjj-prep-pose-save',
    configureServer(server) {
      server.middlewares.use('/__editor/save-pose', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const payload = JSON.parse(body) as {
              id?: unknown;
              pose?: unknown;
            };

            if (
              typeof payload.id !== 'string' ||
              !/^[a-z0-9-]+$/.test(payload.id) ||
              !payload.pose ||
              typeof payload.pose !== 'object'
            ) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid technique id or pose' }));
              return;
            }

            const posesDir = path.resolve(
              process.cwd(),
              'src/techniques/poses',
            );
            const targetPath = path.join(posesDir, `${payload.id}.json`);
            await fs.mkdir(posesDir, { recursive: true });
            await fs.writeFile(
              targetPath,
              `${JSON.stringify(payload.pose, null, 2)}\n`,
              'utf8',
            );

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: true,
                path: `src/techniques/poses/${payload.id}.json`,
              }),
            );
          } catch (error) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: error instanceof Error ? error.message : 'Save failed',
              }),
            );
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
  },
  plugins: [poseSavePlugin()],
});
