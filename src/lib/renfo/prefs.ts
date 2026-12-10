// Préférences du module Renfo : lieu choisi et niveau de chaque séance. Gardées sur ce téléphone (réglages).
import { getSettings, updateSettings } from '../../db/db';
import { useLive } from '../useLive';
import { bibliotheque } from './data';

export function useRenfoPrefs() {
  const settings = useLive(getSettings);
  const demande = settings?.renfo?.lieu;
  const lieu = bibliotheque.lieux.some((l) => l.id === demande) ? (demande as string) : bibliotheque.lieux[0].id;
  return {
    pret: !!settings,
    lieu,
    niveauDe: (seanceId: string) => settings?.renfo?.niveaux?.[seanceId] ?? 1,
    async choisirLieu(id: string) {
      const s = await getSettings();
      await updateSettings({ renfo: { ...s.renfo, lieu: id } });
    },
    async choisirNiveau(seanceId: string, n: number) {
      const s = await getSettings();
      await updateSettings({ renfo: { ...s.renfo, niveaux: { ...s.renfo?.niveaux, [seanceId]: n } } });
    },
  };
}
