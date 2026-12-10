import { render, screen, fireEvent, within } from '@testing-library/react';
import ReseauxX, { dansPeriodeX, engagementX, nomPost, sommesX } from './ReseauxX';
import { getX } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({ getX: jest.fn() }));

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver || class { observe() {} disconnect() {} unobserve() {} };
});

const ilYa = (jours, heures = 0) => new Date(Date.now() - jours * 86400000 - heures * 3600000).toISOString();
const jourIso = (jours) => ilYa(jours).slice(0, 10);

const reponse = () => ({
  reseau: 'x',
  dernierReleve: ilYa(0, 3),
  compte: { nom: '@mimia_fr', idExterne: 'mimia_fr', abonnes: 125, publications: 15 },
  jours: [{ jour: jourIso(2), abonnes: 118 }, { jour: jourIso(1), abonnes: 121 }, { jour: jourIso(0), abonnes: 125 }],
  posts: [
    { id: 'T1', titre: 'Devoirs du soir', publieLe: ilYa(1), lien: 'https://x.com/mimia_fr/status/T1', vues: 340, jaime: 12, reponses: 3, reposts: 2, signets: 4, citations: 1 },
    { id: 'T2', titre: '', publieLe: ilYa(5), lien: 'https://x.com/mimia_fr/status/T2', vues: 980, jaime: 25, reponses: 6, reposts: 5, signets: 9, citations: null },
    { id: 'T3', titre: 'Lancement', publieLe: ilYa(60), lien: null, vues: 2100, jaime: 40, reponses: 8, reposts: 11, signets: 3, citations: 0 },
  ],
});

test('onglet X : relevé en base, tuiles de la période, posts avec lien, « Post du JJ/MM » sans texte', async () => {
  getX.mockResolvedValue({ data: reponse() });
  render(<ReseauxX />);

  expect(await screen.findByText(/^Dernier relevé : \d\d\/\d\d \d\dh\d\d \(il y a 3 h\)\.$/)).toBeInTheDocument();
  const tuile = (libelle) => screen.getAllByText(libelle, { selector: '.stat__libelle' })[0].closest('.stat');
  // 30 jours par défaut : T1 + T2 (T3 a 60 jours)
  expect(within(tuile('Abonnés')).getByText('125')).toBeInTheDocument();
  expect(within(tuile('Vues')).getByText(/^1\D?320$/)).toBeInTheDocument();
  expect(within(tuile('J’aime')).getByText('37')).toBeInTheDocument();
  expect(within(tuile('Reposts')).getByText('7')).toBeInTheDocument();
  expect(within(tuile('Réponses')).getByText('9')).toBeInTheDocument();
  expect(within(tuile('Posts')).getByText('2')).toBeInTheDocument();
  // (37 + 9 + 7 + 1) / 1320 = 4,1 %
  expect(within(tuile('Taux d’engagement')).getByText('4,1 %')).toBeInTheDocument();

  const tableau = screen.getByRole('table', { name: 'Posts X' });
  expect(within(tableau).getByText('Devoirs du soir')).toBeInTheDocument();
  expect(within(tableau).getByText(/^Post du \d\d\/\d\d$/)).toBeInTheDocument();
  expect(within(tableau).queryByText('Lancement')).not.toBeInTheDocument();
  expect(within(tableau).getAllByRole('link', { name: 'Voir' })[0]).toHaveAttribute('href', 'https://x.com/mimia_fr/status/T1');

  // Depuis le lancement : les 3 posts, dont un sans lien
  fireEvent.click(screen.getByRole('button', { name: 'Depuis le lancement' }));
  expect(within(tableau).getByText('Lancement')).toBeInTheDocument();
  expect(within(tuile('Posts')).getByText('3')).toBeInTheDocument();

  // Aujourd'hui : aucun post publié aujourd'hui
  fireEvent.click(screen.getByRole('button', { name: 'Aujourd’hui' }));
  expect(screen.getByText('Aucun post X publié sur cette période.')).toBeInTheDocument();
});

test('onglet X : aucun relevé → message clair, pas de tuiles', async () => {
  getX.mockResolvedValue({ data: { reseau: 'x', dernierReleve: null, compte: null, jours: [], posts: [] } });
  render(<ReseauxX />);
  expect(await screen.findByText(/^Aucun relevé X pour l’instant/)).toBeInTheDocument();
  expect(screen.queryByText('Abonnés')).not.toBeInTheDocument();
});

test('onglet X : erreur de l’API affichée', async () => {
  getX.mockRejectedValue({ response: { data: { message: 'Vous n’avez pas le droit de voir les réseaux sociaux.' } } });
  render(<ReseauxX />);
  expect(await screen.findByText('Vous n’avez pas le droit de voir les réseaux sociaux.')).toBeInTheDocument();
});

test('fonctions : nom, engagement, période, sommes', () => {
  expect(nomPost({ titre: '  ', publieLe: '2026-12-04T23:30:00Z' })).toBe('Post du 05/12'); // heure de Paris
  expect(nomPost({})).toBe('Post sans texte');
  expect(engagementX({ vues: 0, jaime: 3 })).toBeNull();
  expect(engagementX({ vues: 100, jaime: 3, reponses: 1, reposts: 1, citations: null })).toBeCloseTo(0.05);
  expect(dansPeriodeX({ publieLe: '2026-12-04T23:30:00Z' }, '2026-12-05', '2026-12-05')).toBe(true);
  expect(dansPeriodeX({ publieLe: null }, '2026-12-05', '')).toBe(false);
  expect(dansPeriodeX({ publieLe: null }, '', '')).toBe(true);
  expect(sommesX([{ vues: 10, jaime: 1 }, { vues: null, jaime: 2 }])).toMatchObject({ nbPosts: 2, vues: 10, jaime: 3 });
});
