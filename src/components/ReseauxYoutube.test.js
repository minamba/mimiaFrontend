import { render, screen, fireEvent, within } from '@testing-library/react';
import ReseauxYoutube from './ReseauxYoutube';
import { getYoutube } from '../lib/api/reseauxApi';
import {
  abonnesYoutube, analytiquePeriode, dureeVideo, libelleSource, reculer, resumeAnalytiqueVideo, serieAbonnes, serieReleves, serieVuesChaine, vuesPeriode,
} from '../lib/youtube';

jest.mock('../lib/api/reseauxApi', () => ({ getYoutube: jest.fn() }));

const AUJ = '2026-12-08';

const sansNiveau2 = {
  dernierReleve: new Date(Date.now() - 2 * 3600000).toISOString(),
  niveau2: false,
  comptes: [{ id: 1, idExterne: 'UC1', nom: '@mimiafr', jours: [
    { jour: '2026-11-20', abonnes: 10 }, { jour: '2026-12-01', abonnes: 12 }, { jour: '2026-12-08', abonnes: 15 },
  ], analytique: [] }],
  videos: [
    {
      id: 1, idExterne: 'A', type: 'short', nom: 'Short maths', statut: 'PUBLIE', lien: 'https://www.youtube.com/shorts/A',
      vignetteUrl: null, publieLe: '2026-12-07T10:00:00Z', jourPublication: '2026-12-07', dureeS: 45,
      dernier: { jour: '2026-12-08', vues: 30, jaime: 3, commentaires: 1 },
      jours: [{ jour: '2026-12-07', vues: 10 }, { jour: '2026-12-08', vues: 30, jaime: 3, commentaires: 1 }], analytique: [],
    },
    {
      id: 2, idExterne: 'B', type: 'video', nom: 'Vidéo longue', statut: 'PUBLIE', lien: 'https://www.youtube.com/watch?v=B',
      vignetteUrl: null, publieLe: '2026-10-01T10:00:00Z', jourPublication: '2026-10-01', dureeS: 754,
      dernier: { jour: '2026-12-08', vues: 500, jaime: 20, commentaires: 4 },
      jours: [{ jour: '2026-11-25', vues: 400 }, { jour: '2026-12-01', vues: 450 }, { jour: '2026-12-08', vues: 500, jaime: 20, commentaires: 4 }], analytique: [],
    },
  ],
};

const avecNiveau2 = {
  ...sansNiveau2,
  niveau2: true,
  comptes: [{ ...sansNiveau2.comptes[0], analytique: [
    { jour: '2026-11-01', vues: 100, minutesRegardees: 50 },
    { jour: '2026-12-05', vues: 40, minutesRegardees: 20 },
    { jour: '2026-12-06', vues: 60, minutesRegardees: 30.4 },
    { jour: '2026-12-07', vues: 2, minutesRegardees: 1 },
  ] }],
  videos: [
    { ...sansNiveau2.videos[0], analytique: [
      { jour: '2026-12-06', vues: 8, minutesRegardees: 2, dureeMoyenneVueS: 30, pourcentageMoyenVu: 66.5, abonnesGagnes: 1, abonnesPerdus: 0, sources: { fil_shorts: 7, recherche: 1 } },
      { jour: '2026-12-07', vues: 2, minutesRegardees: 1, dureeMoyenneVueS: 20, pourcentageMoyenVu: 50, abonnesGagnes: 0, abonnesPerdus: 1, sources: { fil_shorts: 1, nouvelle_source: 1 } },
    ] },
    sansNiveau2.videos[1],
  ],
};

