// Petit serveur de pages pour le dev et les tests : sert docs/ sur 127.0.0.1, rien d'autre.
// Usage : node tests/serveur.js [port]   (3222 par défaut, instance de dev)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const SITE = path.resolve(__dirname, '..', 'docs');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function repondre(req, res) {
  let chemin;
  try {
    chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    chemin = '';
  }
  if (chemin.endsWith('/')) chemin += 'index.html';
  const fichier = path.resolve(SITE, '.' + chemin);
  const dansLeSite = fichier.startsWith(SITE + path.sep);
  if (!dansLeSite || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Introuvable');
  }
  res.writeHead(200, {
    'content-type': TYPES[path.extname(fichier)] || 'application/octet-stream',
    'cache-control': 'no-store',
  });
  fs.createReadStream(fichier).pipe(res);
}

function demarrer(port) {
  return new Promise((ok) => {
    const serveur = http.createServer(repondre);
    serveur.listen(port, '127.0.0.1', () => ok(serveur));
  });
}

if (require.main === module) {
  const port = Number(process.argv[2]) || 3222;
  demarrer(port).then(() => console.log(`Les Reines de la Récup (dev) : http://127.0.0.1:${port}/`));
}

module.exports = { demarrer };
