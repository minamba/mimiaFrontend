import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReseauxYoutube from './ReseauxYoutube';
import { permissionManquanteIg } from './ReseauxSociauxAdmin';
import { actualiserLive, getYoutube } from '../lib/api/reseauxApi';
import { PERMISSION_YT_N2, texteLive } from '../lib/reseaux';

jest.mock('../lib/api/reseauxApi', () => ({ getYoutube: jest.fn(), getInstagram: jest.fn(), getPubsMeta: jest.fn(), actualiserLive: jest.fn() }));

// EN DIRECT AU CLIC (08/12/2026, Min's 5706)
const base = (vues) => ({
  dernierReleve: '2026-12-08T13:17:00Z',
  niveau2: false,
  comptes: [{ id: 3, idExterne: 'UC1', nom: '@mimiafr', jours: [{ jour: '2026-12-08', abonnes: 3, publications: 1, vuesTotales: vues }], analytique: [] }],
  videos: [{
    id: 16, idExterne: 'V1', type: 'short', nom: 'Mon short', statut: 'PUBLIE', lien: null, vignetteUrl: null,
    publieLe: '2026-12-07T23:35:40Z', jourPublication: '2026-12-08', dureeS: 45,
    dernier: { jour: '2026-12-08', vues, jaime: 1, commentaires: 0 }, precedent: null,
    jours: [{ jour: '2026-12-08', vues, jaime: 1, commentaires: 0 }], analytique: [],
  }],
});

beforeEach(() => jest.clearAllMocks());

test('ouverture de l’onglet : chiffres en base puis lecture en direct, rechargement et « En direct · il y a X s »', async () => {
  getYoutube.mockResolvedValueOnce({ data: base(48) }).mockResolvedValue({ data: base(120) });
  actualiserLive.mockResolvedValue({ data: { etat: 'direct', dernierReleve: new Date().toISOString() } });
  render(<ReseauxYoutube aujourdhui="2026-12-08" />);
  expect(actualiserLive).toHaveBeenCalledWith('youtube', false);
  expect(await screen.findByText(/^En direct · il y a \d+ s$/)).toBeInTheDocument();
  await waitFor(() => expect(getYoutube).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(document.querySelector('td[data-col="yt-vues"]').textContent).toBe('120'));

  fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }));
  await waitFor(() => expect(actualiserLive).toHaveBeenLastCalledWith('youtube', true));
  await waitFor(() => expect(getYoutube).toHaveBeenCalledTimes(3));
});

test('repli : pas de rechargement, « Relevé du JJ/MM HHhMM — direct indisponible (raison) »', async () => {
  getYoutube.mockResolvedValue({ data: base(48) });
  actualiserLive.mockResolvedValue({ data: { etat: 'repli', raison: 'YouTube n’a pas répondu en 8 s.', dernierReleve: '2026-12-08T13:17:00Z' } });
  render(<ReseauxYoutube aujourdhui="2026-12-08" />);
  expect(await screen.findByText('Relevé du 08/12 14h17 · direct indisponible (YouTube n’a pas répondu en 8 s).')).toBeInTheDocument();
  expect(getYoutube).toHaveBeenCalledTimes(1);
});

test('panne de l’appel en direct : l’onglet reste affiché avec le dernier relevé', async () => {
  getYoutube.mockResolvedValue({ data: base(48) });
  actualiserLive.mockRejectedValue(new Error('réseau'));
  render(<ReseauxYoutube aujourdhui="2026-12-08" />);
  expect(await screen.findByText('Lecture en direct impossible pour l’instant · chiffres du dernier relevé.')).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Vidéos YouTube' })).toBeInTheDocument();
});

test('YouTube sans niveau 2 : les « – » des colonnes détaillées disent « permission manquante » au survol', async () => {
  getYoutube.mockResolvedValue({ data: base(48) });
  actualiserLive.mockResolvedValue({ data: { etat: 'cache', dernierReleve: new Date().toISOString() } });
  render(<ReseauxYoutube aujourdhui="2026-12-08" />);
  await screen.findByRole('table', { name: 'Vidéos YouTube' });
  const tirets = document.querySelectorAll(`td [title="${PERMISSION_YT_N2}"]`);
  expect(tirets.length).toBe(5); // minutes, durée moy., % vu, abonnés, source
  expect(tirets[0].textContent).toBe('–');
});

test('Instagram : survol « permission manquante » seulement pour une mesure insights vide quand le droit manque', () => {
  const l = { insights: 'droit_manquant', totaux: { vues: null, portee: null, jaime: 4, commentaires: null, partages: 2 } };
  expect(permissionManquanteIg(l, 'portee')).toBe(true);
  expect(permissionManquanteIg(l, 'vues')).toBe(true);
  expect(permissionManquanteIg(l, 'partages')).toBe(false);      // une valeur existe
  expect(permissionManquanteIg(l, 'commentaires')).toBe(false);  // chiffre public : pas une question de permission
  expect(permissionManquanteIg({ ...l, insights: 'ok' }, 'portee')).toBe(false);
});

test('texteLive', () => {
  const m = new Date('2026-12-08T15:00:00Z');
  expect(texteLive(null).texte).toBe('Lecture en direct…');
  expect(texteLive({ etat: 'direct', dernierReleve: '2026-12-08T14:59:48Z' }, m).texte).toBe('En direct · il y a 12 s');
  expect(texteLive({ etat: 'cache', dernierReleve: '2026-12-08T14:58:00Z' }, m).texte).toBe('En direct · il y a 2 min');
  expect(texteLive({ etat: 'repli', dernierReleve: null, raison: 'Lecture en direct pas encore configurée (Reseaux:Live:Instagram:IdCompte).' }, m).texte)
    .toBe('Aucun relevé · direct indisponible (Lecture en direct pas encore configurée (Reseaux:Live:Instagram:IdCompte)).');
});
