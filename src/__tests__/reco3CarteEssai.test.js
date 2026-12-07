/**
 * RECO 3 (07/12/2026) — « Mon forfait » : la carte d'essai mène au 1er cours.
 * 1. Essai avec du temps : carte cliquable (sauf ses boutons/liens), flèche, encadré « Essai en cours ».
 *    1 enfant → /eleves/{id}/matieres ; plusieurs (ou aucun) → /eleves.
 * 2. Essai épuisé, ou formule payante : rien ne change (pas d'encadré, pas de clic, pas de flèche).
 * 3. « Changer de formule » garde sa destination (/tarifs) et ne déclenche pas le clic de la carte.
 */

import { fireEvent, render, screen } from '@testing-library/react';
import Quota, { destinationPremierCours } from '../components/Quota';
import { getMonQuota, getOffres } from '../lib/api/abonnementApi';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useNavigate: () => mockNavigate,
  useLocation: () => ({ hash: '', pathname: '/profil', search: '' }),
}));

jest.mock('../lib/api/abonnementApi', () => ({
  getOffres: jest.fn(),
  getMonQuota: jest.fn(),
}));

const ENFANT = (id) => ({ eleveId: id, prenom: `Enfant ${id}`, partConsommee: 0, minutesConsommees: 0, minutesPlafond: 30 });

const ouvrir = async ({ estEssai, minutesRestantes, enfants }) => {
  getMonQuota.mockResolvedValue({
    status: 200,
    data: {
      offreLibelle: estEssai ? 'Essai' : 'Solo',
      offreCode: estEssai ? 'ESSAI' : 'SOLO',
      estEssai,
      minutesAllouees: 30,
      minutesConsommees: 30 - minutesRestantes,
      minutesRestantes,
      minutesRecharge: 0,
      partConsommee: (30 - minutesRestantes) / 30,
      periodeFin: '2026-12-20T00:00:00Z',
      pauseDisponible: true,
      nombreEnfantsMax: 4,
      enfants: Array.from({ length: enfants }, (_, i) => ENFANT(i + 7)),
    },
  });
  getOffres.mockResolvedValue({ data: { formules: [], recharges: [] } });
  const { container } = render(<Quota />);
  await screen.findByText('Changer de formule');
  return container.querySelector('.quota');
};

beforeEach(() => jest.clearAllMocks());

test('destination : 1 enfant → ses cours ; 0 ou plusieurs → Mes enfants', () => {
  expect(destinationPremierCours([{ eleveId: 7 }])).toBe('/eleves/7/matieres');
  expect(destinationPremierCours([{ eleveId: 7 }, { eleveId: 8 }])).toBe('/eleves');
  expect(destinationPremierCours([])).toBe('/eleves');
  expect(destinationPremierCours(undefined)).toBe('/eleves');
});

test('essai en cours, 1 enfant : carte cliquable, flèche et encadré vers ses cours', async () => {
  const carte = await ouvrir({ estEssai: true, minutesRestantes: 30, enfants: 1 });
  expect(carte).toHaveClass('quota--essai-cliquable');
  expect(screen.getByLabelText('Lancer le 1er cours')).toHaveAttribute('href', '/eleves/7/matieres');
  expect(screen.getByText(/30 min offertes, sans engagement, vous choisirez une formule seulement si vous continuez\./)).toBeInTheDocument();
  expect(screen.getByText(/Lancer le 1er cours/, { selector: 'a.quota-essai__lien' })).toHaveAttribute('href', '/eleves/7/matieres');

  fireEvent.click(screen.getByText('Essai'));
  expect(mockNavigate).toHaveBeenCalledWith('/eleves/7/matieres');
});

test('essai en cours, 2 enfants : vers « Mes enfants »', async () => {
  await ouvrir({ estEssai: true, minutesRestantes: 12, enfants: 2 });
  expect(screen.getByLabelText('Lancer le 1er cours')).toHaveAttribute('href', '/eleves');
  fireEvent.click(screen.getByText('Essai'));
  expect(mockNavigate).toHaveBeenCalledWith('/eleves');
});

test('« Changer de formule » garde /tarifs et ne déclenche pas le clic de la carte', async () => {
  await ouvrir({ estEssai: true, minutesRestantes: 30, enfants: 1 });
  const lien = screen.getByText('Changer de formule');
  expect(lien).toHaveAttribute('href', '/tarifs');
  fireEvent.click(lien);
  expect(mockNavigate).not.toHaveBeenCalled();
});

test.each([
  ['essai épuisé', { estEssai: true, minutesRestantes: 0, enfants: 1 }],
  ['formule payante', { estEssai: false, minutesRestantes: 300, enfants: 1 }],
])('%s : rien ne change', async (_, cas) => {
  const carte = await ouvrir(cas);
  expect(carte).not.toHaveClass('quota--essai-cliquable');
  expect(screen.queryByLabelText('Lancer le 1er cours')).toBeNull();
  expect(screen.queryByText(/Essai en cours/)).toBeNull();
  fireEvent.click(carte);
  expect(mockNavigate).not.toHaveBeenCalled();
});
