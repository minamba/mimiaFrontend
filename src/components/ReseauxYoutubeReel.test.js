import { render, screen, fireEvent } from '@testing-library/react';
import ReseauxYoutube from './ReseauxYoutube';
import { getYoutube } from '../lib/api/reseauxApi';
import { serieVuesChaine, vuesPeriode } from '../lib/youtube';

jest.mock('../lib/api/reseauxApi', () => ({ getYoutube: jest.fn() }));

// Réponse de GET /admin/reseaux/youtube reconstruite depuis la base de prod le 08/12 (1er vrai relevé de 02h21) :
// 1 seul relevé, 0 abonné, vues_totales = 0, sans niveau 2, 1 Short publié le jour même.
const reel = {
  dernierReleve: '2026-12-08T01:21:49.894418Z',
  niveau2: false,
  comptes: [{ id: 3, idExterne: 'UCxxx', nom: '@mimiaoff', jours: [
    { jour: '2026-12-08', abonnes: 0, publications: 1, vuesTotales: 0 },
  ], analytique: [] }],
  videos: [{
    id: 16, idExterne: 'Y2b', type: 'short', nom: 'Short #Shorts', statut: 'PUBLIE', lien: 'https://www.youtube.com/shorts/Y2b',
    vignetteUrl: 'https://i.ytimg.com/vi/Y2b/mqdefault.jpg', publieLe: '2026-12-07T23:35:40Z', jourPublication: '2026-12-08', dureeS: 45,
    dernier: { jour: '2026-12-08', vues: 48, jaime: 2, commentaires: 0 }, precedent: null,
    jours: [{ jour: '2026-12-08', vues: 48, jaime: 2, commentaires: 0 }], analytique: [],
  }],
};

test('données réelles du 08/12 (1 relevé, 0 abonné, sans niveau 2) : pas de graphique d’un seul point, une phrase à la place', async () => {
  getYoutube.mockResolvedValue({ data: reel });
  render(<ReseauxYoutube aujourdhui="2026-12-08" />);
  expect(await screen.findByText('@mimiaoff')).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Vidéos YouTube' })).toBeInTheDocument();
  // avant le correctif : 2 graphiques d'un seul point (barre pleine largeur, courbe des abonnés vide)
  expect(screen.queryByRole('img', { name: 'Vues de la chaîne entre deux relevés' })).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: 'Abonnés de la chaîne' })).not.toBeInTheDocument();
  expect(screen.getByText('Vues de la chaîne : pas encore assez de relevés pour tracer une courbe (elle apparaîtra dès 2 jours de relevés).')).toBeInTheDocument();
  expect(screen.getByText('Abonnés de la chaîne : pas encore assez de relevés pour tracer une courbe (elle apparaîtra dès 2 jours de relevés).')).toBeInTheDocument();
  // détail de la vidéo : pas de graphique d'une barre non plus
  fireEvent.click(screen.getByRole('button', { name: 'Voir le détail' }));
  expect(screen.getByText('Pas encore assez de relevés pour tracer les vues jour par jour (la courbe apparaîtra dès 2 jours de relevés).')).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: 'Vues gagnées entre deux relevés' })).not.toBeInTheDocument();
});

// v2 (contrôle Omar du 08/12) : forme RÉELLE des données = vues_totales est un NOMBRE (0), pas null.
const releve2 = (total2, vues2 = 90, avecTotal = true) => ({
  ...reel,
  comptes: [{ ...reel.comptes[0], jours: [
    { jour: '2026-12-08', abonnes: 0, publications: 1, vuesTotales: avecTotal ? 0 : null },
    { jour: '2026-12-09', abonnes: 2, publications: 1, vuesTotales: avecTotal ? total2 : null },
  ] }],
  videos: [{ ...reel.videos[0], jours: [{ jour: '2026-12-08', vues: 48 }, { jour: '2026-12-09', vues: vues2 }] }],
});

test('règle du maximum, cas 1 : total chaîne 0 → 0, Short 48 → 90 : 90 vues (les vidéos), pas 0', () => {
  const d = releve2(0);
  expect(vuesPeriode(d, 7, '2026-12-09')).toMatchObject({ valeur: 90, depuis: null, source: 'videos' });
  expect(vuesPeriode(d, 30, '2026-12-09')).toMatchObject({ valeur: 90, depuis: null });
  const s = serieVuesChaine(d, '2026-12-09');
  expect(s.points).toEqual([{ jour: '2026-12-08', vues: 48 }, { jour: '2026-12-09', vues: 42 }]);
});

