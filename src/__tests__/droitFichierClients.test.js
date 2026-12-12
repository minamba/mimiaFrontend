/**
 * LE DROIT « FICHIER CLIENTS » — Min's, le 12/12/2026 : dans l'onglet Parents, le bloc « Le fichier clients »
 * n'existe que pour le super-administrateur et pour l'administrateur qui a la case cochée. Sans le droit : ni bloc,
 * ni appel à `/admin/parents/repartition` (le serveur répondrait 403 de toute façon).
 */
import { render, screen, waitFor } from '@testing-library/react';
import Admin from '../components/Admin';
import { getMesOnglets, getRepartitionParents } from '../lib/api/adminApi';

let mockAuth = { estSuperAdmin: false };
const mockEtat = () => ({
  auth: mockAuth,
  admin: {
    resume: null, serieRequetes: [], serieParents: [], serieEleves: [], serieAbonnements: [],
    parents: [], eleves: [], elevesTableau: [], granularite: 'jour', eleveFiltre: null, recherche: '',
    rechercheEleve: '', parentFiltre: null, loading: false, muting: false, error: null,
    fiche: null, ficheLoading: false, ficheError: null,
  },
  referentiel: { niveaux: [], academies: [], matieres: [] },
});

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir(mockEtat()),
}));

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useLocation: () => ({ search: '', key: 'k', pathname: '/admin', hash: '' }),
  useNavigate: () => jest.fn(),
  useParams: () => ({}),
  useSearchParams: () => [new URLSearchParams(), jest.fn()],
}));

// Toute l'API d'administration répond « vide », sauf les deux appels qui comptent ici.
jest.mock('../lib/api/adminApi', () => {
  const getMesOnglets = jest.fn();
  const getRepartitionParents = jest.fn();
  return new Proxy({ __esModule: true }, {
    get: (cible, nom) => {
      if (nom === 'getMesOnglets') return getMesOnglets;
      if (nom === 'getRepartitionParents') return getRepartitionParents;
      if (nom in cible) return cible[nom];
      return () => Promise.resolve({ data: [] });
    },
  });
});

const REPARTITION = { total: 4, essais: 1, offerts: 0, enPause: 0, resilies: 0, jamaisAbonnes: 1, forfaits: [{ code: 'starter', libelle: 'Starter', mensuel: 2, annuel: 0, total: 2 }] };

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.setItem('mimia-admin-onglet', 'parents');
  getRepartitionParents.mockResolvedValue({ data: REPARTITION });
});

it('sans le droit : ni bloc, ni appel au serveur', async () => {
  mockAuth = { estSuperAdmin: false };
  getMesOnglets.mockResolvedValue({ data: { onglets: ['parents', 'cout', 'revenu'] } });

  render(<Admin />);

  await waitFor(() => expect(getMesOnglets).toHaveBeenCalled());
  await waitFor(() => expect(document.querySelector('.cout-total')).toBeInTheDocument());
  expect(screen.queryByText('Le fichier clients')).not.toBeInTheDocument();
  expect(getRepartitionParents).not.toHaveBeenCalled();
});

it('avec le droit : le bloc s’affiche', async () => {
  mockAuth = { estSuperAdmin: false };
  getMesOnglets.mockResolvedValue({ data: { onglets: ['parents', 'fichier_clients'] } });

  render(<Admin />);

  expect(await screen.findByText('Le fichier clients')).toBeInTheDocument();
  expect(getRepartitionParents).toHaveBeenCalledTimes(1);
});

it('le super-administrateur le voit toujours', async () => {
  mockAuth = { estSuperAdmin: true };
  getMesOnglets.mockResolvedValue({ data: { onglets: ['parents'] } });

  render(<Admin />);

  expect(await screen.findByText('Le fichier clients')).toBeInTheDocument();
});
