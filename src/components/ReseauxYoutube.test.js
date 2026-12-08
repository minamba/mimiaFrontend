import { render, screen, fireEvent, within } from '@testing-library/react';
import ReseauxYoutube from './ReseauxYoutube';
import { getYoutube } from '../lib/api/reseauxApi';
import { abonnesYoutube, analytiquePeriode, dureeVideo, libelleSource, resumeAnalytiqueVideo, vuesPeriode } from '../lib/youtube';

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
  expect(vuesPeriode(sansNiveau2, 7, AUJ)).toEqual({ valeur: 80, depuis: null, analytique: false });
  // 30 j : B n'a pas de relevé du 08/11 ou avant → depuis son 1er relevé (25/11)
  expect(vuesPeriode(sansNiveau2, 30, AUJ)).toEqual({ valeur: 130, depuis: '2026-11-25', analytique: false });
  // niveau 2 : somme des vues du jour de la chaîne
  expect(vuesPeriode(avecNiveau2, 7, AUJ)).toEqual({ valeur: 100, depuis: null, analytique: true });
  expect(abonnesYoutube(sansNiveau2.comptes[0].jours, AUJ)).toEqual({ actuel: 15, gain: 3, depuis: null });
  expect(abonnesYoutube([{ jour: '2026-12-05', abonnes: 4 }, { jour: '2026-12-08', abonnes: 6 }], AUJ)).toEqual({ actuel: 6, gain: 2, depuis: '2026-12-05' });
  const a = analytiquePeriode(avecNiveau2, 30, AUJ);
  expect(a.minutes).toBeCloseTo(50.4);
  expect(a.pourcentage).toBeCloseTo((66.5 * 8 + 50 * 2) / 10);
  expect(analytiquePeriode(sansNiveau2, 30, AUJ)).toEqual({ minutes: null, pourcentage: null });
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

test('sans niveau 2 : tuiles, tableau, « – » et bandeau discret (pas d’erreur rouge)', async () => {
  getYoutube.mockResolvedValue({ data: sansNiveau2 });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  const tableau = await screen.findByRole('table', { name: 'Vidéos YouTube' });
  expect(screen.getByRole('note')).toHaveTextContent('Statistiques détaillées YouTube pas encore autorisées');
  expect(document.querySelector('.alert')).toBeNull();
  expect(screen.getByText('+3 sur 7 jours')).toBeInTheDocument();
  expect(screen.getByText('depuis le 25/11')).toBeInTheDocument();
  expect(screen.queryByText('Minutes regardées 30 j')).toBeNull();
  const ligneA = within(tableau).getByText('Short maths').closest('tr');
  expect(within(ligneA).getByText('Short')).toBeInTheDocument();
  expect(within(ligneA).getByText('0:45')).toBeInTheDocument();
  expect(within(ligneA).getByText('+20')).toBeInTheDocument(); // gain du jour : 30 − 10
  expect(within(ligneA).getAllByText('–').length).toBe(5); // les 5 colonnes du niveau 2
  expect(within(tableau).getByText('Short maths').closest('a')).toHaveAttribute('href', 'https://www.youtube.com/shorts/A');

  // filtre Short / Vidéo
  fireEvent.click(screen.getByRole('button', { name: 'Vidéos' }));
  expect(within(tableau).queryByText('Short maths')).toBeNull();
  expect(within(tableau).getByText('Vidéo longue')).toBeInTheDocument();
});

test('avec niveau 2 : tuiles détaillées, colonnes remplies, détail d’une vidéo avec ses sources', async () => {
  getYoutube.mockResolvedValue({ data: avecNiveau2 });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  const tableau = await screen.findByRole('table', { name: 'Vidéos YouTube' });
  expect(screen.queryByRole('note')).toBeNull();
  expect(screen.getByText('Minutes regardées 30 j')).toBeInTheDocument();
  expect(screen.getByText('% moyen regardé').closest('.stat')).toHaveTextContent('63,2 %');
  const ligneA = within(tableau).getByText('Short maths').closest('tr');
  expect(within(ligneA).getByText('Fil Shorts')).toBeInTheDocument();
  expect(within(ligneA).getByText('+1 / −1')).toBeInTheDocument();

  fireEvent.click(ligneA);
  const sources = await screen.findByRole('list', { name: 'Sources de vues' });
  expect(within(sources).getByText('Fil Shorts')).toBeInTheDocument();
  expect(within(sources).getByText('8 · 80 %')).toBeInTheDocument();
  expect(within(sources).getByText('nouvelle source')).toBeInTheDocument();
});

test('aucun relevé : message vide', async () => {
  getYoutube.mockResolvedValue({ data: { dernierReleve: null, niveau2: false, comptes: [], videos: [] } });
  render(<ReseauxYoutube aujourdhui={AUJ} />);
  expect(await screen.findByText('Aucune vidéo YouTube relevée pour l’instant.')).toBeInTheDocument();
});
