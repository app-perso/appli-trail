// Déroulé d'une séance : transforme la consigne courte du plan
// (ex. « 20' EF · 8 × 30" côte / 45" · 10' EF ») en étapes claires :
// quoi faire, combien de temps, où (plat, montée…), à quelle intensité et à quelle FC.

export interface Etape {
  titre: string;
  duree?: string;
  /** Ce qu'il faut faire, en une ou deux phrases. */
  quoi: string;
  terrain?: string;
  /** Zones cibles (1 à 5). */
  zones?: [number, number];
  /** FC cible, d'après les zones des réglages. */
  fc?: string;
  /** Repère de ressenti ou d'allure. */
  repere?: string;
  /** Récupération entre les répétitions. */
  recup?: string;
  genre: 'calme' | 'effort';
  /** Durée totale de l'étape, en secondes (pour le schéma et le total). */
  secondes?: number;
  /** Répétitions : n fois (effort puis récup), pour le schéma. */
  serie?: { n: number; effort: number; recup: number; zEffort: [number, number]; recupQuoi: string };
  /** Précisions du plan sur l'effort (« fort mais relâché, RPE 7… »). */
  precision?: string;
  /** Effort compris dans la sortie qui précède (« dont 2 × 12' en fin ») ; fin = placé à la fin */
  inclus?: boolean;
  fin?: boolean;
}

export interface Deroule {
  etapes: Etape[];
  notes: string[];
  /** Condition pour faire la séance (« si forme ≥ 5/10… ») et séance de remplacement */
  condition?: { si: string; sinon: string };
  /** Somme des étapes, en minutes */
  totalMin?: number;
}

export interface SeanceADerouler {
  title: string;
  type?: string;
  instructions?: string;
  durationMin?: number;
  distanceKm?: number;
  elevationGain?: number;
  intensity?: string;
}

