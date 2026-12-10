/**
 * LE LIEN DE PARRAINAGE PARTAGEABLE (Min's 6391, 11/12/2026) — cas figés de la tâche :
 * lien avec code valide / invalide / absent ; navigator.share présent / absent ; partage annulé (aucune erreur) ;
 * pastille visible seulement avec un code retenu ; encart de l'accueil au libellé d'Othman.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CLE_PARRAIN,
  DUREE_PARRAIN_MS,
  capterParrainDeLAdresse,
  lienDeParrainage,
  memoriserParrain,
  normaliserCodeParrain,
  oublierParrain,
  parrainMemorise,
  partagerLienParrain,
  texteDePartage,
} from '../lib/storage/parrainLien';
import ParrainageEtCode from '../components/ParrainageEtCode';
import EncartParrainage from '../components/EncartParrainage';
import Accueil from '../components/Accueil';
import { getOffres, getParrainage, verifierCode } from '../lib/api/abonnementApi';

// La session lue par Accueil : visiteur par défaut, remise à zéro avant chaque test.
let mockAuth = { authentifie: false, error: null };
jest.mock('react-redux', () => ({
  useSelector: (selecteur) => selecteur({ auth: mockAuth, eleves: { liste: [] } }),
  useDispatch: () => jest.fn(),
}));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
}));
jest.mock('../lib/api/abonnementApi', () => ({
  getOffres: jest.fn(),
  getParrainage: jest.fn(),
  appliquerCode: jest.fn(),
  getMonQuota: jest.fn(),
  verifierCode: jest.fn(),
}));
jest.mock('../lib/api/referentielApi', () => ({
  getEquipe: () => new Promise(() => {}),
  getAnneeScolaire: () => new Promise(() => {}),
}));
jest.mock('../lib/storage/visite', () => ({ signalerVisite: jest.fn() }));
jest.mock('../lib/hooks/useCommencerEssai', () => () => ({ essaisOuverts: true, commencer: jest.fn() }));

const REGLAGES = { pourcentageParrain: 15, pourcentageFilleul: 10 };
const texte = (el) => el.textContent.replace(/ /g, ' ');

beforeEach(() => {
  mockAuth = { authentifie: false, error: null };
  verifierCode.mockReset();
  localStorage.clear();
  delete navigator.share;
});

describe('le code et le lien', () => {
  test('code valide → lien mimia.fr/?parrain=CODE', () => {
    expect(lienDeParrainage('ELODIE-7KQ2')).toBe('https://mimia.fr/?parrain=ELODIE-7KQ2');
    expect(normaliserCodeParrain(' elodie-7kq2 ')).toBe('ELODIE-7KQ2');
  });

  test.each(['', null, 'ELODIE', 'E-7KQ2', 'ELODIE-7KQ', 'ELODIE-7KQ2X', '<script>-AAAA', 'ÉLODIE-7KQ2', 'A'.repeat(9) + '-7KQ2'])(
    'code mal formé %p → aucun lien',
    (code) => expect(lienDeParrainage(code)).toBe(''),
  );

  test('texte de partage exact', () => {
    expect(texteDePartage(10)).toBe(
      "Je te recommande mimia, un prof particulier pour nos enfants. Avec mon lien : −10 % sur ton 1er mois après l'essai gratuit.",
    );
  });
});

describe('arrivée avec ?parrain=', () => {
  test('code valide → retenu 30 jours, puis oublié', () => {
    const t0 = 1_000_000;
    expect(capterParrainDeLAdresse('?parrain=elodie-7kq2&utm=x', t0)).toBe('ELODIE-7KQ2');
    expect(parrainMemorise(t0 + DUREE_PARRAIN_MS - 1)).toBe('ELODIE-7KQ2');
    expect(parrainMemorise(t0 + DUREE_PARRAIN_MS)).toBe('');
    expect(localStorage.getItem(CLE_PARRAIN)).toBeNull();
  });

  test('code invalide → ignoré sans erreur, l’ancien code reste', () => {
    memoriserParrain('MIMIA-AB12');
    expect(capterParrainDeLAdresse('?parrain=%3Cimg%3E')).toBe('');
    expect(parrainMemorise()).toBe('MIMIA-AB12');
  });

  test('sans code → rien n’est écrit', () => {
    expect(capterParrainDeLAdresse('?code=NOEL20')).toBe('');
    expect(capterParrainDeLAdresse('')).toBe('');
    expect(localStorage.getItem(CLE_PARRAIN)).toBeNull();
  });

  test('entrée abîmée → effacée sans erreur', () => {
    localStorage.setItem(CLE_PARRAIN, '{pas du json');
    expect(parrainMemorise()).toBe('');
    expect(localStorage.getItem(CLE_PARRAIN)).toBeNull();
    oublierParrain();
  });
});

describe('partager', () => {
  test('navigator.share présent → menu natif avec texte et lien', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    const writeText = jest.fn();
    const issue = await partagerLienParrain({ code: 'ELODIE-7KQ2', pourcentageFilleul: 10, nav: { share, clipboard: { writeText } } });
    expect(issue).toBe('partage');
    expect(share).toHaveBeenCalledWith({ title: 'mimia', text: texteDePartage(10), url: 'https://mimia.fr/?parrain=ELODIE-7KQ2' });
    expect(writeText).not.toHaveBeenCalled();
  });

  test('partage annulé (AbortError) → « annule », rien copié', async () => {
    const share = jest.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    const writeText = jest.fn();
    expect(await partagerLienParrain({ code: 'ELODIE-7KQ2', nav: { share, clipboard: { writeText } } })).toBe('annule');
    expect(writeText).not.toHaveBeenCalled();
  });

  test('partage refusé par le navigateur → copie du lien', async () => {
    const share = jest.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    const writeText = jest.fn().mockResolvedValue(undefined);
    expect(await partagerLienParrain({ code: 'ELODIE-7KQ2', nav: { share, clipboard: { writeText } } })).toBe('copie');
    expect(writeText).toHaveBeenCalledWith('https://mimia.fr/?parrain=ELODIE-7KQ2');
  });

  test('navigator.share absent (ordinateur) → copie du lien', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    expect(await partagerLienParrain({ code: 'ELODIE-7KQ2', nav: { clipboard: { writeText } } })).toBe('copie');
    expect(writeText).toHaveBeenCalledWith('https://mimia.fr/?parrain=ELODIE-7KQ2');
  });
});

describe('Mon compte › Parrainage', () => {
  const PARRAINAGE = { actif: true, code: 'ELODIE-7KQ2', pourcentageFilleul: 10, pourcentageParrain: 15, filleuls: 0, reductionEnAttente: 0 };

  test('ordinateur : « Copier le lien » puis « Lien copié ! »', async () => {
    getParrainage.mockResolvedValue({ data: PARRAINAGE });
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ParrainageEtCode />);
    const bouton = await screen.findByRole('button', { name: 'Copier le lien' });
    expect(screen.getByText('https://mimia.fr/?parrain=ELODIE-7KQ2')).toBeTruthy();
    await act(async () => { fireEvent.click(bouton); });
    expect(writeText).toHaveBeenCalledWith('https://mimia.fr/?parrain=ELODIE-7KQ2');
    expect(screen.getByRole('button', { name: 'Lien copié !' })).toBeTruthy();
  });

  test('téléphone : « Partager mon lien » ; annulé → aucun message', async () => {
    getParrainage.mockResolvedValue({ data: PARRAINAGE });
    navigator.share = jest.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    const { container } = render(<ParrainageEtCode />);
    const bouton = await screen.findByRole('button', { name: 'Partager mon lien' });
    const avant = texte(container);
    await act(async () => { fireEvent.click(bouton); });
    expect(navigator.share).toHaveBeenCalledTimes(1);
    expect(texte(container)).toBe(avant);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('accueil', () => {
  test('encart au libellé d’Othman', () => {
    const { container } = render(<EncartParrainage reglages={REGLAGES} variante="accueil" />);
    expect(texte(container)).toContain(
      "Chaque parent parrainé : −15 % sur votre prochaine facture (une fois par parent). Réductions cumulables : 7 parents parrainés = l'équivalent d'un mois offert.",
    );
    expect(texte(container)).not.toContain('il est offert');
  });

  test('sans code retenu : pas de pastille, encart présent', async () => {
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    const { container } = render(<Accueil />);
    await waitFor(() => expect(container.querySelector('.tarifs-parrainage')).toBeTruthy());
    expect(screen.queryByTestId('pastille-invite')).toBeNull();
  });

  test('avec un code retenu : pastille sous « Commencer gratuitement »', async () => {
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    render(<Accueil />);
    const pastille = await screen.findByTestId('pastille-invite');
    expect(texte(pastille)).toContain("Invité par un parent abonné : −10 % sur votre 1er mois après l'essai gratuit.");
    const bouton = screen.getByRole('button', { name: /Commencer gratuitement/ });
    // eslint-disable-next-line no-bitwise
    expect(bouton.compareDocumentPosition(pastille) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('parrainage éteint (réglages null) : ni pastille ni encart, même avec un code', async () => {
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: null } });
    const { container } = render(<Accueil />);
    await waitFor(() => expect(getOffres).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId('pastille-invite')).toBeNull();
    expect(container.querySelector('.tarifs-parrainage')).toBeNull();
  });

  // CONTRÔLE D'OMAR (11/12/2026) : un parent CONNECTÉ ne voit la pastille que si le serveur accepte le code.
  test('connecté + code refusé (400) : pas de pastille, code oublié', async () => {
    mockAuth = { authentifie: true, loading: false, error: null };
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    verifierCode.mockRejectedValue({ response: { status: 400, data: { message: 'Déjà abonné.' } } });
    render(<Accueil />);
    await waitFor(() => expect(parrainMemorise()).toBe(''));
    await act(async () => {});
    expect(verifierCode).toHaveBeenCalledTimes(1);
    expect(verifierCode).toHaveBeenCalledWith('ELODIE-7KQ2');
    expect(screen.queryByTestId('pastille-invite')).toBeNull();
  });

  test('connecté + code accepté : pastille', async () => {
    mockAuth = { authentifie: true, loading: false, error: null };
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    verifierCode.mockResolvedValue({ data: { code: 'ELODIE-7KQ2' } });
    render(<Accueil />);
    expect(await screen.findByTestId('pastille-invite')).toBeTruthy();
    expect(verifierCode).toHaveBeenCalledTimes(1);
    expect(parrainMemorise()).toBe('ELODIE-7KQ2');
  });

  test('connecté + panne réseau : pas de pastille, code gardé', async () => {
    mockAuth = { authentifie: true, loading: false, error: null };
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    verifierCode.mockRejectedValue(new Error('Network Error'));
    render(<Accueil />);
    await waitFor(() => expect(verifierCode).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(getOffres).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId('pastille-invite')).toBeNull();
    expect(parrainMemorise()).toBe('ELODIE-7KQ2');
  });

  test('session encore en lecture : pas de pastille ni de vérification', async () => {
    mockAuth = { authentifie: false, loading: true, error: null };
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    render(<Accueil />);
    await waitFor(() => expect(getOffres).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId('pastille-invite')).toBeNull();
    expect(verifierCode).not.toHaveBeenCalled();
  });

  test('visiteur : aucune vérification (inchangé)', async () => {
    memoriserParrain('ELODIE-7KQ2');
    getOffres.mockResolvedValue({ data: { parrainage: REGLAGES } });
    render(<Accueil />);
    expect(await screen.findByTestId('pastille-invite')).toBeTruthy();
    expect(verifierCode).not.toHaveBeenCalled();
  });
});
