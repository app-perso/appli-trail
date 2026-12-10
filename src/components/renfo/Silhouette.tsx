import { useEffect, useMemo, useRef, useState } from 'react';
import type { Animation, Decor, Joint } from '../../lib/renfo/types';
import { calculerCadre, calculerScene, HAUTEUR, L, LARGEUR, resoudreCles, SOL, type Pt, type Scene } from '../../lib/renfo/squelette';

/** Vrai si l'utilisateur a demandé moins d'animations (réglage iPhone : Réduire les animations). */
export function useReducedMotion(): boolean {
  const [r, setR] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setR(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return r;
}

/** Avancement de la boucle (0 ≤ u < 1). Se met en pause hors de l'écran et quand l'appli est en arrière-plan. */
function useBoucle(dureeMs: number, actif: boolean, cible: React.RefObject<Element | null>): number {
  const [u, setU] = useState(0);
  const visible = useRef(true);
  useEffect(() => {
    const el = cible.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [cible]);
  useEffect(() => {
    if (!actif) return;
    let raf = 0;
    let t0 = performance.now();
    let dernier = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || !visible.current) {
        t0 = now - u * dureeMs; // on reprend là où on s'était arrêté
        return;
      }
      if (now - dernier < 33) return; // ~30 images par seconde suffisent
      dernier = now;
      setU(((now - t0) / dureeMs) % 1);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dureeMs, actif]);
  return u;
}

const ligne = (...pts: Pt[]) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L');

function Matos({ d, s }: { d: Decor; s: Scene }) {
  const pt = (j: Joint) => s.j[j];
  switch (d.type) {
    case 'marche':
    case 'banc':
      return <rect x={d.x} y={0} width={d.largeur} height={d.hauteur} rx={2} fill="var(--fill)" stroke="var(--line-off)" strokeWidth={1.5} />;
    case 'mur':
      return <rect x={d.x} y={0} width={8} height={150} fill="var(--fill)" stroke="var(--line-off)" strokeWidth={1.5} />;
    case 'siege': {
      const a = (d.dossier * Math.PI) / 180;
      const haut = { x: d.x - 14 - 60 * Math.sin(a), y: d.y + 5 + 60 * Math.cos(a) };
      return (
        <g stroke="var(--line-off)" strokeLinecap="round" fill="none">
          <path d={ligne({ x: d.x - 14, y: d.y + 3 }, { x: d.x + 16, y: d.y + 3 })} strokeWidth={7} />
          <path d={ligne({ x: d.x - 14, y: d.y + 5 }, haut)} strokeWidth={7} />
          <path d={ligne({ x: d.x - 4, y: d.y }, { x: d.x - 4, y: 0 })} strokeWidth={4} />
        </g>
      );
    }
    case 'plateau': {
      // plaque perpendiculaire à la direction hanche → articulation
      const p = pt(d.joint);
      const h = s.j.hanche;
      const n = Math.hypot(p.x - h.x, p.y - h.y) || 1;
      const ux = (p.x - h.x) / n;
      const uy = (p.y - h.y) / n;
      const c = { x: p.x + ux * 8, y: p.y + uy * 8 };
      return <path d={ligne({ x: c.x - uy * 20, y: c.y + ux * 20 }, { x: c.x + uy * 20, y: c.y - ux * 20 })} stroke="var(--line-off)" strokeWidth={6} strokeLinecap="round" />;
    }
    case 'coussin': {
      const p = pt(d.joint);
      return <circle cx={p.x} cy={p.y + 1} r={6} fill="var(--fill)" stroke="var(--line-off)" strokeWidth={1.5} />;
    }
    case 'elastique': {
      const [a, b] = d.entre.map(pt);
      return <path d={ligne(a, b)} stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="1 0" />;
    }
    case 'halteres': {
      const p = pt(d.joint);
      return (
        <g fill="var(--ink)" stroke="var(--ink)">
          <path d={ligne({ x: p.x - 8, y: p.y }, { x: p.x + 8, y: p.y })} strokeWidth={3} />
          <circle cx={p.x - 8} cy={p.y} r={4.5} />
          <circle cx={p.x + 8} cy={p.y} r={4.5} />
        </g>
      );
    }
    case 'kettlebell': {
      const p = pt(d.joint);
      return (
        <g fill="var(--ink)" stroke="var(--ink)">
          <circle cx={p.x} cy={p.y - 6} r={7.5} />
          <path d={`M${p.x - 5} ${p.y + 0.5} A5 6 0 0 1 ${p.x + 5} ${p.y + 0.5}`} fill="none" strokeWidth={2.5} />
        </g>
      );
    }
  }
}

interface Props {
  animation: Animation;
  /** Instant fixe (0 à 1) : image fixe. Sans cela : la boucle tourne. */
  t?: number;
  /** Les jambes de travail (jambe de devant) en couleur d'accent : exercices à une jambe */
  accentJambe?: boolean;
  /** Boucle en cours (par défaut oui, sauf si t est donné) */
  anime?: boolean;
  label?: string;
  className?: string;
}

/** La silhouette : une image (t donné) ou la boucle animée. */
export function Silhouette({ animation, t, accentJambe, anime, label, className }: Props) {
  const cles = useMemo(() => resoudreCles(animation.poses), [animation]);
  const cadre = useMemo(() => calculerCadre(animation, cles), [animation, cles]);
  const ref = useRef<SVGSVGElement>(null);
  const boucle = useBoucle(animation.duree_ms, anime ?? t === undefined, ref);
  const u = t ?? boucle;
  const s = useMemo(() => calculerScene(animation, cles, u), [animation, cles, u]);
  const face = animation.vue === 'face';
  const { echelle, cx } = cadre;

  const epauleC: Pt = { x: s.j.epaule.x - (face ? L.largeurEpaule : 0), y: s.j.epaule.y };
  const proche = 'var(--ink)';
  const loin = 'var(--muted)';
  const jambeProche = accentJambe ? 'var(--accent)' : proche;
  const trait = (couleur: string, largeur: number, opacite = 1) => ({ stroke: couleur, strokeWidth: largeur, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none', opacity: opacite });

  return (
    <svg ref={ref} className={className} viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} role="img" aria-label={label ?? 'Animation de l’exercice'} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <g transform={`translate(${cx.toFixed(2)} ${SOL}) scale(${echelle.toFixed(4)} ${(-echelle).toFixed(4)})`}>
        {/* Sol en pente : toute la scène (sol, décor, silhouette) est dessinée dans le repère du sol puis inclinée */}
        <g transform={`rotate(${animation.pente ?? 0})`}>
          <path d="M-1000 0 L1000 0" stroke="var(--line-off)" strokeWidth={2} />
          {(animation.decor ?? []).filter((d) => ['marche', 'banc', 'mur', 'siege'].includes(d.type)).map((d, i) => (
            <Matos key={`b${i}`} d={d} s={s} />
          ))}
          {/* membres éloignés */}
          <path d={ligne(s.epauleAr, s.coudeAr, s.poignetAr)} {...trait(loin, 6, 0.6)} />
          <path d={ligne(s.hancheAr, s.j.genou_ar, s.j.cheville_ar, s.j.orteil_ar)} {...trait(loin, 8, 0.6)} />
          {/* tronc, épaules, tête */}
          <path d={ligne(s.j.hanche, epauleC)} {...trait(proche, 11)} />
          {face && <path d={ligne(s.epauleAr, s.j.epaule)} {...trait(proche, 8)} />}
          {face && <path d={ligne(s.hancheAr, s.hancheAv)} {...trait(proche, 8)} />}
          <circle cx={s.j.tete.x} cy={s.j.tete.y} r={L.tete} fill="var(--ink)" />
          {/* membres proches */}
          <path d={ligne(s.hancheAv, s.j.genou_av, s.j.cheville_av, s.j.orteil_av)} {...trait(jambeProche, 9)} />
          <path d={ligne(s.j.epaule, s.j.coude, s.j.poignet)} {...trait(proche, 6.5)} />
          {(animation.decor ?? []).filter((d) => !['marche', 'banc', 'mur', 'siege'].includes(d.type)).map((d, i) => (
            <Matos key={`f${i}`} d={d} s={s} />
          ))}
        </g>
      </g>
    </svg>
  );
}

/**
 * Animation d'un exercice. Si l'utilisateur a réduit les animations : deux images fixes (départ et arrivée).
 */
export function SilhouetteAnimee({ animation, nom, accentJambe, className }: { animation: Animation; nom: string; accentJambe?: boolean; className?: string }) {
  const reduit = useReducedMotion();
  if (reduit) {
    const tArrivee = animation.poses[Math.min(animation.arrivee ?? 1, animation.poses.length - 1)].t;
    return (
      <div className={className} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {[
          ['Départ', 0],
          ['Arrivée', tArrivee],
        ].map(([titre, t]) => (
          <figure key={titre as string} style={{ margin: 0, textAlign: 'center' }}>
            <Silhouette animation={animation} t={t as number} accentJambe={accentJambe} label={`${nom} : ${(titre as string).toLowerCase()}`} />
            <figcaption className="small muted">{titre}</figcaption>
          </figure>
        ))}
      </div>
    );
  }
  return <Silhouette animation={animation} accentJambe={accentJambe} label={`Animation : ${nom}`} className={className} />;
}
