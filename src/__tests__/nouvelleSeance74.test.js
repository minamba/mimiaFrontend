/**
 * SIGNALEMENT #74 v2 — « QUITTER » PUIS « CONTINUER LA PRÉPARATION » N'EST PAS
 * UN RECHARGEMENT.
 *
 * Le serveur prenait un retour moins d'une minute après « Quitter » pour un F5
 * et ne rouvrait pas la préparation (conversation 56 : ouverture figée à
 * 11:38:10 pendant les séances 5 à 9). Seul l'écran sait : « Quitter » efface le
 * départ de séance qu'il garde, un rechargement le garde. L'accueil transporte
 * donc `nouvelleSeance`.
 */
import {
  departDeLaSeance, departGarde, oublierLeDepart,
} from '../lib/storage/departSeance';
import { ouvrirConversation } from '../lib/actions/chatActions';

const seance = { eleveId: '33', matiereId: '1', seance: 1 };

beforeEach(() => window.localStorage.clear());

test('aucun départ gardé : nouvelle séance', () => {
  expect(departGarde(seance)).toBe(false);
});

test('départ posé puis rechargement : la même séance', () => {
  departDeLaSeance(seance);
  expect(departGarde(seance)).toBe(true);
});

test('« Quitter » efface le départ : le retour est une nouvelle séance', () => {
  departDeLaSeance(seance);
  oublierLeDepart();
  expect(departGarde(seance)).toBe(false);
});

test('le départ d’une autre matière ne compte pas', () => {
  departDeLaSeance({ ...seance, matiereId: '2' });
  expect(departGarde(seance)).toBe(false);
});

test('un départ périmé (plus de 6 h) ne compte pas', () => {
  window.localStorage.setItem('mimia.seance.depart', JSON.stringify({
    ...seance, depart: Date.now() - 7 * 60 * 60 * 1000,
  }));
  expect(departGarde(seance)).toBe(false);
});

test('l’action d’ouverture transporte nouvelleSeance, faux par défaut', () => {
  expect(ouvrirConversation(9, 3, false, 25, 42, 'controle', null, true).payload.nouvelleSeance).toBe(true);
  expect(ouvrirConversation(9, 3, false, 25, 42).payload.nouvelleSeance).toBe(false);
});

// Le corps réellement envoyé à /accueil (le serveur lit `nouvelleSeance`).
jest.mock('../lib/api/httpClient', () => ({
  __esModule: true,
  default: {},
  API_BASE_URL: 'http://serveur',
  enTeteAuth: () => Promise.resolve('Eleve jeton-de-test'),
}));

describe('le corps de l’accueil', () => {
  const { TextEncoder: TE, TextDecoder: TD } = require('util');
  global.TextEncoder = global.TextEncoder ?? TE;
  global.TextDecoder = global.TextDecoder ?? TD;
  const fluxVide = () => ({
    ok: true,
    body: { getReader: () => ({ read: () => Promise.resolve({ done: true }), closed: Promise.resolve() }) },
  });
  const corpsEnvoye = async (...args) => {
    const { accueilStream } = require('../lib/api/chatApi');
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(fluxVide());
    await accueilStream(56, {}, ...args);
    const { body } = fetchMock.mock.calls[0][1];
    fetchMock.mockRestore();
    return body ? JSON.parse(body) : null;
  };

  test('nouvelle séance : nouvelleSeance: true', async () => {
    expect(await corpsEnvoye(15, 47, 'controle', null, true)).toMatchObject({ controleId: 47, nouvelleSeance: true });
  });

  test('rechargement : la clé n’est pas envoyée (le serveur garde sa règle)', async () => {
    expect(await corpsEnvoye(15, 47, 'controle', null, false)).not.toHaveProperty('nouvelleSeance');
  });
});
