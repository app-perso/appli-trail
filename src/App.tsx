import { lazy, Suspense, useEffect } from 'react';
import './lib/prive/envois';
import './lib/prive/plan';
import './lib/prive/profil';
import { synchroniser } from './lib/prive/appli';
import { chargerProfilLocal } from './lib/prive/profilLocal';
import { db, getSettings } from './db/db';
import { useLive } from './lib/useLive';
import { useRoute, type RouteName } from './lib/router';
import { useApplyTheme } from './lib/theme';
import { setActiveRules, setLearnedRules } from './lib/rules';
import { setIllnesses } from './lib/illness';

import { learnProfile } from './lib/profile';
import { todayISO } from './lib/dates';
import { NavBar } from './components/NavBar';
import { Accueil } from './screens/Accueil';
import { ToastHost } from './lib/toast';
import { useSwipeTabs } from './lib/useSwipeTabs';

// Écrans chargés à la demande : seul l'accueil est dans le paquet de démarrage (les autres sont en cache pour le hors-ligne)
const Reglages = lazy(() => import('./screens/Reglages').then((m) => ({ default: m.Reglages })));
const Parcours = lazy(() => import('./screens/Parcours').then((m) => ({ default: m.Parcours })));
const Semaine = lazy(() => import('./screens/Semaine').then((m) => ({ default: m.Semaine })));
const SeanceDetail = lazy(() => import('./screens/SeanceDetail').then((m) => ({ default: m.SeanceDetail })));
const ImportSeance = lazy(() => import('./screens/ImportSeance').then((m) => ({ default: m.ImportSeance })));
const Checkin = lazy(() => import('./screens/Checkin').then((m) => ({ default: m.Checkin })));
const Debrief = lazy(() => import('./screens/Debrief').then((m) => ({ default: m.Debrief })));
const Coach = lazy(() => import('./screens/Coach').then((m) => ({ default: m.Coach })));
const Renfo = lazy(() => import('./screens/Renfo').then((m) => ({ default: m.Renfo })));
const Charge = lazy(() => import('./screens/Charge').then((m) => ({ default: m.Charge })));
const Progression = lazy(() => import('./screens/Progression').then((m) => ({ default: m.Progression })));
const Courses = lazy(() => import('./screens/Courses').then((m) => ({ default: m.Courses })));
const CoursePlan = lazy(() => import('./screens/CoursePlan').then((m) => ({ default: m.CoursePlan })));

// Onglet surligné pour les écrans qui ne sont pas des onglets
const NAV_OF: Partial<Record<RouteName, RouteName>> = {
  progression: 'charge',
  checkin: 'accueil',
  courses: 'accueil',
  course: 'accueil',
  parcours: 'accueil',
  reglages: 'accueil',
  plan: 'semaine',
  seance: 'semaine',
  import: 'accueil',
  renfo: 'semaine',
};

export function App() {
  const { name: route, params } = useRoute();
  const settings = useLive(getSettings);
  useApplyTheme(settings?.theme);
  // Règles d'alerte du plan en vigueur (avant le rendu des écrans qui les utilisent)
  setActiveRules(settings?.rules);
  setIllnesses(settings?.illnesses);
  // Seuils appris de ton historique (appliqués seulement s'ils sont plus prudents)
  const learned = useLive(async () => {
    const [activities, checkIns, sleeps, s] = await Promise.all([db.activities.toArray(), db.checkIns.toArray(), db.sleeps.toArray(), getSettings()]);
    setIllnesses(s.illnesses);
    return learnProfile({ activities, checkIns, sleeps, hrRest: s.hrRest, hrMax: s.hrMax }, todayISO()).overrides;
  });
  if (learned) setLearnedRules(learned);
  useSwipeTabs(route);

  useEffect(() => {
    // Demande à l'iPhone de ne pas effacer les données de l'appli pour libérer de la place
    void navigator.storage?.persist?.();
    // Noms personnels déjà reçus du dépôt privé (lieux de renfo)
    void chargerProfilLocal();
    // Synchro chiffrée avec le dépôt privé : à l'ouverture, au retour du réseau et au retour dans l'appli
    void synchroniser();
    const visible = () => document.visibilityState === 'visible' && void synchroniser();
    window.addEventListener('online', synchroniser);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', synchroniser);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  return (
    <>
      <Suspense fallback={<main className="screen" />}>
      {route === 'accueil' && <Accueil />}
      {route === 'reglages' && <Reglages />}
      {route === 'checkin' && <Checkin />}
      {route === 'plan' && (params[0] === 'suivi' ? <Coach /> : <Semaine key={params[0] ?? 'c'} weekParam={params[0]} />)}
      {route === 'debrief' && <Debrief key={params[0]} sessionId={params[0] ?? ''} />}
      {route === 'charge' && <Charge />}
      {route === 'progression' && <Progression />}
      {route === 'courses' && <Courses key={params[0]} initialId={params[0]} />}
      {route === 'course' && <CoursePlan key={params[0]} raceId={params[0] ?? ''} />}
      {route === 'parcours' && <Parcours />}
      {route === 'semaine' && <Semaine key={params[0] ?? 'c'} weekParam={params[0]} />}
      {route === 'coach' && <Coach />}
      {route === 'renfo' && <Renfo params={params} />}
      {route === 'import' && <ImportSeance key={params[0] ?? 'nouvelle'} sessionId={params[0]} />}
      {route === 'seance' && <SeanceDetail key={params[0]} id={params[0] ?? ''} />}
      </Suspense>
      {route !== 'debrief' && route !== 'import' && !(route === 'renfo' && params[0] === 'guide') && <NavBar route={NAV_OF[route] ?? route} />}
      <ToastHost />
    </>
  );
}
