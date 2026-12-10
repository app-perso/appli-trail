/** Zones cibles d'une séance (Z1 à Z5), d'après son intensité (« Z1-Z2 », « Z4 »…). Rien si l'intensité n'en parle pas. */
export function zonesCibles(intensite?: string): [number, number] | undefined {
  const z = (intensite ?? '').match(/[zZ]\s?([1-5])/g)?.map((x) => Number(x.slice(-1)));
  if (!z?.length) return undefined;
  return [Math.min(...z), Math.max(...z)];
}

/** Jauge des 5 zones, la plage cible en couleur. */
export function JaugeZones({ intensite, clair }: { intensite?: string; clair?: boolean }) {
  const z = zonesCibles(intensite);
  if (!z) return null;
  return (
    <div className={`jauge-zones${clair ? ' clair' : ''}`} role="img" aria-label={`Zone cible : Z${z[0]}${z[1] !== z[0] ? ` à Z${z[1]}` : ''}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n >= z[0] && n <= z[1] ? 'on' : ''} style={{ height: 6 + n * 3 }}>
          <i>Z{n}</i>
        </span>
      ))}
    </div>
  );
}
