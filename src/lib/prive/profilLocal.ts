// Lecture du profil personnel gardé sur ce téléphone (reçu chiffré du dépôt privé, voir profil.ts).
// Sans profil (téléphone pas encore configuré), l'appli utilise des valeurs génériques.
import { db } from '../../db/db';
import { useLive } from '../useLive';
import { bibliotheque } from '../renfo/data';
import type { PriveProfil } from './types';

export const VILLES_PAR_DEFAUT = ['Maison', 'Ailleurs'];

const lireProfil = async () => (await db.prive.get('profil')) as PriveProfil | undefined;

export function useProfilPrive(): PriveProfil | undefined | null {
  const p = useLive(async () => (await lireProfil()) ?? null);
  return p;
}

export function villesDe(p: PriveProfil | null | undefined): string[] {
  return p?.villes?.length ? p.villes : VILLES_PAR_DEFAUT;
}

// Noms d'origine des lieux Renfo, pour pouvoir revenir aux noms génériques
const origine = new Map(bibliotheque.lieux.map((l) => [l.id, { nom: l.nom, court: l.court }]));

/** Remplace les noms affichés des lieux Renfo par ceux du profil (ou remet les noms génériques). */
export function appliquerNomsLieux(p: PriveProfil | null | undefined): void {
  for (const l of bibliotheque.lieux) {
    const o = origine.get(l.id)!;
    const perso = p?.lieuxRenfo?.[l.id];
    l.nom = perso?.nom || o.nom;
    l.court = perso?.court || o.court;
  }
}

/** Au démarrage : applique les noms déjà reçus. */
export async function chargerProfilLocal(): Promise<void> {
  appliquerNomsLieux(await lireProfil());
}
