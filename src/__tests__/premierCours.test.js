/**
 * RECO 2 — « TON PREMIER COURS T'ATTEND » (oui de Min's, Telegram 5168, 07/12/2026).
 *
 * La vraie grille, montée dans une session enfant : le bloc et son bouton n'existent que si le serveur dit
 * `premierCours: true` (essai avec des minutes, aucun cours fait). Le clic ouvre la même fenêtre de durée que
 * « Commencer » du professeur de maths.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GrilleMatieres from '../components/GrilleMatieres';

const ETAT = {
  referentiel: { matieres: [] },
  eleves: { liste: [] },
  auth: { estAdmin: false },
};

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir(ETAT),
}));

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useParams: () => ({ eleveId: '24' }),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ hash: '' }),
}));

jest.mock('../lib/storage/sessionEleve', () => ({
  sessionEleve: () => ({ jeton: 'x', eleveId: 24, prenom: 'Léa', niveau: '6e' }),
  accueilEleve: (id) => `/eleves/${id}/matieres`,
}));

const mockMatieres = [
  { id: 3, code: 'FRANCAIS', libelle: 'Français', profPrenom: 'Paul', active: true },
  { id: 1, code: 'MATHS', libelle: 'Mathématiques', profPrenom: 'Nora', active: true },
];

let mockAcces = {};
jest.mock('../lib/api/elevesApi', () => new Proxy({}, {
  get: (_, nom) => {
    if (nom === '__esModule') return false;
    if (nom === 'getAccesForfait') return () => Promise.resolve({ data: mockAcces });
    if (nom === 'getMatieresEleve') return () => Promise.resolve({ data: mockMatieres });
    return jest.fn().mockResolvedValue({ data: [] });
  },
}));

jest.mock('../lib/actions/referentielActions', () => ({ chargerReferentiel: () => ({ type: 'x' }) }));
jest.mock('../lib/actions/elevesActions', () => ({ chargerEleves: () => ({ type: 'x' }) }));
jest.mock('../lib/api/reglagesApi', () => ({ getReglagesPublics: jest.fn() }));
jest.mock('../lib/storage/fluxReglages', () => ({ demarrerFluxReglages: () => () => {} }));
jest.mock('../lib/storage/styleSite', () => ({
  appliquerBlueSky: () => {},
  blueSkyEnregistre: () => false,
  saisonEnregistree: () => null,
  saisonValide: () => null,
}));

// CRA remet les mocks à zéro avant chaque test : la réponse des réglages se repose ici.
beforeEach(() => {
  require('../lib/api/reglagesApi').getReglagesPublics.mockResolvedValue({ data: {} });
  require('../lib/storage/modeTest').oublierReglages();
});

test('en essai, sans cours fait : le bloc, le bouton et la ligne du professeur de maths', async () => {
  mockAcces = { ouvert: false, motif: 'essai', premierCours: true };
  render(<GrilleMatieres />);

  const bouton = await screen.findByRole('button', { name: /Lancer mon 1er cours/ });
  expect(bouton).toHaveTextContent('(30 min offertes)');
  expect(screen.getByText(/Ton premier cours t’attend/)).toBeInTheDocument();
  expect(screen.getByText('Avec Nora, en mathématiques')).toBeInTheDocument();
  expect(screen.getByText(/ou choisis une autre matière plus bas/)).toBeInTheDocument();

  // Même action que « Commencer » : la fenêtre de durée de la matière s'ouvre.
  fireEvent.click(bouton);
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});

test.each([
  ['un cours déjà fait (ou essai épuisé)', { ouvert: false, motif: 'essai', premierCours: false }],
  ['abonné payant', { ouvert: true, motif: null, premierCours: false }],
  ['ancien serveur sans le champ', { ouvert: false, motif: 'essai' }],
])('%s : pas de bloc', async (_, donnees) => {
  mockAcces = donnees;
  render(<GrilleMatieres />);

  await screen.findAllByText(/Nora/);
  await waitFor(() => expect(screen.queryByRole('button', { name: /Lancer mon 1er cours/ })).not.toBeInTheDocument());
});
