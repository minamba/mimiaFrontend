/**
 * « /connexion » (28/11/2026) — un parent (akisa77) a confirmé son adresse et n'a jamais eu de fiche : le lien du
 * courriel ouvrait un onglet neuf, renvoyé sur l'accueil public, déconnecté. Cette page lance la connexion toute seule,
 * et mène à la page `?suite=` (le courriel de bienvenue vise « /eleves/nouveau »), jamais à une adresse extérieure.
 */

import { render, screen } from '@testing-library/react';
import ConnexionAuto, { suiteValide } from '../components/ConnexionAuto';
import { AUTH_LOGIN_REQUEST } from '../lib/actions/authActions';

let mockEtat;
let mockRecherche;
const mockDispatch = jest.fn();

jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (choisir) => choisir(mockEtat),
}));

jest.mock('react-router-dom', () => ({
  Navigate: ({ to }) => <p>vers {to}</p>,
  useSearchParams: () => [new URLSearchParams(mockRecherche)],
}));

const CLE = 'mimia-retour-apres-connexion';

beforeEach(() => {
  mockDispatch.mockClear();
  sessionStorage.clear();
  mockRecherche = '';
  mockEtat = { auth: { authentifie: false, loading: false, error: null } };
});

describe('ConnexionAuto', () => {
  it('lance la connexion toute seule, une seule fois, sans rien retenir sans suite', () => {
    const { rerender } = render(<ConnexionAuto />);
    rerender(<ConnexionAuto />);

    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(mockDispatch.mock.calls[0][0].type).toBe(AUTH_LOGIN_REQUEST);
    expect(sessionStorage.getItem(CLE)).toBeNull();
    expect(screen.getByText('Connexion à votre espace…')).toBeInTheDocument();
  });

  it('retient la page de suite pour Callback (le lien du courriel de bienvenue)', () => {
    mockRecherche = 'suite=%2Feleves%2Fnouveau';
    render(<ConnexionAuto />);

    expect(sessionStorage.getItem(CLE)).toBe('/eleves/nouveau');
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('refuse une suite extérieure : connexion lancée, rien de retenu', () => {
    mockRecherche = 'suite=%2F%2Fpirate.example';
    render(<ConnexionAuto />);

    expect(sessionStorage.getItem(CLE)).toBeNull();
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('attend la session avant de lancer quoi que ce soit', () => {
    mockEtat = { auth: { authentifie: false, loading: true, error: null } };
    render(<ConnexionAuto />);

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('déjà connecté dans cet onglet : directement à ses enfants, ou à la suite', () => {
    mockEtat = { auth: { authentifie: true, loading: false, error: null } };
    const { unmount } = render(<ConnexionAuto />);
    expect(screen.getByText('vers /eleves')).toBeInTheDocument();
    unmount();

    mockRecherche = 'suite=%2Feleves%2Fnouveau';
    render(<ConnexionAuto />);
    expect(screen.getByText('vers /eleves/nouveau')).toBeInTheDocument();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('une erreur de connexion se dit, avec un bouton pour réessayer', () => {
    mockEtat = { auth: { authentifie: false, loading: false, error: 'La connexion n’a pas abouti. Réessayez.' } };
    render(<ConnexionAuto />);

    expect(screen.getByText('La connexion n’a pas abouti. Réessayez.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Me connecter' })).toBeInTheDocument();
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});

describe('suiteValide', () => {
  it('ne garde que les chemins du site', () => {
    expect(suiteValide('/eleves/nouveau')).toBe('/eleves/nouveau');
    expect(suiteValide('//pirate.example')).toBeNull();
    expect(suiteValide('/\\pirate.example')).toBeNull();
    expect(suiteValide('https://pirate.example')).toBeNull();
    expect(suiteValide(null)).toBeNull();
  });
});
