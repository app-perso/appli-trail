// Module Renfo : types des fichiers de données (src/data/renfo/**).
// Le format est documenté dans le README (section « Module Renfo »). Ces types en sont la référence.

// ---------------------------------------------------------------------------
// Référentiels : lieux, matériel, catégories
// ---------------------------------------------------------------------------

/** Un matériel (machine, élastique, haltères…). « aucun » = poids du corps + mobilier ordinaire (chaise, mur, escalier). */
export interface Materiel {
  id: string;
  nom: string;
}

/** Un lieu d'entraînement et le matériel qu'on y trouve. Le poids du corps (« aucun ») est toujours disponible. */
export interface Lieu {
  id: string;
  nom: string;
  /** Nom court pour les boutons */
  court: string;
  description?: string;
  /** Ids de matériel disponibles ici */
  materiel: string[];
}

export interface Categorie {
  id: string;
  nom: string;
}

// ---------------------------------------------------------------------------
// Animation : squelette 2D + positions clés
// ---------------------------------------------------------------------------

/** Articulations nommées : sert à ancrer la silhouette et à accrocher le décor. */
export type Joint =
  | 'hanche'
  | 'epaule'
  | 'tete'
  | 'coude'
  | 'poignet'
  | 'genou_av'
  | 'cheville_av'
  | 'orteil_av'
  | 'genou_ar'
  | 'cheville_ar'
  | 'orteil_ar';

/**
 * Angles d'une jambe, en degrés, mesurés depuis la verticale vers le BAS, positifs vers l'AVANT (sens du regard).
 * cuisse : hanche→genou ; tibia : genou→cheville ; pied : cheville→orteils (90 = pied à plat, 45 = sur la pointe).
 */
export interface JambeAngles {
  cuisse?: number;
  tibia?: number;
  pied?: number;
}

/** Angles d'un bras (même convention) : haut = épaule→coude ; avant = coude→poignet. */
export interface BrasAngles {
  haut?: number;
  avant?: number;
}

/**
 * Une position clé. Seuls les champs qui changent sont à écrire : le reste est repris de la position précédente
 * (la toute première est complétée par une posture debout par défaut).
 */
export interface Pose {
  /** Moment dans la boucle, de 0 (début) à 1 (fin) */
  t: number;
  /** Tronc : 0 = droit, positif = penché vers l'avant, 90 = horizontal vers l'avant */
  tronc?: number;
  /** Tête : angle du cou (par défaut, dans le prolongement du tronc) */
  tete?: number;
  /** Raccourci : les deux jambes ensemble */
  jambes?: JambeAngles;
  /** Jambe proche / jambe de devant (jambe de travail pour un exercice unilatéral) */
  jambe_av?: JambeAngles;
  /** Jambe éloignée / jambe arrière */
  jambe_ar?: JambeAngles;
  bras?: BrasAngles;
  bras_ar?: BrasAngles;
}

/** Point fixe de la silhouette (x en unités de la scène, y = hauteur au-dessus du sol ; y absent = posé au sol). */
export interface Ancrage {
  joint: Joint;
  x?: number;
  y?: number;
}

/** Matériel simplement suggéré dans la scène. Positions en unités de la scène (x vers la droite, y vers le haut depuis le sol). */
export type Decor =
  | { type: 'marche'; x: number; largeur: number; hauteur: number }
  | { type: 'banc'; x: number; largeur: number; hauteur: number }
  | { type: 'mur'; x: number }
  | { type: 'elastique'; entre: [Joint, Joint] }
  | { type: 'halteres'; joint: Joint }
  | { type: 'kettlebell'; joint: Joint }
  | { type: 'siege'; x: number; y: number; dossier: number }
  | { type: 'plateau'; joint: Joint }
  | { type: 'coussin'; joint: Joint };

export interface Animation {
  /** profil (défaut) : les deux jambes se superposent ; face : jambes et bras écartés de chaque côté */
  vue?: 'profil' | 'face';
  /** Durée d'une boucle complète, en millisecondes */
  duree_ms: number;
  /** Point fixe (par défaut : cheville avant, posée au sol) */
  ancrage?: Ancrage;
  /**
   * Inclinaison du sol en degrés (positif = montée vers la droite). La scène est écrite dans le repère du sol :
   * les angles du tronc se mesurent par rapport à la perpendiculaire au sol, puis tout est incliné.
   */
  pente?: number;
  poses: Pose[];
  decor?: Decor[];
  /** Index de la position « arrivée » montrée en image fixe (par défaut : la 2e) */
  arrivee?: number;
}

// ---------------------------------------------------------------------------
// Exercice
// ---------------------------------------------------------------------------

/** Comment faire l'exercice dans un lieu précis. */
export interface ExerciceLieu {
  /** Matériel utilisé ici (ids de materiel.json ; ['aucun'] = poids du corps) */
  materiel: string[];
  /** Précision propre à ce lieu (ex. « pied arrière sur une chaise ») */
  note?: string;
}

/** Exercice de remplacement quand celui-ci n'est pas faisable dans un lieu. */
export interface Equivalence {
  exercice: string;
  note?: string;
}

export interface Variante {
  nom: string;
  note?: string;
}

/** Alerte pour les exercices qui chargent la rotule. */
export interface AlerteGenou {
  /** vigilance : à surveiller ; forte : amplitude et charge à limiter */
  niveau: 'vigilance' | 'forte';
  texte: string;
}

