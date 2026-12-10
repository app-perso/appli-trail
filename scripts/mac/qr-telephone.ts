// « qr-telephone » : affiche le QR code de configuration du téléphone (dépôt + jeton + mot de passe).
// Le QR code n'est JAMAIS enregistré dans le dépôt : il s'affiche dans le terminal, et une page temporaire
// (hors du dépôt) s'ouvre dans le navigateur puis est effacée au bout de 3 minutes.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, platform } from 'node:os';
import { join } from 'node:path';
import QRCode from 'qrcode';
import { texteVersBase64 } from '../../src/lib/prive/chiffre.ts';
import { API, DEPOT, lancer, lireSecret, titre } from './commun.ts';

export function codeConfiguration(): string {
  const j = lireSecret('jeton');
  const m = lireSecret('mot-de-passe');
  if (!j || !m) throw new Error('Jeton ou mot de passe absent : lance d’abord « npm run init-donnees ».');
  return 'appli-trail-config:' + texteVersBase64(JSON.stringify({ d: DEPOT, j, m, ...(API ? { a: API } : {}) }));
}

export async function afficherQr(attendre = true) {
  titre('Configuration du téléphone');
  const code = codeConfiguration();
  console.log(await QRCode.toString(code, { type: 'terminal', small: true, errorCorrectionLevel: 'M' }));
  console.log('Sur l’iPhone : Appli Trail → Réglages → Données privées → « Scanner le QR code ».');
  if (platform() !== 'darwin' || !attendre) return;
  const dossier = mkdtempSync(join(tmpdir(), 'appli-trail-qr-'));
  const page = join(dossier, 'qr.html');
  const svg = await QRCode.toString(code, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8"><title>Appli Trail · configuration</title><body style="font:18px -apple-system,sans-serif;text-align:center;padding:24px"><h1>Scanne avec l’Appli Trail</h1><p>Réglages → Données privées → Scanner le QR code</p><div style="width:min(80vh,90vw);margin:auto">${svg}</div><p style="color:#a00">Page temporaire : elle sera effacée dans 3 minutes. Ne fais pas de capture d’écran.</p></body>`,
    { mode: 0o600 },
  );
  execFileSync('open', [page]);
  console.log('Page ouverte dans le navigateur (effacée dans 3 minutes)…');
  await new Promise((ok) => setTimeout(ok, 180_000));
  rmSync(dossier, { recursive: true, force: true });
  console.log('Page du QR code effacée.');
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(() => afficherQr());
