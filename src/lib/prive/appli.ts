// Synchronisation privée côté appli : configuration du téléphone (QR code), état, et synchro à l'ouverture.
import { db } from '../../db/db';
import { Coffre } from './coffre';
import { base64VersTexte } from './chiffre';
import { ErreurPrive, messageErreur } from './erreurs';
import type { PriveConfig, PriveEtat } from './types';

export const PREFIXE_QR = 'appli-trail-config:';

export interface ConfigQR {
  depot: string;
  jeton: string;
  motDePasse: string;
  api?: string;
}

/** Lit le texte du QR code (ou collé) : « appli-trail-config:<base64 de { d, j, m, a? }> ». */
export function decoderConfig(texte: string): ConfigQR {
  const t = texte.trim();
  if (!t.startsWith(PREFIXE_QR)) throw new ErreurPrive('format', 'ce n’est pas un code de configuration Appli Trail');
  try {
    const o = JSON.parse(base64VersTexte(t.slice(PREFIXE_QR.length)));
    if (!o.d || !o.j || !o.m) throw new Error();
    return { depot: o.d, jeton: o.j, motDePasse: o.m, api: o.a };
  } catch {
    throw new ErreurPrive('format', 'code de configuration incomplet');
  }
}

export async function lireConfig(): Promise<PriveConfig | undefined> {
  return (await db.prive.get('config')) as PriveConfig | undefined;
}
export async function lireEtat(): Promise<PriveEtat> {
  return ((await db.prive.get('etat')) as PriveEtat | undefined) ?? { id: 'etat' };
}
export async function majEtat(patch: Partial<Omit<PriveEtat, 'id'>>) {
  await db.prive.put({ ...(await lireEtat()), ...patch, id: 'etat' });
}

/** Vérifie jeton + dépôt + mot de passe, puis enregistre la configuration (sans le mot de passe). */
export async function configurer(texte: string): Promise<void> {
  const c = decoderConfig(texte);
  const coffre = await Coffre.ouvrir({ depot: c.depot, jeton: c.jeton, api: c.api }, c.motDePasse);
  const config: PriveConfig = { id: 'config', depot: c.depot, jeton: c.jeton, api: c.api, cle: coffre.cle, configureLe: new Date().toISOString() };
  await db.prive.put(config);
  await majEtat({ erreur: undefined });
}

/** Déconnecte ce téléphone : supprime jeton et clé (les données déjà sur le téléphone restent). */
export async function oublier(): Promise<void> {
  // Config, état, profil et fiches de courses : tout ce qui vient du dépôt privé
  await db.prive.clear();
  const { appliquerNomsLieux } = await import('./profilLocal');
  appliquerNomsLieux(null);
}

export async function coffreActif(): Promise<Coffre | null> {
  const c = await lireConfig();
  if (!c) return null;
  const { Depot } = await import('./depot');
  return new Coffre(new Depot({ depot: c.depot, jeton: c.jeton, api: c.api }), c.cle);
}

type EtapeSync = (coffre: Coffre) => Promise<void>;
const etapes: EtapeSync[] = [];
/** Les modules (plan, envois, profil) s'inscrivent ici. */
export function surSynchro(e: EtapeSync) {
  if (!etapes.includes(e)) etapes.push(e);
}

let enCours: Promise<void> | undefined;
/** Synchronise tout (envois en attente, plan, profil). Ne lève jamais : l'erreur est gardée dans l'état. */
export function synchroniser(): Promise<void> {
  enCours ??= (async () => {
    try {
      const coffre = await coffreActif();
      if (!coffre) return;
      await coffre.depot.verifier();
      for (const e of etapes) await e(coffre);
      await majEtat({ derniereSync: new Date().toISOString(), erreur: undefined });
    } catch (e) {
      await majEtat({ erreur: { code: e instanceof ErreurPrive ? e.code : 'inconnu', message: messageErreur(e), le: new Date().toISOString() } });
    } finally {
      enCours = undefined;
    }
  })();
  return enCours;
}
