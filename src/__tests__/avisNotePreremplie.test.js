/**
 * LA NOTE DU COURRIEL D'AVIS (modèle 19) — Min's, le 12/12/2026 (Telegram 7004) : les 5 étoiles du mail pointent vers
 * `/donner-mon-avis?note=N` ; la note doit survivre à la connexion et arriver préremplie dans le formulaire.
 */
import { act, render, screen } from '@testing-library/react';
import DonnerAvis, { adresseFormulaireAvis, lireNoteAvis, CLE_RETOUR_APRES_CONNEXION } from '../components/DonnerAvis';
import MonAvis from '../components/MonAvis';
import * as avisApi from '../lib/api/avisApi';

let mockEtatAuth = { authentifie: false, loading: false };
let mockRecherche = '';
const mockNaviguer = jest.fn();

jest.mock('react-router-dom', () => ({
  Navigate: ({ to }) => { mockNaviguer(to); return null; },
  useLocation: () => ({ search: mockRecherche }),
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir({ auth: mockEtatAuth }),
}));
jest.mock('../lib/actions/authActions', () => ({ login: () => ({ type: 'LOGIN' }) }));
jest.mock('../lib/api/avisApi', () => ({
  getMonAvis: jest.fn(),
  deposerAvis: jest.fn(),
  retirerMonAvis: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockEtatAuth = { authentifie: false, loading: false };
  mockRecherche = '';
  avisApi.getMonAvis.mockResolvedValue({ status: 204, data: '' });
});

const cochees = () => screen.getAllByRole('radio').filter((r) => r.checked).length;

test('lireNoteAvis : 1 à 5 seulement', () => {
  expect(lireNoteAvis('2')).toBe(2);
  expect(lireNoteAvis('5')).toBe(5);
  ['9', '0', 'abc', '', null, undefined, '2.5', '-1', '22'].forEach((v) => expect(lireNoteAvis(v)).toBeNull());
});

test('adresse : note et UTM gardés, note invalide ou absente = adresse actuelle', () => {
  expect(adresseFormulaireAvis('?note=2&utm_source=mail&utm_campaign=avis'))
    .toBe('/profil?onglet=avis&note=2&utm_source=mail&utm_campaign=avis');
  expect(adresseFormulaireAvis('?note=9')).toBe('/profil?onglet=avis');
  expect(adresseFormulaireAvis('?note=abc')).toBe('/profil?onglet=avis');
  expect(adresseFormulaireAvis('')).toBe('/profil?onglet=avis');
});

test('déconnecté, ?note=2 : la destination après connexion garde la note', () => {
  mockRecherche = '?note=2&utm_source=mail';
  render(<DonnerAvis />);
  act(() => { screen.getByRole('button', { name: /Me connecter/ }).click(); });
  expect(sessionStorage.getItem(CLE_RETOUR_APRES_CONNEXION)).toBe('/profil?onglet=avis&note=2&utm_source=mail');
});

test('connecté, ?note=4 : redirection vers le profil avec la note', () => {
  mockEtatAuth = { authentifie: true, loading: false };
  mockRecherche = '?note=4';
  render(<DonnerAvis />);
  expect(mockNaviguer).toHaveBeenCalledWith('/profil?onglet=avis&note=4');
});

test('formulaire ouvert directement avec N étoiles, modifiable', async () => {
  mockEtatAuth = { authentifie: true, loading: false };
  render(<MonAvis noteInitiale={2} />);
  expect(await screen.findByRole('button', { name: /Envoyer mon avis/ })).not.toBeDisabled();
  expect(cochees()).toBe(1);
  expect(screen.getAllByRole('radio')[1]).toBeChecked();
  act(() => { screen.getAllByRole('radio')[3].click(); });
  expect(screen.getAllByRole('radio')[3]).toBeChecked();
});

test('sans note : comportement actuel (bouton « Donner mon avis », aucune étoile)', async () => {
  mockEtatAuth = { authentifie: true, loading: false };
  render(<MonAvis noteInitiale={null} />);
  expect(await screen.findByRole('button', { name: 'Donner mon avis' })).toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
});

test('avis déjà déposé : rien ne change (pas de formulaire neuf, note du parent gardée)', async () => {
  mockEtatAuth = { authentifie: true, loading: false };
  avisApi.getMonAvis.mockResolvedValue({ status: 200, data: { note: 5, titre: 'Top', commentaire: '', publie: true } });
  render(<MonAvis noteInitiale={1} />);
  expect(await screen.findByRole('button', { name: 'Modifier' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Envoyer mon avis/ })).not.toBeInTheDocument();
});
