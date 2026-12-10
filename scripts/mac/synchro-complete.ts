// « synchro complète » : récupère ma semaine, puis synchronise le plan, puis résumé des deux.
import { lancer, ouvrirCoffre, titre } from './commun.ts';
import { afficherBilan, recupererSemaine } from './recupere-semaine.ts';
import { synchroniserPlan } from './synchronise-plan.ts';

await lancer(async () => {
  const coffre = await ouvrirCoffre();
  const bilan = await recupererSemaine(coffre);
  const { changements } = await synchroniserPlan(coffre);
  titre('Résumé');
  afficherBilan(bilan);
  console.log(changements.length ? `\nPlan : ${changements.length} changement(s) envoyé(s) à l'appli.` : '\nPlan : inchangé.');
  for (const c of changements.slice(0, 10)) console.log(`  • ${c}`);
});
