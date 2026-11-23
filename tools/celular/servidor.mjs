// Serve a página de pré-visualização em moldura de celular (tools/celular/index.html).
// Uso: node tools/celular/servidor.mjs [porta]   (padrão 8090)
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const porta = Number(process.argv[2] ?? 8090);
const pagina = new URL('./index.html', import.meta.url);

createServer((req, res) => {
  if (req.url !== '/' && !req.url.startsWith('/?')) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(readFileSync(pagina));
}).listen(porta, 'localhost', () => console.log(`Celular: http://localhost:${porta}`));
