/**
 * BANC DE REJEU DU CORPUS — FRONT (règle anti allers-retours de Min's, 30/11/2026). Ne teste rien : il PHOTOGRAPHIE.
 * Les fonctions de `ardoise.js` sont passées sur les messages réels (revues/corpus du cerveau) et chaque résultat est
 * écrit dans un instantané trié (un fichier par fonction : « message ⇒ résultat »). Deux instantanés (avant / après)
 * se comparent avec `bash ~/cerveau/outils/corpus-rejeu.sh <base> <tete>` (dans la copie du front), qui écrit corpus-diff.txt.
 * - Corpus lu : $CORPUS_REJEU_DOSSIER, sinon la copie src/__tests__/corpusRejeu/.
 * - Instantané écrit dans : $CORPUS_REJEU_SORTIE, sinon <dossier temporaire>/corpus-rejeu-front.
 * - Lancer seul : CI=true npx react-scripts test --watchAll=false corpusRejeu
 * Limite : le corpus prof est le texte de la SYNTHÈSE VOCALE (sans balises [ES]/[ARDOISE]/[DICTEE]…). Les fonctions qui
 * lisent des balises ne voient donc presque rien tant que le corpus « fil-brut » (avec balises) n'est pas fourni ;
 * il suffira de le déposer sous le même nom (messages-prof.json) dans $CORPUS_REJEU_DOSSIER, ou en messages-prof-brut.json.
 */
import * as ardoise from '../lib/storage/ardoise';

const fs = require('fs');
const os = require('os');
const path = require('path');

const DOSSIER = process.env.CORPUS_REJEU_DOSSIER || path.join(__dirname, 'corpusRejeu');
const SORTIE = process.env.CORPUS_REJEU_SORTIE || path.join(os.tmpdir(), 'corpus-rejeu-front');

const lire = (fichier) => {
  const chemin = path.join(DOSSIER, fichier);
  if (!fs.existsSync(chemin)) return [];
  return JSON.parse(fs.readFileSync(chemin, 'utf8')).filter((m) => m && m.texte);
};

const PROFS = [...lire('messages-prof.json'), ...lire('messages-prof-brut.json')];
const ELEVES = lire('messages-eleve.json');

const plat = (s) => String(s).replace(/\r/g, '').replace(/\n/g, '⏎').replace(/\t/g, ' ');
const rendre = (r) => {
  if (r === null || r === undefined) return '∅';
  if (r === true) return 'OUI';
  if (r === false) return 'non';
  if (typeof r === 'string') return plat(r);
  return plat(JSON.stringify(r));
};
const reecrit = (avant, apres) => (apres === avant ? '=' : rendre(apres));

/** Une ligne par message, triée : « message ⇒ résultat ». Une fonction absente (ancienne version) est notée. */
function ecrire(nom, messages, resultat) {
  fs.mkdirSync(SORTIE, { recursive: true });
  const lignes = new Set();
  for (const m of messages) {
    let r;
    try { r = rendre(resultat(m.texte, m)); } catch (e) { r = `EXCEPTION ${e && e.name}`; }
    lignes.add(`${plat(m.texte)} ⇒ ${r}`);
  }
  const triees = [...lignes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  fs.writeFileSync(path.join(SORTIE, `${nom}.txt`), `${triees.join('\n')}\n`, 'utf8');
}

/** Les passages balisés ([EN]…[/EN], [ES]…[/ES]…), recalculés ici (passagesDeLangue n'est pas exportée). */
const LANGUES = ['EN', 'FR', 'ES', 'DE', 'IT', 'ZH', 'AR'];
function passages(texte) {
  const res = [];
  for (const l of LANGUES) {
    const ouverture = `[${l}]`;
    const fermeture = `[/${l}]`;
    let depuis = 0;
    for (;;) {
      const debut = texte.indexOf(ouverture, depuis);
      if (debut === -1) break;
      const debutContenu = debut + ouverture.length;
      const finContenu = texte.indexOf(fermeture, debutContenu);
      if (finContenu === -1) { res.push({ debut, debutContenu, finContenu: texte.length, fin: texte.length }); break; }
      res.push({ debut, debutContenu, finContenu, fin: finContenu + fermeture.length });
      depuis = finContenu + fermeture.length;
    }
  }
  return res.sort((a, b) => a.debut - b.debut);
}

const f = (nom) => (typeof ardoise[nom] === 'function' ? ardoise[nom] : () => 'ABSENTE');

describe('banc de rejeu du corpus (ardoise.js)', () => {
  test('le corpus est lu', () => {
    expect(PROFS.length).toBeGreaterThan(0);
    expect(ELEVES.length).toBeGreaterThan(0);
  });

  test('instantanés des messages prof', () => {
    ecrire('ardoise.decouper.prof', PROFS, (t) => f('decouper')(t).map((s) => `${s.type}:${s.contenu}`));
    ecrire('ardoise.texteParle.prof', PROFS, (t) => reecrit(t, f('texteParle')(t)));
    ecrire('ardoise.corrigerBalisesMalEcrites.prof', PROFS, (t) => reecrit(t, f('corrigerBalisesMalEcrites')(t)));
    ecrire('ardoise.neutraliserBalisesDeQuestion.prof', PROFS, (t) => reecrit(t, f('neutraliserBalisesDeQuestion')(t)));
    ecrire('ardoise.estPassageAEcouter.prof', PROFS, (t) => {
      const ps = passages(t);
      return ps.length === 0 ? '∅' : ps.map((p) => `${t.slice(p.debutContenu, p.finContenu)}=${f('estPassageAEcouter')(t, p, ps) ? 'ÉCOUTE' : 'non'}`);
    });
    ecrire('ardoise.aQuelqueChoseAMontrer.prof', PROFS, (t) => f('aQuelqueChoseAMontrer')(t));
    ecrire('ardoise.extraireArdoises.prof', PROFS, (t) => f('extraireArdoises')(t));
    ecrire('ardoise.prendConge.prof', PROFS, (t) => f('prendConge')(t));
    ecrire('ardoise.clotureDejaDite.prof', PROFS, (t) => f('clotureDejaDite')(t));
    ecrire('ardoise.seanceClose.prof', PROFS, (t) => f('seanceClose')(t));
    ecrire('ardoise.jeuPropose.prof', PROFS, (t) => f('jeuPropose')(t));
    ecrire('ardoise.demandeChoixVitesse.prof', PROFS, (t) => f('demandeChoixVitesse')(t));
    ecrire('ardoise.contientDictee.prof', PROFS, (t) => f('contientDictee')(t));
  });

  test('instantanés des messages élève', () => {
    ecrire('ardoise.demandeArret.eleve', ELEVES, (t) => f('demandeArret')(t));
    ecrire('ardoise.sembleDireAuRevoir.eleve', ELEVES, (t) => f('sembleDireAuRevoir')(t));
    ecrire('ardoise.vitesseDemandee.eleve', ELEVES, (t) => f('vitesseDemandee')(t));
  });
});
