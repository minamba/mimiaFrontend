import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import ReseauxSociauxAdmin from './ReseauxSociauxAdmin';
import { getPubsMeta } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({ getPubsMeta: jest.fn() }));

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

test('sous-onglets : Instagram et Calendrier vides « lot suivant », X grisé « Bientôt »', async () => {
  getPubsMeta.mockResolvedValue({ data: { dernierReleve: null, essaisBase: 0, pubs: [] } });
  render(<ReseauxSociauxAdmin />);
  await screen.findByText('Aucune pub relevée pour l’instant.');
  // aucun relevé encore : bandeau rouge
  expect(screen.getByText(/Aucun relevé reçu/).className).toMatch(/rouge/);

  fireEvent.click(screen.getAllByText('X (bientôt)').find((b) => b.getAttribute('role') === 'tab'));
  expect(screen.getByText(/Bientôt : le suivi de X/).className).toMatch(/grise/);
  fireEvent.click(screen.getAllByText('Instagram').find((b) => b.getAttribute('role') === 'tab'));
  expect(screen.getByText(/arrive au lot suivant/)).toBeInTheDocument();
});
