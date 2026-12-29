/**
 * Serves the built game with the headers render.yaml gives the live site, so the content security
 * policy is tried before it ships.  node tests/e2e/serve-dist.ts [port]
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';

interface Header {
  path: string;
  name: string;
  value: string;
}

const ROOT = fileURLToPath(new URL('../../dist', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function headers(): Header[] {
  const file = readFileSync(new URL('../../render.yaml', import.meta.url), 'utf8');
  return (parse(file) as { services: { headers: Header[] }[] }).services[0]?.headers ?? [];
}

/** Render's paths here are either "/*" or a folder followed by "*". */
const applies = (pattern: string, path: string): boolean =>
  pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern;

export async function serveDist(port = 0): Promise<{ url: string; close: () => void }> {
  const rules = headers();
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://local').pathname);
    const name = normalize(path === '/' ? '/index.html' : path);
    try {
      const body = await readFile(join(ROOT, name));
      for (const rule of rules) {
        if (applies(rule.path, path)) response.setHeader(rule.name, rule.value);
      }
      response.setHeader('Content-Type', TYPES[extname(name)] ?? 'application/octet-stream');
      response.end(body);
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  const address = server.address();
  const at = typeof address === 'object' && address ? address.port : port;
  return {
    url: `http://127.0.0.1:${at}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  console.log((await serveDist(Number(process.argv[2] ?? 4318))).url);
}
