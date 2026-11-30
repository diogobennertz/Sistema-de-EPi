// Servidor local para testar sem a Vercel: node scripts/dev.js  (precisa de DATABASE_URL)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../lib/app.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..',
  'Projetos/epi-sistema/epi-sistema/src/main/resources/static');
const porta = Number(process.env.PORT || 3000);

http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handle(req, res);
  const arq = path.join(raiz, req.url === '/' ? 'index.html' : path.normalize(req.url.split('?')[0]));
  if (!arq.startsWith(raiz) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', arq.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
  fs.createReadStream(arq).pipe(res);
}).listen(porta, () => console.log(`http://localhost:${porta}`));
