// Fiches officielles des courses : distance, D+, profil, ravitos, barrières, matériel, documents.
// Elles disent quelles courses tu prépares : elles sont donc dans le dépôt PRIVÉ (courses/fiches/), chiffrées,
// et arrivent sur le téléphone à la synchronisation (voir src/lib/prive/profil.ts).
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
  /** Nom du fichier joint à la fiche dans le dépôt privé, ou adresse https:// */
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
  /** Image du profil : nom du fichier joint à la fiche */
  profil_image?: string;
  /** Image de la carte du parcours : nom du fichier joint à la fiche */
  carte_image?: string;
  ravitos?: RavitoOfficiel[];
  materiel_obligatoire?: string[];
  materiel_conseille?: string[];
  documents?: DocumentCourse[];
  notes?: string;
  /** Date de la dernière mise à jour des infos (AAAA-MM-JJ) */
  maj?: string;
}


export const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** La fiche publique d'une course : par son lien explicite, sinon par son nom. */
export function ficheDe<F extends CourseFiche>(race: Pick<Race, 'fiche' | 'name' | 'shortName'>, fiches: F[]): F | undefined {
  if (race.fiche) return fiches.find((f) => f.id === race.fiche);
  const noms = [race.name, race.shortName].map(normaliser);
  return fiches.find((f) => [f.nom, ...(f.alias ?? [])].map(normaliser).some((n) => noms.includes(n)));
}

/** Adresse d'un fichier de la fiche (image, PDF) : image reçue du dépôt privé ou lien externe. */
export const urlFichier = (images: Record<string, string>, fichier: string) => (/^https?:\/\//.test(fichier) ? fichier : images[fichier]);
