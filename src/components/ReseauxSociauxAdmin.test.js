import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import ReseauxSociauxAdmin from './ReseauxSociauxAdmin';
import { getCalendrier, getInstagram, getPubsMeta, getYoutube } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({
  getPubsMeta: jest.fn(), getInstagram: jest.fn(), getYoutube: jest.fn(),
  getCalendrier: jest.fn(),
  ajouterPublication: jest.fn(), modifierPublication: jest.fn(), importerCalendrier: jest.fn(),
}));

const jour = (j, depense, impressions, clicsLien, essaisMeta) => ({
  jour: j, depense, impressions, clicsLien, vues3s: 0, essaisMeta, abonnementsMeta: 0, portee: 0, mesure: true,
});

const reponse = {
  dernierReleve: new Date(Date.now() - 2 * 3600000).toISOString(),
  essaisBase: 3,
  pubs: [
    {
      id: 1, idExterne: '111', nom: 'Pub maman', statut: 'ACTIVE', vignetteUrl: null, compte: 'act_9',
      campagne: { id: 10, nom: 'Campagne 1', statut: 'ACTIVE' }, ensemble: { id: 20, nom: 'Broad', statut: 'ACTIVE' },
      pastille: { code: 'rouge', jeu: 'B', raison: 'Sous les seuils (repli CTR/CPC) : CTR lien 0,50 %', tendance: null },
      jours: [jour('2026-12-01', 10, 1000, 10, 1), jour('2026-12-02', 0, 0, 0, 0)],
    },
    {
      id: 2, idExterne: '222', nom: 'Pub papa', statut: 'PAUSED', vignetteUrl: null, compte: 'act_9',
      campagne: { id: 10, nom: 'Campagne 1', statut: 'ACTIVE' }, ensemble: null,
      jours: [jour('2026-12-01', 5, 1000, 0, 0)],
    },
  ],
};

beforeAll(() => {
  // Graphique observe sa taille dans certains écrans : rien à mesurer dans jsdom.
  window.ResizeObserver = window.ResizeObserver || class { observe() {} disconnect() {} unobserve() {} };
});

test('Pubs Meta : tuiles, tableau par campagne, « — » sans essai, courbe au clic, bandeau du relevé', async () => {
  getPubsMeta.mockResolvedValue({ data: reponse });
  render(<ReseauxSociauxAdmin />);

  await screen.findByText('Pub maman');
  expect(getPubsMeta).toHaveBeenCalled();

  // tuiles : 15 € dépensés, 3 essais en base, 5 € par essai (15 ÷ 3)
  const tuiles = document.querySelector('.reseaux__tuiles');
  expect(within(tuiles).getAllByText(/^15,00\s€$/)).toHaveLength(1);
  expect(within(tuiles).getByText('3')).toBeInTheDocument();
  expect(within(tuiles).getByText(/^5,00\s€$/)).toBeInTheDocument();

  // regroupé par campagne ; la pub sans essai Meta a un coût par essai « — »
  expect(screen.getByText(/Campagne : Campagne 1/)).toBeInTheDocument();
  const lignePapa = screen.getByText('Pub papa').closest('tr');
  expect(within(lignePapa).getByText('En pause')).toBeInTheDocument();
  expect(within(lignePapa).getAllByText('—').length).toBeGreaterThanOrEqual(2); // essais base + coût par essai
  expect(within(lignePapa).queryByText(/∞/)).toBeNull();

  // bandeau : relevé récent, pas rouge
  const bandeau = screen.getByText(/^Dernier relevé :/);
  expect(bandeau.className).not.toMatch(/rouge/);

  // clic sur une pub → sa courbe et le lien vers le Gestionnaire de pubs
  fireEvent.click(screen.getByText('Pub maman'));
  await waitFor(() => expect(screen.getByText('Voir dans le Gestionnaire de pubs')).toBeInTheDocument());
  expect(screen.getByText('Voir dans le Gestionnaire de pubs').getAttribute('href'))
    .toBe('https://adsmanager.facebook.com/adsmanager/manage/ads?act=9&selected_ad_ids=111');
});

