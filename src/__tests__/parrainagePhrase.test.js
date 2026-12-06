/**
 * PHRASE DU PARRAINAGE (Min's 4744) : « −X % sur votre prochain mois d'abonnement », X lu des réglages — onglet
 * « Parrainage et code promo » et aide de l'admin. Exact aussi pour un parrain annuel (X % du prix MENSUEL).
 */
import { render, screen } from '@testing-library/react';
import CodesPromoAdmin from '../components/CodesPromoAdmin';
import ParrainageEtCode from '../components/ParrainageEtCode';
import * as adminApi from '../lib/api/adminApi';
import * as abonnementApi from '../lib/api/abonnementApi';

jest.mock('../lib/api/adminApi', () => ({
  getCodesPromo: jest.fn(),
  enregistrerCodePromo: jest.fn(),
  supprimerCodePromo: jest.fn(),
  reglerParrainage: jest.fn(),
}));

jest.mock('../lib/api/abonnementApi', () => ({
  appliquerCode: jest.fn(),
  getParrainage: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

test('l’onglet du parent : « −15 % sur votre prochain mois d’abonnement », plus « prochaine facture »', async () => {
  abonnementApi.getParrainage.mockResolvedValue({
    data: { actif: true, code: 'CAMILLE-7K2M', pourcentageFilleul: 10, pourcentageParrain: 15, filleuls: 0, reductionEnAttente: 0 },
  });
  const { container } = render(<ParrainageEtCode />);

  expect(await screen.findByText('−15 % sur votre prochain mois d’abonnement')).toBeInTheDocument();
  expect(screen.getByText('−10 %')).toBeInTheDocument();
  const intro = container.querySelector('.parrainage .bloc-profil__intro').textContent;
  expect(intro).not.toMatch(/prochaine facture/);
});

test('l’aide de l’admin lit le pourcentage du parrain dans les réglages', async () => {
  adminApi.getCodesPromo.mockResolvedValue({
    data: { codes: [], formules: [], parrainage: { pourcentageFilleul: 10, pourcentageParrain: 15, actif: true }, parrainages: [] },
  });
  render(<CodesPromoAdmin parents={[]} />);

  expect(await screen.findByText(/le parrain gagne −15 % sur son prochain mois d’abonnement et reçoit/)).toBeInTheDocument();
});
