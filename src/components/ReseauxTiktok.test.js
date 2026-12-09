import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ReseauxTiktok, { NON_FOURNI_TIKTOK, taux } from './ReseauxTiktok';
import { actualiserLive, autoriserTiktok } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({ actualiserLive: jest.fn(), autoriserTiktok: jest.fn() }));

const REMPLI = {
  etat: 'direct', dernierReleve: new Date().toISOString(), complet: true, source: 'direct',
  compte: { nom: 'mimia', abonnes: 1200, abonnements: 3, jaimeTotal: 9000, videos: 3 },
  periode: { nbVideos: 2, vues: 1500, jaime: 110, commentaires: 15, partages: 15, engagement: 0.0933 },
  videos: [
    { id: 'V1', titre: 'Révisions', publieLe: '2026-12-08T11:00:00Z', vues: 1000, jaime: 80, commentaires: 10, partages: 10, engagement: 0.1, lien: 'https://www.tiktok.com/@mimia/video/V1', dansPeriode: true },
    { id: 'V2', titre: 'Maths en 30 s', publieLe: '2026-12-06T11:00:00Z', vues: 500, jaime: 30, commentaires: 5, partages: 5, engagement: 0.08, dansPeriode: true },
    { id: 'V3', titre: 'Vieille', publieLe: '2026-10-30T11:00:00Z', vues: 9000, jaime: 900, commentaires: 90, partages: 90, engagement: 0.12, dansPeriode: false },
  ],
};

beforeEach(() => jest.clearAllMocks());

test('rempli : tuiles de la période, j’aime totaux, tableau sans la vidéo hors période, ligne « ne fournit pas »', async () => {
  actualiserLive.mockResolvedValue({ data: REMPLI });
  render(<ReseauxTiktok />);
  await screen.findByText('Taux d’engagement');
  expect(actualiserLive).toHaveBeenCalledWith('tiktok', false, expect.objectContaining({ du: expect.any(String), au: expect.any(String) }));
  expect(screen.getByText('9,3 %')).toBeInTheDocument();
  expect(screen.getByText('J’aime totaux du compte')).toBeInTheDocument();
  expect(screen.getByText(/9\s000/)).toBeInTheDocument();
  expect(screen.getByText('Révisions')).toBeInTheDocument();
  expect(screen.queryByText('Vieille')).not.toBeInTheDocument();
  expect(screen.getByText((t) => t.includes(NON_FOURNI_TIKTOK))).toBeInTheDocument();
  expect(screen.queryByText('Connecter TikTok')).not.toBeInTheDocument();
});

test('période « Depuis le lancement » : nouvelle lecture sans bornes', async () => {
  actualiserLive.mockResolvedValue({ data: REMPLI });
  render(<ReseauxTiktok />);
  await screen.findByText('Taux d’engagement');
  fireEvent.click(screen.getByText('Depuis le lancement'));
  await waitFor(() => expect(actualiserLive).toHaveBeenLastCalledWith('tiktok', false, {}));
});

test('non connecté : message et bouton « Connecter TikTok » qui part vers TikTok', async () => {
  actualiserLive.mockResolvedValue({ data: { etat: 'a_reconnecter', raison: 'TikTok n’est pas encore connecté.', compte: null, videos: [], periode: {} } });
  autoriserTiktok.mockResolvedValue({ data: { url: 'https://www.tiktok.com/v2/auth/authorize/?x=1' } });
  const assign = jest.fn();
  const avant = window.location;
  delete window.location;
  window.location = { ...avant, assign };
  render(<ReseauxTiktok />);
  fireEvent.click(await screen.findByText('Connecter TikTok'));
  expect(screen.getAllByText(/TikTok n’est pas encore connecté/)).toHaveLength(1); // message une seule fois
  expect(screen.queryByRole('status')).not.toBeInTheDocument();                      // pas de bandeau qui répète
  expect(screen.queryByRole('group', { name: 'Période' })).not.toBeInTheDocument();  // pas de boutons de période
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://www.tiktok.com/v2/auth/authorize/?x=1'));
  window.location = avant;
});

test('jeton retiré : « Reconnecter TikTok » ; injoignable : dernières valeurs et mention', async () => {
  actualiserLive.mockResolvedValueOnce({ data: { etat: 'a_reconnecter', raison: 'La connexion TikTok a expiré ou a été retirée : reconnecter TikTok.', compte: null, videos: [], periode: {} } });
  const { unmount } = render(<ReseauxTiktok />);
  expect(await screen.findByText('Reconnecter TikTok')).toBeInTheDocument();
  unmount();

  actualiserLive.mockResolvedValue({ data: { ...REMPLI, etat: 'repli', raison: 'TikTok n’a pas répondu en 8 s.', source: 'base' } });
  render(<ReseauxTiktok />);
  expect(await screen.findByText(/TikTok injoignable pour l’instant/)).toBeInTheDocument();
  expect(screen.getByText('Révisions')).toBeInTheDocument();
});

test('direct avec avertissement (jeton non enregistré) : chiffres affichés et message', async () => {
  actualiserLive.mockResolvedValue({ data: { ...REMPLI, raison: 'Nouveau jeton TikTok non enregistré sur le serveur : il sera perdu au prochain redémarrage (reconnecter TikTok si besoin).' } });
  render(<ReseauxTiktok />);
  expect(await screen.findByText(/jeton TikTok non enregistré/)).toBeInTheDocument();
  expect(screen.getByText('Révisions')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Période' })).toBeInTheDocument();
});

test('taux : format français, absent = tiret', () => {
  expect(taux(0.0933)).toBe('9,3 %');
  expect(taux(null)).toBe('—');
});
