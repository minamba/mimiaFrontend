/**
 * L'AVIS D'UN PARENT — Camara, le 06/12/2026 : des émoticônes, et la mise en forme gardée.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import MonAvis from '../components/MonAvis';
import CarteAvis from '../components/CarteAvis';
import * as avisApi from '../lib/api/avisApi';

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir({ auth: { authentifie: true } }),
}));
jest.mock('../lib/api/avisApi', () => ({
  getMonAvis: jest.fn(),
  deposerAvis: jest.fn(),
  retirerMonAvis: jest.fn(),
}));

beforeEach(() => {
  avisApi.getMonAvis.mockResolvedValue({ status: 204, data: '' });
  avisApi.deposerAvis.mockResolvedValue({ data: { note: 5, publie: false } });
});

test('le bouton des émoticônes insère au curseur, sans bouton « G »', async () => {
  render(<MonAvis />);
  fireEvent.click(await screen.findByRole('button', { name: 'Donner mon avis' }));

  expect(screen.queryByTitle('Mettre en gras')).not.toBeInTheDocument();
  const zone = screen.getByPlaceholderText(/Ce qui a changé/);
  fireEvent.change(zone, { target: { value: 'Super' } });

  fireEvent.click(screen.getByTitle('Insérer une émoticône'));
  fireEvent.click(screen.getAllByRole('button', { name: '😍' })[0]);

  expect(zone.value).toBe('Super😍');

  // Aucune note préremplie depuis le 07/12/2026 : le parent la choisit.
  fireEvent.click(screen.getByRole('radio', { name: '5 étoiles' }));
  fireEvent.click(screen.getByRole('button', { name: /Envoyer mon avis/ }));
  expect(avisApi.deposerAvis).toHaveBeenCalledWith(5, '', 'Super😍');
});

test('l’avis publié garde ses retours à la ligne', () => {
  render(<CarteAvis avis={{ note: 5, commentaire: 'Ligne 1\nLigne 2', auteur: 'Camille', date: '2026-12-06' }} />);
  const texte = screen.getByText(/Ligne 1/);
  expect(texte.textContent).toBe('Ligne 1\nLigne 2');
  expect(texte).toHaveClass('avis__texte');
});
