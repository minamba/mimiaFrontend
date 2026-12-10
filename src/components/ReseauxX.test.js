import { render, screen, fireEvent, within, act } from '@testing-library/react';
import ReseauxX, { AUCUN_RELEVE_X, LECTURE_X, dansPeriodeX, engagementX, nomPost, sommesX } from './ReseauxX';
import { getX, liveX } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({ getX: jest.fn(), liveX: jest.fn() }));

beforeEach(() => { getX.mockReset(); liveX.mockReset(); });

/** Une promesse dont on choisit le moment de la réponse (la lecture X dure 20 à 40 s). */
const differee = () => {
  let resoudre;
  let rejeter;
  const promesse = new Promise((ok, ko) => { resoudre = ok; rejeter = ko; });
  return { promesse, resoudre, rejeter };
};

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

test('onglet X : lecture en direct réussie → « En direct », tuiles de la période, posts avec lien, « Post du JJ/MM » sans texte', async () => {
  getX.mockResolvedValue({ data: { ...reponse(), posts: [] } });
  liveX.mockResolvedValue({ data: { reseau: 'x', etat: 'direct', cause: 'direct', raison: null, dernierReleve: ilYa(0, 0.05), ecran: reponse() } });
  render(<ReseauxX />);

  expect(await screen.findByText('En direct · il y a 3 min')).toBeInTheDocument();
  expect(liveX).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/le relevé automatique ne passe plus/)).not.toBeInTheDocument(); // plus de bandeau « 13 h »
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

test('onglet X : pendant la lecture, la base s’affiche avec « Lecture de X en cours… » ; Actualiser désactivé', async () => {
  const lecture = differee();
  getX.mockResolvedValue({ data: reponse() });
  liveX.mockReturnValue(lecture.promesse);
  render(<ReseauxX />);
  expect(screen.getByText(LECTURE_X)).toBeInTheDocument();
  expect(await screen.findByRole('table', { name: 'Posts X' })).toBeInTheDocument();  // chiffres en base pendant la lecture
  expect(screen.getByRole('button', { name: 'Actualiser' })).toBeDisabled();
  await act(async () => lecture.resoudre({ data: { etat: 'direct', dernierReleve: ilYa(0, 0), ecran: reponse() } }));
  expect(screen.getByText(/^En direct · il y a \d+ s$/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Actualiser' })).toBeEnabled();
});

test.each([
  ['occupe', 'X occupé, réessaie dans 1 min'],
  ['injoignable', 'X indisponible'],
  ['non_connecte', 'session X déconnectée : se reconnecter à X sur le VPS'],
])('onglet X : échec %s → dernier relevé + date + message, tuiles gardées', async (cause, raison) => {
  getX.mockResolvedValue({ data: reponse() });
  liveX.mockResolvedValue({ data: { reseau: 'x', etat: 'repli', cause, raison, dernierReleve: null, ecran: reponse() } });
  render(<ReseauxX />);
  const attendu = new RegExp(`^Relevé du \\d\\d/\\d\\d \\d\\dh\\d\\d · direct indisponible \\(${raison.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\.$`);
  expect(await screen.findByText(attendu)).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Posts X' })).toBeInTheDocument();
});

test('onglet X : appel live en échec réseau (délai du navigateur) → repli sur la base', async () => {
  getX.mockResolvedValue({ data: reponse() });
  liveX.mockRejectedValue(new Error('timeout of 110000ms exceeded'));
  render(<ReseauxX />);
  expect(await screen.findByText('Lecture en direct impossible pour l’instant · chiffres du dernier relevé.')).toBeInTheDocument();
  expect(await screen.findByRole('table', { name: 'Posts X' })).toBeInTheDocument();
  // Actualiser relance une lecture
  liveX.mockResolvedValue({ data: { etat: 'direct', dernierReleve: ilYa(0, 0), ecran: reponse() } });
  fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }));
  expect(await screen.findByText(/^En direct · il y a \d+ s$/)).toBeInTheDocument();
  expect(liveX).toHaveBeenCalledTimes(2);
});

test('onglet X : aucun relevé, ni en base ni en direct → message clair, pas de tuiles', async () => {
  const vide = { reseau: 'x', dernierReleve: null, compte: null, jours: [], posts: [] };
  getX.mockResolvedValue({ data: vide });
  liveX.mockResolvedValue({ data: { etat: 'repli', cause: 'non_configure', raison: 'lecture en direct de X non configurée sur le serveur', dernierReleve: null, ecran: vide } });
  render(<ReseauxX />);
  expect(await screen.findByText(AUCUN_RELEVE_X)).toBeInTheDocument();
  expect(screen.getByText('Aucun relevé · direct indisponible (lecture en direct de X non configurée sur le serveur).')).toBeInTheDocument();
  expect(screen.queryByText('Abonnés')).not.toBeInTheDocument();
});

test('onglet X : erreur de l’API affichée', async () => {
  getX.mockRejectedValue({ response: { data: { message: 'Vous n’avez pas le droit de voir les réseaux sociaux.' } } });
  liveX.mockRejectedValue({ response: { status: 403 } });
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

// Omar 10/12 (🟠) : sur le VRAI relevé X (`revues/2026-12-10-0040-onglet-x/exemple-x.json`), « enregistrements » et
// « autres.citations » valent null → la tuile Signets affiche « — » (pas 0) et aucune ligne « + 0 citation ».
test('vrai exemple-x.json : signets et citations jamais relevés → somme null, tuile « — »', async () => {
  const brut = require('./__fixtures__/exemple-x.json'); // eslint-disable-line global-require
  // Même correspondance que GET admin/reseaux/x (ReseauxController.X) : commentaires → réponses, partages → reposts,
  // enregistrements → signets, autres.citations → citations.
  const posts = brut.elements.map((e) => {
    const r = brut.releves.find((x) => x.id_externe === e.id_externe);
    return { id: e.id_externe, titre: e.nom, publieLe: e.publie_le, lien: e.lien, vues: r.vues, jaime: r.jaime,
      reponses: r.commentaires, reposts: r.partages, signets: r.enregistrements, citations: r.autres?.citations ?? null };
  });
  expect(sommesX(posts)).toMatchObject({ nbPosts: 1, vues: 12, jaime: 0, reponses: 0, reposts: 0, signets: null, citations: null });
  expect(sommesX([])).toMatchObject({ nbPosts: 0, vues: null, signets: null });
  expect(sommesX([{ signets: null }, { signets: 0 }])).toMatchObject({ signets: 0 }); // un vrai 0 relevé reste 0

  const ecran = { reseau: 'x', dernierReleve: brut.releve_le,
    compte: { nom: brut.compte.nom, idExterne: brut.compte.id_externe, abonnes: 0, publications: 1 },
    jours: brut.comptes_jour.map((j) => ({ jour: j.jour, abonnes: j.abonnes })), posts };
  getX.mockResolvedValue({ data: ecran });
  liveX.mockResolvedValue({ data: { reseau: 'x', etat: 'direct', cause: 'direct', raison: null, dernierReleve: brut.releve_le, ecran } });
  render(<ReseauxX />);
  await screen.findByText(/^En direct/);
  fireEvent.click(screen.getByRole('button', { name: 'Depuis le lancement' }));
  const tuile = (libelle) => screen.getAllByText(libelle, { selector: '.stat__libelle' })[0].closest('.stat');
  expect(within(tuile('Signets')).getByText('—')).toBeInTheDocument();
  expect(within(tuile('Vues')).getByText('12')).toBeInTheDocument();
  expect(within(tuile('Reposts')).queryByText(/citation/)).not.toBeInTheDocument();
});