test('calculs : vues 7/30 j par différence des relevés cumulés, « depuis le » quand il manque un relevé assez vieux', () => {
  // 7 j : A publiée dans la période = 30 en entier ; B = 500 − 450 (relevé du 01/12)
  expect(vuesPeriode(sansNiveau2, 7, AUJ)).toMatchObject({ valeur: 80, depuis: null, analytique: false, source: 'videos' });
  // 30 j : B n'a pas de relevé du 08/11 ou avant → depuis son 1er relevé (25/11)
  expect(vuesPeriode(sansNiveau2, 30, AUJ)).toMatchObject({ valeur: 130, depuis: '2026-11-25', analytique: false });
  // niveau 2 : somme des vues du jour de la chaîne sur les 7 jours DISPONIBLES (fin = 07/12, dernier jour publié)
  expect(vuesPeriode(avecNiveau2, 7, AUJ)).toEqual({ valeur: 102, depuis: null, analytique: true, jusquAu: '2026-12-07', source: 'analytique' });
  expect(abonnesYoutube(sansNiveau2.comptes[0].jours, AUJ)).toEqual({ actuel: 15, gain: 3, depuis: null });
  expect(abonnesYoutube([{ jour: '2026-12-05', abonnes: 4 }, { jour: '2026-12-08', abonnes: 6 }], AUJ)).toEqual({ actuel: 6, gain: 2, depuis: '2026-12-05' });
  const a = analytiquePeriode(avecNiveau2, 30, AUJ);
  expect(a.minutes).toBeCloseTo(51.4);
  expect(a.pourcentage).toBeCloseTo((66.5 * 8 + 50 * 2) / 10);
  expect(a.jusquAu).toBe('2026-12-07');
  expect(analytiquePeriode(sansNiveau2, 30, AUJ)).toEqual({ minutes: null, pourcentage: null, jusquAu: null });
  const r = resumeAnalytiqueVideo(avecNiveau2.videos[0].analytique);
  expect(r).toMatchObject({ minutes: 3, gagnes: 1, perdus: 1, principale: 'fil_shorts', sources: { fil_shorts: 8, recherche: 1, nouvelle_source: 1 } });
  expect(r.dureeMoyenneS).toBeCloseTo(28);
  expect(resumeAnalytiqueVideo([])).toMatchObject({ minutes: null, principale: null });
  expect(dureeVideo(754)).toBe('12:34');
  expect(dureeVideo(3725)).toBe('1:02:05');
  expect(dureeVideo(null)).toBe('–');
  expect(libelleSource('fil_shorts')).toBe('Fil Shorts');
  expect(libelleSource('nouvelle_source')).toBe('nouvelle source');
});

test('#2 niveau 2 : une série qui s’arrête à J-3 compte 7 jours DISPONIBLES (pas 4), fin annoncée', () => {
  // 10 vues par jour de J-40 à J-3 (YouTube n'a pas encore publié J-2, J-1, aujourd'hui)
  const analytique = [];
  for (let r = 40; r >= 3; r -= 1) analytique.push({ jour: reculer(AUJ, r), vues: 10, minutesRegardees: 1 });
  const d = { niveau2: true, comptes: [{ jours: [], analytique }], videos: [] };
  expect(vuesPeriode(d, 7, AUJ)).toMatchObject({ valeur: 70, jusquAu: '2026-12-05' }); // et non 40 (fenêtre calendaire)
  expect(vuesPeriode(d, 30, AUJ).valeur).toBe(300);
  expect(analytiquePeriode(d, 30, AUJ).minutes).toBe(30);
  // une ligne de chaîne sans vues (vues_totales seule) ne compte pas comme jour disponible
  const d2 = { ...d, comptes: [{ jours: [], analytique: [...analytique, { jour: reculer(AUJ, 1), vues: null }] }] };
  expect(vuesPeriode(d2, 7, AUJ).jusquAu).toBe('2026-12-05');
});

