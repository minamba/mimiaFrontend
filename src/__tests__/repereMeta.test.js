/**
 * LE REPÈRE PUBLICITAIRE (01/12/2026) : il ne part vers NOTRE serveur que si le parent a accepté la publicité, et une
 * seule fois par identifiant. Jamais rien vers Meta depuis le navigateur ici.
 */
import { definirConsentement } from '../lib/storage/consentement';
import { envoyerRepereMeta, lireCookie, repereAEnvoyer } from '../lib/analytics/repereMeta';

const mockPost = jest.fn(() => Promise.resolve({}));
jest.mock('../lib/api/httpClient', () => ({ __esModule: true, default: { post: (...a) => mockPost(...a) } }));

const FBP = 'fb.1.1796092107402.932240978936900168';

function effacerCookies() {
  ['_fbp', '_fbc'].forEach((nom) => { document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; });
}

beforeEach(() => {
  localStorage.clear();
  effacerCookies();
  mockPost.mockClear();
  mockPost.mockImplementation(() => Promise.resolve({}));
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

test('un échec du serveur ne lève rien et sera retenté', async () => {
  document.cookie = `_fbp=${FBP}; path=/`;
  definirConsentement({ mesure: false, publicite: true });
  mockPost.mockImplementationOnce(() => Promise.reject(new Error('panne')));

  expect(await envoyerRepereMeta()).toBe(false);
  expect(await envoyerRepereMeta()).toBe(true);
});
