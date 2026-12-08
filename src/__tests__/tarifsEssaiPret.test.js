/**
 * L'ESSAI PRÊT SUR /tarifs — Min's, 08/12/2026 (bilan Clarity du midi, proposition 1).
 * Parent en essai actif dont l'enfant n'a pas encore fait de cours : la carte « Votre essai est prêt · Lancer le
 * 1er cours → » passe AU-DESSUS des formules (même destination que le bandeau « Vos enfants »). Tous les autres
 * cas : page strictement inchangée (carte « Essayez d'abord » sous les formules).
 */
import { render, screen, waitFor } from '@testing-library/react';
import Tarifs from '../components/Tarifs';

const mockEtat = { auth: { authentifie: false } };

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  // eslint-disable-next-line jsx-a11y/anchor-has-content
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}), { virtual: true });
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (f) => f(mockEtat),
}));
jest.mock('../lib/actions/authActions', () => ({ login: () => ({ type: 'LOGIN' }) }));
jest.mock('../lib/storage/modeTest', () => ({
  useConseillereOrientation: () => false,
  useDesJeuxOuverts: () => false,
  useEssaisOuverts: () => true,
  useFichesRevision: () => false,
  useOffreLancement: () => ({ active: false }),
  usePodcasts: () => false,
}));
jest.mock('../lib/api/abonnementApi', () => ({
  getOffres: jest.fn(),
  getMonQuota: jest.fn(),
  souscrire: jest.fn(),
  verifierCode: jest.fn(),
}));

const api = require('../lib/api/abonnementApi');

const ESSAI = { code: 'ESSAI', libelle: 'Essai', estEssai: true, heuresPot: 0.5, joursValidite: 0 };
const SOLO = { code: 'SOLO', libelle: 'Solo', prixMensuelCentimes: 3990, prixAnnuelCentimes: 43890, heuresPot: 10 };
const DUO = { code: 'DUO', libelle: 'Duo', prixMensuelCentimes: 6990, prixAnnuelCentimes: 76890, heuresPot: 20, nombreEnfantsMax: 2 };

const quotaEssai = (enfants, consommees = 0) => ({
  offreCode: 'ESSAI',
  estEssai: true,
  enPause: false,
  minutesAllouees: 30,
  minutesConsommees: consommees,
  minutesRestantes: 30 - consommees,
  enfants,
});

const cartePret = () => document.querySelector('.tarif-essai--pret');
const carteBas = () => document.querySelector('.tarif-essai:not(.tarif-essai--pret)');
const grille = () => document.querySelector('.tarifs');

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockEtat.auth.authentifie = false;
  window.scrollTo = jest.fn();
  api.getOffres.mockResolvedValue({ data: { formules: [ESSAI, SOLO, DUO], recharges: [] } });
  api.getMonQuota.mockResolvedValue({ data: '' });
});

const afficher = async () => {
  render(<Tarifs />);
  await screen.findByText(/Une équipe pédagogique pour/);
  if (mockEtat.auth.authentifie) await waitFor(() => expect(api.getMonQuota).toHaveBeenCalled());
  // Laisser le quota arriver avant de juger l'absence de la carte.
  await new Promise((r) => setTimeout(r, 0));
};

const inchangee = () => {
  expect(cartePret()).toBeNull();
  expect(carteBas()).not.toBeNull();
  expect(carteBas().textContent).toMatch(/Essayez d'abord/);
  // Toujours sous les formules.
  expect(grille().compareDocumentPosition(carteBas()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
};

test('visiteur non connecté : inchangé', async () => {
  await afficher();
  inchangee();
  expect(carteBas().querySelector('button').textContent).toMatch(/Commencer l'essai/);
});

test('parent sans essai ni abonnement : inchangé', async () => {
  mockEtat.auth.authentifie = true;
  await afficher();
  inchangee();
});

test('parent en essai, 0 enfant : inchangé', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: quotaEssai([]) });
  await afficher();
  inchangee();
  await waitFor(() => expect(carteBas().querySelector('button')).toBeDisabled());
});

test('parent en essai, enfant sans cours : carte en haut, prénom, lien du 1er cours', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: quotaEssai([{ eleveId: 42, prenom: 'Léa', minutesConsommees: 0 }]) });
  await afficher();
  await waitFor(() => expect(cartePret()).not.toBeNull());

  expect(cartePret().textContent).toMatch(/Votre essai est prêt/);
  expect(cartePret().textContent).toMatch(/30 min offertes pour Léa\./);
  expect(cartePret().textContent).toMatch(/Lancez d'abord son 1er cours : vous choisirez une formule seulement si vous continuez\./);
  const lien = cartePret().querySelector('a.tarif-essai__bouton');
  expect(lien.textContent).toMatch(/Lancer le 1er cours/);
  // Même destination que le bandeau « Vos enfants » (destinationPremierCours).
  expect(lien.getAttribute('href')).toBe('/eleves/42/matieres');

  // Au-dessus des formules, sous le choix du rythme ; les formules sont toutes là.
  expect(cartePret().compareDocumentPosition(grille()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(document.querySelector('.rythme').compareDocumentPosition(cartePret()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(grille().querySelectorAll('.tarif')).toHaveLength(2);
  // Une seule carte d'essai : celle du bas a monté. Aucun prix ni « sans carte bancaire » ajouté.
  expect(document.querySelectorAll('.tarif-essai')).toHaveLength(1);
  expect(cartePret().textContent).not.toMatch(/€|carte bancaire|remise/i);
});

test('plusieurs enfants sans cours : « votre enfant » et « Mes enfants »', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({
    data: quotaEssai([
      { eleveId: 1, prenom: 'Léa', minutesConsommees: 0 },
      { eleveId: 2, prenom: 'Tom', minutesConsommees: 0 },
    ]),
  });
  await afficher();
  await waitFor(() => expect(cartePret()).not.toBeNull());
  expect(cartePret().textContent).toMatch(/30 min offertes pour votre enfant\./);
  expect(cartePret().querySelector('a').getAttribute('href')).toBe('/eleves');
});

test('parent en essai, enfant avec cours (essai entamé) : inchangé', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: quotaEssai([{ eleveId: 42, prenom: 'Léa', minutesConsommees: 12 }], 12) });
  await afficher();
  inchangee();
  await waitFor(() => expect(carteBas().querySelector('button')).toBeDisabled());
  expect(carteBas().querySelector('button').textContent).toMatch(/Votre essai est en cours/);
});

test('essai en pause : inchangé', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({ data: { ...quotaEssai([{ eleveId: 42, prenom: 'Léa', minutesConsommees: 0 }]), enPause: true } });
  await afficher();
  inchangee();
});

test('abonné : inchangé', async () => {
  mockEtat.auth.authentifie = true;
  api.getMonQuota.mockResolvedValue({
    data: {
      offreCode: 'SOLO', estEssai: false, enPause: false, minutesAllouees: 600, minutesConsommees: 0, minutesRestantes: 600,
      enfants: [{ eleveId: 42, prenom: 'Léa', minutesConsommees: 0 }],
    },
  });
  await afficher();
  inchangee();
  await waitFor(() => expect(carteBas().querySelector('button')).toBeDisabled());
  expect(carteBas().querySelector('button').textContent).toMatch(/Vous avez déjà un abonnement/);
});
