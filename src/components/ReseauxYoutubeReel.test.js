import { render, screen, fireEvent } from '@testing-library/react';
import ReseauxYoutube from './ReseauxYoutube';
import { getYoutube } from '../lib/api/reseauxApi';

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

test('dès le 2e relevé, les deux courbes reviennent', async () => {
  const deux = {
    ...reel,
    comptes: [{ ...reel.comptes[0], jours: [
      { jour: '2026-12-08', abonnes: 0, publications: 1, vuesTotales: null }, { jour: '2026-12-09', abonnes: 2, publications: 1, vuesTotales: null },
    ] }],
    videos: [{ ...reel.videos[0], jours: [{ jour: '2026-12-08', vues: 48 }, { jour: '2026-12-09', vues: 90 }] }],
  };
  getYoutube.mockResolvedValue({ data: deux });
  render(<ReseauxYoutube aujourdhui="2026-12-09" />);
  expect(await screen.findByText('@mimiaoff')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Vues de la chaîne entre deux relevés' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Abonnés de la chaîne' })).toBeInTheDocument();
  expect(screen.queryByText(/pas encore assez de relevés/)).not.toBeInTheDocument();
});
