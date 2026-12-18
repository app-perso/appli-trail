// Décors « outdoor » dessinés en SVG (gratuits, légers) : lignes de niveau et silhouettes de montagnes.

/** Lignes de niveau (carte topographique), à poser en fond d'une carte colorée. */
export function Topo({ graine = 1, opacite = 0.18, className }: { graine?: number; opacite?: number; className?: string }) {
  // Courbes concentriques déformées, toujours les mêmes pour une même graine
  const cx = 300 + (graine % 5) * 40;
  const cy = 40 + (graine % 3) * 25;
  const lignes = Array.from({ length: 9 }, (_, k) => {
    const r = 30 + k * 34;
    const pts = Array.from({ length: 49 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      const d = r * (1 + 0.16 * Math.sin(3 * a + graine + k * 0.4) + 0.08 * Math.cos(5 * a - graine));
      return `${(cx + d * Math.cos(a) * 1.35).toFixed(1)} ${(cy + d * Math.sin(a)).toFixed(1)}`;
    });
    return 'M' + pts.join(' L') + 'Z';
  });
  return (
    <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity={opacite}>
        {lignes.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

const crete = (pics: [number, number][], h: number) => `M0 ${h} ` + pics.map(([x, y]) => `L${x} ${y}`).join(' ') + ` L400 ${h} Z`;

/**
 * Silhouette de montagnes. Avec `progres` (0 à 1) : un sentier qui monte vers le sommet et un point à l'endroit où l'on en est.
 */
export function Montagnes({ progres, className, hauteur = 110 }: { progres?: number; className?: string; hauteur?: number }) {
  const h = 120;
  const fond = crete([[0, 70], [40, 52], [85, 64], [140, 30], [190, 55], [235, 40], [290, 62], [340, 34], [400, 58]], h);
  const milieu = crete([[0, 92], [60, 68], [110, 84], [170, 58], [230, 80], [300, 50], [350, 70], [400, 66]], h);
  const devant = crete([[0, 108], [70, 96], [140, 104], [210, 90], [280, 100], [340, 92], [400, 102]], h);
  // Sentier : du pied (gauche) au sommet principal (300, 50)
  const sentier: [number, number][] = [[10, 112], [70, 104], [120, 98], [170, 88], [215, 80], [255, 66], [300, 50]];
  let pt: [number, number] | undefined;
  if (progres !== undefined) {
    const p = Math.max(0, Math.min(1, progres)) * (sentier.length - 1);
    const i = Math.min(sentier.length - 2, Math.floor(p));
    const k = p - i;
    pt = [sentier[i][0] + (sentier[i + 1][0] - sentier[i][0]) * k, sentier[i][1] + (sentier[i + 1][1] - sentier[i][1]) * k];
  }
  return (
    <svg className={className} viewBox={`0 0 400 ${h}`} preserveAspectRatio="none" aria-hidden="true" style={{ width: '100%', height: hauteur, display: 'block' }}>
      <path d={fond} fill="currentColor" opacity="0.16" />
      <path d={milieu} fill="currentColor" opacity="0.28" />
      <path d={devant} fill="currentColor" opacity="0.45" />
      {progres !== undefined && pt && (
        <>
          <path d={'M' + sentier.map(([x, y]) => `${x} ${y}`).join(' L')} fill="none" stroke="#fff" strokeWidth="2.2" strokeDasharray="4 5" strokeLinecap="round" opacity="0.9" style={{ stroke: 'var(--mt-trail, #fff)' }} />
          <path d="M300 50 L300 34 L314 39 L300 44" fill="#fff" style={{ fill: 'var(--mt-trail, #fff)' }} />
          <circle cx={pt[0]} cy={pt[1]} r="6" fill="#fff" style={{ fill: 'var(--mt-dot, #fff)' }} />
          <circle cx={pt[0]} cy={pt[1]} r="3" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
