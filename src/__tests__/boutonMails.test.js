/**
 * LA BOÎTE AUX LETTRES EN BAS À GAUCHE — Camara, le 20/10/2026 : un badge des
 * non lus, une respiration à l'arrivée d'un courriel, un clic qui mène aux mails.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import BoutonMails from '../components/BoutonMails';
import { getCompteursMessagerie, getMesOnglets } from '../lib/api/adminApi';

const mockNaviguer = jest.fn();
let mockChemin = '/eleves';
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNaviguer,
  useLocation: () => ({ pathname: mockChemin }),
}));
jest.mock('../lib/api/adminApi', () => ({ getCompteursMessagerie: jest.fn(), getMesOnglets: jest.fn() }));
let mockAuth = { estSuperAdmin: false };
jest.mock('react-redux', () => ({ useSelector: (choisir) => choisir({ auth: mockAuth }) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockChemin = '/eleves';
  mockAuth = { estSuperAdmin: false };
  getMesOnglets.mockResolvedValue({ data: { onglets: ['mails', 'reseaux'] } });
});

it('affiche le nombre de non lus et mène aux mails', async () => {
  getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 3 } });
  render(<BoutonMails />);

  const bouton = await screen.findByRole('button', { name: 'Mes mails — 3 non lus' });
  expect(bouton).toHaveTextContent('3');
  expect(getCompteursMessagerie).toHaveBeenCalledWith('moi');

  fireEvent.click(bouton);
  expect(mockNaviguer).toHaveBeenCalledWith('/admin?onglet=mails&boite=moi');
});

it('respire quand un courriel arrive, jusqu’au clic', async () => {
  getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
  render(<BoutonMails />);
  const bouton = await screen.findByRole('button', { name: 'Mes mails' });
  expect(bouton).not.toHaveClass('est-nouveau');

  act(() => {
    window.dispatchEvent(new CustomEvent('mimia:nouveau-mail', { detail: { boite: 'moi', nonLus: 1, messages: [{ id: 9 }] } }));
  });
  expect(bouton).toHaveClass('est-nouveau');
  expect(bouton).toHaveTextContent('1');

  fireEvent.click(bouton);
  expect(bouton).not.toHaveClass('est-nouveau');
});

it('suit la messagerie ouverte, et se tait sans boîte connectée', async () => {
  getCompteursMessagerie.mockRejectedValue({ response: { status: 409 } });
  render(<BoutonMails />);
  await waitFor(() => expect(getCompteursMessagerie).toHaveBeenCalled());
  expect(screen.getByRole('button', { name: 'Mes mails' })).not.toHaveTextContent(/\d/);

  act(() => { window.dispatchEvent(new CustomEvent('mimia:non-lus', { detail: { boite: 'moi', nonLus: 5 } })); });
  expect(screen.getByRole('button', { name: 'Mes mails — 5 non lus' })).toBeInTheDocument();

  // La boîte du support ne compte pas pour cette icône.
  act(() => { window.dispatchEvent(new CustomEvent('mimia:non-lus', { detail: { boite: 'support', nonLus: 40 } })); });
  expect(screen.getByRole('button', { name: 'Mes mails — 5 non lus' })).toBeInTheDocument();
});

it('se cache pendant une séance', () => {
  getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 2 } });
  mockChemin = '/eleves/4/matieres/2/chat';
  const { container } = render(<BoutonMails />);
  expect(container).toBeEmptyDOMElement();
});

it('le bouclier mène à l’administration', async () => {
  getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
  render(<BoutonMails />);
  fireEvent.click(await screen.findByRole('button', { name: 'Administration' }));
  expect(mockNaviguer).toHaveBeenCalledWith('/admin');
});

it('le calendrier mène au planning des publications (Min’s 6344)', async () => {
  getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
  render(<BoutonMails />);
  const bouton = await screen.findByRole('button', { name: 'Planning des publications' });
  expect(bouton).toHaveAttribute('title', 'Planning des publications');
  expect(document.querySelectorAll('.raccourcis-admin > button, .raccourcis-admin > *')).toHaveLength(4);
  fireEvent.click(bouton);
  expect(mockNaviguer).toHaveBeenCalledWith('/admin?onglet=reseaux&sous=planning');
});

describe('le calendrier suit le droit à l’onglet « Réseaux sociaux » (Min’s 6348)', () => {
  it('absent pour un admin sans ce droit — pas d’icône grisée', async () => {
    getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
    getMesOnglets.mockResolvedValue({ data: { onglets: ['mails', 'stats'] } });
    render(<BoutonMails />);
    await waitFor(() => expect(getMesOnglets).toHaveBeenCalled());
    await screen.findByRole('button', { name: 'Administration' });
    expect(screen.queryByRole('button', { name: 'Planning des publications' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.raccourcis-admin > *')).toHaveLength(3);
  });

  it('absent si la lecture des droits échoue', async () => {
    getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
    getMesOnglets.mockRejectedValue(new Error('réseau'));
    render(<BoutonMails />);
    await waitFor(() => expect(getMesOnglets).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Planning des publications' })).not.toBeInTheDocument();
  });

  it('présent pour le super-admin, d’office, sans demander ses droits', async () => {
    mockAuth = { estSuperAdmin: true };
    getCompteursMessagerie.mockResolvedValue({ data: { nonLus: 0 } });
    render(<BoutonMails />);
    expect(await screen.findByRole('button', { name: 'Planning des publications' })).toBeInTheDocument();
    expect(getMesOnglets).not.toHaveBeenCalled();
  });
});