test('pastilles d’Othman, garde-fous, filtre par campagne', async () => {
  const autre = {
    id: 3, idExterne: '333', nom: 'Pub interaction', statut: 'ACTIVE', vignetteUrl: null, compte: 'act_9',
    campagne: { id: 11, nom: 'Interaction Q1 devoirs', statut: 'ACTIVE' }, ensemble: null,
    pastille: { code: 'hors_seuils', jeu: null, raison: 'Campagne d’interaction', tendance: null },
    jours: [jour('2026-12-01', 2, 500, 5, 0)],
  };
  const papa = { ...reponse.pubs[1], pastille: { code: 'trop_tot', jeu: 'B', raison: 'Trop tôt', tendance: 'vert' } };
  getPubsMeta.mockResolvedValue({ data: { ...reponse, suivi: { 10: 'B' }, pubs: [reponse.pubs[0], papa, autre] } });
  render(<ReseauxSociauxAdmin />);
  await screen.findByText('Pub maman');

  const maman = screen.getByText('Pub maman').closest('tr');
  expect(within(maman).getByText('🔴 Sous les seuils').getAttribute('title')).toMatch(/CTR lien 0,50/);
  expect(within(screen.getByText('Pub papa').closest('tr')).getByText('⚪ Trop tôt (tendance 🟢)')).toBeInTheDocument();
  expect(screen.getByText(/jeu B \(suivi pas fiable/)).toBeInTheDocument();
  // règle de Min's : l'écran ne propose jamais de couper ni de mettre en pause une pub
  expect(document.body.textContent).not.toMatch(/coupe|couper|mettre en pause|garde-fou/i);

  // filtre : seulement la campagne d'interaction → 2 € dépensés, coût par essai « — », essais base « toutes campagnes »
  fireEvent.change(screen.getByLabelText('Campagne'), { target: { value: '11' } });
  expect(screen.queryByText('Pub maman')).toBeNull();
  expect(screen.getByText('Pub interaction')).toBeInTheDocument();
  expect(within(document.querySelector('.reseaux__tuiles')).getByText(/^2,00\s€$/)).toBeInTheDocument();
  expect(screen.getByText('comptés en base, toutes campagnes')).toBeInTheDocument();
});

test('Instagram : abonnés, publications, gain du jour au clic, « — » si non fourni, stories à part', async () => {
  getPubsMeta.mockResolvedValue({ data: { dernierReleve: null, essaisBase: 0, pubs: [] } });
  getInstagram.mockResolvedValue({
    data: {
      dernierReleve: new Date(Date.now() - 3600000).toISOString(),
      comptes: [{ id: 1, idExterne: '1784', nom: '@mimiaoff', jours: [{ jour: '2026-12-05', abonnes: 300 }, { jour: '2026-12-07', abonnes: 321 }] }],
      publications: [
        {
          id: 7, idExterne: 'M1', type: 'reel', nom: 'Reel devoirs', lien: 'https://www.instagram.com/reel/x/', vignetteUrl: null,
          publieLe: '2026-12-05T09:00:00Z', jourPublication: '2026-12-05',
          jours: [
            { jour: '2026-12-05', vues: 100, portee: 80, jaime: 5, commentaires: 1, enregistrements: null, partages: 0, dureeMoyenneVueMs: 4200, tauxPassage: null },
            { jour: '2026-12-07', vues: 250, portee: 150, jaime: 9, commentaires: 1, enregistrements: null, partages: 2, dureeMoyenneVueMs: 4300, tauxPassage: null },
          ],
        },
        { id: 8, idExterne: 'S1', type: 'story', nom: 'Story', lien: null, vignetteUrl: null, publieLe: '2026-12-07T08:00:00Z', jourPublication: '2026-12-07', jours: [] },
      ],
    },
  });
  render(<ReseauxSociauxAdmin />);
  fireEvent.click(screen.getByRole('tab', { name: 'Instagram' }));
  await screen.findByText('Reel devoirs');

  const tuiles = document.querySelector('.reseaux__tuiles');
  expect(within(tuiles).getByText('@mimiaoff')).toBeInTheDocument();
  expect(within(tuiles).getByText('321')).toBeInTheDocument();
  expect(within(tuiles).getByText('+21')).toBeInTheDocument();

  const ligne = screen.getByText('Reel devoirs').closest('tr');
  expect(within(ligne).getByText('250')).toBeInTheDocument();
  expect(within(ligne).getByText('4,3 s')).toBeInTheDocument();
  expect(within(ligne).getAllByText('—').length).toBe(2); // enregistrements + taux de passage : non fournis, jamais 0
  expect(screen.getByRole('table', { name: 'Stories Instagram' })).toBeInTheDocument();

  fireEvent.click(screen.getByText('Reel devoirs'));
  const detail = await screen.findByRole('table', { name: 'Jour par jour' });
  expect(within(detail).getByText('+100')).toBeInTheDocument(); // jour de publication : gain = total
  expect(within(detail).getByText('+150 (2 j)')).toBeInTheDocument(); // relevé du 06 manquant
});

test('sous-onglets : Calendrier (lot 3), X grisé « Bientôt », YouTube actif', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  getYoutube.mockResolvedValue({ data: { dernierReleve: null, niveau2: false, comptes: [], videos: [] } });
  getPubsMeta.mockResolvedValue({ data: { dernierReleve: null, essaisBase: 0, pubs: [] } });
  render(<ReseauxSociauxAdmin />);
  await screen.findByText('Aucune pub relevée pour l’instant.');
  // aucun relevé encore : bandeau rouge
  expect(screen.getByText(/Aucun relevé reçu/).className).toMatch(/rouge/);

  fireEvent.click(screen.getByRole('tab', { name: 'X (bientôt)' }));
  expect(screen.getByText(/Bientôt : le suivi de X/).className).toMatch(/grise/);
  fireEvent.click(screen.getByRole('tab', { name: 'YouTube' }));
  expect(await screen.findByText('Aucune vidéo YouTube relevée pour l’instant.')).toBeInTheDocument();
  expect(screen.queryByText(/Bientôt : le suivi de YouTube/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Calendrier' }));
  expect(await screen.findByText('Aucune publication prévue sur cette période.')).toBeInTheDocument();
});
