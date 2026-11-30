/**
 * SIGNALEMENT #113 (Adam, 30/11/2026, Espagnol, Lucía) — une balise de bilan mal écrite par le modèle
 * (« [COMPREHENSION_ORAL] », « [COMPREHENSION_ORALA] ») s'affichait et était lue à l'élève.
 * Message EXACT du fil d'Adam (fil-es2de.txt, 05:01:32), en entier puis en morceaux (flux).
 */
import { decouper, texteParle, nomDeBaliseCorrige, corrigerBalisesMalEcrites } from '../lib/storage/ardoise';

const message = [
  '¡Muy bien! [ES]Pedro olvidó su mochila, es correcto.[/ES] También se levantó temprano, desayunó rápido y fue a la escuela en bicicleta — la idea principal la captaste bien.',
  '',
  '[ES]Vale, vamos a practicar la pronunciación. Repite: perro.[/ES]',
  '',
  'Adelante, dilo al micrófono cuando estés listo.',
  '',
  '[COMPREHENSION_ORALA]',
  '[/COMPREHENSION_ORALA]',
  '',
  '[COMPREHENSION_ORAL]',
  'langue: es',
  'passage:',
  'Pedro se levantó temprano. Desayunó rápido y fue a la escuela en bicicleta. Cuando llegó, se dio cuenta de que había olvidado su mochila en casa.',
  'reponse:',
  'Pedro olvidó su mochila.',
  'comprehension:',
  "Adam a saisi l'information principale et la plus marquante de l'histoire, l'oubli du sac à dos. Les détails précédents (se lever tôt, le petit-déjeuner rapide, aller à l'école en vélo) n'ont pas été restitués dans sa réponse.",
  'remarque:',
  "Bonne compréhension globale pour une première écoute. On pourra retravailler la restitution plus complète d'un récit court la prochaine fois.",
  '[/COMPREHENSION_ORAL]',
].join('\n');

const affiche = (t) => decouper(t).map((s) => s.contenu).join(' ');
const interdit = /COMPREHENSION|reponse:|comprehension:|remarque:|Adam a saisi|Bonne compréhension globale/;

test("message entier : rien du bilan à l'écran ni dans la voix", () => {
  expect(affiche(message)).not.toMatch(interdit);
  expect(texteParle(message)).not.toMatch(interdit);
  expect(affiche(message)).toMatch(/Adelante, dilo al micrófono/);
  expect(texteParle(message)).toMatch(/Adelante, dilo al micrófono/);
});

test.each([1, 2, 3, 5, 7, 13, 40])('flux en morceaux de %i : jamais de fuite à aucun instant', (taille) => {
  for (let n = taille; n < message.length + taille; n += taille) {
    const partiel = message.slice(0, n);
    expect(affiche(partiel)).not.toMatch(interdit);
    expect(texteParle(partiel)).not.toMatch(interdit);
  }
});

test('noms corrigés seulement près des balises de bilan', () => {
  expect(nomDeBaliseCorrige('COMPREHENSION_ORAL')).toBe('COMPREHENSION_ORALE');
  expect(nomDeBaliseCorrige('COMPREHENSION_ORALA')).toBe('COMPREHENSION_ORALE');
  expect(nomDeBaliseCorrige('EXPRESION_ORALE')).toBe('EXPRESSION_ORALE');
  expect(nomDeBaliseCorrige('DICTEE_CORRIGE')).toBe('DICTEE_CORRIGEE');
  for (const nom of ['RAPORT', 'ARDOISE', 'RELECTURE', 'COMPREHENSION_ORALE', 'TOUT_AUTRE_CHOSE', 'DICTEE']) {
    expect(nomDeBaliseCorrige(nom)).toBeNull();
  }
});

test('balises connues et texte ordinaire inchangés', () => {
  for (const t of [
    '[RELECTURE]\nforma: perro\n[/RELECTURE]\n¡Muy bien!',
    '[ARDOISE]\n3 + 4 = 7\n[/ARDOISE]',
    '[TYPE_DICTEE] [ES]hola[/ES] [sic] [A_ECOUTER]3[/A_ECOUTER] [FIN_SEANCE]',
    'Regarde [ceci] et [CECI] : (3 + 4) × 2 = 14',
  ]) {
    expect(corrigerBalisesMalEcrites(t)).toBe(t);
  }
});
