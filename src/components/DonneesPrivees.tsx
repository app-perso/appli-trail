// Réglages → Données privées : connexion du téléphone au dépôt privé chiffré.
import { useCallback, useState } from 'react';
import { db } from '../db/db';
import { useLive } from '../lib/useLive';
import { configurer, lireEtat, oublier, synchroniser } from '../lib/prive/appli';
import { messageErreur } from '../lib/prive/erreurs';
import type { PriveConfig } from '../lib/prive/types';
import { Sheet } from './Controls';
import { QrScanner } from './QrScanner';

const quand = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais');

export function DonneesPrivees() {
  const config = useLive(() => db.prive.get('config')) as PriveConfig | undefined;
  const etat = useLive(lireEtat);
  const attente = useLive(() => db.envois.count());
  const [mode, setMode] = useState<'scan' | 'coller' | null>(null);
  const [texte, setTexte] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>();

  const valider = useCallback(async (code: string) => {
    setBusy(true);
    setMsg(undefined);
    try {
      await configurer(code);
      setMode(null);
      setTexte('');
      setMsg({ ok: true, t: 'Téléphone connecté ✓ Synchronisation en cours…' });
      await synchroniser();
      const e = await lireEtat();
      setMsg(e.erreur ? { ok: false, t: `Téléphone connecté, mais : ${e.erreur.message}` } : { ok: true, t: 'Téléphone connecté et synchronisé ✓' });
    } catch (e) {
      setMode(null);
      setMsg({ ok: false, t: messageErreur(e) });
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <>
      <h2 className="list-title">Données privées</h2>
      <section className="list">
        <div className="row">
          <span className="row-main">
            <span className="row-title">{config ? 'Connecté au dépôt privé' : 'Non configuré'}</span>
            <span className="row-sub">
              {config
                ? `${config.depot} · dernière synchro : ${quand(etat?.derniereSync)}${attente ? ` · ${attente} envoi${attente > 1 ? 's' : ''} en attente` : ''}`
                : 'Plan, ressentis et sommeil restent sur ce téléphone tant que la synchro n’est pas configurée.'}
            </span>
          </span>
          <span className="status-dot" style={{ background: config && !etat?.erreur ? 'var(--accent)' : etat?.erreur ? '#d4432a' : '#9b9a90' }} />
        </div>
        {etat?.erreur && config && (
          <div className="row">
            <span className="row-main">
              <span className="row-sub" style={{ color: '#d4432a' }}>
                {etat.erreur.message}
              </span>
            </span>
          </div>
        )}
        <button className="row" type="button" onClick={() => setMode('scan')} disabled={busy}>
          <span className="row-main">
            <span className="row-title" style={{ color: 'var(--accent)' }}>
              {config ? 'Reconfigurer (nouveau QR code)' : 'Scanner le QR code de configuration'}
            </span>
            <span className="row-sub">Généré sur le Mac par « npm run qr-telephone »</span>
          </span>
        </button>
        <button className="row" type="button" onClick={() => setMode('coller')} disabled={busy}>
          <span className="row-main">
            <span className="row-title" style={{ color: 'var(--accent)' }}>
              Coller le code à la place
            </span>
          </span>
        </button>
        {config && (
          <>
            <button
              className="row"
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await synchroniser();
                setBusy(false);
                const e = await lireEtat();
                setMsg(e.erreur ? { ok: false, t: e.erreur.message } : { ok: true, t: 'Synchronisé ✓' });
              }}
            >
              <span className="row-main">
                <span className="row-title" style={{ color: 'var(--accent)' }}>
                  {busy ? 'Synchronisation…' : 'Synchroniser maintenant'}
                </span>
              </span>
            </button>
            <button
              className="row"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!confirm('Déconnecter ce téléphone du dépôt privé ? Le jeton et la clé seront effacés de ce téléphone (tes données restent).')) return;
                await oublier();
                setMsg({ ok: true, t: 'Téléphone déconnecté.' });
              }}
            >
              <span className="row-main">
                <span className="row-title" style={{ color: '#d4432a' }}>
                  Déconnecter ce téléphone
                </span>
              </span>
            </button>
          </>
        )}
      </section>
      {msg && (
        <p className="list-foot" role="status" style={{ color: msg.ok ? 'var(--accent)' : '#d4432a' }}>
          {msg.t}
        </p>
      )}
      <p className="list-foot">Tout est chiffré sur le téléphone avant l’envoi (AES-GCM). Le mot de passe n’est pas gardé : seule une clé non exportable l’est.</p>

      {mode === 'scan' && (
        <Sheet title="Scanner le QR code" onClose={() => setMode(null)}>
          {busy ? <p>Vérification…</p> : <QrScanner onCode={valider} onClose={() => setMode(null)} />}
        </Sheet>
      )}
      {mode === 'coller' && (
        <Sheet title="Code de configuration" onClose={() => !busy && setMode(null)}>
          <textarea className="textarea" rows={4} placeholder="appli-trail-config:…" value={texte} onChange={(e) => setTexte(e.target.value)} aria-label="Code de configuration" autoComplete="off" spellCheck={false} />
          <button className="btn btn-primary" type="button" disabled={busy || !texte.trim()} onClick={() => valider(texte)}>
            {busy ? 'Vérification…' : 'Connecter'}
          </button>
        </Sheet>
      )}
    </>
  );
}
