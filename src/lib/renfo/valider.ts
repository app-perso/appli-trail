// Contrôle des fichiers de données du module Renfo.
// Utilisé par l'appli (alerte en console) et par scripts/verifier-renfo.mjs (bloque la publication si un fichier est invalide).
// Fichier volontairement autonome : uniquement des « import type », pour pouvoir tourner directement avec Node.
import type { Bibliotheque, Bloc, Exercice, ItemExercice, Joint, Seance } from './types';

export interface Rapport {
  /** Bloquants : le fichier est inutilisable ou incohérent */
  erreurs: string[];
  /** À corriger si possible, sans bloquer */
  avertissements: string[];
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const JOINTS: Joint[] = ['hanche', 'epaule', 'tete', 'coude', 'poignet', 'genou_av', 'cheville_av', 'orteil_av', 'genou_ar', 'cheville_ar', 'orteil_ar'];
const DECORS = ['marche', 'banc', 'mur', 'elastique', 'halteres', 'kettlebell', 'siege', 'plateau', 'coussin'];
const NOMBRE_OU_FOURCHETTE = /^\d+(-\d+)?$/;

const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const estTexte = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const estNombreOuFourchette = (v: unknown) => (estNombre(v) && v >= 0) || (typeof v === 'string' && NOMBRE_OU_FOURCHETTE.test(v));
const estListeTextes = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(estTexte);

/** Vérifie toute la bibliothèque. */
export function validerBibliotheque(b: Bibliotheque): Rapport {
  const erreurs: string[] = [];
  const avertissements: string[] = [];
  const err = (f: string, msg: string) => erreurs.push(`${f} : ${msg}`);
  const warn = (f: string, msg: string) => avertissements.push(`${f} : ${msg}`);

  // --- Référentiels ---
  const idsUniques = (nom: string, ids: string[]) => {
    const vus = new Set<string>();
    for (const id of ids) {
      if (typeof id !== 'string' || !ID.test(id)) err(nom, `id « ${id} » invalide (minuscules, chiffres et tirets, ex. « maison-equipee »)`);
      if (vus.has(id)) err(nom, `id « ${id} » en double`);
      vus.add(id);
    }
    return vus;
  };
  const lieuIds = idsUniques('lieux.json', b.lieux.map((l) => l.id));
  const materielIds = idsUniques('materiel.json', b.materiel.map((m) => m.id));
  const categorieIds = idsUniques('categories.json', b.categories.map((c) => c.id));
  if (!lieuIds.size) err('lieux.json', 'au moins un lieu est nécessaire');
  if (!materielIds.has('aucun')) err('materiel.json', 'il faut un matériel « aucun » (poids du corps)');
  for (const l of b.lieux) {
    if (!estTexte(l.nom) || !estTexte(l.court)) err('lieux.json', `lieu « ${l.id} » : « nom » et « court » sont obligatoires`);
    if (!Array.isArray(l.materiel)) err('lieux.json', `lieu « ${l.id} » : « materiel » doit être une liste`);
    else for (const m of l.materiel) if (!materielIds.has(m)) err('lieux.json', `lieu « ${l.id} » : matériel « ${m} » inconnu`);
  }
  /** Matériel réellement disponible dans un lieu (le poids du corps toujours) */
  const dispo = (lieu: string) => new Set<string>(['aucun', ...(b.lieux.find((l) => l.id === lieu)?.materiel ?? [])]);

  // --- Exercices ---
  const exos = new Map<string, Exercice>();
  for (const { fichier, data: e } of b.exercices) {
    const f = `exercices/${fichier}`;
    if (!ID.test(String(e.id))) err(f, `id « ${e.id} » invalide (minuscules, chiffres et tirets)`);
    else if (exos.has(e.id)) err(f, `id « ${e.id} » déjà utilisé par un autre exercice`);
    else exos.set(e.id, e);
    if (fichier.replace(/\.json$/, '') !== e.id) warn(f, `le nom du fichier devrait être « ${e.id}.json »`);
  }
  for (const { fichier, data: e } of b.exercices) {
    const f = `exercices/${fichier}`;
    if (!estTexte(e.nom)) err(f, '« nom » est obligatoire');
    if (!categorieIds.has(e.categorie)) err(f, `catégorie « ${e.categorie} » inconnue (voir categories.json)`);
    if (!estListeTextes(e.muscles)) err(f, '« muscles » doit être une liste de textes');

    const lieux = e.lieux ?? {};
    if (!Object.keys(lieux).length) err(f, '« lieux » : au moins un lieu où l\'exercice se fait');
    for (const [lieu, info] of Object.entries(lieux)) {
      if (!lieuIds.has(lieu)) {
        err(f, `lieux : lieu « ${lieu} » inconnu`);
        continue;
      }
      if (!Array.isArray(info.materiel) || !info.materiel.length) {
        err(f, `lieux.${lieu}.materiel : liste obligatoire (['aucun'] pour le poids du corps)`);
        continue;
      }
      for (const m of info.materiel) {
        if (!materielIds.has(m)) err(f, `lieux.${lieu}.materiel : matériel « ${m} » inconnu`);
        else if (!dispo(lieu).has(m)) err(f, `lieux.${lieu}.materiel : « ${m} » n'est pas disponible dans ce lieu (voir lieux.json)`);
      }
    }
    for (const [lieu, eq] of Object.entries(e.equivalences ?? {})) {
      if (!lieuIds.has(lieu)) err(f, `equivalences : lieu « ${lieu} » inconnu`);
      else if (lieux[lieu]) warn(f, `equivalences.${lieu} : l'exercice se fait déjà dans ce lieu, l'équivalence est inutile`);
      const cible = exos.get(eq.exercice);
      if (!cible) err(f, `equivalences.${lieu} : exercice « ${eq.exercice} » introuvable`);
      else if (!cible.lieux?.[lieu]) err(f, `equivalences.${lieu} : « ${eq.exercice} » ne se fait pas non plus dans ce lieu`);
      else if (cible.id === e.id) err(f, `equivalences.${lieu} : un exercice ne peut pas être son propre équivalent`);
    }
    for (const l of lieuIds) if (!lieux[l] && !e.equivalences?.[l]) warn(f, `rien pour le lieu « ${l} » (ni exercice direct ni équivalence) : l'appli cherchera un remplaçant du même mouvement`);

    const d = e.description;
    if (!d || !estTexte(d.depart)) err(f, 'description.depart (position de départ) est obligatoire');
    if (!d || !estListeTextes(d.execution)) err(f, 'description.execution : liste d\'étapes obligatoire');
    if (!d || !estTexte(d.respiration)) err(f, 'description.respiration est obligatoire');
    if (!d || !estTexte(d.tempo)) err(f, 'description.tempo est obligatoire (ex. « 3-1-1-0 »)');
    if (!Array.isArray(e.consignes) || e.consignes.length < 2 || e.consignes.length > 3 || !e.consignes.every(estTexte)) err(f, '« consignes » : 2 ou 3 consignes clés');
    if (!estListeTextes(e.erreurs)) err(f, '« erreurs » : au moins une erreur fréquente');
    if (e.alerte_genou) {
      if (e.alerte_genou.niveau !== 'vigilance' && e.alerte_genou.niveau !== 'forte') err(f, 'alerte_genou.niveau : « vigilance » ou « forte »');
      if (!estTexte(e.alerte_genou.texte)) err(f, 'alerte_genou.texte est obligatoire');
    }
    for (const sens of ['faciles', 'difficiles'] as const)
      for (const v of e.variantes?.[sens] ?? []) if (!estTexte(v.nom)) err(f, `variantes.${sens} : « nom » obligatoire`);

    validerAnimation(e, f, err, warn);
  }

  // --- Séances ---
  const seanceIds = new Set<string>();
  for (const { fichier, data: s } of b.seances) {
    const f = `seances/${fichier}`;
    if (!ID.test(String(s.id))) err(f, `id « ${s.id} » invalide`);
    else if (seanceIds.has(s.id)) err(f, `id « ${s.id} » déjà utilisé`);
    seanceIds.add(s.id);
    if (fichier.replace(/\.json$/, '') !== s.id) warn(f, `le nom du fichier devrait être « ${s.id}.json »`);
    validerSeance(s, f, lieuIds, exos, err, warn);
  }

  return { erreurs, avertissements };
}

function validerAnimation(e: Exercice, f: string, err: (f: string, m: string) => void, warn: (f: string, m: string) => void) {
  const a = e.animation;
  if (!a) return err(f, '« animation » est obligatoire');
  if (!estNombre(a.duree_ms) || a.duree_ms < 500 || a.duree_ms > 20000) err(f, 'animation.duree_ms : entre 500 et 20000');
  if (a.vue !== undefined && a.vue !== 'profil' && a.vue !== 'face') err(f, 'animation.vue : « profil » ou « face »');
  if (!Array.isArray(a.poses) || a.poses.length < 2) return err(f, 'animation.poses : au moins 2 positions clés');
  let prev = -1;
  a.poses.forEach((p, i) => {
    if (!estNombre(p.t) || p.t < 0 || p.t > 1) err(f, `animation.poses[${i}].t : nombre entre 0 et 1`);
    else {
      if (p.t <= prev) err(f, `animation.poses[${i}].t : les positions doivent être dans l'ordre croissant`);
      prev = p.t;
    }
    for (const [cle, v] of Object.entries(p)) {
      if (cle === 't') continue;
      if (cle === 'tronc' || cle === 'tete') {
        if (!estNombre(v)) err(f, `animation.poses[${i}].${cle} : angle en degrés attendu`);
      } else if (['jambes', 'jambe_av', 'jambe_ar', 'bras', 'bras_ar'].includes(cle)) {
        for (const [seg, ang] of Object.entries(v as Record<string, unknown>)) {
          const attendus = cle.startsWith('bras') ? ['haut', 'avant'] : ['cuisse', 'tibia', 'pied'];
          if (!attendus.includes(seg)) err(f, `animation.poses[${i}].${cle}.${seg} : champ inconnu (${attendus.join(', ')})`);
          else if (!estNombre(ang)) err(f, `animation.poses[${i}].${cle}.${seg} : angle en degrés attendu`);
        }
      } else err(f, `animation.poses[${i}] : champ « ${cle} » inconnu`);
    }
  });
  if (a.poses[0] && a.poses[0].t !== 0) err(f, 'animation.poses[0].t doit valoir 0');
  if (a.arrivee !== undefined && (!Number.isInteger(a.arrivee) || a.arrivee < 0 || a.arrivee >= a.poses.length)) err(f, 'animation.arrivee : index de position invalide');
  if (a.ancrage && !JOINTS.includes(a.ancrage.joint)) err(f, `animation.ancrage.joint : « ${a.ancrage.joint} » inconnu (${JOINTS.join(', ')})`);
  for (const [i, d] of (a.decor ?? []).entries()) {
    if (!DECORS.includes(d.type)) {
      err(f, `animation.decor[${i}].type : « ${d.type} » inconnu (${DECORS.join(', ')})`);
      continue;
    }
    const joints = 'joint' in d ? [d.joint] : 'entre' in d ? d.entre : [];
    for (const j of joints) if (!JOINTS.includes(j)) err(f, `animation.decor[${i}] : articulation « ${j} » inconnue`);
  }
  if (e.unilateral && !a.poses.some((p) => p.jambe_av || p.jambe_ar)) warn(f, 'exercice unilatéral : pense à distinguer jambe_av (jambe de travail) et jambe_ar');
}

function validerSeance(
  s: Seance,
  f: string,
  lieuIds: Set<string>,
  exos: Map<string, Exercice>,
  err: (f: string, m: string) => void,
  warn: (f: string, m: string) => void,
) {
  if (!estTexte(s.titre)) err(f, '« titre » est obligatoire');
  if (!estTexte(s.objectif)) err(f, '« objectif » est obligatoire (ce que la séance travaille et pourquoi)');
  if (!estNombreOuFourchette(s.duree_min)) err(f, '« duree_min » : un nombre ou une fourchette « 25-30 »');
  const lieux = Object.keys(s.versions ?? {});
  if (!lieux.length) return err(f, '« versions » : au moins une version (clé = id de lieu)');
  if (s.version_reference && !s.versions[s.version_reference]) err(f, `version_reference « ${s.version_reference} » : cette version n'existe pas`);

  const refsParVersion = new Map<string, Set<string>>();
  const blocsParVersion = new Map<string, Set<string>>();
  for (const lieu of lieux) {
    if (!lieuIds.has(lieu)) {
      err(f, `versions : lieu « ${lieu} » inconnu`);
      continue;
    }
    const v = s.versions[lieu];
    const w = `${f} > versions.${lieu}`;
    const refs = new Set<string>();
    const blocs = new Set<string>();
    const verifItem = (it: ItemExercice, ou: string) => {
      if (!ID.test(String(it.ref))) err(w, `${ou} : « ref » invalide (minuscules, chiffres, tirets)`);
      else if (refs.has(it.ref)) err(w, `${ou} : ref « ${it.ref} » en double dans cette version`);
      refs.add(it.ref);
      if (!it.exercice === !it.libre) err(w, `${ou} (${it.ref}) : renseigne soit « exercice », soit « libre », pas les deux ni aucun`);
      if (it.exercice) {
        const ex = exos.get(it.exercice);
        if (!ex) err(w, `${ou} (${it.ref}) : exercice « ${it.exercice} » introuvable`);
        else if (!ex.lieux[lieu]) warn(w, `${ou} (${it.ref}) : « ${it.exercice} » ne se fait pas dans ce lieu : l'appli le remplacera`);
      }
      if (it.libre && !estTexte(it.libre.nom)) err(w, `${ou} (${it.ref}) : libre.nom est obligatoire`);
      for (const k of ['reps', 'duree_s'] as const) if (it[k] !== undefined && !estNombreOuFourchette(it[k])) err(w, `${ou} (${it.ref}) : « ${k} » = un nombre ou une fourchette « 10-15 »`);
      for (const k of ['series', 'repos_s'] as const) if (it[k] !== undefined && !(estNombre(it[k]) && (it[k] as number) >= 0)) err(w, `${ou} (${it.ref}) : « ${k} » = un nombre`);
      if (it.reps === undefined && it.duree_s === undefined && !it.libre) warn(w, `${ou} (${it.ref}) : ni « reps » ni « duree_s »`);
    };
    for (const [nom, ph] of [['echauffement', v.echauffement], ['retour_calme', v.retour_calme]] as const) {
      if (!ph) continue;
      if (!Array.isArray(ph.etapes) || !ph.etapes.length) err(w, `${nom}.etapes : liste d'exercices obligatoire`);
      else ph.etapes.forEach((it, i) => verifItem(it, `${nom}.etapes[${i}]`));
    }
    if (!Array.isArray(v.blocs) || !v.blocs.length) err(w, '« blocs » : au moins un bloc');
    (v.blocs ?? []).forEach((bl: Bloc, i) => {
      const ou = `blocs[${i}]`;
      if (!ID.test(String(bl.id))) err(w, `${ou} : « id » invalide`);
      else if (blocs.has(bl.id)) err(w, `${ou} : id de bloc « ${bl.id} » en double`);
      blocs.add(bl.id);
      if (!estTexte(bl.titre)) err(w, `${ou} : « titre » obligatoire`);
      if (bl.type !== 'series' && bl.type !== 'circuit') err(w, `${ou} : type « ${(bl as { type: string }).type} » inconnu (series ou circuit)`);
      if (!Array.isArray(bl.exercices) || !bl.exercices.length) err(w, `${ou} : « exercices » obligatoire`);
      (bl.exercices ?? []).forEach((it, j) => verifItem(it, `${ou}.exercices[${j}]`));
      if (bl.type === 'circuit' && bl.tours === undefined && bl.duree_min === undefined) err(w, `${ou} : un circuit a besoin de « tours » ou de « duree_min »`);
    });
    refsParVersion.set(lieu, refs);
    blocsParVersion.set(lieu, blocs);
  }

  const reference = s.version_reference ?? lieux[0];
  const refs = refsParVersion.get(reference) ?? new Set<string>();
  const blocs = blocsParVersion.get(reference) ?? new Set<string>();
  const niveaux = s.niveaux ?? [];
  niveaux.forEach((n, i) => {
    const ou = `niveaux[${i}]`;
    if (n.niveau !== i + 1) err(f, `${ou} : les niveaux doivent être numérotés 1, 2, 3… dans l'ordre (trouvé ${n.niveau})`);
    if (!estTexte(n.titre) || !estTexte(n.resume)) err(f, `${ou} : « titre » et « resume » obligatoires`);
    if (!estNombreOuFourchette(n.duree_min)) err(f, `${ou}.duree_min : un nombre ou une fourchette « 25-30 »`);
    const verifSurcharges = (sur: Record<string, unknown> | undefined, ou2: string) => {
      for (const ref of Object.keys(sur ?? {})) if (!refs.has(ref)) err(f, `${ou2} : ref « ${ref} » absente de la version « ${reference} »`);
    };
    verifSurcharges(n.surcharges, `${ou}.surcharges`);
    for (const id of Object.keys(n.blocs ?? {})) if (!blocs.has(id)) err(f, `${ou}.blocs : bloc « ${id} » absent de la version « ${reference} »`);
    for (const [k, o] of (n.option_unique?.options ?? []).entries()) {
      if (!ID.test(String(o.id)) || !estTexte(o.libelle)) err(f, `${ou}.option_unique.options[${k}] : « id » et « libelle » obligatoires`);
      verifSurcharges(o.surcharges, `${ou}.option_unique.options[${k}].surcharges`);
    }
    if (!n.regle_passage && !s.regle_passage) warn(f, `${ou} : pas de règle de passage au niveau suivant (ni ici ni dans la séance)`);
  });
  if (niveaux.length > 4) warn(f, 'plus de 4 niveaux : l\'interface prévoit 4 niveaux au maximum');
}
