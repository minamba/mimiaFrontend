/**
 * /tarifs ET LE LIEN DE PARRAINAGE (11/12/2026) : le code retenu d’un lien ?parrain= remplit la case ; parent connecté →
 * vérifié une fois tout seul ; refusé → oublié sans message ; ?code= du mail prioritaire.
 */
import { render, screen, waitFor } from '@testing-library/react';
import Tarifs from '../components/Tarifs';
import { memoriserParrain, parrainMemorise } from '../lib/storage/parrainLien';

const mockEtat = { auth: { authentifie: false } };

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  // eslint-disable-next-line jsx-a11y/anchor-has-content
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}), { virtual: true });
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (f) => f(mockEtat),
}));
jest.mock('../lib/actions/authActions', () => ({ login: () => ({ type: 'LOGIN' }) }));
jest.mock('../lib/storage/modeTest', () => ({
  useConseillereOrientation: () => false,
  useDesJeuxOuverts: () => false,
  useEssaisOuverts: () => true,
  useFichesRevision: () => false,
  useOffreLancement: () => ({ active: false }),
  usePodcasts: () => false,
}));
jest.mock('../lib/api/abonnementApi', () => ({
  getOffres: jest.fn(),
  getMonQuota: jest.fn(),
  souscrire: jest.fn(),
  verifierCode: jest.fn(),
}));


const api = require('../lib/api/abonnementApi');

const ESSAI = { code: 'ESSAI', libelle: 'Essai', estEssai: true, heuresPot: 0.5, joursValidite: 0 };
const SOLO = { code: 'SOLO', libelle: 'Solo', prixMensuelCentimes: 3990, prixAnnuelCentimes: 43890, heuresPot: 10 };

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/tarifs');
  mockEtat.auth.authentifie = true;
  window.scrollTo = jest.fn();
  api.getOffres.mockResolvedValue({ data: { formules: [ESSAI, SOLO], recharges: [] } });
  api.getMonQuota.mockResolvedValue({ data: '' });
});

const afficher = async () => {
  render(<Tarifs />);
  await screen.findByText(/Une équipe pédagogique pour/);
  await waitFor(() => expect(api.getMonQuota).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 0));
};

test('code du lien de parrainage retenu → vérifié tout seul, accepté', async () => {
  memoriserParrain('ELODIE-7KQ2');
  api.verifierCode.mockResolvedValue({ data: { code: 'ELODIE-7KQ2', type: 'parrainage', pourcentage: 10, libelle: '-10 % le 1er mois', duree: 'once', formules: [] } });
  await afficher();
  await waitFor(() => expect(document.querySelector('.tarifs-code__accepte')).not.toBeNull());
  expect(api.verifierCode).toHaveBeenCalledWith('ELODIE-7KQ2');
  expect(document.querySelector('.tarifs-code__accepte').textContent).toMatch(/ELODIE-7KQ2/);
});

test('code inconnu (400) → oublié sans message, case vide', async () => {
  memoriserParrain('ELODIE-ZZZZ');
  api.verifierCode.mockRejectedValue({ response: { status: 400, data: { message: 'Code inconnu.' } } });
  await afficher();
  await waitFor(() => expect(api.verifierCode).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByLabelText(/code promo ou de parrainage/).value).toBe(''));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(parrainMemorise()).toBe('');
});

test('panne réseau → code laissé dans la case, sans message', async () => {
  memoriserParrain('ELODIE-7KQ2');
  api.verifierCode.mockRejectedValue(new Error('réseau'));
  await afficher();
  await waitFor(() => expect(api.verifierCode).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText(/code promo ou de parrainage/).value).toBe('ELODIE-7KQ2');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('un ?code= du mail passe avant le parrain, et rien n’est vérifié tout seul', async () => {
  memoriserParrain('ELODIE-7KQ2');
  window.history.replaceState(null, '', '/tarifs?code=NOEL20');
  await afficher();
  expect(screen.getByLabelText(/code promo ou de parrainage/).value).toBe('NOEL20');
  expect(api.verifierCode).not.toHaveBeenCalled();
});

test('visiteur non connecté : code retenu, aucune vérification', async () => {
  mockEtat.auth.authentifie = false;
  memoriserParrain('ELODIE-7KQ2');
  render(<Tarifs />);
  await screen.findByText(/Une équipe pédagogique pour/);
  await new Promise((r) => setTimeout(r, 0));
  expect(api.verifierCode).not.toHaveBeenCalled();
  expect(parrainMemorise()).toBe('ELODIE-7KQ2');
});
