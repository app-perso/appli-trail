import { useState } from 'react';
import { shareOrDownload } from '../lib/share';
import { toast } from '../lib/toast';
import { IconDownload } from './Icons';

type Format = 'xlsx' | 'csv' | 'json';

/** Export « pour l'analyse » : tout l'historique, lisible par une IA ou un tableur. */
export function ExportCard() {
  const [busy, setBusy] = useState<Format | null>(null);

  async function run(fmt: Format) {
    setBusy(fmt);
    try {
      const w = await import('../lib/export/writers');
      const ds = await w.collectDataset();
      const files = fmt === 'xlsx' ? [await w.toXlsx(ds)] : fmt === 'csv' ? w.toCsvFiles(ds) : [w.toJson(ds)];
      const r = await shareOrDownload(files, 'Historique Appli Trail');
      if (r !== 'cancelled') toast(fmt === 'csv' ? `${files.length} fichiers CSV créés ✓` : 'Export créé ✓');
    } catch (e) {
      console.error(e);
      toast("L'export a échoué");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <button className="row" type="button" disabled={!!busy} onClick={() => void run('xlsx')}>
        <span className="row-main">
          <span className="row-title" style={{ color: 'var(--accent)' }}>
            {busy === 'xlsx' ? 'Création…' : 'Exporter tout l’historique (Excel)'}
          </span>
          <span className="row-sub">Pour l’analyse par une IA ou un tableur</span>
        </span>
        <IconDownload />
      </button>
      <div className="row">
        <span className="row-main">
          <span className="row-title">Autres formats</span>
        </span>
        <button className="link-btn" type="button" disabled={!!busy} onClick={() => void run('csv')}>
          {busy === 'csv' ? 'Création…' : 'CSV'}
        </button>
        <button className="link-btn" type="button" disabled={!!busy} onClick={() => void run('json')}>
          {busy === 'json' ? 'Création…' : 'JSON'}
        </button>
      </div>
    </>
  );
}
