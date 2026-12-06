/**
 * LA FENÊTRE D'AVIS D'ELLE-MÊME — Camara, le 06/12/2026 : sans récompense, au bon moment, 3 fois au plus.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import DemandeAvis, { CLE_VISITE, DELAI_DEMANDE } from '../components/DemandeAvis';
import * as avisApi from '../lib/api/avisApi';

jest.mock('../lib/api/avisApi', () => ({
  getDemandeAvis: jest.fn(),
  noterDemandeAvis: jest.fn(() => Promise.resolve()),
  arreterDemandeAvis: jest.fn(() => Promise.resolve()),
}));
jest.mock('../components/MonAvis', () => () => <div>formulaire d’avis</div>);
let mockEnfant = null;
jest.mock('../lib/storage/sessionEleve', () => ({ sessionEleve: () => mockEnfant }));

const attendre = async () => {
  await act(async () => { jest.advanceTimersByTime(DELAI_DEMANDE); });
  await act(async () => {});
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  avisApi.noterDemandeAvis.mockResolvedValue({});
  avisApi.arreterDemandeAvis.mockResolvedValue({});
  sessionStorage.clear();
  mockEnfant = null;
});
afterEach(() => jest.useRealTimers());

test('le serveur dit oui : la fenêtre s’ouvre après quelques secondes, et la demande est comptée', async () => {
  avisApi.getDemandeAvis.mockResolvedValue({ data: { afficher: true, seances: 5 } });
  render(<DemandeAvis />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await attendre();

  expect(screen.getByRole('dialog', { name: 'Votre avis sur Mimia' })).toBeInTheDocument();
  expect(screen.getByText(/déjà fait plusieurs séances/)).toBeInTheDocument();
  await act(async () => {});
  expect(avisApi.noterDemandeAvis).toHaveBeenCalledTimes(1);
  expect(sessionStorage.getItem(CLE_VISITE)).toBe('1');
});

test('le serveur dit non : rien ne s’ouvre, rien n’est compté', async () => {
  avisApi.getDemandeAvis.mockResolvedValue({ data: { afficher: false, seances: 0 } });
  render(<DemandeAvis />);
  await attendre();

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(avisApi.noterDemandeAvis).not.toHaveBeenCalled();
});

test('« Ne plus me demander » ferme et prévient le serveur ; « Plus tard » ferme seulement', async () => {
  avisApi.getDemandeAvis.mockResolvedValue({ data: { afficher: true, seances: 3 } });
  const { unmount } = render(<DemandeAvis />);
  await attendre();
  fireEvent.click(screen.getByRole('button', { name: 'Ne plus me demander' }));
  await act(async () => {});
  expect(avisApi.arreterDemandeAvis).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  unmount();

  sessionStorage.clear();
  render(<DemandeAvis />);
  await attendre();
  fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(avisApi.arreterDemandeAvis).toHaveBeenCalledTimes(1);
});

test('une fois par visite, et jamais pour un enfant connecté', async () => {
  sessionStorage.setItem(CLE_VISITE, '1');
  render(<DemandeAvis />);
  await attendre();
  expect(avisApi.getDemandeAvis).not.toHaveBeenCalled();

  sessionStorage.clear();
  mockEnfant = { eleveId: 4 };
  render(<DemandeAvis />);
  await attendre();
  expect(avisApi.getDemandeAvis).not.toHaveBeenCalled();
});
