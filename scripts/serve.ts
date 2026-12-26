/**
 * Sert le build de production dans un sous-dossier, comme GitHub Pages.
 * Usage : npm run preview  (puis http://localhost:4173/ForestIdle/)
 */
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

export interface ServeOptions {
  root: string;
  /** Sous-dossier servi, avec ses deux barres : « /ForestIdle/ ». */
  base: string;
  port: number;
  /** Pour les tests : modifie un fichier à la volée. */
  transform?: (path: string, body: Buffer) => Buffer;
}

export function serve({ root, base, port, transform }: ServeOptions): Promise<Server> {
  const server = createServer((req, res) => {
    void (async () => {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      if (`${path}/` === base) { res.writeHead(301, { location: base }).end(); return; }
      if (!path.startsWith(base)) { res.writeHead(404).end('404'); return; }
      const name = path.slice(base.length) || 'index.html';
      const file = normalize(join(root, name));
      if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=0, must-revalidate' });
        res.end(transform ? transform(name, body) : body);
      } catch {
        res.writeHead(404).end('404');
      }
    })();
  });
  return new Promise((done, fail) => { server.once('error', fail); server.listen(port, () => done(server)); });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173), base = '/ForestIdle/';
  await serve({ root: resolve('dist'), base, port });
  console.log(`Clairbois : http://localhost:${port}${base}`);
}
