/**
 * #114 (retest d'Adam du lot 10, 30/11/2026) — UN VERDICT DE PRONONCIATION CALCULÉ PART TOUJOURS.
 *
 * Le serveur jugeait juste (4 sur 4), mais 2 verdicts sur 4 n'arrivaient jamais à Lucía : la page
 * restait sur « Je t'écoute… ». Le texte du verdict (« J'ai essayé de prononcer « carro ». »,
 * 35 caractères écrits PAR LE SERVEUR) était jugé comme une transcription, au débit d'une bouche
 * (25 caractères par seconde), contre l'audio d'un mot court : « perro » ≈ 1,2 s de son transmis.
 * 35 / 1,3 s > 25 → « débit impossible » → jeté sans bruit. « J'ai prononcé « perro ». »
 * (24 caractères) passait, d'où le 1 sur 2.
 *
 * On rejoue ici le fil EXACT d'Adam sur la vraie écoute (fausse liaison, vrai module) :
 *   1) [ES]perro[/ES] → « perro »  → juste   (24 car.)
 *   2) [ES]carro[/ES] → « gato »   → faux    (35 car.)
 *   3) [ES]carro[/ES] → « perro »  → faux    (MÊME texte qu'au 2)
 *   4) message TAPÉ, puis [ES]pero[/ES] → « perro » roulé → faux
 */

import { ecouteTempsReel, jugerTranscription, crediter } from '../lib/storage/ecouteTempsReel';

jest.mock('../lib/api/httpClient', () => ({
  __esModule: true,
  default: {},
  API_BASE_URL: 'http://serveur',
  enTeteAuth: () => Promise.resolve('Eleve jeton-de-test'),
}));

const FREQUENCE = 24000;
const sockets = [];
let capture;
let horloge;
let maintenant;

class FausseSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 1;
    this.envois = [];
    sockets.push(this);
  }

  send(charge) { this.envois.push(charge); }

  close() { this.readyState = 3; }

  repondre(charge) { this.onmessage?.({ data: JSON.stringify(charge) }); }
}
FausseSocket.OPEN = 1;

const derniere = () => sockets[sockets.length - 1];
const respirer = async () => { for (let i = 0; i < 30; i += 1) await Promise.resolve(); };
const bloc = (amplitude) => new Float32Array(FREQUENCE / 10).fill(amplitude);

/** Il parle `dixiemes` dixièmes de seconde, puis se tait assez pour clore le tour. */
const direUnMot = (dixiemes) => {
  for (let i = 0; i < dixiemes; i += 1) {
    maintenant += 100;
    horloge.mockReturnValue(maintenant);
    capture.port.onmessage({ data: bloc(0.1) });
  }
  maintenant += 2000;
  horloge.mockReturnValue(maintenant);
  capture.port.onmessage({ data: bloc(0) });
};

beforeEach(() => {
  jest.useFakeTimers();
  sockets.length = 0;
  capture = null;
  maintenant = 0;

  global.WebSocket = FausseSocket;
  global.navigator.mediaDevices = {
    getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop() {} }] }),
  };
  global.URL.createObjectURL = () => 'blob:faux';
  global.URL.revokeObjectURL = () => {};
  global.AudioContext = class {
    constructor() {
      this.sampleRate = FREQUENCE;
      this.destination = { connect() {} };
      this.audioWorklet = { addModule: () => Promise.resolve() };
    }

    createMediaStreamSource() { return { connect() {} }; }

    createGain() { return { gain: {}, connect() { return { connect() {} }; } }; }

    resume() { return Promise.resolve(); }

    close() { return Promise.resolve(); }
  };
  global.AudioWorkletNode = class {
    constructor() { this.port = { onmessage: null }; capture = this; }

    connect() { return { connect() {} }; }
  };

  horloge = jest.spyOn(performance, 'now').mockReturnValue(0);
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const ESSAYE_CARRO = "J'ai essayé de prononcer « carro ».";
const ESSAYE_PERO = "J'ai essayé de prononcer « pero ».";
const PRONONCE_PERRO = "J'ai prononcé « perro ».";

