import { render, screen, fireEvent, act, within } from '@testing-library/react';
import CalendrierPublications, { INTERVALLE_RELECTURE_MS } from './CalendrierPublications';
import { getCalendrier, modifierPublication } from '../lib/api/reseauxApi';

/**
 * Mise à jour automatique du planning (demande de Min's 6369) : relecture du GET existant toutes les 60 s
 * SEULEMENT si l'onglet est visible, relecture immédiate au retour sur l'onglet, arrêt au démontage,
 * vue / fenêtre ouverte conservées, aucun autre appel que getCalendrier.
 */
jest.mock('../lib/api/reseauxApi', () => ({
  getCalendrier: jest.fn(), ajouterPublication: jest.fn(), modifierPublication: jest.fn(), importerCalendrier: jest.fn(),
}));

const pub = (statut, extra = {}) => ({
  id: 1, code: 'IG-01', reseau: 'instagram', format: 'reel', titre: 'La dictée sans larmes', prevuLe: '2026-12-08T18:00',
  statut, notes: null, lien: statut === 'publie' ? 'https://www.instagram.com/p/abc/' : null, idExterne: null, publieLe: null, ...extra,
});
const reponse = (statut) => ({ data: { publications: [pub(statut)] } });

let visibilite = 'visible';
const changerVisibilite = (v) => {
  visibilite = v;
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};
const pastille = () => screen.getByText('La dictée sans larmes', { selector: '.cal__titre-pub' }).closest('button');
const avancer = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };

beforeAll(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilite });
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 10, 0) });
  jest.clearAllMocks();
  visibilite = 'visible';
});
afterEach(() => jest.useRealTimers());

test('onglet visible : relecture à 60 s, la pastille passe en « publié » sans F5', async () => {
  getCalendrier.mockResolvedValueOnce(reponse('pret')).mockResolvedValue(reponse('publie'));
  render(<CalendrierPublications />);
  await act(async () => {});
  expect(pastille().className).toMatch(/--pret/);
  expect(getCalendrier).toHaveBeenCalledTimes(1);

  await avancer(INTERVALLE_RELECTURE_MS - 1000);
  expect(getCalendrier).toHaveBeenCalledTimes(1);
  await avancer(1000);
  expect(getCalendrier).toHaveBeenCalledTimes(2);
  expect(getCalendrier).toHaveBeenLastCalledWith('2026-11-30', '2027-01-10'); // même période, même GET
  expect(pastille().className).toMatch(/--publie/);
  expect(screen.getByText(/^Mis à jour à \d\d:\d\d$/)).toBeInTheDocument();
  expect(screen.queryByText(/Chargement/)).not.toBeInTheDocument();
});

test('onglet caché : aucune relecture ; retour sur l’onglet : relecture immédiate (une seule)', async () => {
  getCalendrier.mockResolvedValueOnce(reponse('pret')).mockResolvedValue(reponse('publie'));
  render(<CalendrierPublications />);
  await act(async () => {});

  changerVisibilite('hidden');
  await avancer(INTERVALLE_RELECTURE_MS * 5);
  expect(getCalendrier).toHaveBeenCalledTimes(1);
  expect(pastille().className).toMatch(/--pret/);

  changerVisibilite('visible');
  act(() => { window.dispatchEvent(new Event('focus')); }); // focus arrive avec visibilitychange
  await act(async () => {});
  expect(getCalendrier).toHaveBeenCalledTimes(2);
  expect(pastille().className).toMatch(/--publie/);
});

test('la vue en cours est gardée : semaine suivante + filtre réseau restent, la relecture vise la période affichée', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  render(<CalendrierPublications />);
  await act(async () => {});
  fireEvent.click(screen.getByText('Semaine'));
  fireEvent.click(screen.getByLabelText('Suivant'));
  fireEvent.click(document.querySelector('.cal__filtre-reseau--x'));
  await act(async () => {});
  getCalendrier.mockClear();

  await avancer(INTERVALLE_RELECTURE_MS);
  expect(getCalendrier).toHaveBeenCalledTimes(1);
  expect(getCalendrier).toHaveBeenCalledWith('2026-12-14', '2026-12-20');
  expect(screen.getByText('Semaine').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.cal__filtre-reseau--x').getAttribute('aria-pressed')).toBe('true');
});

test('fenêtre ouverte avec une saisie en cours : la relecture met la grille à jour sans toucher au formulaire', async () => {
  getCalendrier.mockResolvedValueOnce(reponse('pret')).mockResolvedValue(reponse('publie'));
  render(<CalendrierPublications />);
  await act(async () => {});
  fireEvent.click(pastille());
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  const titre = within(form).getByDisplayValue('La dictée sans larmes');
  fireEvent.change(titre, { target: { value: 'Titre en cours de saisie' } });

  await avancer(INTERVALLE_RELECTURE_MS);
  expect(getCalendrier).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('form', { name: 'Modifier la publication' })).toBeInTheDocument();
  expect(screen.getByDisplayValue('Titre en cours de saisie')).toBeInTheDocument();
  expect(pastille().className).toMatch(/--publie/);
});

test('une relecture partie avant un enregistrement ne défait pas cet enregistrement', async () => {
  let rendre;
  getCalendrier.mockResolvedValueOnce(reponse('prevu'))
    .mockImplementationOnce(() => new Promise((r) => { rendre = r; }));
  modifierPublication.mockResolvedValue({ data: pub('pret') });
  render(<CalendrierPublications />);
  await act(async () => {});

  await avancer(INTERVALLE_RELECTURE_MS); // relecture en vol (réponse ancienne : « prévu »)
  fireEvent.click(pastille());
  fireEvent.click(within(screen.getByRole('group', { name: 'Changer le statut' })).getByText('Prêt'));
  await act(async () => {});
  expect(pastille().className).toMatch(/--pret/);
  await act(async () => { rendre(reponse('prevu')); });
  expect(pastille().className).toMatch(/--pret/);
});

test('arrêt propre au démontage : plus de minuterie ni d’écouteur', async () => {
  getCalendrier.mockResolvedValue(reponse('pret'));
  const arret = jest.spyOn(window, 'clearInterval');
  const retrait = jest.spyOn(document, 'removeEventListener');
  const { unmount } = render(<CalendrierPublications />);
  await act(async () => {});
  unmount();
  expect(arret).toHaveBeenCalled();
  expect(retrait).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  arret.mockRestore();
  retrait.mockRestore();
  await avancer(INTERVALLE_RELECTURE_MS * 3);
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
  expect(getCalendrier).toHaveBeenCalledTimes(1);
});

test('une relecture en échec reste silencieuse et garde l’affichage', async () => {
  getCalendrier.mockResolvedValueOnce(reponse('pret')).mockRejectedValue(new Error('réseau'));
  render(<CalendrierPublications />);
  await act(async () => {});
  await avancer(INTERVALLE_RELECTURE_MS);
  expect(getCalendrier).toHaveBeenCalledTimes(2);
  expect(pastille().className).toMatch(/--pret/);
  expect(screen.queryByText('Le calendrier n’a pas pu être chargé.')).not.toBeInTheDocument();
});
