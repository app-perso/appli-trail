// Lecture et écriture minimales d'un fichier .xlsx (zip de fichiers XML), sans bibliothèque Excel :
// - lecture des valeurs (textes partagés ou en ligne, nombres, formules et leur dernier résultat) ;
// - écriture de quelques cellules SANS toucher au reste du fichier (styles, formules, graphiques, mise en page).
import JSZip from 'jszip';

export type Valeur = string | number | boolean | undefined;
export interface Cellule {
  v: Valeur;
  /** Formule (sans « = ») */
  f?: string;
  /** Style d'origine (gardé à l'écriture) */
  s?: string;
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decoder = (t: string) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITES[e.toLowerCase()],
  );
export const encoder = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const textesDe = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g)].map((m) => decoder(m[1] ?? '')).join('');

export const colVersNum = (col: string) => [...col].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
export const numVersCol = (n: number) => {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const decouper = (ref: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)!;
  return { col: colVersNum(m[1]), ligne: Number(m[2]) };
};

/** Date Excel (nombre de jours depuis 1899-12-30) → AAAA-MM-JJ */
export const serieVersIso = (n: number) => new Date(Math.round((n - 25569) * 86400000) + 43200000).toISOString().slice(0, 10);

export class Feuille {
  nom: string;
  chemin: string;
  cellules = new Map<string, Cellule>();
  nbLignes = 0;
  constructor(nom: string, chemin: string, xml: string, partages: string[]) {
    this.nom = nom;
    this.chemin = chemin;
    for (const m of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = m[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      if (!ref) continue;
      const t = /\bt="(\w+)"/.exec(attrs)?.[1];
      const s = /\bs="(\d+)"/.exec(attrs)?.[1];
      const corps = m[2] ?? '';
      const f = /<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(corps)?.[1];
      const vb = /<v>([\s\S]*?)<\/v>/.exec(corps)?.[1];
      let v: Valeur;
      if (t === 's') v = vb !== undefined ? partages[Number(vb)] : undefined;
      else if (t === 'inlineStr') v = textesDe(/<is>([\s\S]*?)<\/is>/.exec(corps)?.[1] ?? '');
      else if (t === 'str' || t === 'e') v = vb !== undefined ? decoder(vb) : undefined;
      else if (t === 'b') v = vb === '1';
      else v = vb !== undefined && vb !== '' ? Number(vb) : undefined;
      this.cellules.set(ref, { v, f: f !== undefined ? decoder(f) : undefined, s });
      this.nbLignes = Math.max(this.nbLignes, decouper(ref).ligne);
    }
  }
  /** Valeur affichée : résultat de la formule, ou formule simple « =J3 » recalculée. */
  valeur(ref: string, profondeur = 0): Valeur {
    const c = this.cellules.get(ref);
    if (!c) return undefined;
    if (c.v !== undefined && c.v !== '') return c.v;
    const m = c.f ? /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(c.f.trim()) : null;
    if (m && profondeur < 5) return this.valeur(`${m[1]}${m[2]}`, profondeur + 1);
    return c.v;
  }
  val(col: number, ligne: number) {
    return this.valeur(`${numVersCol(col)}${ligne}`);
  }
}

export class Classeur {
  zip: JSZip;
  feuilles: Feuille[];
  private constructor(zip: JSZip, feuilles: Feuille[]) {
    this.zip = zip;
    this.feuilles = feuilles;
  }

