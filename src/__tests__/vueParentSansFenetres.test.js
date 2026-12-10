/**
 * « VOIR COMME LE PARENT » SANS FENÊTRE BLOQUANTE — Min's, le 11/12/2026 : « Quand je suis sur la vue parent en tant
 * qu'admin ne m'affiche jamais les tutos […] ni la fenêtre d'acceptation de cookie et les mises à jour des CG etc. Je
 * dois accéder directement au compte en tant qu'admin. »
 *
 * CE QUE CES TESTS PROTÈGENT, EN VUE PARENT (billet dans le sessionStorage) :
 * - conditions générales : la page s'affiche tout de suite, sans fenêtre, et `GET /profil` n'est même pas demandé —
 *   même si le parent a une mise à jour à accepter ;
 * - cookies : aucune fenêtre, sur une page publique comme ailleurs, et ni Clarity ni le pixel ne se chargent, même
 *   avec un « oui » déjà enregistré dans le navigateur ;
 * - « Votre avis sur Mimia » : rien n'est demandé au serveur, rien ne s'ouvre, rien n'est compté ;
 * - « Sur ton téléphone » : rien ne s'ouvre.
 * HORS DU MODE (contre-épreuve dans le même fichier) : la fenêtre des conditions et celle des cookies s'affichent.
 */
import { act, render, screen } from '@testing-library/react';
import { useDispatch, useSelector } from 'react-redux';
import VerrouConditions from '../components/VerrouConditions';
import BandeauCookies from '../components/BandeauCookies';
import DemandeAvis, { DELAI_DEMANDE } from '../components/DemandeAvis';
import AvisMobile from '../components/AvisMobile';
import { getProfil } from '../lib/api/profilApi';
import { getDemandeAvis, noterDemandeAvis } from '../lib/api/avisApi';
import { chargerClarity } from '../lib/analytics/clarity';
import { chargerPixel } from '../lib/analytics/metaPixel';
import { CLE_VUE_PARENT } from '../lib/storage/vueParent';

let mockChemin = '/eleves';
jest.mock('react-redux', () => ({ useDispatch: jest.fn(), useSelector: jest.fn() }));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useLocation: () => ({ pathname: mockChemin }),
  useNavigate: () => jest.fn(),
}));
jest.mock('../lib/api/profilApi', () => ({
  accepterConditions: jest.fn(),
  getConditionsDuParent: jest.fn(),
  getProfil: jest.fn(),
}));
jest.mock('../lib/api/sessionEleveApi', () => ({ fermerSession: jest.fn() }));
jest.mock('../lib/storage/sessionEleve', () => ({ fermerSessionEleve: jest.fn(), sessionEleve: () => null }));
jest.mock('../components/ConditionsVente', () => ({ __esModule: true, default: () => <p>CGV</p> }));
jest.mock('../components/Confidentialite', () => ({ __esModule: true, default: () => <p>Politique</p> }));
jest.mock('../components/MonAvis', () => () => <div>formulaire d’avis</div>);
jest.mock('../lib/api/avisApi', () => ({
  getDemandeAvis: jest.fn(),
  noterDemandeAvis: jest.fn(() => Promise.resolve()),
  arreterDemandeAvis: jest.fn(() => Promise.resolve()),
}));
jest.mock('../lib/analytics/clarity', () => ({
  chargerClarity: jest.fn(),
  clarityConfigure: () => true,
  refuserClarity: jest.fn(),
}));
jest.mock('../lib/analytics/metaPixel', () => ({
  chargerPixel: jest.fn(() => true),
  endormirPixel: jest.fn(),
  pixelConfigure: () => true,
  refuserPixel: jest.fn(),
  reveillerPixel: jest.fn(),
  signalerPage: jest.fn(),
}));

const entrerEnVueParent = () => sessionStorage.setItem(CLE_VUE_PARENT, JSON.stringify({
  billet: 'billet-de-test',
  parentId: 1,
  expire: new Date(Date.now() + 3600_000).toISOString(),
}));

const monterVerrou = () => {
  useSelector.mockImplementation((choix) => choix({ auth: { authentifie: true, loading: false } }));
  useDispatch.mockReturnValue(jest.fn());
  return render(<VerrouConditions><p>La page du site</p></VerrouConditions>);
};

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  mockChemin = '/eleves';
  getProfil.mockResolvedValue({ data: { conditionsAAccepter: true, conditionsPremiereFois: false } });
});

describe('conditions générales', () => {
  test('vue parent : la page tout de suite, aucune fenêtre, GET /profil jamais appelé', async () => {
    entrerEnVueParent();
    monterVerrou();

    expect(screen.getByText('La page du site')).toBeInTheDocument();
    await act(() => Promise.resolve());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getProfil).not.toHaveBeenCalled();
  });

  test('parent normal qui a une mise à jour à accepter : la fenêtre, comme avant', async () => {
    monterVerrou();

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('La page du site')).not.toBeInTheDocument();
  });
});

describe('cookies', () => {
  test('vue parent sur une page publique : aucune fenêtre', () => {
    entrerEnVueParent();
    mockChemin = '/';
    render(<BandeauCookies />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('vue parent avec un « oui » déjà enregistré dans le navigateur : ni Clarity ni pixel', () => {
    localStorage.setItem('mimia-consentement-2', JSON.stringify({ mesure: true, publicite: true, le: new Date().toISOString() }));
    entrerEnVueParent();
    mockChemin = '/';
    render(<BandeauCookies />);

    expect(chargerClarity).not.toHaveBeenCalled();
    expect(chargerPixel).not.toHaveBeenCalled();
  });

  test('visiteur normal sur une page publique : la fenêtre, comme avant', () => {
    mockChemin = '/';
    render(<BandeauCookies />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('fenêtres d’accueil', () => {
  afterEach(() => jest.useRealTimers());

  test('vue parent : « Votre avis » n’est ni demandé, ni ouvert, ni compté', async () => {
    jest.useFakeTimers();
    getDemandeAvis.mockResolvedValue({ data: { afficher: true, seances: 5 } });
    entrerEnVueParent();
    render(<DemandeAvis />);

    await act(async () => { jest.advanceTimersByTime(DELAI_DEMANDE); });
    await act(() => Promise.resolve());

    expect(getDemandeAvis).not.toHaveBeenCalled();
    expect(noterDemandeAvis).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('vue parent sur téléphone : « Sur ton téléphone » ne s’ouvre pas', () => {
    const ua = navigator.userAgent;
    Object.defineProperty(window.navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone)', configurable: true });
    try {
      entrerEnVueParent();
      render(<AvisMobile />);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });
    }
  });
});
