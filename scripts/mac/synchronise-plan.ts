// « synchronise le plan » : dernier Excel du dossier → plan JSON → chiffré → dépôt privé, avec résumé des changements.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { CHEMINS, type Coffre } from '../../src/lib/prive/coffre.ts';
import { aujourdhui, dernierExcel, horodatage, lancer, ouvrirCoffre, titre } from './commun.ts';
import { convertirPlan, differences, type PlanJson } from './excel-plan.ts';
import { Classeur } from './xlsx.ts';

export async function synchroniserPlan(coffre?: Coffre): Promise<{ plan: PlanJson; changements: string[] }> {
  titre('Synchronise le plan');
  const fichier = dernierExcel();
  console.log(`Fichier : ${basename(fichier)}`);
  const wb = await Classeur.ouvrir(readFileSync(fichier));
  const stamp = horodatage();
  const { plan, avertissements } = convertirPlan(wb, { version: `${stamp} · ${basename(fichier)}`, date: aujourdhui(), source: basename(fichier) });
  for (const a of avertissements) console.log(`  ⚠ ${a}`);
  const c = coffre ?? (await ouvrirCoffre());
  const avant = await c.lire<PlanJson>(CHEMINS.plan);
  const changements = differences(avant, plan);
  if (avant && changements.length === 1 && changements[0] === 'Aucun changement de séance.' && avant.decisions.length === plan.decisions.length) {
    console.log('Aucun changement depuis la dernière version : rien à envoyer.');
    return { plan: avant, changements: [] };
  }
  plan.changements = changements;
  await c.ecrire(CHEMINS.planVersion(stamp.replace(/[ :]/g, '-')), plan, `Plan : version du ${stamp}`);
  await c.ecrire(CHEMINS.plan, plan, `Plan : version du ${stamp}`);
  const nb = plan.semaines.reduce((t, w) => t + w.seances.length, 0);
  console.log(`✓ Plan envoyé (chiffré) : version du ${stamp}, ${plan.semaines.length} semaines, ${nb} séances.`);
  console.log(`\nChangements par rapport à la version précédente (${changements.length}) :`);
  for (const x of changements.slice(0, 40)) console.log(`  • ${x}`);
  if (changements.length > 40) console.log(`  … et ${changements.length - 40} autres`);
  console.log('\nL’appli les affichera à sa prochaine ouverture (badge « Plan mis à jour »).');
  return { plan, changements };
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(async () => void (await synchroniserPlan()));
