// Accès au dépôt GitHub PRIVÉ par l'API « contents » (lecture, écriture = un commit par fichier).
// Même code dans le navigateur et sur le Mac. Le jeton « fine-grained » ne donne accès qu'à ce dépôt.
import { ErreurPrive } from './erreurs.ts';
import { base64VersTexte, texteVersBase64 } from './chiffre.ts';

export interface ConfigDepot {
  /** « propriétaire/nom » */
  depot: string;
  jeton: string;
  /** Adresse de l'API (tests : faux serveur local) */
  api?: string;
  branche?: string;
}

export interface Entree {
  name: string;
  path: string;
  sha: string;
  type: 'file' | 'dir';
  size?: number;
}

export class Depot {
  private base: string;
  private c: ConfigDepot;
  constructor(c: ConfigDepot) {
    this.c = c;
    if (!c.jeton) throw new ErreurPrive('jeton', 'absent');
    if (!/^[\w.-]+\/[\w.-]+$/.test(c.depot)) throw new ErreurPrive('depot', c.depot || 'vide');
    this.base = `${(c.api ?? 'https://api.github.com').replace(/\/$/, '')}/repos/${c.depot}`;
  }

  private async appel(chemin: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
    let r: Response;
    try {
      r = await fetch(this.base + chemin, {
        ...init,
        cache: 'no-store',
        headers: { Accept: accept, Authorization: `Bearer ${this.c.jeton}`, 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers ?? {}) },
      });
    } catch (e) {
      throw new ErreurPrive('reseau', e instanceof Error ? e.message : undefined);
    }
    if (r.status === 401) throw new ErreurPrive('jeton');
    if (r.status === 403 && !(await estLimite(r))) throw new ErreurPrive('jeton', 'droits insuffisants');
    return r;
  }

  private url(chemin: string) {
    return `/contents/${chemin.split('/').map(encodeURIComponent).join('/')}${this.c.branche ? `?ref=${encodeURIComponent(this.c.branche)}` : ''}`;
  }

  /** Vérifie que le dépôt existe et que le jeton y a accès. */
  async verifier(): Promise<void> {
    const r = await this.appel('');
    if (r.status === 404) throw new ErreurPrive('depot', this.c.depot);
    if (!r.ok) throw new ErreurPrive('reseau', `HTTP ${r.status}`);
  }

  /** Contenu texte d'un fichier, ou null s'il n'existe pas. */
  async lire(chemin: string): Promise<{ texte: string; sha: string } | null> {
    const r = await this.appel(this.url(chemin));
    if (r.status === 404) return null;
    if (!r.ok) throw new ErreurPrive('reseau', `HTTP ${r.status} sur ${chemin}`);
    const j = (await r.json()) as { content?: string; encoding?: string; sha: string; size?: number };
    if (j.encoding === 'base64' && j.content) return { texte: base64VersTexte(j.content), sha: j.sha };
    // fichier > 1 Mo : l'API renvoie le contenu brut sur demande
    const brut = await this.appel(this.url(chemin), {}, 'application/vnd.github.raw');
    if (!brut.ok) throw new ErreurPrive('reseau', `HTTP ${brut.status} sur ${chemin}`);
    return { texte: await brut.text(), sha: j.sha };
  }

  /** Liste un dossier ([] s'il n'existe pas). */
  async lister(dossier: string): Promise<Entree[]> {
    const r = await this.appel(this.url(dossier));
    if (r.status === 404) return [];
    if (!r.ok) throw new ErreurPrive('reseau', `HTTP ${r.status} sur ${dossier}`);
    const j = await r.json();
    return Array.isArray(j) ? (j as Entree[]) : [];
  }

  /** Crée ou remplace un fichier (un commit). Reprend une fois si le fichier a changé entre-temps. */
  async ecrire(chemin: string, texte: string, message: string, sha?: string): Promise<string> {
    for (let essai = 0; essai < 3; essai++) {
      const r = await this.appel(this.url(chemin).replace(/\?ref=.*/, ''), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: texteVersBase64(texte), ...(sha ? { sha } : {}), ...(this.c.branche ? { branch: this.c.branche } : {}) }),
      });
      if (r.ok) return ((await r.json()) as { content: { sha: string } }).content.sha;
      if (r.status === 404) throw new ErreurPrive('depot', this.c.depot);
      if (r.status === 409 || r.status === 422) {
        sha = (await this.lire(chemin))?.sha; // sha manquant ou périmé : on relit et on réessaie
        continue;
      }
      throw new ErreurPrive('reseau', `HTTP ${r.status} à l'écriture de ${chemin}`);
    }
    throw new ErreurPrive('conflit', chemin);
  }

  async supprimer(chemin: string, message: string): Promise<void> {
    const f = await this.lire(chemin);
    if (!f) return;
    const r = await this.appel(this.url(chemin).replace(/\?ref=.*/, ''), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, sha: f.sha, ...(this.c.branche ? { branch: this.c.branche } : {}) }),
    });
    if (!r.ok && r.status !== 404) throw new ErreurPrive('reseau', `HTTP ${r.status} à la suppression de ${chemin}`);
  }
}

async function estLimite(r: Response) {
  return r.headers.get('x-ratelimit-remaining') === '0';
}
