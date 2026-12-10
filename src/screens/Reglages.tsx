import { useRef, useState } from 'react';
import { DonneesPrivees } from '../components/DonneesPrivees';
import { getSettings, updateSettings } from '../db/db';
import type { ThemeChoice } from '../db/types';
import { useLive } from '../lib/useLive';
import { karvonenZones } from '../lib/calc';
import { formatDateTime } from '../lib/dates';
import { exportBackup, readBackupFile, restoreBackup, summarize, type BackupFile } from '../lib/backup';
import { href } from '../lib/router';
import { Segmented, Sheet } from '../components/Controls';
import { toast } from '../lib/toast';
import { ExcelImportCard } from '../components/ExcelImportCard';
import { ExportCard } from '../components/ExportCard';
import { SuuntoResumeCard } from '../components/SuuntoResumeCard';
import { IconBack, IconDownload, IconUpload } from '../components/Icons';

const VERSION = '1.0.0';

export function Reglages() {
  const settings = useLive(getSettings);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);

  if (!settings) return <main className="screen" />;

  async function onExport() {
    setBusy(true);
    try {
      const r = await exportBackup();
      if (r !== 'cancelled') toast('Sauvegarde créée ✓');
    } catch (e) {
      toast("La sauvegarde n'a pas pu être créée");
      console.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      setPending(await readBackupFile(file));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function onRestore(mode: 'replace' | 'merge') {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending, mode);
      toast(mode === 'replace' ? 'Données remplacées ✓' : 'Données fusionnées ✓');
      setPending(null);
    } catch (e) {
      toast("L'import a échoué, rien n'a été modifié");
      console.error(e);
    } finally {
      setBusy(false);
    }
  }

  function setHr(key: 'hrRest' | 'hrMax', raw: string) {
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 30 || v > 240) return;
    const next = { ...settings!, [key]: v };
    if (next.hrRest >= next.hrMax) return;
    void updateSettings({ [key]: v, zones: karvonenZones(next.hrRest, next.hrMax) });
  }

  const z = settings.zones;
  const summary = pending ? summarize(pending) : null;

  return (
    <main className="screen">
      <div className="screen-head">
        <a className="icon-btn" href={href('accueil')} aria-label="Retour à l'accueil">
          <IconBack />
        </a>
      </div>
      <h1 className="screen-title" style={{ marginTop: -12 }}>Réglages</h1>

      <DonneesPrivees />

      <h2 className="list-title">Sauvegarde</h2>
      <section className="list">
        <button className="row" type="button" onClick={onExport} disabled={busy}>
          <span className="row-main">
            <span className="row-title" style={{ color: 'var(--accent)' }}>
              Exporter une sauvegarde
            </span>
            <span className="row-sub">Dernière : {settings.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'jamais'}</span>
          </span>
          <IconDownload />
        </button>
        <button className="row" type="button" onClick={() => fileInput.current?.click()} disabled={busy}>
          <span className="row-main">
            <span className="row-title" style={{ color: 'var(--accent)' }}>
              Restaurer une sauvegarde
            </span>
          </span>
          <IconUpload />
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </section>

      <p className="list-foot">Tes données restent sur ce téléphone. Range la sauvegarde dans Fichiers (iCloud Drive).</p>

      <section className="card">
        <span className="eyebrow">Apparence</span>
        <Segmented<ThemeChoice>
          label="Thème"
          value={settings.theme}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'jour', label: 'Jour' },
            { value: 'nuit', label: 'Nuit' },
          ]}
          onChange={(theme) => void updateSettings({ theme })}
        />
        <span className="small muted">« Auto » suit le mode clair / sombre de l'iPhone.</span>
      </section>

      <section className="card">
        <span className="eyebrow">Fréquence cardiaque</span>
        <label className="field">
          <span>FC au repos</span>
          <input
            type="number"
            inputMode="numeric"
            defaultValue={settings.hrRest}
            key={`rest-${settings.hrRest}`}
            onBlur={(e) => setHr('hrRest', e.target.value)}
          />
        </label>
        <label className="field">
          <span>FC max</span>
          <input
            type="number"
            inputMode="numeric"
            defaultValue={settings.hrMax}
            key={`max-${settings.hrMax}`}
            onBlur={(e) => setHr('hrMax', e.target.value)}
          />
        </label>
        <div className="zones" aria-label="Zones cardiaques (méthode Karvonen)">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="zone" key={i}>
              <b>Z{i + 1}</b>
              <span className="muted">
                {z[i]}-{z[i + 1]}
              </span>
            </div>
          ))}
        </div>
        <span className="small muted">Zones calculées automatiquement (méthode Karvonen).</span>
      </section>

      <h2 className="list-title">Importer et exporter</h2>
      <div className="list">
        <ExcelImportCard />
        <SuuntoResumeCard />
        <ExportCard />
      </div>
      <p className="list-foot">Les fichiers importés restent sur ce téléphone.</p>

      <div className="list">
        <label className="row">
          <span className="row-main">
            <span className="row-title">Garder les images des captures</span>
            <span className="row-sub" style={{ whiteSpace: 'normal' }}>Désactivé : seules les valeurs lues sont gardées (moins de place)</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={settings.keepScreenshots !== false}
            onChange={(e) => void updateSettings({ keepScreenshots: e.target.checked })}
          />
        </label>
      </div>

      <p className="list-foot" style={{ textAlign: 'center', marginTop: 4 }}>
        Appli Trail · version {VERSION}
        <br />
        100 % gratuite, sans compte, fonctionne hors ligne.
      </p>

      {pending && summary && (
        <Sheet title="Importer cette sauvegarde ?" onClose={() => !busy && setPending(null)}>
          <span className="small muted">
            Sauvegarde du {formatDateTime(pending.exportedAt)} : {summary.races} courses, {summary.sessions} séances
            prévues, {summary.activities} séances faites, {summary.checkIns} check-ins, {summary.routes} parcours.
          </span>
          <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void onRestore('merge')}>
            Fusionner avec mes données
          </button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void onRestore('replace')}>
            Tout remplacer
          </button>
          <span className="small muted" style={{ textAlign: 'center' }}>
            « Tout remplacer » efface d'abord ce qui est sur le téléphone.
          </span>
          <button className="btn btn-small" type="button" style={{ background: 'transparent' }} disabled={busy} onClick={() => setPending(null)}>
            Annuler
          </button>
        </Sheet>
      )}
    </main>
  );
}