test('le fil exact d’Adam : les 4 verdicts calculés partent tous, dans l’ordre', async () => {
  const onFinal = jest.fn();
  const ecoute = ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  // 1) « perro » ≈ 1,2 s → juste.
  direUnMot(12);
  derniere().repondre({ type: 'final', texte: PRONONCE_PERRO, son: true, juste: true });

  // 2) « gato » ≈ 1,2 s → faux.
  direUnMot(12);
  derniere().repondre({ type: 'final', texte: ESSAYE_CARRO, son: true, juste: false });

  // 3) « perro » sur [ES]carro[/ES] → faux, MÊME texte que le 2.
  direUnMot(12);
  derniere().repondre({ type: 'final', texte: ESSAYE_CARRO, son: true, juste: false });

  // 4) Un message tapé (le champ oublie le tour en cours), puis « perro » roulé sur [ES]pero[/ES].
  ecoute.oublierLeTourEnCours();
  direUnMot(12);
  derniere().repondre({ type: 'final', texte: ESSAYE_PERO, son: true, juste: false });

  expect(onFinal.mock.calls).toEqual([
    [PRONONCE_PERRO, { son: true, juste: true }],
    [ESSAYE_CARRO, { son: true, juste: false }],
    [ESSAYE_CARRO, { son: true, juste: false }],
    [ESSAYE_PERO, { son: true, juste: false }],
  ]);
});

test('un verdict de 35 caractères sur un mot très court (0,6 s) part quand même', async () => {
  const onFinal = jest.fn();
  ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  direUnMot(6);
  derniere().repondre({ type: 'final', texte: ESSAYE_CARRO, son: true, juste: false });

  expect(onFinal).toHaveBeenCalledWith(ESSAYE_CARRO, { son: true, juste: false });
});

test('« non jugé » (son sans booléen) part aussi, avec juste à null', async () => {
  const onFinal = jest.fn();
  ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  direUnMot(6);
  derniere().repondre({ type: 'final', texte: 'Bien reçu, je t’ai entendu le dire.', son: true });

  expect(onFinal).toHaveBeenCalledWith('Bien reçu, je t’ai entendu le dire.', { son: true, juste: null });
});

test('garde-fou intact : la MÊME phrase en transcription ordinaire sur 0,6 s reste écartée', async () => {
  const onFinal = jest.fn();
  ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  direUnMot(6);
  derniere().repondre({ type: 'final', texte: 'Qu’est-ce que signifie « auxiliaire » ?' });

  expect(onFinal).not.toHaveBeenCalled();
});

test('jugerTranscription : un verdict de la voix n’est jamais jugé au débit mais consomme le crédit', () => {
  const credit = [];
  crediter(credit, 1.2 * FREQUENCE, 0);

  // Sans l'option : c'était le défaut (35 car. / 1,2 s ≈ 29 car./s).
  expect(jugerTranscription(ESSAYE_CARRO, [...credit.map((v) => ({ ...v }))], 1000).impossible).toBe(true);

  expect(jugerTranscription(ESSAYE_CARRO, credit, 1000, { voixJugee: true }).impossible).toBe(false);

  // Le son a été consommé : il ne justifie pas en plus une phrase inventée.
  expect(jugerTranscription('Qu’est-ce que signifie « auxiliaire » ?', credit, 1100).impossible).toBe(true);
});

// v2 (CORRIGER d'Ismail) : `son: true` est aussi posé par le serveur sur des verdicts bâtis à partir
// de la TRANSCRIPTION (écoute de mots, lecture en images, nombres). Une phrase fantôme sur un
// silence ne doit pas devenir un verdict : seul le débit est exempté, pas l'absence de son.
const ENTENDU_MERCI = "J'ai entendu le mot merci.";

test('v2 : un verdict son:true SANS AUCUN son transmis reste écarté (phrase fantôme)', async () => {
  const onFinal = jest.fn();
  ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  // Aucun direUnMot : pas un échantillon n'est parti.
  derniere().repondre({ type: 'final', texte: ENTENDU_MERCI, son: true, juste: false });

  expect(onFinal).not.toHaveBeenCalled();
});

test('v2 : un verdict son:true sur un crédit PÉRIMÉ (≥ 45 s) reste écarté', async () => {
  const onFinal = jest.fn();
  ecouteTempsReel.ecouter({ conversationId: 31, onFinal });
  await respirer();

  direUnMot(12);
  maintenant += 46000;
  horloge.mockReturnValue(maintenant);
  derniere().repondre({ type: 'final', texte: ENTENDU_MERCI, son: true, juste: false });

  expect(onFinal).not.toHaveBeenCalled();
});

test('v2 : jugerTranscription voixJugee — crédit nul ou périmé → impossible ; crédit présent → accepté', () => {
  expect(jugerTranscription(ENTENDU_MERCI, [], 1000, { voixJugee: true }).impossible).toBe(true);

  const perime = [];
  crediter(perime, 1.2 * FREQUENCE, 0);
  expect(jugerTranscription(ENTENDU_MERCI, perime, 46000, { voixJugee: true }).impossible).toBe(true);

  const frais = [];
  crediter(frais, 0.6 * FREQUENCE, 0);
  expect(jugerTranscription(ENTENDU_MERCI, frais, 1000, { voixJugee: true }).impossible).toBe(false);
});
