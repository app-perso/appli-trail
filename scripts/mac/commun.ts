// Outils communs aux commandes du Mac : secrets (trousseau macOS), dossier du plan, accès au dépôt privé.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { Coffre } from '../../src/lib/prive/coffre.ts';
import type { ConfigDepot } from '../../src/lib/prive/depot.ts';

export const DEPOT = process.env.APPLI_TRAIL_DEPOT ?? 'app-perso/appli-trail-data';
/** Adresse de l'API GitHub (les tests utilisent un faux serveur local) */
export const API = process.env.APPLI_TRAIL_API;
export const DOSSIER = process.env.APPLI_TRAIL_DOSSIER ?? join(homedir(), 'Desktop', 'Plan trail Claude');
const SERVICE = 'appli-trail-data';
/** Hors macOS (ou pour les tests) : fichier de secrets HORS du dépôt, lisible par toi seul */
const FICHIER_SECRETS = process.env.APPLI_TRAIL_SECRETS ?? join(homedir(), '.appli-trail', 'secrets.json');
const trousseau = platform() === 'darwin' && !process.env.APPLI_TRAIL_SECRETS;

export type NomSecret = 'mot-de-passe' | 'jeton' | 'mot-de-passe-nouveau';

export function lireSecret(nom: NomSecret): string | undefined {
  if (trousseau) {
    try {
      return execFileSync('security', ['find-generic-password', '-s', SERVICE, '-a', nom, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return undefined;
    }
  }
  if (!existsSync(FICHIER_SECRETS)) return undefined;
  return (JSON.parse(readFileSync(FICHIER_SECRETS, 'utf8')) as Record<string, string>)[nom];
}

export function ecrireSecret(nom: NomSecret, valeur: string) {
  if (trousseau) {
    // -U : remplace s'il existe déjà. La valeur ne passe ni par un fichier ni par l'historique du terminal.
    execFileSync('security', ['add-generic-password', '-U', '-s', SERVICE, '-a', nom, '-l', `Appli Trail (${nom})`, '-w', valeur], { stdio: 'ignore' });
    return;
  }
  const dossier = join(FICHIER_SECRETS, '..');
  mkdirSync(dossier, { recursive: true, mode: 0o700 });
  const tout = existsSync(FICHIER_SECRETS) ? JSON.parse(readFileSync(FICHIER_SECRETS, 'utf8')) : {};
  writeFileSync(FICHIER_SECRETS, JSON.stringify({ ...tout, [nom]: valeur }, null, 2), { mode: 0o600 });
  chmodSync(FICHIER_SECRETS, 0o600);
}

export const ouSontLesSecrets = () => (trousseau ? `le trousseau macOS (service « ${SERVICE} »)` : FICHIER_SECRETS);

export function configDepot(): ConfigDepot {
  const jeton = lireSecret('jeton');
  if (!jeton) throw new Error('Jeton GitHub absent. Lance « npm run init-donnees » (voir A_FAIRE_PAR_MOI.md).');
  return { depot: DEPOT, jeton, api: API };
}

export async function ouvrirCoffre(): Promise<Coffre> {
  const mdp = lireSecret('mot-de-passe');
  if (!mdp) throw new Error('Mot de passe de chiffrement absent. Lance « npm run init-donnees ».');
  return Coffre.ouvrir(configDepot(), mdp);
}

/** Dernier fichier Excel du plan dans le dossier (le plus récent, hors sauvegardes et fichiers temporaires). */
export function dernierExcel(): string {
  if (!existsSync(DOSSIER)) throw new Error(`Dossier introuvable : ${DOSSIER}`);
  const xl = readdirSync(DOSSIER)
    .filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$') && !/sauvegarde|backup/i.test(f) && /plan/i.test(f))
    .map((f) => ({ f, t: statSync(join(DOSSIER, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  if (!xl.length) throw new Error(`Aucun fichier Excel de plan (nom contenant « plan », .xlsx) dans ${DOSSIER}`);
  return join(DOSSIER, xl[0].f);
}

/** « 2026-12-10 21:40 » (heure de Paris) */
export function horodatage(d = new Date()) {
  const f = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return f.format(d).replace(',', '');
}
export const aujourdhui = () => horodatage().slice(0, 10);

/** Pose une question dans le Terminal. secret = true : ce qui est tapé ou collé ne s'affiche pas. */
export async function demander(question: string, secret = false): Promise<string> {
  if (!secret || !process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const r = await rl.question(question);
    rl.close();
    return r.trim();
  }
  process.stdout.write(question);
  const muet = new Writable({ write: (_morceau, _enc, fini) => fini() });
  const rl = createInterface({ input: process.stdin, output: muet, terminal: true });
  const r = await rl.question('');
  rl.close();
  process.stdout.write(r.trim() ? '•••••••• (reçu, masqué)\n' : '\n');
  return r.trim();
}

export function titre(t: string) {
  console.log(`\n=== ${t} ===`);
}

/** Lance une commande et affiche une erreur claire (sans pile technique) si elle échoue. */
export async function lancer(f: () => Promise<void>) {
  try {
    await f();
  } catch (e) {
    console.error(`\n✗ ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  }
}
