/**
 * LA PILULE « ESSAI GRATUIT » DE L'EN-TÊTE MOBILE — Min's, 05/12/2026 (bilan Clarity).
 *
 * Même geste que « Commencer gratuitement » du héros (`useCommencerEssai`) ; « Connexion » garde son nom accessible
 * quand il n'est plus qu'une icône ; masquée pour un parent en essai ou abonné, et pour un enfant. Le « mobile
 * seulement » est du CSS (App.css, ≤ 768 px), vérifié par les captures.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Navbar from '../components/Navbar';
import Accueil from '../components/Accueil';
import { getMonQuota } from '../lib/api/abonnementApi';
import { login } from '../lib/actions/authActions';

const mockDispatch = jest.fn();
let mockAuth = { authentifie: false, estAdmin: false, utilisateur: null, error: null };
let mockEleve = null;
let mockEssaisOuverts = true;

jest.mock('react-redux', () => ({
  useSelector: (selecteur) => selecteur({ auth: mockAuth, eleves: { liste: [] } }),
  useDispatch: () => mockDispatch,
}));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
}));
jest.mock('../lib/storage/modeTest', () => ({
  ...jest.requireActual('../lib/storage/modeTest'),
  useModeTest: () => false,
  useBesoinsParticuliers: () => false,
  useEssaisOuverts: () => mockEssaisOuverts,
}));
jest.mock('../lib/storage/sessionEleve', () => ({
  sessionEleve: () => mockEleve,
  fermerSessionEleve: jest.fn(),
  rangerPortraitSession: jest.fn(),
}));
jest.mock('../lib/api/abonnementApi', () => ({ getMonQuota: jest.fn() }));
jest.mock('../lib/api/sessionEleveApi', () => ({ fermerSession: jest.fn() }));
jest.mock('../lib/api/referentielApi', () => ({
  // Fonctions simples, pas jest.fn : la config CRA remet les implémentations des mocks à zéro avant chaque test.
  getEquipe: () => new Promise(() => {}),
  getAnneeScolaire: () => new Promise(() => {}),
}));
jest.mock('../lib/storage/visite', () => ({ signalerVisite: jest.fn() }));
jest.mock('../lib/api/elevesApi', () => ({ getPortraitEleve: () => Promise.resolve({ data: {} }) }));
jest.mock('../lib/hooks/useEspaceParent', () => () => null);
jest.mock('../components/BoutonTheme', () => () => null);

beforeEach(() => {
  mockDispatch.mockClear();
  getMonQuota.mockReset();
  sessionStorage.clear();
  mockAuth = { authentifie: false, estAdmin: false, utilisateur: null, error: null };
  mockEleve = null;
  mockEssaisOuverts = true;
});

const pilule = () => screen.queryByRole('button', { name: 'Essai gratuit' });

describe('visiteur non connecté', () => {
  it('la pilule est là, et la barre porte la classe de resserrement', () => {
    const { container } = render(<Navbar />);
    expect(pilule()).toBeInTheDocument();
    expect(pilule()).toHaveClass('btn', 'btn--principal', 'navbar__essai');
    expect(container.querySelector('header')).toHaveClass('navbar--essai');
  });

  it('« Connexion » garde son nom accessible (icône sur téléphone)', () => {
    render(<Navbar />);
    const connexion = screen.getByRole('button', { name: 'Connexion' });
    expect(connexion).toHaveAttribute('aria-label', 'Connexion');
  });

  it('les 3 icônes de la barre (Tarifs, J’ai un code, Connexion) gardent leur nom accessible', () => {
    render(<Navbar />);
    expect(screen.getByRole('link', { name: 'Tarifs' })).toHaveAttribute('href', '/tarifs');
    expect(screen.getByRole('link', { name: 'J’ai un code' })).toHaveAttribute('href', '/code');
    expect(screen.getByRole('button', { name: 'Connexion' })).toBeInTheDocument();
    // Le texte reste dans un span que le CSS masque : les icônes sont du trait décoratif (aria-hidden).
    expect(document.querySelectorAll('.navbar__right a svg[aria-hidden="true"]')).toHaveLength(2);
  });

  it('clic sur l’icône Connexion = la connexion d’avant (login simple, sans inscription ni intention d’essai)', () => {
    render(<Navbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Connexion' }));
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(mockDispatch.mock.calls[0][0]).toEqual(login());
    expect(sessionStorage.length).toBe(0);
  });

  it('le clic fait EXACTEMENT le geste du bouton du héros', () => {
    render(<Navbar />);
    fireEvent.click(pilule());
    const actionPilule = mockDispatch.mock.calls[0][0];
    const sessionPilule = { ...sessionStorage };

    mockDispatch.mockClear();
    sessionStorage.clear();
    render(<Accueil />);
    fireEvent.click(screen.getByRole('button', { name: /Commencer gratuitement/ }));
    const actionHeros = mockDispatch.mock.calls[0][0];

    expect(actionPilule).toEqual(actionHeros);
    expect(actionPilule.payload ?? actionPilule).toMatchObject({ inscription: true });
    expect({ ...sessionStorage }).toEqual(sessionPilule);
    expect(Object.keys(sessionPilule)).toHaveLength(1); // l'intention « viser l'essai »
  });

  it('essais fermés : pas de pilule (elle promet du gratuit)', () => {
    mockEssaisOuverts = false;
    const { container } = render(<Navbar />);
    expect(pilule()).not.toBeInTheDocument();
    expect(container.querySelector('header')).not.toHaveClass('navbar--essai');
  });
});

describe('parent connecté', () => {
  beforeEach(() => {
    mockAuth = { authentifie: true, estAdmin: false, utilisateur: { given_name: 'P' }, error: null };
  });

  it('sans aucun forfait (204) : la pilule apparaît', async () => {
    getMonQuota.mockResolvedValue({ status: 204, data: '' });
    render(<Navbar />);
    expect(await screen.findByRole('button', { name: 'Essai gratuit' })).toBeInTheDocument();
  });

  it('essai en cours : masquée', async () => {
    getMonQuota.mockResolvedValue({ data: { offreCode: 'essai', estEssai: true } });
    render(<Navbar />);
    await waitFor(() => expect(getMonQuota).toHaveBeenCalled());
    await Promise.resolve();
    expect(pilule()).not.toBeInTheDocument();
  });

  it('abonné : masquée', async () => {
    getMonQuota.mockResolvedValue({ data: { offreCode: 'famille', estEssai: false } });
    render(<Navbar />);
    await waitFor(() => expect(getMonQuota).toHaveBeenCalled());
    await Promise.resolve();
    expect(pilule()).not.toBeInTheDocument();
  });

  it('lecture en échec : masquée (on ne propose pas un essai à un abonné par erreur)', async () => {
    getMonQuota.mockRejectedValue(new Error('réseau'));
    render(<Navbar />);
    await waitFor(() => expect(getMonQuota).toHaveBeenCalled());
    await Promise.resolve();
    expect(pilule()).not.toBeInTheDocument();
  });
});

it('enfant en session : jamais de pilule', () => {
  mockEleve = { eleveId: 1, prenom: 'E' };
  render(<Navbar />);
  expect(pilule()).not.toBeInTheDocument();
});
