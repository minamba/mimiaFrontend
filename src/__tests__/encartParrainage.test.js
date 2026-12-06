/**
 * L'encart parrainage de /tarifs (Min's 4709, 06/12/2026) : chiffres lus dans les réglages (X parrain, Y filleul,
 * N = plafond(100 / X)), masqué sans réglages, jamais « gratuit », lien selon que le parent est connecté ou non.
 */

import { render, screen } from '@testing-library/react';
import EncartParrainage, {
  chiffresParrainage,
  LIEN_PARRAINAGE,
  LIEN_PARRAINAGE_VISITEUR,
} from '../components/EncartParrainage';
import { suiteValide } from '../components/ConnexionAuto';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));

const REGLAGES = { pourcentageParrain: 15, pourcentageFilleul: 10 };

describe('chiffresParrainage', () => {
  test('15 / 10 → N = 7', () => {
    expect(chiffresParrainage(REGLAGES)).toEqual({ x: 15, y: 10, n: 7 });
  });

  test('N = plafond(100 / X)', () => {
    expect(chiffresParrainage({ pourcentageParrain: 20, pourcentageFilleul: 5 }).n).toBe(5);
    expect(chiffresParrainage({ pourcentageParrain: 30, pourcentageFilleul: 5 }).n).toBe(4);
  });

  test.each([null, undefined, {}, { pourcentageParrain: 0, pourcentageFilleul: 10 }, { pourcentageParrain: 15, pourcentageFilleul: 0 }])(
    'réglages absents ou à 0 (%p) → masqué',
    (reglages) => expect(chiffresParrainage(reglages)).toBeNull(),
  );
});

describe('EncartParrainage', () => {
  test('textes figés avec les chiffres des réglages, jamais « gratuit »', () => {
    const { container } = render(<EncartParrainage reglages={REGLAGES} authentifie />);
    const texte = container.textContent.replace(/ /g, ' ');
    expect(texte).toContain('Déjà abonné ? Parrainez et réduisez votre facture');
    expect(texte).toContain(
      "Chaque parent qui s'abonne avec votre code vous donne −15 % sur votre prochain mois d'abonnement, et lui −10 % sur son premier mois. Les réductions s'additionnent : 7 parents parrainés = 1 mois offert.",
    );
    expect(texte).toContain(
      "Réduction acquise quand le parent parrainé a payé son premier mois. Jusqu'à 100 % par facture, le reste passe sur la suivante.",
    );
    expect(texte.toLowerCase()).not.toContain('gratuit');
  });

  test('parent connecté → onglet parrainage du profil', () => {
    render(<EncartParrainage reglages={REGLAGES} authentifie />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/profil?onglet=parrainage');
  });

  test('visiteur → connexion puis retour sur l\'onglet parrainage', () => {
    render(<EncartParrainage reglages={REGLAGES} authentifie={false} />);
    const href = screen.getByRole('link').getAttribute('href');
    expect(href).toBe('/connexion?suite=%2Fprofil%3Fonglet%3Dparrainage');
    expect(suiteValide(new URLSearchParams(href.split('?')[1]).get('suite'))).toBe(LIEN_PARRAINAGE);
    expect(href).toBe(LIEN_PARRAINAGE_VISITEUR);
  });

  test('maquette validée : réductions en gras, « N parents = 1 mois offert » insécable en orange, lien AVANT la petite ligne', () => {
    const { container } = render(<EncartParrainage reglages={REGLAGES} authentifie />);
    const gras = [...container.querySelectorAll('.tarifs-parrainage__texte b')].map((b) => b.textContent.replace(/ /g, ' '));
    expect(gras).toEqual(["−15 % sur votre prochain mois d'abonnement", '−10 % sur son premier mois']);
    const or = container.querySelector('.tarifs-parrainage__or').textContent;
    expect(or).toBe('7 parents parrainés = 1 mois offert');
    expect(container.querySelector('.tarifs-parrainage__icone svg')).not.toBeNull();
    const lien = container.querySelector('.tarifs-parrainage__lien');
    const note = container.querySelector('.tarifs-parrainage__note');
    expect(lien.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('sans réglages → rien n\'est affiché', () => {
    const { container } = render(<EncartParrainage reglages={null} authentifie />);
    expect(container.innerHTML).toBe('');
  });
});
