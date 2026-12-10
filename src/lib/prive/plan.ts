// Plan reçu du Mac : à chaque synchro, l'appli lit plan/plan.json.enc, le déchiffre et l'applique
// s'il a changé. Les séances déjà faites (ou sautées) ne sont jamais touchées (voir planFile.ts).
import { applyPlan, diffPlan, parsePlan } from '../planFile';
import { lireEtat, majEtat, surSynchro } from './appli';
import { CHEMINS } from './coffre';

interface PlanPrive {
  version: string;
  date: string;
  /** Résumé des changements calculé sur le Mac par rapport à la version précédente */
  changements?: string[];
}

surSynchro(async (coffre) => {
  const plan = await coffre.lire<PlanPrive>(CHEMINS.plan);
  if (!plan) return;
  const etat = await lireEtat();
  if (etat.plan?.version === plan.version) return;
  const parsed = parsePlan(JSON.stringify(plan));
  const diff = await diffPlan(parsed);
  await applyPlan(parsed, diff);
  const auto = diff.weeks
    .filter((w) => w.oldSessions.length || w.newSessions.length)
    .map((w) => `${w.name ?? w.monday} : ${w.newSessions.length} séance${w.newSessions.length > 1 ? 's' : ''} prévue${w.newSessions.length > 1 ? 's' : ''}`);
  await majEtat({
    plan: { version: plan.version, date: plan.date, recuLe: new Date().toISOString(), changements: plan.changements?.length ? plan.changements : auto, vu: !etat.plan },
  });
});
