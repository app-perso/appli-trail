import { db } from '../db/db';
import { SynchroBandeau } from '../components/SynchroBandeau';
import { useLive } from '../lib/useLive';
import { todayISO } from '../lib/dates';
import { href } from '../lib/router';
import { BackupBanner } from '../components/BackupBanner';
import { IconFlag2, IconGear } from '../components/Icons';
import { TodayCard } from '../components/TodayCard';
import { CheckinPrompt } from '../components/CheckinPrompt';
import { IllnessCard } from '../components/IllnessCard';
import { FeuRow } from '../components/WeekCard';
import { WeekStrip } from '../components/WeekStrip';
import { CourseCard } from '../components/CourseCard';
import { mondayOf } from '../lib/dates';

const longDate = (iso: string) => {
  const s = new Date(iso + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Aujourd'hui : seulement ce qui compte ce matin. */
export function Accueil() {
  const today = todayISO();
  const races = useLive(() => db.races.where('date').aboveOrEqual(today).sortBy('date'), [today]);

  return (
    <main className="screen">
      <header className="large-head">
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="head-date">{longDate(today)}</span>
          <h1 className="screen-title">Aujourd’hui</h1>
        </div>
        <a className="icon-btn" href={href('reglages')} aria-label="Réglages">
          <IconGear size={20} />
        </a>
      </header>

      <WeekStrip monday={mondayOf(today)} />
      <SynchroBandeau />
      <IllnessCard mode="active" />
      <CheckinPrompt />
      <TodayCard />
      <CourseCard />

      <div className="list">
        <FeuRow />
        <a className="row indent" href={href('courses')}>
          <span className="row-icon muted-icon" aria-hidden="true">
            <IconFlag2 size={16} />
          </span>
          <span className="row-main">
            <span className="row-title">Ma saison</span>
          </span>
          <span className="row-value">{races?.length ?? 0} course{(races?.length ?? 0) > 1 ? 's' : ''}</span>
          <span className="row-chev" aria-hidden="true" />
        </a>
        <IllnessCard mode="entry" />
      </div>

      <BackupBanner />
    </main>
  );
}
