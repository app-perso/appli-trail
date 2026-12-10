// Faux serveur GitHub (API « contents ») pour les tests : rien ne sort de la machine.
// Usage : node scripts/tests/faux-github.mjs [port] [jeton]   → http://localhost:<port>
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export function demarrerFauxGithub({ port = 8787, jeton = 'jeton-de-test', depot = 'app-perso/appli-trail-data' } = {}) {
  const fichiers = new Map(); // chemin → { texte, sha }
  const commits = [];
  const sha = (t) => createHash('sha1').update(t + Math.random()).digest('hex');
  const serveur = createServer(async (req, res) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Accept, Content-Type, X-GitHub-Api-Version',
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    };
    const envoyer = (code, corps, type = 'application/json') => {
      res.writeHead(code, { ...cors, 'Content-Type': type });
      res.end(typeof corps === 'string' ? corps : JSON.stringify(corps));
    };
    if (req.method === 'OPTIONS') return envoyer(204, '');
    if (req.headers.authorization !== `Bearer ${jeton}`) return envoyer(401, { message: 'Bad credentials' });
    const url = new URL(req.url, 'http://x');
    const prefixe = `/repos/${depot}`;
    if (!url.pathname.startsWith(prefixe)) return envoyer(404, { message: 'Not Found' });
    const reste = url.pathname.slice(prefixe.length);
    if (reste === '' || reste === '/') return envoyer(200, { full_name: depot, private: true });
    if (!reste.startsWith('/contents')) return envoyer(404, { message: 'Not Found' });
    const chemin = decodeURIComponent(reste.slice('/contents/'.length)).replace(/\/$/, '');
    let corps = '';
    for await (const m of req) corps += m;
    if (req.method === 'GET') {
      const f = fichiers.get(chemin);
      if (f) {
        if ((req.headers.accept ?? '').includes('raw')) return envoyer(200, f.texte, 'text/plain');
        const grand = f.texte.length > 1_000_000;
        return envoyer(200, { type: 'file', name: chemin.split('/').pop(), path: chemin, sha: f.sha, size: f.texte.length, encoding: grand ? 'none' : 'base64', content: grand ? '' : Buffer.from(f.texte).toString('base64') });
      }
      const enfants = new Map();
      for (const [p, v] of fichiers) {
        if (chemin === '' || p.startsWith(chemin + '/')) {
          const rel = chemin === '' ? p : p.slice(chemin.length + 1);
          const nom = rel.split('/')[0];
          const dossier = rel.includes('/');
          enfants.set(nom, { name: nom, path: chemin ? `${chemin}/${nom}` : nom, sha: dossier ? 'dir' : v.sha, type: dossier ? 'dir' : 'file', size: dossier ? 0 : v.texte.length });
        }
      }
      return enfants.size ? envoyer(200, [...enfants.values()]) : envoyer(404, { message: 'Not Found' });
    }
    if (req.method === 'PUT') {
      const j = JSON.parse(corps);
      const f = fichiers.get(chemin);
      if (f && j.sha !== f.sha) return envoyer(409, { message: 'sha mismatch' });
      if (!f && j.sha) return envoyer(422, { message: 'sha for missing file' });
      const nouveau = { texte: Buffer.from(j.content, 'base64').toString('utf8'), sha: sha(chemin) };
      fichiers.set(chemin, nouveau);
      commits.push({ message: j.message, chemin });
      return envoyer(f ? 200 : 201, { content: { path: chemin, sha: nouveau.sha } });
    }
    if (req.method === 'DELETE') {
      const j = JSON.parse(corps);
      const f = fichiers.get(chemin);
      if (!f) return envoyer(404, { message: 'Not Found' });
      if (j.sha !== f.sha) return envoyer(409, { message: 'sha mismatch' });
      fichiers.delete(chemin);
      commits.push({ message: j.message, chemin });
      return envoyer(200, {});
    }
    envoyer(405, { message: 'Method not allowed' });
  });
  return new Promise((ok) => serveur.listen(port, () => ok({ url: `http://localhost:${port}`, fichiers, commits, fermer: () => serveur.close() })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await demarrerFauxGithub({ port: Number(process.argv[2] ?? 8787), jeton: process.argv[3] ?? 'jeton-de-test' });
  console.log(`Faux GitHub prêt sur ${s.url}`);
}
