// Fiches publiques des courses (src/data/courses/<id>.json) : distance, D+, profil, ravitos, barrières, matériel, documents.
// Uniquement des informations publiques (règlement, site de l'organisation). Tes objectifs et résultats restent sur le téléphone.
// Format documenté dans COURSES_FORMAT.md.
import type { Race } from '../../db/types';

export interface RavitoOfficiel {
  nom: string;
  km: number;
  /** liquide, solide, complet, eau… (texte libre) */
  type?: string;
  /** Barrière horaire « HH:MM » (ou « J+1 03:30 ») */
  barriere?: string;
}

export interface DocumentCourse {
  titre: string;
  /** Chemin dans public/courses/<id>/ (ex. « reglement.pdf ») ou adresse https:// */
  fichier: string;
}

export interface CourseFiche {
  id: string;
  nom: string;
  /** Autres noms reconnus pour relier la fiche à une course du téléphone */
  alias?: string[];
  date?: string;
  date_texte?: string;
  distance_km?: number;
  dplus?: number;
  dmoins?: number;
  lieu?: string;
  depart?: string;
  heure_depart?: string;
  site?: string;
  /** Image du profil : chemin dans public/courses/<id>/ */
  profil_image?: string;
  /** Image de la carte du parcours : chemin dans public/courses/<id>/ */
  carte_image?: string;
  ravitos?: RavitoOfficiel[];
  materiel_obligatoire?: string[];
  materiel_conseille?: string[];
  documents?: DocumentCourse[];
  notes?: string;
  /** Date de la dernière mise à jour des infos (AAAA-MM-JJ) */
  maj?: string;
}

const modules = import.meta.glob('../../data/courses/*.json', { eager: true, import: 'default' }) as Record<string, CourseFiche>;
export const fiches: CourseFiche[] = Object.values(modules);

export const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** La fiche publique d'une course : par son lien explicite, sinon par son nom. */
export function ficheDe(race: Pick<Race, 'fiche' | 'name' | 'shortName'>): CourseFiche | undefined {
  if (race.fiche) return fiches.find((f) => f.id === race.fiche);
  const noms = [race.name, race.shortName].map(normaliser);
  return fiches.find((f) => [f.nom, ...(f.alias ?? [])].map(normaliser).some((n) => noms.includes(n)));
}

/** Adresse d'un fichier de la fiche (image, PDF) : fichier du dépôt ou lien externe. */
export const urlFichier = (f: CourseFiche, fichier: string) => (/^https?:\/\//.test(fichier) ? fichier : `${import.meta.env.BASE_URL}courses/${f.id}/${fichier}`);
