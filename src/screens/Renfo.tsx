import { RenfoAccueil } from './renfo/RenfoAccueil';
import { FicheExercice } from './renfo/FicheExercice';
import { DetailSeance } from './renfo/DetailSeance';
import { Guide } from './renfo/Guide';

/** Module Renfo : #/renfo (séances et exercices), #/renfo/exercice/<id>, #/renfo/seance/<id>. */
export function Renfo({ params }: { params: string[] }) {
  const [vue, id] = params;
  if (vue === 'seance' && id) return <DetailSeance key={id} id={id} />;
  if (vue === 'guide' && id) return <Guide key={id} id={id} optionId={params[2]} />;
  if (vue === 'exercice' && id) return <FicheExercice key={id} id={id} />;
  return <RenfoAccueil onglet={vue === 'exercices' ? 'exercices' : 'seances'} />;
}
