// Signaux du mode guidé : sons, vibrations et écran allumé.
// Les sons passent par des éléments <audio> (ils jouent même quand le commutateur silencieux de l'iPhone est activé,
// contrairement à Web Audio). Les vibrations n'existent pas sur iPhone (limite d'iOS) : un flash visuel les remplace.

type Son = 'tick' | 'fin' | 'debut';

/** Fichier WAV 16 bits mono généré à la volée : une suite de bips (fréquence Hz, durée ms, silence ms après). */
function wav(bips: [number, number, number][]): string {
  const taux = 22050;
  const echantillons: number[] = [];
  for (const [f, ms, silence] of bips) {
    const n = Math.floor((taux * ms) / 1000);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / 200, (n - i) / 400); // montée et descente douces : pas de « clic »
      echantillons.push(Math.sin((2 * Math.PI * f * i) / taux) * 0.6 * env);
    }
    for (let i = 0; i < Math.floor((taux * silence) / 1000); i++) echantillons.push(0);
  }
  const buf = new ArrayBuffer(44 + echantillons.length * 2);
  const v = new DataView(buf);
  const ecrire = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  ecrire(0, 'RIFF');
  v.setUint32(4, 36 + echantillons.length * 2, true);
  ecrire(8, 'WAVE');
  ecrire(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, taux, true);
  v.setUint32(28, taux * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ecrire(36, 'data');
  v.setUint32(40, echantillons.length * 2, true);
  echantillons.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export interface Signaux {
  /** À appeler dans un geste de l'utilisateur (toucher) : débloque le son et demande à garder l'écran allumé */
  activer(): Promise<void>;
  jouer(son: Son): void;
  vibrer(motif: number | number[]): void;
  setSon(actif: boolean): void;
  /** true si l'écran est maintenu allumé */
  ecranAllume(): boolean;
  fermer(): void;
}

export function creerSignaux(): Signaux {
  let actifSon = true;
  let verrou: WakeLockSentinel | null = null;
  let ferme = false;
  const sons: Record<Son, HTMLAudioElement> = {
    tick: new Audio(wav([[880, 70, 0]])),
    fin: new Audio(wav([[1320, 160, 90], [1320, 260, 0]])),
    debut: new Audio(wav([[660, 120, 70], [990, 220, 0]])),
  };
  for (const a of Object.values(sons)) a.preload = 'auto';

  const demanderEcran = async () => {
    try {
      if (!ferme && 'wakeLock' in navigator && document.visibilityState === 'visible') verrou = await navigator.wakeLock.request('screen');
    } catch {
      verrou = null;
    }
  };
  const surVisible = () => {
    if (document.visibilityState === 'visible' && (!verrou || verrou.released)) void demanderEcran();
  };
  document.addEventListener('visibilitychange', surVisible);

  return {
    async activer() {
      // Débloque la lecture des sons sur iOS : un premier « play » muet dans le geste de l'utilisateur
      for (const a of Object.values(sons)) {
        try {
          a.muted = true;
          await a.play();
          a.pause();
          a.currentTime = 0;
          a.muted = false;
        } catch {
          a.muted = false;
        }
      }
      await demanderEcran();
    },
    jouer(son) {
      if (!actifSon) return;
      const a = sons[son];
      try {
        a.currentTime = 0;
        void a.play().catch(() => undefined);
      } catch {
        /* rien */
      }
    },
    vibrer(motif) {
      try {
        navigator.vibrate?.(motif);
      } catch {
        /* rien */
      }
    },
    setSon(actif) {
      actifSon = actif;
    },
    ecranAllume: () => !!verrou && !verrou.released,
    fermer() {
      ferme = true;
      document.removeEventListener('visibilitychange', surVisible);
      void verrou?.release().catch(() => undefined);
      verrou = null;
      for (const a of Object.values(sons)) {
        a.pause();
        URL.revokeObjectURL(a.src);
      }
    },
  };
}
