import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import ReseauxSociauxAdmin from './ReseauxSociauxAdmin';
import { getPubsMeta } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({ getPubsMeta: jest.fn(), getInstagram: jest.fn() }));

// Demande de Min's 5193 : boutons « Aujourd'hui » et « 3 jours » des Pubs Meta.
const jourParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver || class { observe() {} disconnect() {} unobserve() {} };
});

test('ordre des 6 boutons, défaut 30 jours, Aujourd’hui et 3 jours rechargent la bonne période', async () => {
  getPubsMeta.mockResolvedValue({ data: { dernierReleve: new Date().toISOString(), essaisBase: 0, pubs: [] } });
  render(<ReseauxSociauxAdmin />);
  await screen.findByText('Aucune pub relevée pour l’instant.');

  const groupe = screen.getByRole('group', { name: 'Période' });
  const boutons = within(groupe).getAllByRole('button').map((b) => b.textContent);
  expect(boutons).toEqual(['Aujourd’hui', '3 jours', '7 jours', '30 jours', 'Depuis le lancement', 'Dates libres']);
  expect(within(groupe).getByText('30 jours').getAttribute('aria-pressed')).toBe('true'); // défaut inchangé
  expect(screen.queryByText(/^Données du relevé/)).toBeNull(); // mention seulement sur « Aujourd'hui »

  const auj = jourParis(new Date());
  fireEvent.click(within(groupe).getByText('Aujourd’hui'));
  await waitFor(() => expect(getPubsMeta).toHaveBeenLastCalledWith(auj, auj));
  expect(await screen.findByText(/^Données du relevé (de \d\dh\d\d\.|du )/)).toBeInTheDocument();

  const d = new Date(`${auj}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 2);
  fireEvent.click(within(groupe).getByText('3 jours'));
  await waitFor(() => expect(getPubsMeta).toHaveBeenLastCalledWith(d.toISOString().slice(0, 10), auj));
  expect(screen.queryByText(/^Données du relevé/)).toBeNull();
});