test('#7 sans niveau 2 : vues 7/30 j = écart du TOTAL de la chaîne (vieilles vidéos comprises), repli sur les vidéos sinon', () => {
  const d = {
    ...sansNiveau2,
    comptes: [{ ...sansNiveau2.comptes[0], jours: [
      { jour: '2026-11-20', abonnes: 10, vuesTotales: 1000 }, { jour: '2026-12-01', abonnes: 12, vuesTotales: 1400 },
      { jour: '2026-12-08', abonnes: 15, vuesTotales: 1600 },
    ] }],
  };
  expect(vuesPeriode(d, 7, AUJ)).toMatchObject({ valeur: 200, depuis: null, source: 'chaine' }); // 1600 − 1400 (01/12)
  expect(vuesPeriode(d, 30, AUJ)).toMatchObject({ valeur: 600, depuis: '2026-11-20', source: 'chaine' }); // pas de relevé du 08/11
  // un seul total connu → repli sur le calcul par vidéo
  const un = { ...d, comptes: [{ ...d.comptes[0], jours: [{ jour: '2026-12-08', abonnes: 15, vuesTotales: 1600 }] }] };
  expect(vuesPeriode(un, 7, AUJ)).toMatchObject({ valeur: 80, source: 'videos' });
  // la courbe suit le même total : barres aux jours de relevé, axe du 20/11 (1er relevé, point de départ) au 08/12
  const s = serieVuesChaine(d, AUJ);
  expect(s).toMatchObject({ mode: 'releves', du: '2026-11-20', au: '2026-12-08', releves: 5 });
  expect(s.points).toHaveLength(19);
  expect(s.points[0]).toEqual({ jour: '2026-11-20', vues: 0 });
  expect(s.points.find((p) => p.jour === '2026-12-01').vues).toBe(400);
  expect(s.points.reduce((t, p) => t + p.vues, 0)).toBe(600);
});

test('#3 courbes sans niveau 2 : axe proportionnel au temps, une barre = écart depuis le relevé précédent', () => {
  const gains = { '2026-12-01': 50, '2026-12-07': 10, '2026-12-08': 70 };
  const s = serieReleves({ gains, premier: '2026-11-25' });
  expect(s).toMatchObject({ mode: 'releves', du: '2026-11-25', au: '2026-12-08', releves: 4 });
  expect(s.points).toHaveLength(14); // 14 jours calendaires, pas 4 barres serrées
  expect(s.points.find((p) => p.jour === '2026-12-03').vues).toBe(0);
  const a = serieAbonnes(sansNiveau2.comptes[0].jours);
  expect(a).toMatchObject({ du: '2026-11-20', au: '2026-12-08', releves: 3 });
  expect(a.points).toHaveLength(19);
  expect(a.points.find((p) => p.jour === '2026-11-30').abonnes).toBe(10); // dernier nombre connu
  expect(a.points.find((p) => p.jour === '2026-12-01').abonnes).toBe(12);
  // niveau 2 : jour par jour jusqu'au dernier jour publié
  expect(serieVuesChaine(avecNiveau2, AUJ)).toMatchObject({ mode: 'jour', au: '2026-12-07' });
});

test('sans niveau 2 : tuiles, tableau, « – » et bandeau discret (pas d’erreur rouge)', async () => {
  getYoutube.mockResolvedValue({ data: sansNiveau2 });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  const tableau = await screen.findByRole('table', { name: 'Vidéos YouTube' });
  expect(screen.getByRole('note')).toHaveTextContent('Statistiques détaillées YouTube pas encore autorisées');
  expect(document.querySelector('.alert')).toBeNull();
  expect(screen.getByText('+3 sur 7 jours')).toBeInTheDocument();
  expect(screen.getByText('depuis le 25/11')).toBeInTheDocument();
  expect(screen.queryByText('Minutes regardées 30 j')).toBeNull();
  expect(document.querySelector('.reseaux__tuiles--6')).toBeNull(); // 4 tuiles : grille automatique inchangée
  const ligneA = within(tableau).getByText('Short maths').closest('tr');
  expect(within(ligneA).getByText('Short')).toBeInTheDocument();
  expect(within(ligneA).getByText('0:45')).toBeInTheDocument();
  expect(within(ligneA).getByText('+20')).toBeInTheDocument(); // gain du jour : 30 − 10
  expect(within(ligneA).getAllByText('–').length).toBe(5); // les 5 colonnes du niveau 2
  // #3 : pas de « jour par jour » sans niveau 2, la période des relevés est dite
  expect(screen.queryByText('Vues de la chaîne jour par jour')).toBeNull();
  expect(screen.getByText('Vues de la chaîne entre deux relevés')).toBeInTheDocument();
  expect(screen.getByText(/4 relevés du 25\/11 au 08\/12/)).toBeInTheDocument();
  expect(screen.getByText(/3 relevés du 20\/11 au 08\/12/)).toBeInTheDocument();
  // #8 : aucun tiret long ni signe moins dans l'onglet
  expect(document.body.textContent).not.toMatch(/[—−]/);
  expect(within(tableau).getByText('Short maths').closest('a')).toHaveAttribute('href', 'https://www.youtube.com/shorts/A');

  // filtre Short / Vidéo
  fireEvent.click(screen.getByRole('button', { name: 'Vidéos' }));
  expect(within(tableau).queryByText('Short maths')).toBeNull();
  expect(within(tableau).getByText('Vidéo longue')).toBeInTheDocument();
});