test('règle du maximum, cas 2 : total chaîne 0 → 120, Short 48 → 90 : 120 (la chaîne, vieilles vidéos comprises), rien compté deux fois', () => {
  const d = releve2(120);
  expect(vuesPeriode(d, 7, '2026-12-09')).toMatchObject({ valeur: 120, source: 'mixte' });
  const s = serieVuesChaine(d, '2026-12-09');
  expect(s.points).toEqual([{ jour: '2026-12-08', vues: 48 }, { jour: '2026-12-09', vues: 72 }]);
  expect(s.points.reduce((t, p) => t + p.vues, 0)).toBe(120); // = la tuile
  // la chaîne domine sur toute la période (vieille vidéo) → source « chaine »
  const vieille = { ...d, videos: [{ ...d.videos[0], jourPublication: '2026-11-01' }] };
  expect(vuesPeriode(vieille, 7, '2026-12-09')).toMatchObject({ valeur: 120, source: 'chaine', depuis: '2026-12-08' });
});

test('règle du maximum, cas 3 : pas de total chaîne → calcul par les vidéos inchangé', () => {
  expect(vuesPeriode(releve2(null, 90, false), 7, '2026-12-09')).toMatchObject({ valeur: 90, source: 'videos', depuis: null });
});

test('règle du maximum, cas 4 : statistiques détaillées (niveau 2) présentes → inchangé (YouTube Analytics prioritaire)', () => {
  const d = { ...releve2(0), niveau2: true, comptes: [{ ...releve2(0).comptes[0], analytique: [{ jour: '2026-12-06', vues: 7 }, { jour: '2026-12-07', vues: 5 }] }] };
  expect(vuesPeriode(d, 7, '2026-12-09')).toEqual({ valeur: 12, depuis: null, analytique: true, jusquAu: '2026-12-07', source: 'analytique' });
  expect(serieVuesChaine(d, '2026-12-09')).toMatchObject({ mode: 'jour', au: '2026-12-07' });
});

test('cas 5 + défaut 1 : au 2e relevé (vues_totales = 0), tuiles à 90, la précision ne dit pas « chaîne », les courbes apparaissent', async () => {
  getYoutube.mockResolvedValue({ data: releve2(0) });
  render(<ReseauxYoutube aujourdhui="2026-12-09" />);
  expect(await screen.findByText('@mimiaoff')).toBeInTheDocument();
  const tuile = screen.getByText('Vues 7 j').closest('.stat');
  expect(tuile).toHaveTextContent('90');
  expect(tuile).toHaveTextContent('7 derniers jours');
  expect(tuile.textContent).not.toMatch(/cha[iî]ne/i);
  expect(screen.getByRole('img', { name: 'Vues de la chaîne entre deux relevés' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Abonnés de la chaîne' })).toBeInTheDocument();
  expect(screen.queryByText(/pas encore assez de relevés/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Voir le détail' }));
  expect(screen.getByRole('img', { name: 'Vues gagnées entre deux relevés' })).toBeInTheDocument();
});

test('défaut 1 : détail d’une vidéo publiée AVANT le 1er relevé → courbe dès le 2e relevé (départ à 0, puis l’écart)', async () => {
  const d = releve2(0);
  d.videos = [{ ...d.videos[0], publieLe: '2026-11-20T10:00:00Z', jourPublication: '2026-11-20' }];
  getYoutube.mockResolvedValue({ data: d });
  render(<ReseauxYoutube aujourdhui="2026-12-09" />);
  expect(await screen.findByText('@mimiaoff')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Vues de la chaîne entre deux relevés' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Voir le détail' }));
  expect(screen.getByRole('img', { name: 'Vues gagnées entre deux relevés' })).toBeInTheDocument();
  expect(screen.queryByText(/pas encore assez de relevés/)).not.toBeInTheDocument();
  expect(screen.getAllByText(/2 relevés du 08\/12 au 09\/12 : chaque barre/)).toHaveLength(2); // chaîne + détail
});