  static async ouvrir(donnees: Uint8Array | ArrayBuffer | Buffer): Promise<Classeur> {
    const zip = await JSZip.loadAsync(donnees);
    const lire = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
    const partagesXml = await lire('xl/sharedStrings.xml');
    const partages = [...partagesXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textesDe(m[1]));
    const wb = await lire('xl/workbook.xml');
    const rels = await lire('xl/_rels/workbook.xml.rels');
    const cibles = new Map([...rels.matchAll(/<Relationship\s([^>]*)\/?>/g)].map((m) => [/\bId="([^"]+)"/.exec(m[1])?.[1], /\bTarget="([^"]+)"/.exec(m[1])?.[1]]));
    const feuilles: Feuille[] = [];
    for (const m of wb.matchAll(/<sheet\s([^>]*)\/?>/g)) {
      const nom = decoder(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '');
      const rid = /\br:id="([^"]+)"/.exec(m[1])?.[1];
      let cible = cibles.get(rid) ?? '';
      cible = cible.startsWith('/') ? cible.slice(1) : `xl/${cible}`;
      feuilles.push(new Feuille(nom, cible, await lire(cible), partages));
    }
    return new Classeur(zip, feuilles);
  }

  feuille(test: RegExp | string): Feuille | undefined {
    const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return this.feuilles.find((f) => (typeof test === 'string' ? n(f.nom) === n(test) : test.test(n(f.nom))));
  }

  /**
   * Écrit des valeurs dans une feuille, en ne remplaçant QUE ces cellules (le style d'origine est gardé).
   * Excel recalcule les formules à l'ouverture.
   */
  async ecrire(f: Feuille, valeurs: Record<string, string | number | null>): Promise<void> {
    let xml = (await this.zip.file(f.chemin)!.async('string')) as string;
    for (const [ref, v] of Object.entries(valeurs)) {
      const { ligne } = decouper(ref);
      const ancien = f.cellules.get(ref);
      const style = ancien?.s ?? this.styleColonne(xml, ref);
      const attrs = `r="${ref}"${style ? ` s="${style}"` : ''}`;
      const cel =
        v === null || v === '' ? `<c ${attrs}/>` : typeof v === 'number' ? `<c ${attrs}><v>${v}</v></c>` : `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${encoder(v)}</t></is></c>`;
      const reCel = new RegExp(`<c\\s[^>]*?\\br="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`);
      if (reCel.test(xml)) xml = xml.replace(reCel, cel);
      else {
        const reLigne = new RegExp(`(<row\\s[^>]*?\\br="${ligne}"[^>]*?)(/>|>([\\s\\S]*?)</row>)`);
        const m = reLigne.exec(xml);
        if (m) {
          const contenu = m[3] ?? '';
          // insérer à la bonne place (les cellules doivent rester dans l'ordre des colonnes)
          const cels = [...contenu.matchAll(/<c\s[^>]*?\br="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)];
          const col = decouper(ref).col;
          const apres = cels.find((c) => colVersNum(c[1]) > col);
          const nouveau = apres ? contenu.replace(apres[0], cel + apres[0]) : contenu + cel;
          xml = xml.replace(m[0], `${m[1]}>${nouveau}</row>`);
        } else {
          const lignes = [...xml.matchAll(/<row\s[^>]*?\br="(\d+)"/g)];
          const suivante = lignes.find((l) => Number(l[1]) > ligne);
          const row = `<row r="${ligne}">${cel}</row>`;
          xml = suivante ? xml.replace(suivante[0], row + suivante[0]) : xml.replace('</sheetData>', row + '</sheetData>');
        }
      }
      f.cellules.set(ref, { v: v ?? undefined, s: style });
    }
    this.zip.file(f.chemin, xml);
    // recalcul des formules à l'ouverture (totaux de l'onglet Semaines…)
    const wbXml = (await this.zip.file('xl/workbook.xml')!.async('string')) as string;
    if (!/fullCalcOnLoad="1"/.test(wbXml))
      this.zip.file('xl/workbook.xml', /<calcPr\b/.test(wbXml) ? wbXml.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"') : wbXml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>'));
  }

  /** Style de la cellule du dessus dans la même colonne (pour une cellule encore vide). */
  private styleColonne(xml: string, ref: string): string | undefined {
    const { col, ligne } = decouper(ref);
    for (let l = ligne - 1; l > Math.max(0, ligne - 5); l--) {
      const m = new RegExp(`<c\\s[^>]*?\\br="${numVersCol(col)}${l}"[^>]*?\\bs="(\\d+)"`).exec(xml);
      if (m) return m[1];
    }
    return undefined;
  }

  async enregistrer(): Promise<Uint8Array> {
    return this.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
}
