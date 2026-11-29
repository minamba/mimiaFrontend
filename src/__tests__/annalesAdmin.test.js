/**
 * L'ONGLET « LES ANNALES » (29/11/2026) : la page de l'année, les sujets à valider en tête, la validation, le lien
 * collé quand la recherche automatique échoue.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AnnalesAdmin from '../components/AnnalesAdmin';
import { chercherAnnales, getAnnales, validerAnnale } from '../lib/api/annalesApi';

jest.mock('../lib/api/annalesApi', () => ({
  getAnnales: jest.fn(),
  chercherAnnales: jest.fn(),
  genererFicheAnnale: jest.fn(),
  genererToutesFiches: jest.fn(),
  modifierFicheAnnale: jest.fn(),
  validerAnnale: jest.fn(),
  rejeterAnnale: jest.fn(),
  supprimerAnnale: jest.fn(),
  getPdfAnnale: jest.fn(),
  deposerAnnale: jest.fn(),
}));

const DONNEES = {
  anneeCible: 2026,
  travail: null,
  campagnes: [{
    annee: 2026,
    pageUrl: 'https://www.education.gouv.fr/brevet-bac-et-cap-les-sujets-des-examens-2026-504911',
    lienManuel: false,
    traiteeLe: '2026-11-29T10:00:00Z',
    sujets: 2,
  }],
  epreuves: [{ code: 'DNB_2027_MATHS', libelle: 'Brevet · Brevet de mathématiques', diplome: 'Brevet' }],
  sujets: [
    {
      id: 1, annee: 2025, epreuveCode: 'DNB_2027_FRANCAIS', epreuve: 'Brevet de français', diplome: 'Brevet',
      statut: 'VALIDEE', fiche: '## Déroulé', documents: [], source: 'page officielle', valideLe: '2026-01-10T00:00:00Z',
    },
    {
      id: 2, annee: 2026, epreuveCode: 'DNB_2027_MATHS', epreuve: 'Brevet de mathématiques', diplome: 'Brevet',
      statut: 'A_VALIDER', fiche: '## Partie 1 : automatismes', documents: [{ id: 9, nom: 'maths.pdf' }],
      source: 'page officielle',
    },
    {
      id: 3, annee: 2026, epreuveCode: 'BAC_STMG_2027_DROIT_ECO', epreuve: 'Droit et économie', diplome: 'Bac STMG',
      statut: 'A_GENERER', fiche: null, documents: [], source: 'page officielle',
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  getAnnales.mockResolvedValue({ data: DONNEES });
  validerAnnale.mockResolvedValue({});
  chercherAnnales.mockResolvedValue({});
});

test('les sujets à valider passent en tête, avec leur fiche ouverte', async () => {
  render(<AnnalesAdmin />);

  expect(await screen.findByText('1 à valider')).toBeInTheDocument();
  const titres = screen.getAllByText(/./, { selector: '.annx-sujet__titre strong' }).map((n) => n.textContent);
  expect(titres).toEqual(['Brevet de mathématiques', 'Droit et économie', 'Brevet de français']);
  expect(screen.getByLabelText('Fiche de Brevet de mathématiques')).toHaveValue('## Partie 1 : automatismes');
});

test('le filtre par diplôme ne garde que les sujets de ce diplôme', async () => {
  render(<AnnalesAdmin />);

  const filtre = await screen.findByLabelText('Diplôme');
  expect(screen.getByRole('option', { name: 'Bac STMG (1)' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Brevet (2)' })).toBeInTheDocument();

  await userEvent.selectOptions(filtre, 'Bac STMG');

  expect(screen.getByText('Droit et économie')).toBeInTheDocument();
  expect(screen.queryByText('Brevet de mathématiques', { selector: 'strong' })).not.toBeInTheDocument();
  expect(screen.getByText('1 sujet(s) affiché(s)')).toBeInTheDocument();
});

test('valider envoie la validation puis relit la page', async () => {
  render(<AnnalesAdmin />);

  await userEvent.click(await screen.findByRole('button', { name: 'Valider' }));

  expect(validerAnnale).toHaveBeenCalledWith(2);
  await waitFor(() => expect(getAnnales).toHaveBeenCalledTimes(2));
});

test('un lien collé remplace la recherche automatique', async () => {
  render(<AnnalesAdmin />);

  const champ = await screen.findByLabelText(/Lien de la page des sujets/);
  await userEvent.type(champ, 'https://www.education.gouv.fr/page-des-sujets');
  await userEvent.click(screen.getByRole('button', { name: 'Télécharger depuis ce lien' }));

  expect(chercherAnnales).toHaveBeenCalledWith(2026, 'https://www.education.gouv.fr/page-des-sujets');
});

test('#92 : une fiche coupée est signalée, ne se valide pas et sort du compte « à valider »', async () => {
  getAnnales.mockResolvedValue({
    data: {
      ...DONNEES,
      sujets: [
        ...DONNEES.sujets,
        {
          id: 4, annee: 2026, epreuveCode: 'DNB_2027_HG_EMC', epreuve: 'Brevet d’histoire-géographie', diplome: 'Brevet',
          statut: 'A_VALIDER', fiche: '## 1. Déroulé\ncroquis/schéma/fr', alerte: 'la partie « Gabarit » manque',
          documents: [], source: 'page officielle',
        },
      ],
    },
  });
  render(<AnnalesAdmin />);

  expect(await screen.findByText(/Fiche coupée \(la partie « Gabarit » manque\)/)).toBeInTheDocument();
  expect(screen.getByText('1 à valider')).toBeInTheDocument();
  const boutons = screen.getAllByRole('button', { name: 'Valider' });
  expect(boutons).toHaveLength(2);
  expect(boutons.filter((b) => b.disabled)).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Valider toutes les fiches (1)' })).toBeEnabled();
});
