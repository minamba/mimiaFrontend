/**
 * PLANCHES D'ARTS PLASTIQUES OUVERTES AU COLLÈGE — Min's, le 12/12/2026.
 *
 * Le niveau enregistré en base vient de l'étiquette du catalogue au moment de
 * l'import ; le serveur n'annonce une planche qu'aux élèves dont le rang + 1
 * atteint celui de la planche (`NiveauxDesPlanches`). Sept planches utiles du
 * cycle 3-4 passent donc à « 6e » ; les six œuvres et outils du lycée restent
 * en 1re/Tle.
 */
import { EMPLACEMENTS } from '../lib/storage/planchesCatalogue';

const COLLEGE = [
  'artspla-perspective',
  'artspla-cercle-chromatique',
  'artspla-composition',
  'artspla-ombre-lumiere',
  'artspla-systemes-perspectifs',
  'artspla-dispositifs-presentation',
  'artspla-ready-made',
];

const LYCEE = {
  'artspla-frise-mouvements': '1re',
  'artspla-vernet-toulon': 'Tle',
  'artspla-giambologna-apennin': 'Tle',
  'artspla-plan-exposition': 'Tle',
  'artspla-maman-bourgeois': 'Tle',
  'artspla-gursky-99-cent': 'Tle',
};

const arts = EMPLACEMENTS.filter((e) => e.cle.startsWith('artspla-'));
const niveauDe = (cle) => arts.find((e) => e.cle === cle)?.niveau;

test('les 13 emplacements d’arts plastiques sont toujours là', () => {
  expect(arts).toHaveLength(13);
});

test.each(COLLEGE)('%s est étiquetée 6e (visible du collège au lycée)', (cle) => {
  expect(niveauDe(cle)).toBe('6e');
});

test.each(Object.entries(LYCEE))('%s reste au lycée (%s)', (cle, niveau) => {
  expect(niveauDe(cle)).toBe(niveau);
});
