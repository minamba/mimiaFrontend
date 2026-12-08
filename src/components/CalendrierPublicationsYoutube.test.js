import { render, screen, fireEvent, within } from '@testing-library/react';
import CalendrierPublications from './CalendrierPublications';
import { getCalendrier } from '../lib/api/reseauxApi';

// PLANNING DES RÉSEAUX + YOUTUBE (08/12/2026) : les Shorts apparaissent (« YT » + « Short »), filtre par réseau,
// rien ne change pour Instagram.
jest.mock('../lib/api/reseauxApi', () => ({
  getCalendrier: jest.fn(), ajouterPublication: jest.fn(), modifierPublication: jest.fn(), importerCalendrier: jest.fn(),
}));

const pub = (id, code, reseau, format, prevuLe, titre, extra = {}) => ({
  id, code, reseau, format, titre, prevuLe, statut: 'pret', notes: null, lien: null, idExterne: null, publieLe: null, ...extra,
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 10, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, 'IG-01', 'instagram', 'reel', '2026-12-08T12:30', 'Le reel du midi'),
    pub(2, 'YT-01', 'youtube', 'short', '2026-12-08T12:30', 'Le short du midi #Shorts'),
    pub(3, 'YT-06', 'youtube', 'short', '2026-12-10T18:30', 'Le short anglais #Shorts'),
  ] } });
});
afterEach(() => jest.useRealTimers());

test('un Short YouTube s’affiche « YT » + « Short », Instagram reste « IG »', async () => {
  render(<CalendrierPublications />);
  const short = (await screen.findByText('Le short du midi #Shorts')).closest('button');
  expect(within(short).getByText('YT').className).toBe('cal__reseau cal__reseau--youtube');
  expect(within(short).getByText('Short')).toBeInTheDocument();
  const reel = screen.getByText('Le reel du midi').closest('button');
  expect(within(reel).getByText('IG').className).toBe('cal__reseau cal__reseau--instagram');
  expect(within(reel).getByText('Reel')).toBeInTheDocument();
});

test('filtre par réseau : YouTube seul, Instagram seul, puis tous', async () => {
  render(<CalendrierPublications />);
  await screen.findByText('Le short du midi #Shorts');
  const filtre = screen.getByRole('group', { name: 'Réseau' });
  // Sur téléphone, cette classe met le filtre sur une seule ligne qui défile (petits correctifs 08/12/2026).
  expect(filtre.classList.contains('cal__nav--reseaux')).toBe(true);

  fireEvent.click(within(filtre).getByRole('button', { name: /YouTube/ }));
  expect(within(filtre).getByRole('button', { name: /YouTube/ }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('Le reel du midi')).toBeNull();
  expect(screen.getByText('Le short du midi #Shorts')).toBeInTheDocument();
  expect(screen.getByText('Le short anglais #Shorts')).toBeInTheDocument();

  fireEvent.click(within(filtre).getByRole('button', { name: /Instagram/ }));
  expect(screen.getByText('Le reel du midi')).toBeInTheDocument();
  expect(screen.queryByText('Le short du midi #Shorts')).toBeNull();

  fireEvent.click(within(filtre).getByRole('button', { name: 'Tous les réseaux' }));
  expect(screen.getByText('Le reel du midi')).toBeInTheDocument();
  expect(screen.getByText('Le short du midi #Shorts')).toBeInTheDocument();
});

test('fiche d’un Short : « YouTube · Short », champs adaptés ; le formulaire propose YouTube et Short', async () => {
  render(<CalendrierPublications />);
  fireEvent.click(await screen.findByText('Le short du midi #Shorts'));
  const fiche = screen.getByRole('region', { name: 'Fiche de la publication' });
  expect(fiche.textContent).toMatch(/YouTube · Short/);
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  expect(within(form).getByLabelText('Réseau').value).toBe('youtube');
  expect(within(form).getByLabelText('Format').value).toBe('short');
  expect(within(form).getByLabelText('Id YouTube')).toBeInTheDocument();
  expect(within(form).getByLabelText('Lien (une fois publié)').getAttribute('placeholder')).toBe('https://youtube.com/shorts/…');
});

test('fiche d’un Reel Instagram : libellés inchangés', async () => {
  render(<CalendrierPublications />);
  fireEvent.click(await screen.findByText('Le reel du midi'));
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  expect(within(form).getByLabelText('Id Instagram')).toBeInTheDocument();
  expect(within(form).getByLabelText('Lien (une fois publié)').getAttribute('placeholder')).toBe('https://www.instagram.com/p/…');
});
