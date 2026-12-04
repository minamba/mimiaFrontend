/**
 * LE REPÈRE PUBLICITAIRE (01/12/2026) : il ne part vers NOTRE serveur que si le parent a accepté la publicité, et une
 * seule fois par identifiant. Jamais rien vers Meta depuis le navigateur ici.
 */
import { definirConsentement } from '../lib/storage/consentement';
import { envoyerRepereMeta, lireCookie, repereAEnvoyer } from '../lib/analytics/repereMeta';

const mockPost = jest.fn(() => Promise.resolve({}));
jest.mock('../lib/api/httpClient', () => ({ __esModule: true, default: { post: (...a) => mockPost(...a) } }));

const mockSignalerEssai = jest.fn();
jest.mock('../lib/analytics/metaPixel', () => ({ signalerEssai: (...a) => mockSignalerEssai(...a) }));

const FBP = 'fb.1.1796092107402.932240978936900168';

function effacerCookies() {
  ['_fbp', '_fbc'].forEach((nom) => { document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; });
}

beforeEach(() => {
  localStorage.clear();
  effacerCookies();
  mockPost.mockClear();
  mockPost.mockImplementation(() => Promise.resolve({}));
  mockSignalerEssai.mockClear();
});

test('lit un cookie par son nom', () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  expect(lireCookie('_fbp')).toBe(FBP);
  expect(lireCookie('_fbc')).toBeNull();
});

test('n’envoie rien sans accord à la publicité, même avec le cookie', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: true, publicite: false });

  expect(repereAEnvoyer()).toBeNull();
  expect(await envoyerRepereMeta()).toBe(false);
  expect(mockPost).not.toHaveBeenCalled();
});

test('n’envoie rien sans cookie, même avec l’accord', async () => {
  definirConsentement({ mesure: false, publicite: true });
  expect(await envoyerRepereMeta()).toBe(false);
  expect(mockPost).not.toHaveBeenCalled();
});

test('avec l’accord et le cookie : une fois, vers notre serveur seulement', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });

  expect(await envoyerRepereMeta()).toBe(true);
  expect(mockPost).toHaveBeenCalledWith('/parents/moi/publicite', expect.objectContaining({ fbp: FBP, fbc: null }));

  // Même identifiant : pas de second envoi.
  expect(await envoyerRepereMeta()).toBe(false);
  expect(mockPost).toHaveBeenCalledTimes(1);
});

test('un échec du serveur ne lève rien et sera retenté à la connexion suivante', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  const panne = Object.assign(new Error('panne'), { response: { status: 500 } });
  mockPost.mockImplementationOnce(() => Promise.reject(panne)).mockImplementationOnce(() => Promise.reject(panne));

  expect(await envoyerRepereMeta({ pause: 0 })).toBe(false);
  expect(mockPost).toHaveBeenCalledTimes(2);
  expect(await envoyerRepereMeta({ pause: 0 })).toBe(true);
});

// 04/12/2026 : à la 1re connexion, le serveur pouvait répondre 500 (fiche créée en double) et le repère était perdu.
test('une panne passagère (500 ou réseau) est retentée une fois, tout de suite', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('x'), { response: { status: 500 } })));

  expect(await envoyerRepereMeta({ pause: 0 })).toBe(true);
  expect(mockPost).toHaveBeenCalledTimes(2);

  localStorage.clear();
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockClear();
  mockPost.mockImplementationOnce(() => Promise.reject(new Error('réseau')));
  expect(await envoyerRepereMeta({ pause: 0 })).toBe(true);
  expect(mockPost).toHaveBeenCalledTimes(2);
});

test('un refus (401) n’est pas retenté', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('x'), { response: { status: 401 } })));

  expect(await envoyerRepereMeta({ pause: 0 })).toBe(false);
  expect(mockPost).toHaveBeenCalledTimes(1);
});

// 04/12/2026, 14h : le parent venu de Facebook confirme son adresse dans un AUTRE navigateur (ni cookie ni bandeau).
test('sans réponse au bandeau ici : demande UNE fois au serveur le repère de l’inscription, sans rien envoyer d’ici', async () => {
  document.cookie = `_fbp=${FBP}; path=/`; // même s'il y en avait un : sans « oui » ici, il ne part pas
  expect(await envoyerRepereMeta()).toBe(true);
  expect(mockPost).toHaveBeenCalledWith('/parents/moi/publicite', {});

  expect(await envoyerRepereMeta()).toBe(false);
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockSignalerEssai).not.toHaveBeenCalled(); // pas de « oui » ici : le pixel reste muet
});

test('un NON à la publicité dans ce navigateur : rien du tout, même pas la demande au serveur', async () => {
  definirConsentement({ mesure: true, publicite: false });
  expect(await envoyerRepereMeta()).toBe(false);
  expect(mockPost).not.toHaveBeenCalled();
});

test('essai tout juste ouvert : le pixel envoie le StartTrial avec l’identifiant du serveur (dédoublonnage)', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockImplementationOnce(() => Promise.resolve({ data: { evenementEssai: 'essai-50' } }));

  expect(await envoyerRepereMeta()).toBe(true);
  expect(mockSignalerEssai).toHaveBeenCalledWith('essai-50');
  expect(mockSignalerEssai).toHaveBeenCalledTimes(1);
});

test('réponse vide (essai ancien) : aucun StartTrial navigateur', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockImplementationOnce(() => Promise.resolve({ status: 204, data: '' }));

  expect(await envoyerRepereMeta()).toBe(true);
  expect(mockSignalerEssai).not.toHaveBeenCalled();
});
