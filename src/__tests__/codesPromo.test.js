/**
 * CODES PROMO ET PARRAINAGE — Camara, le 05/12/2026.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CodesPromoAdmin, { resumeDuree, resumePortee } from '../components/CodesPromoAdmin';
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

const donnees = {
  codes: [
    {
      id: 7, code: 'BIENVENUE10', pourcentage: 10, duree: 'once', dureeMois: null, expireLe: null,
      portee: 'formules', formules: ['SOLO'], parentId: null, actif: true, utilisations: 3,
    },
  ],
  formules: [{ code: 'SOLO', libelle: 'Solo' }, { code: 'DUO', libelle: 'Duo' }],
  parrainage: { pourcentageFilleul: 20, pourcentageParrain: 10, actif: true },
  parrainages: [],
};

beforeEach(() => jest.clearAllMocks());

test('les résumés disent la durée et à qui le code s’adresse', () => {
  expect(resumeDuree({ duree: 'once' })).toBe('sur une facture');
  expect(resumeDuree({ duree: 'repeating', dureeMois: 3 })).toBe('pendant 3 mois');
  expect(resumeDuree({ duree: 'forever' })).toBe('sur chaque facture');
  expect(resumePortee({ portee: 'formules', formules: ['SOLO', 'DUO'] }, donnees.formules)).toBe('Solo, Duo');
  expect(resumePortee({ portee: 'parent', parentLibelle: 'Djenny L.' })).toBe('Djenny L.');
  expect(resumePortee({ portee: 'tous' })).toBe('Tous les parents');
  expect(resumePortee({ portee: 'essai' })).toBe('Les parents en essai');
});

test('l’onglet liste les codes et les réglages du parrainage', async () => {
  adminApi.getCodesPromo.mockResolvedValue({ data: donnees });
  render(<CodesPromoAdmin parents={[]} />);

  expect(await screen.findByText('BIENVENUE10')).toBeInTheDocument();
  expect(screen.getByText('-10 % sur une facture')).toBeInTheDocument();
  expect(screen.getByText('Solo')).toBeInTheDocument();
  expect(screen.getByText('3 fois')).toBeInTheDocument();
  expect(screen.getByLabelText('Réduction du filleul, sur son premier mois (%)')).toHaveValue(20);
  expect(screen.getByLabelText('Réduction du parrain, par filleul (%)')).toHaveValue(10);
});

test('les pourcentages du parrainage s’enregistrent', async () => {
  adminApi.getCodesPromo.mockResolvedValue({ data: donnees });
  adminApi.reglerParrainage.mockResolvedValue({ data: { pourcentageFilleul: 15, pourcentageParrain: 5, actif: true } });
  render(<CodesPromoAdmin parents={[]} />);

  fireEvent.change(await screen.findByLabelText('Réduction du filleul, sur son premier mois (%)'), { target: { value: '15' } });
  fireEvent.change(screen.getByLabelText('Réduction du parrain, par filleul (%)'), { target: { value: '5' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Enregistrer' })[0]);

  await waitFor(() => expect(adminApi.reglerParrainage).toHaveBeenCalledWith(15, 5));
  expect(await screen.findByText('Enregistré : le parrainage est ouvert.')).toBeInTheDocument();
});

test('un nouveau code part avec son titre, son pourcentage et sa portée', async () => {
  adminApi.getCodesPromo.mockResolvedValue({ data: { ...donnees, codes: [] } });
  adminApi.enregistrerCodePromo.mockResolvedValue({ data: {} });
  render(<CodesPromoAdmin parents={[]} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Nouveau code' }));
  fireEvent.change(screen.getByLabelText('Titre du code'), { target: { value: 'noel20' } });
  fireEvent.change(screen.getByLabelText('Réduction (%)'), { target: { value: '20' } });
  fireEvent.click(screen.getByLabelText('Certaines formules'));
  fireEvent.click(screen.getByLabelText('Duo'));
  fireEvent.click(screen.getAllByRole('button', { name: 'Enregistrer' })[1]);

  await waitFor(() => expect(adminApi.enregistrerCodePromo).toHaveBeenCalled());
  expect(adminApi.enregistrerCodePromo.mock.calls[0][0]).toMatchObject({
    id: 0, code: 'NOEL20', pourcentage: 20, duree: 'once', portee: 'formules', formules: ['DUO'], parentId: null,
  });
});

test('l’erreur du serveur s’affiche dans le formulaire', async () => {
  adminApi.getCodesPromo.mockResolvedValue({ data: { ...donnees, codes: [] } });
  adminApi.enregistrerCodePromo.mockRejectedValue({ response: { data: { message: 'Un autre code porte déjà ce nom.' } } });
  render(<CodesPromoAdmin parents={[]} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Nouveau code' }));
  fireEvent.change(screen.getByLabelText('Titre du code'), { target: { value: 'X10' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Enregistrer' })[1]);

  expect(await screen.findByText('Un autre code porte déjà ce nom.')).toBeInTheDocument();
});

test('Mon forfait montre le code de parrainage quand le parrainage est ouvert', async () => {
  abonnementApi.getParrainage.mockResolvedValue({
    data: { actif: true, code: 'CAMILLE-7K2M', pourcentageFilleul: 20, pourcentageParrain: 10, filleuls: 2, reductionEnAttente: 10 },
  });
  render(<ParrainageEtCode />);

  expect(await screen.findByText('CAMILLE-7K2M')).toBeInTheDocument();
  expect(screen.getByText(/2 parents parrainés\./)).toBeInTheDocument();
  expect(screen.getByText(/10 % de réduction attendent/)).toBeInTheDocument();
});

test('parrainage éteint : pas de bloc, mais le champ du code promo reste', async () => {
  abonnementApi.getParrainage.mockResolvedValue({ data: { actif: false } });
  render(<ParrainageEtCode />);

  await waitFor(() => expect(abonnementApi.getParrainage).toHaveBeenCalled());
  expect(screen.queryByText('Parrainez vos proches')).not.toBeInTheDocument();
  expect(screen.getByText('Un code promo ?')).toBeInTheDocument();
});

test('le code promo d’un abonné s’applique à sa prochaine facture, ou dit pourquoi non', async () => {
  abonnementApi.getParrainage.mockResolvedValue({ data: { actif: false } });
  abonnementApi.appliquerCode
    .mockRejectedValueOnce({ response: { data: { message: 'Vous avez déjà utilisé ce code.' } } })
    .mockResolvedValueOnce({ data: { code: 'BIENVENUE10', libelle: '-10 % sur une facture' } });
  render(<ParrainageEtCode />);

  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: 'bienvenue10' } });
  fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(await screen.findByText('Vous avez déjà utilisé ce code.')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: 'bienvenue10' } });
  fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(await screen.findByText(/Code BIENVENUE10 appliqué : -10 % sur une facture/)).toBeInTheDocument();
  expect(abonnementApi.appliquerCode).toHaveBeenCalledWith('bienvenue10');
});