/** Durée écrite dans le plan (« 45" », « 1' », « 1'30 », « 15 s », « 2 min ») → 5 groupes de capture. */
const DUREE = `(\\d+)\\s*(?:(['’])\\s*(\\d{2})?|(["”″]|s\\b)|(min))`;
const secondes = (m: RegExpExecArray, i: number) => (m[i + 1] || m[i + 4] ? +m[i] * 60 + (m[i + 2] ? +m[i + 2] : 0) : +m[i]);
export const lisible = (s: number) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` : `${s / 60} min`);
const enMin = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${String(n % 60).padStart(2, '0')}` : ''}` : `${n} min`);
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const RE_CALME = /^(?:(\d+)\s*h\s*(\d{1,2})?|(\d+)\s*['’]|(\d+)\s*min)\s*(?:d['’])?\s*(EF|footing|endurance|trot|tr[eè]s facile|facile)?\s*(.*)$/i;
const RE_REPS = new RegExp(`^(\\d+)\\s*[×x]\\s*${DUREE}\\s*([^/]*?)\\s*\\/\\s*(?:[^\\d/]*?)~?\\s*${DUREE}\\s*(.*)$`, 'i');
const RE_COMPO = new RegExp(`^(\\d+)\\s*[×x]\\s*\\(([^)]+)\\)\\s*(?:\\/\\s*${DUREE})?\\s*(.*)$`, 'i');
const RE_PART = new RegExp(`^${DUREE}\\s*(.*)$`, 'i');
const RE_FIN = new RegExp(`^${DUREE}\\s*(?:finales?|de fin|en fin)\\s*(.*)$`, 'i');
const RE_DONT = new RegExp(`^(.*?)\\s+dont\\s+(?:(\\d+)\\s*[×x]\\s*)?${DUREE}\\s*(.*)$`, 'i');
const RE_SERIE = new RegExp(`^(\\d+)\\s*[×x]\\s*${DUREE}\\s*([^/]*)$`, 'i');
const RE_LIGNES = /^(\d+)\s*(?:lignes? droites|accélérations|accelerations)/i;

/** FC d'une plage de zones ; bornes = [min Z1, min Z2, …, min Z5, max Z5]. */
export function fcDe(z: [number, number], bornes?: number[]) {
  if (!bornes || bornes.length < 6) return undefined;
  return `${bornes[z[0] - 1]}–${bornes[z[1]]} bpm`;
}

/** Zone d'un mot-clé d'intensité (« modéré », « seuil », « VMA »…). */
function zoneDe(t: string): [number, number] | undefined {
  const x = t.toLowerCase();
  if (/vma|vo2|z5|fort/.test(x)) return [5, 5];
  if (/\bvif\b|rapide/.test(x)) return [4, 5];
  if (/seuil|z4/.test(x)) return [4, 4];
  if (/mod[ée]r|allure|tempo|z3/.test(x)) return [3, 3];
  if (/ef\b|endurance|facile|z[12]/.test(x)) return [1, 2];
  return undefined;
}

const REPERE: Record<number, string> = {
  1: 'Très facile : tu pourrais chanter.',
  2: 'Facile : tu parles en phrases complètes.',
  3: 'Modéré : tu parles encore, mais par phrases courtes.',
  4: 'Seuil : dur mais tenable, quelques mots seulement.',
  5: 'Fort : tu ne peux plus parler.',
};

type Bloc =
  | { k: 'calme'; min: number; texte: string }
  | { k: 'reps'; n: number; effort: number; mode: string; recup: number; reste: string; fin?: boolean }
  | { k: 'lignes'; n: number }
  | { k: 'compo'; n: number; parts: { sec: number; quoi: string }[]; recup?: number; reste: string };

function lire(seg: string): Bloc[] {
  let m = RE_DONT.exec(seg);
  if (m) {
    const avant = lire(m[1]);
    const n = m[2] ? +m[2] : 1;
    const mode = m[8].replace(/\s*en fin\s*$/i, '').trim();
    return [...avant, { k: 'reps', n, effort: secondes(m, 3), mode, recup: 0, reste: '', fin: /en fin/i.test(m[8]) }];
  }
  m = RE_FIN.exec(seg);
  if (m) return [{ k: 'reps', n: 1, effort: secondes(m, 1), mode: m[6].trim(), recup: 0, reste: '', fin: true }];
  // « 5 × 2' allure X + 3 × 30" vif » : séries enchaînées, récup libre
  const series = seg.split(/\s+\+\s+/);
  if (series.length > 1 && series.every((x) => RE_SERIE.test(x.trim())))
    return series.map((x) => {
      const r = RE_SERIE.exec(x.trim())!;
      return { k: 'reps', n: +r[1], effort: secondes(r, 2), mode: r[7].trim(), recup: -1, reste: '' } as Bloc;
    });
  m = RE_COMPO.exec(seg);
  if (m) {
    const parts = m[2].split('+').map((p) => {
      const x = RE_PART.exec(p.trim());
      return x ? { sec: secondes(x, 1), quoi: x[6].trim() } : { sec: 0, quoi: p.trim() };
    });
    return [{ k: 'compo', n: +m[1], parts, recup: m[3] ? secondes(m, 3) : undefined, reste: m[8].trim() }];
  }
  m = RE_REPS.exec(seg);
  if (m) return [{ k: 'reps', n: +m[1], effort: secondes(m, 2), mode: m[7].trim(), recup: secondes(m, 8), reste: m[13].trim() }];
  m = RE_LIGNES.exec(seg);
  if (m) return [{ k: 'lignes', n: +m[1] }];
  m = RE_CALME.exec(seg);
  if (m && (m[5] || m[1])) {
    const min = m[1] ? +m[1] * 60 + (m[2] ? +m[2] : 0) : +(m[3] ?? m[4]);
    return [{ k: 'calme', min, texte: `${m[5] && !/^ef$/i.test(m[5]) ? m[5] + ' ' : ''}${m[6]}`.replace(/^[,·\s]+/, '').trim() }];
  }
  return [];
}

/** Construit le déroulé ; rien si la consigne n'est pas reconnue (la consigne brute reste affichée). */
export function deroule(s: SeanceADerouler, bornes?: number[]): Deroule | undefined {
  const brut = (s.instructions ?? '').trim();
  if (!brut) return undefined;
  const notes: string[] = [];
  const blocs: Bloc[] = [];
  let terrainGeneral: string | undefined;
  // « Si forme ≥ 5/10 et nuit ≥ 7 h, sinon 40' EF plat. 20' EF · … » : la condition à part
  let texte = brut;
  let condition: Deroule['condition'];
  const mc = /^si\s+(.+?),\s*sinon\s*:?\s*(.+?)\.\s+(.+)$/is.exec(texte);
  if (mc) {
    condition = { si: mc[1].trim(), sinon: mc[2].trim() };
    texte = mc[3];
  }
  for (const seg of texte.split(/\s+·\s+|\s+—\s+|\.\s+(?=[A-ZÀ-Ý0-9])/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)) {
    if (/^ou\b/i.test(seg)) {
      notes.push(`Variante possible : ${seg.replace(/^ou\s+/i, '')}`);
      continue;
    }
    if (/^reprise$/i.test(seg)) {
      notes.push('Séance de reprise : aucune pression sur l’allure.');
      continue;
    }
    if (/^(plat|vallonn[ée])$/i.test(seg)) {
      terrainGeneral = maj(seg.toLowerCase());
      continue;
    }
    const b = lire(seg);
    if (b.length) blocs.push(...b);
    else notes.push(maj(seg));
  }
  if (!blocs.length) return undefined;

  const velo = /v[ée]lo/i.test(s.type ?? '') || (/v[ée]lo/i.test(s.title) && !/\bou\s+v[ée]lo/i.test(s.title));
  if (!terrainGeneral && /\bplat\b/i.test(s.title)) terrainGeneral = 'Sur du plat';
  const titre = s.title.toLowerCase();
  const iEffort = blocs.findIndex((b) => b.k !== 'calme');
  const effortVrai = iEffort >= 0 && (blocs[iEffort].k === 'compo' || (blocs[iEffort].k === 'reps' && !/souple|vite|accél|accel/i.test((blocs[iEffort] as { mode: string }).mode) && !/lignes? droites/.test(titre)));
  const dansLaSortie = iEffort > 0 && blocs[0].k === 'calme' && blocs[0].min >= 75;
  const etapes: Etape[] = [];
  let total = 0;
  let finAuCalme = false;

  blocs.forEach((b, i) => {
    if (b.k === 'calme') {
      total += b.min;
      const avant = iEffort >= 0 && i < iEffort;
      const apres = iEffort >= 0 && i > iEffort;
      if (apres) finAuCalme = true;
      const tresFacile = /tr[eè]s facile|r[ée]cup/.test(`${b.texte} ${titre}`);
      const longue = !apres && b.min >= 75;
      const z: [number, number] = apres || tresFacile ? [1, 1] : [1, 2];
      const t = b.texte.toLowerCase();
      const terrain = /plat/.test(t) ? 'Sur du plat' : /vallonn/.test(t) ? 'Vallonné' : terrainGeneral ? terrainGeneral : longue && (s.elevationGain ?? 0) > 200 ? `Vallonné (${s.elevationGain} m D+)` : undefined;
      etapes.push({
        genre: 'calme',
        titre: apres ? 'Retour au calme' : avant && effortVrai && !dansLaSortie ? 'Échauffement' : velo ? 'Vélo en endurance' : longue ? 'Sortie en endurance' : 'Footing en endurance (EF)',
        duree: enMin(b.min),
        quoi: apres
          ? 'Trot très lent pour faire redescendre le cœur, puis 2 à 3 minutes de marche.'
          : avant && effortVrai && !dansLaSortie
            ? 'Footing très facile pour chauffer les muscles ; les 5 dernières minutes, un peu plus tonique.'
            : velo
              ? 'Tout petit braquet, on mouline sans forcer. Si les jambes brûlent, change de vitesse.'
              : longue
                ? 'Tout en aisance, du début à la fin. En montée, marche dès que la FC sort de la zone : c’est normal en trail.'
                : tresFacile
                  ? 'Très facile, pour récupérer : ça doit te sembler presque trop lent.'
                  : 'Allure facile et régulière, du début à la fin.',
        terrain,
        zones: z,
        fc: fcDe(z, bornes),
        repere: apres ? undefined : REPERE[z[1]] + (z[1] <= 2 ? ' Si tu es essoufflé, ralentis ou marche.' : ''),
        secondes: b.min * 60,
      });
      const reste = b.texte.replace(/(tr[eè]s facile|facile|\bplat\b|vallonn[ée]e?|reprise)/gi, '').replace(/\s{2,}/g, ' ').replace(/^[\s,·]+|[\s,·]+$/g, '');
      if (reste) notes.push(maj(reste));
      if (/reprise/.test(t)) notes.push('Séance de reprise : aucune pression sur l’allure.');
      return;
    }
    if (b.k === 'lignes' || (b.k === 'reps' && !effortVrai)) {
      const n = b.n;
      const effort = b.k === 'reps' ? lisible(b.effort) : '15 s';
      const recup = b.k === 'reps' ? lisible(b.recup) : '45 s';
      const eS = b.k === 'reps' ? b.effort : 15;
      const rS = b.k === 'reps' ? Math.max(b.recup, 0) : 45;
      total += (n * (eS + rS)) / 60;
      etapes.push({
        genre: 'effort',
        titre: `${n} lignes droites${i > 0 && blocs[i - 1].k === 'calme' ? ' en fin de footing' : ''}`,
        duree: `${n} × ${effort}`,
        quoi: `Sur ${effort}, accélère progressivement jusqu’à une allure rapide mais relâchée, puis relâche. Ce n’est pas un sprint : foulée ample, bras et épaules détendus.`,
        terrain: 'Sur du plat, une ligne droite d’environ 80 à 100 m',
        recup: `${recup} en trottinant ou en marchant pour revenir au départ`,
        repere: 'Environ ton allure 5 km. Trop court pour que la FC monte : fie-toi aux sensations (vite, mais facile).',
        zones: [4, 4],
        serie: { n, effort: eS, recup: rS, zEffort: [4, 4], recupQuoi: 'en marchant ou trottinant pour revenir au départ' },
        secondes: n * (eS + rS),
      });
      return;
    }
    if (b.k === 'reps' && (b.fin || b.recup === 0)) {
      const z = zoneDe(b.mode) ?? zoneDe(s.intensity ?? '') ?? [3, 3];
      const effort = lisible(b.effort);
      etapes.push({
        genre: 'effort',
        titre: b.n > 1 ? `${dansLaSortie || i > 0 ? 'Dans la sortie : ' : ''}${b.n} × ${effort} ${b.mode}`.trim() : `${b.fin ? `Les ${effort} de la fin` : effort} : ${b.mode}`,
        duree: b.n > 1 ? `${b.n} × ${effort}` : effort,
        quoi: `${b.fin ? 'En fin de sortie, quand la fatigue est là : ' : ''}${b.n > 1 ? `${b.n} blocs de ${effort}` : effort} ${/allure/i.test(b.mode) ? `à ${b.mode.replace(/^allure/i, 'ton allure')} (celle que tu tiendras le jour J)` : b.mode}.${b.n > 1 ? ' Entre les blocs, reviens en endurance.' : ''}`,
        zones: z,
        fc: fcDe(z, bornes),
        repere: `${REPERE[z[1]]} C’est une répétition générale : mange, bois et teste ton matériel comme le jour J.`,
        serie: { n: b.n, effort: b.effort, recup: 0, zEffort: z, recupQuoi: '' },
        inclus: i > 0,
        fin: !!b.fin,
      });
      return;
    }
    if (b.k === 'reps') {
      const recupS = b.recup < 0 ? 60 : b.recup;
      total += (b.n * (b.effort + recupS)) / 60;
      const recupTxt = b.recup < 0 ? 'environ 1 min' : lisible(b.recup);
      const precision = /\(([^)]*)\)/.exec(b.mode)?.[1]?.trim();
      const pente = /(\d+\s*[–-]\s*\d+|\d+)\s*%/.exec(b.mode)?.[1]?.replace(/\s/g, '');
      const mode = b.mode.replace(/\([^)]*\)/g, '').replace(/(\d+\s*[–-]\s*\d+|\d+)\s*%/g, '').replace(/\s{2,}/g, ' ').trim();
      const cote = /c[oô]te|mont[ée]e/i.test(mode);
      const descente = /descente/i.test(mode);
      const libre = mode.replace(/\b(vo2|vma|c[oô]te|mont[ée]e|descente)\b/gi, '').trim();
      const rpe = Number(/rpe\s*(\d+)/i.exec(b.mode)?.[1] ?? 0);
      const zPlan = /\bz([1-5])\b/i.exec(s.intensity ?? '');
      const z: [number, number] = rpe >= 9 ? [5, 5] : rpe >= 7 ? [4, 4] : rpe >= 5 ? [3, 3] : zPlan ? [+zPlan[1], +zPlan[1]] : (zoneDe(mode) ?? zoneDe(precision ?? '') ?? (cote ? [5, 5] : [4, 4]));
      const effort = lisible(b.effort);
      etapes.push({
        genre: 'effort',
        titre: `${b.n} × ${effort}${cote ? ' en côte' : descente ? ' en descente' : libre ? ` ${libre}` : ''}`,
        duree: `${b.n} × ${effort}, récup ${recupTxt}`,
        quoi: cote
          ? `Monte fort pendant ${effort} : sur l’avant du pied, petits pas rapides, buste légèrement penché. Toutes les répétitions à la même vitesse.`
          : descente
            ? `Descends relâché pendant ${effort}, cadence rapide, regard loin devant.`
            : `${/allure/i.test(libre) ? `${effort} à ${libre.replace(/^allure/i, 'ton allure')} (celle du jour J)` : `Effort soutenu pendant ${effort}`}, à vitesse régulière.`,
        terrain: cote ? `Une côte régulière${pente ? ` de ${pente} %` : ' (pente moyenne)'}, toujours la même` : descente ? 'Une descente roulante, sans pierres' : undefined,
        precision: precision ? maj(precision) : undefined,
        serie: { n: b.n, effort: b.effort, recup: recupS, zEffort: z, recupQuoi: cote ? 'redescends en trottinant' : 'en trottinant doucement' },
        secondes: b.n * (b.effort + recupS),
        zones: z,
        fc: z[0] >= 5 ? (bornes && bornes.length >= 6 ? `plus de ${bornes[4]} bpm en fin de répétition` : undefined) : fcDe(z, bornes),
        recup: cote ? `${recupTxt} : redescends en trottinant (c’est ta récup)` : `${recupTxt} en trottinant doucement`,
        repere: `${REPERE[z[1]]}${z[0] >= 5 ? ' La FC monte avec retard : regarde-la en fin de répétition. La dernière doit être aussi rapide que la première.' : ''}`,
      });
      if (b.reste) notes.push(maj(b.reste));
      return;
    }
    // Bloc composé : « 3 × (1' plat + 4' côte seuil) / 3' » ou « 2 × (12' modéré + 3' seuil) en montée »
    const compoS = b.n * (b.parts.reduce((t, p) => t + p.sec, 0) + (b.recup ?? 0));
    total += compoS / 60;
    const enMontee = /mont[ée]e|c[oô]te/.test(b.reste);
    const zs = b.parts.map((p) => zoneDe(p.quoi)).filter(Boolean) as [number, number][];
    const zMax = zs.length ? Math.max(...zs.map((z) => z[1])) : 4;
    const zMin = zs.length ? Math.min(...zs.map((z) => z[0])) : 3;
    etapes.push({
      genre: 'effort',
      titre: `${dansLaSortie ? 'Dans la sortie : ' : ''}${b.n} × (${b.parts.map((p) => `${lisible(p.sec)} ${p.quoi}`.trim()).join(' + ')})`,
      duree: `${b.n} fois${b.recup ? `, récup ${lisible(b.recup)}` : ''}`,
      quoi: (() => {
        const ou = (q: string) => (/c[oô]te|mont/i.test(q) ? ' en montée' : /plat/i.test(q) ? ' sur le plat' : q ? ` ${q}` : '');
        const memeZone = zs.length > 0 && zs.every((z) => z[0] === zs[0][0] && z[1] === zs[0][1]) && b.parts.some((p) => !zoneDe(p.quoi));
        if (memeZone) {
          const z = zs[0];
          return `${b.parts.map((p) => `${lisible(p.sec)}${ou(p.quoi.replace(/\b(seuil|mod[ée]r[ée]?|vma|vo2)\b/gi, '').trim())}`).join(', puis ')}, sans t’arrêter : le tout en Z${z[0] === z[1] ? z[0] : `${z[0]}-${z[1]}`}${fcDe(z, bornes) ? ` (${fcDe(z, bornes)})` : ''}.`;
        }
        return b.parts
        .map((p) => {
          const z = zoneDe(p.quoi);
          const ou = /c[oô]te|mont/.test(p.quoi) ? ' en montée' : /plat/.test(p.quoi) ? ' sur le plat' : '';
          return `${lisible(p.sec)}${ou}${z ? ` en Z${z[0] === z[1] ? z[0] : `${z[0]}-${z[1]}`}${fcDe(z, bornes) ? ` (${fcDe(z, bornes)})` : ''}` : ` ${p.quoi}`}`;
        })
        .join(', puis ') + ', sans t’arrêter entre les deux.';
      })(),
      terrain: enMontee ? 'Dans une longue montée régulière' : undefined,
      zones: [zMin, zMax],
      fc: undefined,
      recup: b.recup ? `${lisible(b.recup)} en trottinant (ou en redescendant au trot)` : dansLaSortie ? 'Reprends l’allure EF entre les deux blocs' : undefined,
      repere: `${REPERE[zMax]} Reste régulier : le dernier bloc doit ressembler au premier.`,
      secondes: dansLaSortie ? undefined : compoS,
      serie: dansLaSortie ? undefined : { n: b.n, effort: b.parts.reduce((t, p) => t + p.sec, 0), recup: b.recup ?? 0, zEffort: [zMin, zMax], recupQuoi: 'en trottinant' },
    });
    if (b.reste && !enMontee) notes.push(maj(b.reste));
  });

  // Après des lignes droites ou des répétitions sans retour au calme écrit : quelques minutes au calme
  if (iEffort >= 0 && !finAuCalme && !dansLaSortie) {
    const reste = s.durationMin ? Math.round(s.durationMin - total) : 0;
    const min = reste >= 2 ? reste : 3;
    total += min;
    etapes.push({
      genre: 'calme',
      titre: 'Retour au calme',
      duree: reste >= 2 ? enMin(reste) : '2–3 min',
      quoi: 'Trot très lent, puis un peu de marche.',
      zones: [1, 1],
      fc: fcDe([1, 1], bornes),
      secondes: min * 60,
    });
  }
  // Repère d'allure pour un simple footing peu vallonné
  if (s.durationMin && s.distanceKm && !velo && etapes.length === 1 && (s.elevationGain ?? 0) < 150) {
    const p = s.durationMin / s.distanceKm;
    let mn = Math.floor(p);
    let sc = Math.round((p - mn) * 60);
    if (sc === 60) (mn++, (sc = 0));
    etapes[0].repere = `${etapes[0].repere ?? ''} Repère : environ ${mn}:${String(sc).padStart(2, '0')} /km, mais c’est la FC qui commande.`.trim();
  }
  return { etapes, notes: [...new Set(notes)], condition, totalMin: dansLaSortie ? s.durationMin : Math.round(total) };
}
