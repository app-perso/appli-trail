// Lecture d'un QR code avec la caméra du téléphone (jsQR, gratuit, chargé seulement à l'ouverture).
import { useEffect, useRef, useState } from 'react';

export function QrScanner({ onCode, onClose }: { onCode: (texte: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    let flux: MediaStream | undefined;
    let fini = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    (async () => {
      try {
        const jsQR = (await import('jsqr')).default;
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const v = video.current!;
        v.srcObject = flux;
        await v.play();
        const tour = () => {
          if (fini) return;
          if (v.videoWidth && ctx) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              fini = true;
              navigator.vibrate?.(30);
              onCode(code.data);
              return;
            }
          }
          requestAnimationFrame(tour);
        };
        tour();
      } catch {
        setErreur('Caméra indisponible. Autorise la caméra pour l’appli, ou colle le code de configuration à la place.');
      }
    })();
    return () => {
      fini = true;
      flux?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  return (
    <div className="qr-scan">
      {erreur ? <p className="renfo-alerte">{erreur}</p> : <video ref={video} playsInline muted className="qr-video" />}
      <p className="small muted">Vise le QR code affiché sur le Mac. Il n’est jamais enregistré ailleurs que sur ce téléphone.</p>
      <button className="btn" type="button" onClick={onClose}>
        Annuler
      </button>
    </div>
  );
}
