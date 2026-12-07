/**
 * BOUTON « LANCER MON 1ER COURS » SUR TÉLÉPHONE (diagnostic Minsu, 07/12/2026, bilan Clarity de 22h30, action 1).
 *
 * Constat : 17h44, Chrome Android, clic sur le bouton orange → la page « Mes matières » semble se recharger avec
 * l'astuce « Sur ton téléphone », aucun cours créé.
 *
 * Cause : sur téléphone, l'astuce (AvisMobile, z-index 80) est armée dès l'arrivée mais MASQUÉE tant que le tuto est
 * ouvert. Le bouton orange est la DERNIÈRE étape du tuto : son clic ferme le tuto… ce qui démasque l'astuce, posée
 * PAR-DESSUS la fenêtre de durée (z-index 50). Le parent voit l'astuce au lieu du choix de durée et croit que la
 * page s'est rechargée.
 *
 * Attendu : après le clic, la fenêtre de durée est la seule fenêtre ; l'astuce ne passe jamais devant une séance
 * qu'on est en train d'ouvrir.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import GrilleMatieres from '../components/GrilleMatieres';

const ETAT = {
  referentiel: { matieres: [] },
  eleves: { liste: [{ id: 54, prenom: 'Léo', niveauLibelle: '6e' }] },
  auth: { estAdmin: false },
};

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir(ETAT),
}));

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useParams: () => ({ eleveId: '54' }),
  useNavigate: () => mockNavigate,
  useLocation: () => ({ hash: '' }),
}));

// LE PARENT, pas l'enfant : le tuto ne s'ouvre que pour un compte parent.
jest.mock('../lib/storage/sessionEleve', () => ({
  sessionEleve: () => null,
  accueilEleve: (id) => `/eleves/${id}/matieres`,
}));

const mockMatieres = [
  { id: 3, code: 'FRANCAIS', libelle: 'Français', profPrenom: 'Paul', active: true },
  { id: 1, code: 'MATHS', libelle: 'Mathématiques', profPrenom: 'Nora', active: true },
];

jest.mock('../lib/api/elevesApi', () => new Proxy({}, {
  get: (_, nom) => {
    if (nom === '__esModule') return false;
    if (nom === 'getAccesForfait') return () => Promise.resolve({ data: { ouvert: false, motif: 'essai', premierCours: true } });
    if (nom === 'getMatieresEleve') return () => Promise.resolve({ data: mockMatieres });
    return jest.fn().mockResolvedValue({ data: [] });
  },
}));

// 1re visite du parent sur la page : le tuto s'ouvre tout seul.
jest.mock('../lib/api/profilApi', () => ({
  getProfil: () => Promise.resolve({ data: { tutorielVu: false } }),
  marquerTutorielVu: () => Promise.resolve({}),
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

const UA_ORIGINE = window.navigator.userAgent;

beforeEach(() => {
  require('../lib/api/reglagesApi').getReglagesPublics.mockResolvedValue({ data: {} });
  require('../lib/storage/modeTest').oublierReglages();
  // Chrome Android, comme la session Clarity 3660822788.
  Object.defineProperty(window.navigator, 'userAgent', {
    value: 'Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    configurable: true,
  });
  sessionStorage.clear();
  mockNavigate.mockReset();
});

afterEach(() => {
  Object.defineProperty(window.navigator, 'userAgent', { value: UA_ORIGINE, configurable: true });
});

const astuce = () => screen.queryByText(/Sur ton téléphone, ça marche aussi/);

test('téléphone, tuto ouvert : le clic sur « Lancer mon 1er cours » ouvre la durée, SANS l’astuce par-dessus', async () => {
  render(<GrilleMatieres />);

  const bouton = await screen.findByRole('button', { name: /Lancer mon 1er cours/ });
  // Le tuto est là (1re visite) : l'astuce téléphone attend derrière lui.
  await screen.findByRole('progressbar', { name: /Avancée du tutoriel/ });
  expect(astuce()).not.toBeInTheDocument();

  await act(async () => { fireEvent.click(bouton); });

  // Le tuto est fermé, la fenêtre de durée est ouverte…
  expect(screen.queryByRole('progressbar', { name: /Avancée du tutoriel/ })).not.toBeInTheDocument();
  expect(screen.getByText(/Combien de temps aujourd'hui/)).toBeInTheDocument();
  // … et c'est la SEULE fenêtre : pas d'astuce posée devant elle (z-index 80 contre 50).
  expect(astuce()).not.toBeInTheDocument();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);

  // Le parcours va au bout : durée, puis haut-parleur → la séance de maths.
  fireEvent.click(screen.getByRole('button', { name: /25\s*min/ }));
  fireEvent.click(screen.getByRole('button', { name: /Non, haut-parleur/ }));
  expect(mockNavigate).toHaveBeenCalledWith('/eleves/54/matieres/1/chat?duree=25&casque=0');
});

test('téléphone, tuto fermé par « Annuler » de la durée : l’astuce revient ensuite, comme à l’arrivée', async () => {
  render(<GrilleMatieres />);

  const bouton = await screen.findByRole('button', { name: /Lancer mon 1er cours/ });
  await screen.findByRole('progressbar', { name: /Avancée du tutoriel/ });
  await act(async () => { fireEvent.click(bouton); });
  expect(astuce()).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  await waitFor(() => expect(astuce()).toBeInTheDocument());
});
