// Chargement des fichiers de données du module Renfo (src/data/renfo/**), inclus dans l'appli à la publication.
// Pour ajouter un exercice ou une séance : déposer un fichier .json dans le bon dossier, sans toucher au code.
import type { Bibliotheque, Categorie, Exercice, FichierData, Lieu, Materiel, Seance } from './types';
import lieux from '../../data/renfo/lieux.json';
import materiel from '../../data/renfo/materiel.json';
import categories from '../../data/renfo/categories.json';
import { validerBibliotheque } from './valider';

function charger<T>(modules: Record<string, unknown>): FichierData<T>[] {
  return Object.entries(modules)
    .map(([chemin, data]) => ({ fichier: chemin.split('/').pop() ?? chemin, data: data as T }))
    .sort((a, b) => a.fichier.localeCompare(b.fichier));
}

export const bibliotheque: Bibliotheque = {
  lieux: lieux as Lieu[],
  materiel: materiel as Materiel[],
  categories: categories as Categorie[],
  exercices: charger<Exercice>(import.meta.glob('../../data/renfo/exercices/*.json', { eager: true, import: 'default' })),
  seances: charger<Seance>(import.meta.glob('../../data/renfo/seances/*.json', { eager: true, import: 'default' })),
};

// Aide à l'écriture des fichiers : les problèmes s'affichent dans la console du navigateur (pas pour l'utilisateur).
if (import.meta.env.DEV) {
  const r = validerBibliotheque(bibliotheque);
  for (const e of r.erreurs) console.error('[renfo]', e);
  for (const a of r.avertissements) console.warn('[renfo]', a);
}

export const exercices: Exercice[] = bibliotheque.exercices.map((f) => f.data);
export const seances: Seance[] = bibliotheque.seances.map((f) => f.data);
export const exerciceParId = (id: string) => exercices.find((e) => e.id === id);
export const seanceParId = (id: string) => seances.find((s) => s.id === id);
export const lieuParId = (id: string) => bibliotheque.lieux.find((l) => l.id === id);
export const materielParId = (id: string) => bibliotheque.materiel.find((m) => m.id === id);
export const categorieParId = (id: string) => bibliotheque.categories.find((c) => c.id === id);

import { resoudreSeance, exerciceDansLieu } from './moteur';
/** La séance prête à afficher ou à guider, pour un lieu et un niveau (avec les équivalences automatiques). */
export const resoudre = (s: Seance, lieu: string, niveau: number, option?: string) => resoudreSeance(exercices, s, lieu, niveau, option);
export const exerciceIci = (id: string, lieu: string) => exerciceDansLieu(exercices, id, lieu);