export interface Exercice {
  id: string;
  nom: string;
  categorie: string;
  /**
   * Famille de mouvement : sert à proposer automatiquement un remplaçant quand un lieu n'a ni l'exercice ni
   * d'équivalence déclarée (même valeur = mouvement comparable).
   */
  mouvement?: string;
  muscles: string[];
  /** Se fait une jambe (ou un côté) à la fois */
  unilateral?: boolean;
  /** true = exercice propre à un lieu (ex. montée sur sentier) : pas d'équivalent ailleurs, on l'omet simplement */
  sans_equivalent?: boolean;
  /** Où l'exercice se fait directement, et avec quoi */
  lieux: Record<string, ExerciceLieu>;
  /** Où il ne se fait pas : par quoi le remplacer */
  equivalences?: Record<string, Equivalence>;
  description: {
    depart: string;
    execution: string[];
    respiration: string;
    /** Tempo « descente-pause bas-montée-pause haut » en secondes, ex. « 3-1-1-0 » */
    tempo: string;
  };
  /** 2 ou 3 consignes clés */
  consignes: string[];
  erreurs: string[];
  alerte_genou?: AlerteGenou;
  variantes?: { faciles?: Variante[]; difficiles?: Variante[] };
  animation: Animation;
}

// ---------------------------------------------------------------------------
// Séance
// ---------------------------------------------------------------------------

/** Paramètres d'un exercice dans une séance. Les niveaux peuvent les remplacer un par un. */
export interface ParamsExercice {
  series?: number;
  /** Répétitions : un nombre ou une fourchette « 10-15 » */
  reps?: number | string;
  /** Durée de travail en secondes : un nombre ou une fourchette « 30-45 » (le chrono part de la valeur haute) */
  duree_s?: number | string;
  tempo?: string;
  /** Indication de charge, texte libre (« poids du corps », « haltère léger »…) */
  charge?: string;
  /** Une jambe / un côté à la fois : la série se fait à droite puis à gauche */
  unilateral?: boolean;
  /** Repos entre les séries, en secondes */
  repos_s?: number;
  /** Consigne affichée en gros pendant l'exercice */
  note?: string;
}

/** Un exercice de la séance (ou une étape libre : marche, trottinement…). */
export interface ItemExercice extends ParamsExercice {
  /** Identifiant local, unique dans la version : sert aux niveaux (surcharges) */
  ref: string;
  /** Id d'un exercice de la bibliothèque */
  exercice?: string;
  /** Étape sans exercice de la bibliothèque */
  libre?: { nom: string; description?: string };
}

export interface BlocSeries {
  type: 'series';
  id: string;
  titre: string;
  consigne?: string;
  exercices: ItemExercice[];
  /** Repos entre deux exercices, en secondes */
  repos_entre_exos_s?: number;
}

export interface BlocCircuit {
  type: 'circuit';
  id: string;
  titre: string;
  consigne?: string;
  /** Nombre de tours… */
  tours?: number;
  /** …ou durée totale du circuit en minutes (on enchaîne les tours jusqu'au bout) */
  duree_min?: number;
  /** Repos entre deux exercices du tour, en secondes (0 = on enchaîne) */
  repos_entre_exos_s?: number;
  /** Repos entre deux tours, en secondes */
  repos_tour_s?: number;
  exercices: ItemExercice[];
}

export type Bloc = BlocSeries | BlocCircuit;

/** Échauffement ou retour au calme */
export interface Phase {
  duree_min?: number;
  consigne?: string;
  etapes: ItemExercice[];
}

export interface VersionSeance {
  echauffement?: Phase;
  blocs: Bloc[];
  retour_calme?: Phase;
}

export interface OptionNiveau {
  id: string;
  libelle: string;
  consigne?: string;
  surcharges?: Record<string, Partial<ParamsExercice>>;
}

export interface Niveau {
  /** 1 à 4 (consécutifs) */
  niveau: number;
  titre: string;
  resume: string;
  /** Durée du niveau en minutes : un nombre ou une fourchette « 25-30 » */
  duree_min: number | string;
  /** Moment ou contexte (ex. « en fin de sortie longue ») */
  contexte?: string;
  /** Remplace des paramètres d'exercices, par ref */
  surcharges?: Record<string, Partial<ParamsExercice>>;
  /** Remplace tours / durée de circuits, par id de bloc */
  blocs?: Record<string, { tours?: number; duree_min?: number }>;
  /** « Une seule variante plus dure à la fois » : l'utilisateur en choisit une */
  option_unique?: { libelle: string; options: OptionNiveau[] };
  /** Règle de passage au niveau suivant (texte affiché) */
  regle_passage?: string;
}

export interface Seance {
  id: string;
  titre: string;
  /** Ce qu'elle travaille et pourquoi */
  objectif: string;
  duree_min: number | string;
  /** Version prise comme modèle quand le lieu choisi n'a pas de version (par défaut : la première) */
  version_reference?: string;
  /** Une version par lieu (clé = id de lieu) */
  versions: Record<string, VersionSeance>;
  niveaux?: Niveau[];
  /** Règle de passage commune à tous les niveaux (chaque niveau peut avoir la sienne) */
  regle_passage?: string;
}

// ---------------------------------------------------------------------------
// Bibliothèque chargée
// ---------------------------------------------------------------------------

export interface FichierData<T> {
  /** Nom du fichier, pour les messages d'erreur */
  fichier: string;
  data: T;
}

export interface Bibliotheque {
  lieux: Lieu[];
  materiel: Materiel[];
  categories: Categorie[];
  exercices: FichierData<Exercice>[];
  seances: FichierData<Seance>[];
}
