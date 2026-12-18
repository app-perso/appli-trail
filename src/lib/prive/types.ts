// Types de la synchronisation privée côté appli (stockés dans IndexedDB, jamais exportés).

/** Configuration du téléphone : le mot de passe n'est PAS gardé, seulement la clé dérivée (non exportable). */
export interface PriveConfig {
  id: 'config';
  depot: string;
  jeton: string;
  api?: string;
  cle: CryptoKey;
  configureLe: string;
}

export interface PriveEtat {
  id: 'etat';
  derniereSync?: string;
  erreur?: { code: string; message: string; le: string };
  /** Dernier plan reçu du Mac */
  plan?: { version: string; date: string; recuLe: string; changements: string[]; vu: boolean };
  /** Dernier profil (courses, lieux…) appliqué */
  profilVersion?: string;
  /** Dernière version des fiches officielles des courses */
  fichesVersion?: string;
}

/** Profil personnel reçu du dépôt privé (déchiffré, gardé seulement sur ce téléphone). */
export interface PriveProfil {
  id: 'profil';
  version: string;
  /** Lieux de vie proposés dans « Où es-tu aujourd'hui ? » et dans Parcours */
  villes?: string[];
  /** Noms affichés des lieux du module Renfo (les ids restent génériques : salle, maison…) */
  lieuxRenfo?: Record<string, { nom?: string; court?: string }>;
  /** Ravito testé, affiché dans le plan de course */
  nutrition?: string;
}

/** Fiche officielle d'une course (profil, ravitos, matériel), avec ses images, reçue du dépôt privé. */
export interface PriveFiche {
  id: `fiche:${string}`;
  fiche: import('../courses/fiches').CourseFiche;
  /** Images de la fiche : nom du fichier → image en data: URL */
  images: Record<string, string>;
}

export type PriveEnregistrement = PriveConfig | PriveEtat | PriveProfil | PriveFiche;

/** Élément en attente d'envoi (hors connexion) : on garde seulement la référence, le contenu est relu à l'envoi. */
export interface PriveEnvoi {
  /** « seance:<id> » ou « checkin:<date> » */
  id: string;
  type: 'seance' | 'checkin';
  ref: string;
  ajouteLe: string;
  essais?: number;
}
