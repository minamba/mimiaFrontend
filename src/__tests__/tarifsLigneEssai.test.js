/**
 * L'ESSAI RAPPELÉ SOUS L'ACCROCHE DE /tarifs — Min's, 05/12/2026 (bilan Clarity du 04/12).
 * La pilule « Pas encore sûr ? 30 minutes de cours offertes · Commencer l'essai → » fait EXACTEMENT ce que fait
 * le bouton d'essai du bas, et suit ses règles d'affichage.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Tarifs from '../components/Tarifs';

const mockDispatch = jest.fn();
const mockEtat = { auth: { authentifie: false } };
let mockEssaisOuverts = true;

jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (f) => f(mockEtat),
}));
jest.mock('../lib/actions/authActions', () => ({ login: () => ({ type: 'LOGIN' }) }));
jest.mock('../lib/storage/modeTest', () => ({
  useConseillereOrientation: () => false,
  useDesJeuxOuverts: () => false,
  useEssaisOuverts: () => mockEssaisOuverts,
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

const ligne = () => document.querySelector('.tarifs-essai-ligne');
const boutonDuBas = () => document.querySelector('.tarif-essai__bouton');

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockEtat.auth.authentifie = false;
  mockEssaisOuverts = true;
  window.scrollTo = jest.fn();
  api.getOffres.mockResolvedValue({ data: { formules: [ESSAI, SOLO], recharges: [] } });
  api.getMonQuota.mockResolvedValue({ data: '' });
  api.souscrire.mockResolvedValue({ data: {} });
});

const afficher = async () => {
  render(<Tarifs />);
  await screen.findByText(/Une équipe pédagogique pour/);
};

test('la pilule est sous l’accroche, au-dessus de « Au mois / À l’année »', async () => {
  await afficher();
  expect(ligne()).not.toBeNull();
  expect(ligne().textContent).toMatch(/Pas encore sûr \?\s*30 minutes de cours offertes\s*Commencer l'essai/);
  const rythme = document.querySelector('.rythme');
  const intro = document.querySelector('.page__intro');
  expect(intro.compareDocumentPosition(ligne()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(ligne().compareDocumentPosition(rythme) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // Le bloc du bas est toujours là, inchangé.
  expect(boutonDuBas()).not.toBeNull();
});

test('non connecté : même action que le bouton du bas (formule retenue + connexion)', async () => {
  await afficher();
  fireEvent.click(ligne().querySelector('button'));
  expect(mockDispatch).toHaveBeenCalledWith({ type: 'LOGIN' });
  expect(sessionStorage.getItem('mimia-formule-visee')).toBe('ESSAI');
  expect(api.souscrire).not.toHaveBeenCalled();

  // Le bouton du bas fait la même chose.
  mockDispatch.mockClear();
  sessionStorage.clear();
  fireEvent.click(boutonDuBas());
  expect(mockDispatch).toHaveBeenCalledWith({ type: 'LOGIN' });
  expect(sessionStorage.getItem('mimia-formule-visee')).toBe('ESSAI');
});

test('connecté sans abonnement : même souscription que le bouton du bas', async () => {
  mockEtat.auth.authentifie = true;
  await afficher();
  await waitFor(() => expect(api.getMonQuota).toHaveBeenCalled());
  fireEvent.click(ligne().querySelector('button'));
  await waitFor(() => expect(api.souscrire).toHaveBeenCalledTimes(1));
  expect(api.souscrire).toHaveBeenLastCalledWith('ESSAI', 'Mensuel');

  // Pendant l'appel, le bouton du bas dit « Un instant… » (éteint) : attendre qu'il revienne.
  await waitFor(() => expect(boutonDuBas()).not.toBeDisabled());
  fireEvent.click(boutonDuBas());
  await waitFor(() => expect(api.souscrire).toHaveBeenCalledTimes(2));
  expect(api.souscrire.mock.calls[1]).toEqual(api.souscrire.mock.calls[0]);
});

test('déjà abonné : pas de pilule (le bouton du bas est éteint pour lui)', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: { offreCode: 'SOLO', estEssai: false } });
  await afficher();
  await waitFor(() => expect(boutonDuBas()).toBeDisabled());
  expect(ligne()).toBeNull();
});

test('essai en cours : pas de pilule', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: { offreCode: 'ESSAI', estEssai: true } });
  await afficher();
  await waitFor(() => expect(boutonDuBas()).toBeDisabled());
  expect(ligne()).toBeNull();
});

test('essais fermés par l’admin : ni bloc du bas, ni pilule', async () => {
  mockEssaisOuverts = false;
  await afficher();
  expect(boutonDuBas()).toBeNull();
  expect(ligne()).toBeNull();
});

test('aucune formule d’essai dans le catalogue : pas de pilule', async () => {
  api.getOffres.mockResolvedValue({ data: { formules: [SOLO], recharges: [] } });
  await afficher();
  expect(ligne()).toBeNull();
});