test('défaut connu 1 (Omar) : détail d’une vidéo SANS niveau 2 = barres entre deux relevés, période dite', async () => {
  getYoutube.mockResolvedValue({ data: sansNiveau2 });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  const tableau = await screen.findByRole('table', { name: 'Vidéos YouTube' });
  const ligneB = within(tableau).getByText('Vidéo longue').closest('tr');
  fireEvent.click(within(ligneB).getByRole('button', { name: 'Voir le détail' }));
  const detail = (await screen.findByRole('heading', { level: 3, name: 'Vidéo longue' })).closest('.reseaux__courbe');
  expect(within(detail).getByText('Vues gagnées entre deux relevés')).toBeInTheDocument();
  expect(within(detail).queryByText('Vues jour par jour (YouTube Analytics)')).toBeNull();
  // relevés de B : 25/11 (point de départ), 01/12, 08/12
  expect(within(detail).getByText(/^3 relevés du 25\/11 au 08\/12 : chaque barre = vues gagnées depuis le relevé précédent/)).toBeInTheDocument();
  expect(within(detail).getByText(/statistiques détaillées pas encore autorisées/)).toBeInTheDocument();
  expect(detail.textContent).not.toMatch(/[—−]/);
});

test('avec niveau 2 : tuiles détaillées, colonnes remplies, détail d’une vidéo avec ses sources', async () => {
  getYoutube.mockResolvedValue({ data: avecNiveau2 });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  const tableau = await screen.findByRole('table', { name: 'Vidéos YouTube' });
  expect(screen.queryByRole('note')).toBeNull();
  expect(screen.getByText('Minutes regardées 30 j')).toBeInTheDocument();
  // défauts connus 2 et 3 (Omar) : 6 tuiles = grille 3 × 2 ; nom de chaîne sur une ligne (classe dédiée, nom complet au survol)
  expect(document.querySelectorAll('.reseaux__tuiles--6 > .stat')).toHaveLength(6);
  expect(screen.getByText('@mimiafr')).toHaveAttribute('title', '@mimiafr');
  expect(screen.getByText('@mimiafr').closest('.stat')).toHaveClass('stat--chaine-yt');
  expect(screen.getByText('% moyen regardé').closest('.stat')).toHaveTextContent('63,2 %');
  // #2 : fin de la fenêtre annoncée (dernier jour publié par YouTube)
  expect(screen.getByText('Vues 7 j').closest('.stat')).toHaveTextContent('7 jours jusqu’au 07/12 (YouTube publie avec 2-3 j de retard)');
  expect(screen.getByText('Vues de la chaîne jour par jour')).toBeInTheDocument();
  const ligneA = within(tableau).getByText('Short maths').closest('tr');
  expect(within(ligneA).getByText('Fil Shorts')).toBeInTheDocument();
  expect(within(ligneA).getByText('+1 / –1')).toBeInTheDocument();

  fireEvent.click(ligneA);
  const sources = await screen.findByRole('list', { name: 'Sources de vues' });
  expect(within(sources).getByText('Fil Shorts')).toBeInTheDocument();
  expect(within(sources).getByText('8 vues (80 %)')).toBeInTheDocument(); // #4 : plus de « 8 · 80 % » lu comme une fourchette
  expect(within(sources).getAllByText('1 vue (10 %)')).toHaveLength(2); // recherche + nouvelle source
  expect(document.body.textContent).not.toMatch(/[—−]/); // #8
  expect(within(sources).getByText('nouvelle source')).toBeInTheDocument();
});

test('aucun relevé : message vide', async () => {
  getYoutube.mockResolvedValue({ data: { dernierReleve: null, niveau2: false, comptes: [], videos: [] } });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  expect(await screen.findByText('Aucune vidéo YouTube relevée pour l’instant.')).toBeInTheDocument();
});
