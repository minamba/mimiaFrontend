/**
 * RECO 4 (Min's, 07/12/2026) — le bandeau « Vos enfants » d'un parent en essai
 * et l'encart « Votre formule Essai couvre 1 enfant… » masqué.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ResteForfait from '../components/ResteForfait';
import ListeEleves from '../components/ListeEleves';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, state, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useNavigate: () => () => {},
}));

let mockEleves = [];
let mockCapacite = null;
let mockQuota = null;

jest.mock('react-redux', () => ({
  useSelector: (selecteur) => selecteur({
    eleves: { liste: mockEleves, loading: false, error: null },
    auth: { estAdmin: false },
  }),
  useDispatch: () => () => {},
}));

jest.mock('../lib/actions/elevesActions', () => ({
  chargerEleves: () => ({ type: 'test/charger' }),
  selectionnerEleve: () => ({ type: 'test/selectionner' }),
}));

jest.mock('../lib/api/abonnementApi', () => ({
  getCapaciteEnfants: () => Promise.resolve({ data: mockCapacite }),
  getMonQuota: () => Promise.resolve(mockQuota ? { status: 200, data: mockQuota } : { status: 204, data: '' }),
}));

jest.mock('../lib/api/elevesApi', () => ({
  getCodeEleve: () => Promise.resolve({ data: { code: 'K7P2QX', suspendu: false } }),
}));

const ESSAI = {
  offreLibelle: 'Essai', estEssai: true, minutesAllouees: 30, minutesRestantes: 30, partConsommee: 0, enPause: false,
  enfants: [{ eleveId: 7 }],
};
const ABONNE = { offreLibelle: 'Famille', estEssai: false, minutesRestantes: 1424, partConsommee: 0.01, enfants: [] };
const PLEIN_ESSAI = { actuels: 1, maximum: 1, peutAjouter: false, droitRetire: false, offreLibelle: 'Essai' };
const ENFANT = { id: 7, prenom: 'Léa', niveauLibelle: '4e', age: 13, derniereActivite: null };

beforeEach(() => {
  mockEleves = [];
  mockCapacite = null;
  mockQuota = null;
});

describe('Reco 4 — bandeau', () => {
  test('essai avec du temps : Essai gratuit + Lancer le 1er cours vers les matières de l’enfant unique', async () => {
    mockQuota = ESSAI;
    render(<ResteForfait />);

    const bouton = await screen.findByRole('link', { name: /Lancer le 1er cours/ });
    expect(bouton).toHaveAttribute('href', '/eleves/7/matieres');
    expect(screen.getByText('Essai gratuit')).toBeInTheDocument();
    expect(screen.getByText('30 min offertes · sans engagement')).toBeInTheDocument();
    expect(screen.getByText('Vous choisirez une formule seulement si vous continuez.')).toBeInTheDocument();
    expect(screen.queryByText(/Voir mon forfait/)).toBeNull();
    expect(screen.queryByText(/carte bancaire/i)).toBeNull();
  });

  test('essai, plusieurs enfants : le bouton mène à /eleves', async () => {
    mockQuota = { ...ESSAI, enfants: [{ eleveId: 7 }, { eleveId: 8 }] };
    render(<ResteForfait />);
    expect(await screen.findByRole('link', { name: /Lancer le 1er cours/ })).toHaveAttribute('href', '/eleves');
  });

  // Remplacé le 12/12/2026 (bandeau d'essai refait, point d) : la carte « Essai terminé » au lieu de « Voir mon forfait ».
  test('essai épuisé : carte Essai terminé + Choisir sa formule, pas de 1er cours', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 0, partConsommee: 1 };
    render(<ResteForfait />);
    expect(await screen.findByRole('link', { name: /Choisir sa formule/ })).toHaveAttribute('href', '/tarifs');
    expect(screen.queryByText(/Voir mon forfait/)).toBeNull();
    expect(screen.queryByText(/Lancer le 1er cours/)).toBeNull();
  });

  test('abonné et pause : bandeau inchangé', async () => {
    mockQuota = ABONNE;
    const { unmount } = render(<ResteForfait />);
    expect(await screen.findByRole('link', { name: /Famille.*Voir mon forfait/ })).toHaveClass('reste-forfait--normal');
    unmount();

    mockQuota = { ...ABONNE, enPause: true };
    render(<ResteForfait />);
    expect(await screen.findByRole('link', { name: /en pause.*Voir mon forfait/ })).toBeInTheDocument();
    expect(screen.queryByText(/Essai gratuit/)).toBeNull();
  });
});

describe('Reco 4 — encart de formule sur « Vos enfants »', () => {
  test('essai, 1 enfant : encart masqué, il revient au clic sur « Ajouter un enfant »', async () => {
    mockEleves = [ENFANT];
    mockCapacite = PLEIN_ESSAI;
    mockQuota = ESSAI;
    render(<ListeEleves />);

    const tuile = await screen.findByRole('button', { name: /Ajouter un enfant/ });
    expect(screen.queryByText(/Votre formule Essai couvre/)).toBeNull();

    fireEvent.click(tuile);
    expect(await screen.findByText(/Votre formule Essai couvre 1 enfant/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir les formules' })).toHaveAttribute('href', '/tarifs');
  });

  test('essai qui dépasse la formule : encart affiché', async () => {
    mockEleves = [ENFANT, { ...ENFANT, id: 8, prenom: 'Tom' }];
    mockCapacite = { ...PLEIN_ESSAI, actuels: 2 };
    mockQuota = { ...ESSAI, enfants: [{ eleveId: 7 }, { eleveId: 8 }] };
    render(<ListeEleves />);
    await screen.findByRole('link', { name: /Lancer le 1er cours/ });
    expect(screen.getByText(/Votre formule Essai couvre 1 enfant, et vous en avez 2/)).toBeInTheDocument();
  });

  test('formule payante pleine : encart toujours affiché', async () => {
    mockEleves = [ENFANT];
    mockCapacite = { ...PLEIN_ESSAI, offreLibelle: 'Solo' };
    mockQuota = { ...ABONNE, offreLibelle: 'Solo' };
    render(<ListeEleves />);
    await screen.findByRole('link', { name: /Voir mon forfait/ });
    expect(screen.getByText(/Votre formule Solo couvre 1 enfant/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ajouter un enfant/ })).toBeNull();
  });

  // Remplacé le 12/12/2026 (point d) : l'encart « formule plus large » est masqué, la carte Essai terminé le remplace.
  test('essai épuisé : encart masqué, carte Essai terminé', async () => {
    mockEleves = [ENFANT];
    mockCapacite = PLEIN_ESSAI;
    mockQuota = { ...ESSAI, minutesRestantes: 0, partConsommee: 1 };
    render(<ListeEleves />);
    expect(await screen.findByText('Essai terminé : Léa a utilisé ses 30 minutes offertes')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/Votre formule Essai couvre 1 enfant/)).toBeNull());
  });
});
