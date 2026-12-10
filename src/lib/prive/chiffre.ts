// Chiffrement des données personnelles : AES-GCM 256 bits, clé dérivée du mot de passe avec PBKDF2-SHA256.
// Même code dans le navigateur (Web Crypto) et sur le Mac (Node ≥ 22, globalThis.crypto).
//
// - cle.json (dans le dépôt privé, non secret) : sel + nombre d'itérations + petit texte chiffré de contrôle,
//   pour dériver la même clé partout et reconnaître un mauvais mot de passe.
// - chaque fichier de données est une « enveloppe » JSON { v, alg, iv, donnees } ; le chemin du fichier
//   est lié au chiffrement (données additionnelles) : on ne peut pas échanger deux fichiers sans le voir.
import { ErreurPrive } from './erreurs.ts';

export const ITERATIONS = 600_000;
const CONTROLE = 'appli-trail : mot de passe correct';

export interface FichierCle {
  format: 'appli-trail-cle';
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  sel: string;
  controle: Enveloppe;
}

export interface Enveloppe {
  v: 1;
  alg: 'AES-GCM';
  iv: string;
  donnees: string;
}

const sub = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function versBase64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/\s/g, ''));
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
}
export const texteVersBase64 = (t: string) => versBase64(enc.encode(t));
export const base64VersTexte = (b: string) => dec.decode(deBase64(b));

/** Mot de passe fort : 32 caractères aléatoires (≈ 190 bits), sans caractères ambigus. */
export function genererMotDePasse(longueur = 32): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';
  const r = globalThis.crypto.getRandomValues(new Uint8Array(longueur * 2));
  let s = '';
  for (const x of r) {
    if (x < 236) s += alphabet[x % alphabet.length]; // 236 = 4 × 59 : pas de biais
    if (s.length === longueur) break;
  }
  return s.length === longueur ? s : genererMotDePasse(longueur);
}

export async function deriverCle(motDePasse: string, sel: Uint8Array<ArrayBuffer>, iterations = ITERATIONS): Promise<CryptoKey> {
  const base = await sub().importKey('raw', enc.encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
  return sub().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function chiffrerTexte(cle: CryptoKey, texte: string, chemin: string): Promise<Enveloppe> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await sub().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(chemin) }, cle, enc.encode(texte));
  return { v: 1, alg: 'AES-GCM', iv: versBase64(iv), donnees: versBase64(new Uint8Array(ct)) };
}

export async function dechiffrerTexte(cle: CryptoKey, env: Enveloppe, chemin: string): Promise<string> {
  if (!env || env.alg !== 'AES-GCM' || !env.iv || !env.donnees) throw new ErreurPrive('format', chemin);
  try {
    const pt = await sub().decrypt({ name: 'AES-GCM', iv: deBase64(env.iv), additionalData: enc.encode(chemin) }, cle, deBase64(env.donnees));
    return dec.decode(pt);
  } catch {
    throw new ErreurPrive('mot-de-passe', chemin);
  }
}

/** Objet → texte du fichier chiffré (à écrire tel quel dans le dépôt). */
export async function chiffrerJson(cle: CryptoKey, objet: unknown, chemin: string): Promise<string> {
  return JSON.stringify(await chiffrerTexte(cle, JSON.stringify(objet), chemin));
}

export async function dechiffrerJson<T = unknown>(cle: CryptoKey, texte: string, chemin: string): Promise<T> {
  let env: Enveloppe;
  try {
    env = JSON.parse(texte);
  } catch {
    throw new ErreurPrive('format', chemin);
  }
  const t = await dechiffrerTexte(cle, env, chemin);
  try {
    return JSON.parse(t) as T;
  } catch {
    throw new ErreurPrive('format', chemin);
  }
}

export async function creerFichierCle(motDePasse: string, iterations = ITERATIONS): Promise<{ fichier: FichierCle; cle: CryptoKey }> {
  const sel = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cle = await deriverCle(motDePasse, sel, iterations);
  const controle = await chiffrerTexte(cle, CONTROLE, 'cle.json');
  return { fichier: { format: 'appli-trail-cle', v: 1, kdf: 'PBKDF2-SHA256', iterations, sel: versBase64(sel), controle }, cle };
}

/** Dérive la clé et vérifie le mot de passe (erreur « mot-de-passe » s'il est faux). */
export async function ouvrirFichierCle(fichier: FichierCle, motDePasse: string): Promise<CryptoKey> {
  if (fichier?.format !== 'appli-trail-cle' || !fichier.sel) throw new ErreurPrive('format', 'cle.json');
  const cle = await deriverCle(motDePasse, deBase64(fichier.sel), fichier.iterations);
  if ((await dechiffrerTexte(cle, fichier.controle, 'cle.json')) !== CONTROLE) throw new ErreurPrive('mot-de-passe');
  return cle;
}
