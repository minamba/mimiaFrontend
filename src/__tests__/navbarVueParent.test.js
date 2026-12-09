/**
 * #138 — « VOIR COMME LE PARENT » : la pastille et le menu du compte montrent le PARENT consulté (initiale, prénom nom,
 * e-mail masqué comme dans le bandeau), pas l'admin connecté. Hors du mode : l'admin / le parent connecté, inchangé.
 * Données lues dans le sessionStorage du mode (aucun appel réseau).
 */
import { render, screen, fireEvent } from '@testing-library/react';
import Navbar from '../components/Navbar';
import { CLE_VUE_PARENT } from '../lib/storage/vueParent';

const ADMIN = { given_name: 'Équipe Mimia', email: 'admin@exemple.test' };
let mockAuth = { authentifie: true, estAdmin: false, utilisateur: ADMIN, error: null };

jest.mock('react-redux', () => ({
  useSelector: (selecteur) => selecteur({ auth: mockAuth, eleves: { liste: [] } }),
  useDispatch: () => jest.fn(),
}));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/eleves' }),
}));
jest.mock('../lib/storage/modeTest', () => ({
  ...jest.requireActual('../lib/storage/modeTest'),
  useModeTest: () => false,
  useBesoinsParticuliers: () => false,
  useEssaisOuverts: () => false,
}));
jest.mock('../lib/storage/sessionEleve', () => ({
  sessionEleve: () => null,
  fermerSessionEleve: jest.fn(),
  rangerPortraitSession: jest.fn(),
}));
jest.mock('../lib/api/abonnementApi', () => ({ getMonQuota: () => new Promise(() => {}) }));
jest.mock('../lib/api/sessionEleveApi', () => ({ fermerSession: jest.fn() }));
jest.mock('../lib/api/elevesApi', () => ({ getPortraitEleve: () => Promise.resolve({ data: {} }) }));
jest.mock('../lib/hooks/useEspaceParent', () => () => null);
jest.mock('../components/BoutonTheme', () => () => null);
const mockQuitter = jest.fn();
jest.mock('../lib/api/vueParentApi', () => ({ quitterVueParent: (...a) => mockQuitter(...a) }));
const mockLogout = jest.fn(() => ({ type: 'logout-test' }));
jest.mock('../lib/actions/authActions', () => ({
  ...jest.requireActual('../lib/actions/authActions'),
  logout: (...a) => mockLogout(...a),
}));

const enMode = (visite) => sessionStorage.setItem(CLE_VUE_PARENT, JSON.stringify({
  billet: 'b', parentId: 31, expire: new Date(Date.now() + 3600e3).toISOString(), ...visite,
}));

const ouvrirMenu = (container) => {
  fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
  return {
    pastille: container.querySelector('.menu-compte__pastille').textContent,
    entete: container.querySelector('.menu-compte__entete').textContent,
  };
};

beforeEach(() => {
  sessionStorage.clear();
  mockQuitter.mockClear();
  mockLogout.mockClear();
  mockAuth = { authentifie: true, estAdmin: false, utilisateur: ADMIN, error: null };
});

it('en vue parent : initiale, nom et e-mail masqué du parent, rien de l\'admin', () => {
  enMode({ prenom: 'Test', nom: 'Trente-et-un', mailMasque: 't***@exemple.test' });
  const { container } = render(<Navbar />);
  const { pastille, entete } = ouvrirMenu(container);
  expect(pastille).toBe('T');
  expect(entete).toContain('Test Trente-et-un');
  expect(entete).toContain('t***@exemple.test');
  expect(entete).not.toContain('Équipe Mimia');
  expect(entete).not.toContain('admin@exemple.test');
});

it('en vue parent sans prénom/nom ni e-mail : « Parent n° 31 », jamais l\'e-mail de l\'admin', () => {
  enMode({});
  const { container } = render(<Navbar />);
  const { pastille, entete } = ouvrirMenu(container);
  expect(pastille).toBe('P');
  expect(entete).toBe('Parent n° 31');
});

it('billet périmé : retour au compte connecté (admin)', () => {
  enMode({ prenom: 'Test', expire: new Date(Date.now() - 1000).toISOString() });
  const { container } = render(<Navbar />);
  const { pastille, entete } = ouvrirMenu(container);
  expect(pastille).toBe('É');
  expect(entete).toContain('admin@exemple.test');
});

it('hors du mode : inchangé (nom et e-mail du compte connecté)', () => {
  mockAuth = { ...mockAuth, utilisateur: { given_name: 'Sophie', email: 'sophie@exemple.test' } };
  const { container } = render(<Navbar />);
  const { pastille, entete } = ouvrirMenu(container);
  expect(pastille).toBe('S');
  expect(entete).toBe('Sophiesophie@exemple.test');
});

// Suite de #138 (décision du coordinateur) : en mode, « Déconnexion » déconnecterait l'ADMIN → remplacé par la sortie du mode.
it('en vue parent : pas de « Déconnexion », « Quitter la vue parent » appelle la sortie du mode (pas de logout)', () => {
  enMode({ prenom: 'Test', nom: 'Trente-et-un', mailMasque: 't***@exemple.test' });
  const { container } = render(<Navbar />);
  ouvrirMenu(container);
  expect(screen.queryByRole('menuitem', { name: 'Déconnexion' })).toBeNull();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Quitter la vue parent' }));
  expect(mockQuitter).toHaveBeenCalledTimes(1);
  expect(mockLogout).not.toHaveBeenCalled();
});

it('hors du mode : « Déconnexion » présente et déconnecte, pas de « Quitter la vue parent »', () => {
  const { container } = render(<Navbar />);
  ouvrirMenu(container);
  expect(screen.queryByRole('menuitem', { name: 'Quitter la vue parent' })).toBeNull();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Déconnexion' }));
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockQuitter).not.toHaveBeenCalled();
});
