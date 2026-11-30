/**
 * LA PRONONCIATION EN LANGUE ÉTRANGÈRE, JUGÉE AU SON — Min's, le 30/11/2026 : l'élève voit « Bonne prononciation » ou
 * « Mauvaise prononciation », jamais ce que le micro a transcrit. Le serveur écrit « J'ai prononcé « … ». » ou
 * « J'ai essayé de prononcer « … ». » (PrononciationEnLangue.TexteDeLEleve) avec `sonJuste`.
 */
import { render, screen } from '@testing-library/react';
import VerdictSon, {
  estVerdictDEcoute, estTraductionEntendue, estPrononciationEnLangue, BONNE_PRONONCIATION, MAUVAISE_PRONONCIATION, ON_REESSAIE,
} from '../components/VerdictSon';
import { estVerdictDeLecture } from '../lib/lectureDImage';

// Le même choix que Chat.js.
const bulle = (message) => render(
  <VerdictSon
    juste={message.sonJuste}
    ecoute={estVerdictDEcoute(message.contenu)}
    lecture={estVerdictDeLecture(message.contenu)}
    traduction={estTraductionEntendue(message.contenu)}
    langue={estPrononciationEnLangue(message.contenu)}
  />,
);

test.each([
  ['J\'ai prononcé « Me llamo ».', true, BONNE_PRONONCIATION],
  ['J\'ai prononcé « Tengo doce años ».', true, BONNE_PRONONCIATION],
  ['J\'ai essayé de prononcer « el coche ».', false, MAUVAISE_PRONONCIATION],
])('%s → %s', (contenu, sonJuste, attendu) => {
  bulle({ contenu, sonJuste });
  expect(screen.getByRole('status').textContent).toContain(attendu);
  // Jamais le texte gardé pour le professeur (ni la phrase, ni une transcription).
  expect(screen.queryByText(/coche|llamo|doce/)).toBeNull();
});

test('les syllabes du CP gardent « On réessaie »', () => {
  bulle({ contenu: 'fu', sonJuste: false });
  expect(screen.getByRole('status').textContent).toContain(ON_REESSAIE);
  expect(screen.queryByText(MAUVAISE_PRONONCIATION)).toBeNull();
});

test('reconnaissance du texte du serveur', () => {
  expect(estPrononciationEnLangue('J\'ai prononcé « el coche ».')).toBe(true);
  expect(estPrononciationEnLangue('J’ai essayé de prononcer « el coche ».')).toBe(true);
  expect(estPrononciationEnLangue('el coche')).toBe(false);
  expect(estPrononciationEnLangue("J'ai entendu le mot chien.")).toBe(false);
  expect(estPrononciationEnLangue(null)).toBe(false);
});
