/**
 * LE PROFESSEUR QUI SE FIGE — retour d'une maman, 04/12/2026 : « de temps en temps la conversation se figeait, ils
 * n'entendent plus le professeur » ; un enfant attendait, l'autre devait quitter la séance et revenir.
 *
 * Trois attentes sans fin, reproduites ici puis corrigées :
 *   1. le flux de la réponse (chatApi) : une connexion morte sans fermeture → `read()` pendu pour toujours ;
 *   2. la synthèse de la voix (voixService.diffuser) : idem, et toute la file de lecture restait derrière ;
 *   3. le graphe audio endormi en pleine phrase : personne ne demandait son réveil.
 * Et la reprise : nouvel essai automatique, réponse récupérée dans l'historique, puis « Relancer ».
 */

import { TextEncoder, TextDecoder } from 'util';
import { createStore, applyMiddleware, combineReducers } from 'redux';
import createSagaMiddleware from 'redux-saga';

global.TextEncoder = global.TextEncoder ?? TextEncoder;
global.TextDecoder = global.TextDecoder ?? TextDecoder;

jest.mock('../lib/api/httpClient', () => ({
  __esModule: true,
  default: { get: jest.fn(() => Promise.resolve({ data: { disponible: true } })) },
  API_BASE_URL: '',
  enTeteAuth: () => Promise.resolve('Eleve jeton-de-test'),
}));

jest.mock('../lib/affluence/salleDAttente', () => ({ avecBillet: (h) => h }));

/** Un corps de réponse dont la lecture ne rend QUE ce qu'on lui pousse, et se rejette à l'interruption. */
function corpsPilote(signal) {
  const enAttente = [];
  const enFile = [];
  let fin = false;
  const lecteur = {
    closed: new Promise(() => {}),
    read: () => {
      if (enFile.length) return Promise.resolve({ done: false, value: enFile.shift() });
      if (fin) return Promise.resolve({ done: true });
      return new Promise((resoudre, rejeter) => {
        enAttente.push({ resoudre, rejeter });
        signal?.addEventListener?.('abort', () => rejeter(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    },
  };
  return {
    body: { getReader: () => lecteur },
    pousser(texte) {
      const value = typeof texte === 'string' ? new TextEncoder().encode(texte) : texte;
      const attente = enAttente.shift();
      if (attente) attente.resoudre({ done: false, value });
      else enFile.push(value);
    },
    finir() {
      fin = true;
      enAttente.splice(0).forEach((a) => a.resoudre({ done: true }));
    },
  };
}

const vider = async (n = 10) => { for (let i = 0; i < n; i += 1) await Promise.resolve(); };

// ---------------------------------------------------------------------------------------------- 1. le flux
describe('flux de la réponse : délai sans aucun octet', () => {
  let chatApi;
  let corps;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.isolateModules(() => { chatApi = jest.requireActual('../lib/api/chatApi'); });
    if (chatApi.delaisFlux) chatApi.delaisFlux.FLUX_MUET_MS = 1000; // absent avant le correctif (contre-épreuve)
    global.fetch = jest.fn((url, options) => {
      corps = corpsPilote(options.signal);
      return Promise.resolve({ ok: true, status: 200, body: corps.body });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    delete global.fetch;
  });

  test('une connexion muette est abandonnée et signalée FluxMuet (avant : attente sans fin)', async () => {
    const deltas = [];
    const promesse = chatApi.envoyerMessageStream(1, 'Bonjour', { onDelta: (t) => deltas.push(t) });
    const issue = promesse.then(() => 'fini', (e) => e.name);
    await vider();
    corps.pousser('data: {"type":"delta","texte":"Alors"}\n\n');
    await vider();
    jest.advanceTimersByTime(999);
    await vider();
    jest.advanceTimersByTime(2);
    await vider();
    expect(await issue).toBe('FluxMuet');
    expect(deltas).toEqual(['Alors']);
  });

  test('le battement « : ping » garde la connexion vivante pendant que le modèle réfléchit', async () => {
    const deltas = [];
    const issue = chatApi.envoyerMessageStream(1, 'Bonjour', { onDelta: (t) => deltas.push(t) })
      .then(() => 'fini', (e) => e.name);
    await vider();
    for (let i = 0; i < 5; i += 1) {
      jest.advanceTimersByTime(800);
      corps.pousser(': ping\n\n');
      await vider();
    }
    corps.pousser('data: {"type":"delta","texte":"Voilà"}\n\n');
    await vider();
    corps.finir();
    expect(await issue).toBe('fini');
    expect(deltas).toEqual(['Voilà']);
  });

  // DÉLAIS COURTS (Min's, 04/12/2026) : les vraies valeurs, puis le bandeau à 5 s sans relance, la mort à 10 s.
  test('délais courts : bandeau à 5 s, connexion morte à 10 s', () => {
    jest.isolateModules(() => {
      const { delaisFlux } = jest.requireActual('../lib/api/chatApi');
      expect(delaisFlux).toEqual({
        FLUX_LENT_MS: 5000, FLUX_MUET_MS: 10000, FLUX_MUET_RELANCE_MS: 7000, RELECTURE_MS: 1500,
      });
    });
  });

  test('5 s sans octet : « lent » signalé SANS couper ; un octet revient, le bandeau s’efface', async () => {
    chatApi.delaisFlux.FLUX_LENT_MS = 5000;
    chatApi.delaisFlux.FLUX_MUET_MS = 10000;
    const lent = [];
    const deltas = [];
    const issue = chatApi.envoyerMessageStream(1, 'Bonjour', {
      onDelta: (t) => deltas.push(t), onLent: (v) => lent.push(v),
    }).then(() => 'fini', (e) => e.name);
    await vider();
    jest.advanceTimersByTime(4999);
    await vider();
    expect(lent).toEqual([]);
    jest.advanceTimersByTime(2);
    await vider();
    expect(lent).toEqual([true]);
    expect(fetch).toHaveBeenCalledTimes(1); // aucune relance sur un simple hoquet
    jest.advanceTimersByTime(3000); // 8 s : toujours vivant
    await vider();
    corps.pousser(': ping\n\n');
    await vider();
    expect(lent).toEqual([true, false]);
    corps.pousser('data: {"type":"delta","texte":"Voilà"}\n\n');
    await vider();
    corps.finir();
    expect(await issue).toBe('fini');
    expect(deltas).toEqual(['Voilà']);
  });

  test('10 s sans octet : connexion morte (FluxMuet), après le signal « lent »', async () => {
    chatApi.delaisFlux.FLUX_LENT_MS = 5000;
    chatApi.delaisFlux.FLUX_MUET_MS = 10000;
    const lent = [];
    const issue = chatApi.envoyerMessageStream(1, 'Bonjour', { onLent: (v) => lent.push(v) })
      .then(() => 'fini', (e) => e.name);
    await vider();
    jest.advanceTimersByTime(9999);
    await vider();
    jest.advanceTimersByTime(2);
    await vider();
    expect(await issue).toBe('FluxMuet');
    expect(lent).toEqual([true]);
  });

  test("une coupure de parole reste une AbortError (pas un FluxMuet)", async () => {
    const controleur = new AbortController();
    const issue = chatApi.envoyerMessageStream(1, 'Bonjour', { signal: controleur.signal })
      .then(() => 'fini', (e) => e.name);
    await vider();
    controleur.abort();
    await vider();
    expect(await issue).toBe('AbortError');
  });
});

// ---------------------------------------------------------------------------------------------- 2. la saga
describe('saga : nouvel essai, réponse récupérée, « Relancer »', () => {
  const FluxMuet = () => Object.assign(new Error('muet'), { name: 'FluxMuet' });
  let api;
  let store;
  let actions;
  let numeroEnvoi = 0;

  const monter = () => {
    jest.resetModules();
    jest.doMock('../lib/api/chatApi', () => ({
      getConversations: jest.fn(),
      creerConversation: jest.fn(),
      getMessages: jest.fn(),
      // Par défaut : API sans la route d'état (#128) → la saga retombe sur le compte, comme avant.
      getEtatEnvoi: jest.fn(() => Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }))),
      nouvelEnvoiId: jest.fn(() => `envoi-${++numeroEnvoi}`),
      delaisFlux: { FLUX_LENT_MS: 5000, FLUX_MUET_MS: 10000, FLUX_MUET_RELANCE_MS: 7000, RELECTURE_MS: 1500 },
      envoyerMessageStream: jest.fn(),
      accueilStream: jest.fn(),
      annonceStream: jest.fn(),
    }));
    api = require('../lib/api/chatApi');
    const chatSaga = require('../lib/sagas/chatSaga').default;
    const chat = require('../lib/reducers/chatReducer').default;
    const saga = createSagaMiddleware();
    actions = [];
    const espion = () => (next) => (action) => { actions.push(action.type); return next(action); };
    store = createStore(combineReducers({ chat }), applyMiddleware(espion, saga));
    saga.run(chatSaga);
    store.dispatch({ type: 'MESSAGES_LOAD_SUCCESS', payload: [{ id: 10, role: 'assistant', contenu: 'Salut !' }] });
  };

  // Comme le vrai flux : les fragments arrivent APRÈS l'ouverture du canal.
  const repondre = (texte) => (id, contenu, options) => Promise.resolve().then(() => options.onDelta(texte));

  const envoyer = () => store.dispatch({ type: 'MESSAGE_SEND_REQUEST', payload: { conversationId: 7, contenu: '3 + 4 = 7' } });

  test('connexion lente : bandeau « revient » sans nouvel essai, effacé à la reprise', async () => {
    monter();
    let options;
    let finir;
    api.envoyerMessageStream.mockImplementationOnce((id, contenu, opts) => {
      options = opts;
      return new Promise((r) => { finir = r; });
    });
    envoyer();
    await new Promise((r) => setTimeout(r, 0));
    options.onLent(true);
    expect(store.getState().chat.profLent).toBe(true);
    expect(store.getState().chat.streaming).toBe(true);
    options.onLent(false);
    expect(store.getState().chat.profLent).toBe(false);
    options.onLent(true);
    options.onDelta('Bravo !');
    finir();
    await new Promise((r) => setTimeout(r, 0));
    expect(store.getState().chat.profLent).toBe(false); // MESSAGE_DONE l'efface aussi
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(1);
    expect(actions).not.toContain('PROF_REVIENT');
  });

  test('1er flux muet, rien en base : le professeur revient, le 2e essai répond', async () => {
    monter();
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Bravo !'));
    api.getMessages.mockResolvedValue({
      data: [{ id: 10, role: 'assistant', contenu: 'Salut !' }, { id: 11, role: 'user', contenu: '3 + 4 = 7' }],
    });
    envoyer();
    await vider(30);
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(2);
    expect(actions).toContain('PROF_REVIENT');
    const { chat } = store.getState();
    expect(chat.streaming).toBe(false);
    expect(chat.profRevient).toBe(false);
    expect(chat.messages.map((m) => m.contenu)).toEqual(['Salut !', '3 + 4 = 7', 'Bravo !']);
  });

  test('flux muet mais le serveur avait fini : réponse reprise de l’historique, AUCUN nouvel appel au modèle', async () => {
    monter();
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()));
    api.getMessages.mockResolvedValue({
      data: [
        { id: 10, role: 'assistant', contenu: 'Salut !' },
        { id: 11, role: 'user', contenu: '3 + 4 = 7' },
        { id: 12, role: 'assistant', contenu: 'Bravo !' },
      ],
    });
    envoyer();
    await vider(30);
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(1);
    expect(actions).not.toContain('PROF_REVIENT');
    const { chat } = store.getState();
    expect(chat.streaming).toBe(false);
    expect(chat.messages.map((m) => m.contenu)).toEqual(['Salut !', '3 + 4 = 7', 'Bravo !']);
  });

  test('deux flux muets : « Relancer » proposé, il relance sans doubler la bulle de l’élève', async () => {
    monter();
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Bravo !'));
    api.getMessages.mockRejectedValue(new Error('réseau coupé'));
    envoyer();
    await vider(40);
    let { chat } = store.getState();
    expect(chat.streaming).toBe(false);
    expect(chat.relance?.type).toBe('MESSAGE_SEND_REQUEST');
    expect(chat.relance.payload.relance).toBe(true);

    store.dispatch(chat.relance);
    await vider(30);
    ({ chat } = store.getState());
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(3);
    expect(chat.relance).toBe(null);
    expect(chat.messages.map((m) => m.contenu)).toEqual(['Salut !', '3 + 4 = 7', 'Bravo !']);
  });

  test('un accueil muet est relancé lui aussi, avec les mêmes paramètres', async () => {
    monter();
    api.accueilStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce((id, options) => Promise.resolve().then(() => options.onDelta('Bonjour !')));
    api.getMessages.mockResolvedValue({ data: [{ id: 10, role: 'assistant', contenu: 'Salut !' }] });
    store.dispatch({ type: 'ACCUEIL_REQUEST', payload: { conversationId: 7, mode: 'controle', controleId: 3 } });
    await vider(30);
    expect(api.accueilStream).toHaveBeenCalledTimes(2);
    expect(api.accueilStream.mock.calls[1].slice(2, 5)).toEqual([null, 3, 'controle']);
    expect(store.getState().chat.messages.map((m) => m.contenu)).toEqual(['Salut !', 'Bonjour !']);
  });

  // ---- #128 (retest d'Adam, 04/12/2026) : séance longue, réponse produite PENDANT la coupure ----
  // L'écran a 40 messages (20 réponses) ; le serveur n'en renvoie que les 30 derniers (15 réponses + la nouvelle = 16).
  const seanceLongue = () => Array.from({ length: 40 }, (_, i) => ({
    id: 13400 + i, role: i % 2 === 0 ? 'user' : 'assistant', contenu: `m${i}`,
  }));
  const fenetreServeur = (texteEleve, reponse) => [
    ...seanceLongue().slice(-28),
    { id: 13441, role: 'user', contenu: texteEleve },
    { id: 13442, role: 'assistant', contenu: reponse },
  ];
  const envoyerAdam = () => store.dispatch({
    type: 'MESSAGE_SEND_REQUEST', payload: { conversationId: 68, contenu: 'Test Adam coupure 2' },
  });

  test('#128 scénario Adam : séance de 40 messages, réponse faite pendant la coupure → rejouée par le serveur, l’écran garde 40 + 2', async () => {
    monter();
    store.dispatch({ type: 'MESSAGES_LOAD_SUCCESS', payload: seanceLongue() });
    // 1er essai muet ; le serveur dit « fini » ; le nouvel essai (même envoiId) reçoit la réponse REJOUÉE (0 jeton).
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Oui, exactement, Adam !'));
    api.getEtatEnvoi.mockResolvedValue({ data: { etat: 'fini' } });
    api.getMessages.mockResolvedValue({ data: fenetreServeur('Test Adam coupure 2', 'Oui, exactement, Adam !') });
    envoyerAdam();
    await vider(30);
    const [premier, second] = api.envoyerMessageStream.mock.calls.map((c) => c[2]);
    expect(premier.envoiId).toBeTruthy();
    expect(second.envoiId).toBe(premier.envoiId); // le serveur rejoue au lieu de régénérer
    expect(api.getEtatEnvoi).toHaveBeenCalledWith(68, premier.envoiId, { timeout: 1500 });
    // Contrôle d'Ismail : JAMAIS de rechargement de l'historique (30 derniers) qui remplacerait l'écran.
    expect(api.getMessages).not.toHaveBeenCalled();
    const { chat } = store.getState();
    expect(chat.streaming).toBe(false);
    expect(chat.messages).toHaveLength(42); // les 40 messages anciens + l'élève + la réponse
    expect(chat.messages.slice(0, 40).map((m) => m.contenu)).toEqual(seanceLongue().map((m) => m.contenu));
    expect(chat.messages.slice(-2).map((m) => m.contenu)).toEqual(['Test Adam coupure 2', 'Oui, exactement, Adam !']);
    expect(chat.messages.filter((m) => m.contenu === 'Test Adam coupure 2')).toHaveLength(1);
  });

  test('#128 contre-épreuve : l’ancien compte (« serveur > écran ») ne reconnaît PAS la réponse dans une séance longue', async () => {
    monter();
    store.dispatch({ type: 'MESSAGES_LOAD_SUCCESS', payload: seanceLongue() });
    const avant = store.getState().chat.messages.filter((m) => m.role === 'assistant').length + 0;
    const serveur = fenetreServeur('Test Adam coupure 2', 'Oui').filter((m) => m.role === 'assistant').length;
    expect(serveur).toBeLessThanOrEqual(avant); // 16 ≤ 20 : la cause de #128
  });

  test('#128 API sans la route d’état, séance longue : le compte ne prouve rien → nouvel essai AVEC LE MÊME identifiant', async () => {
    monter();
    store.dispatch({ type: 'MESSAGES_LOAD_SUCCESS', payload: seanceLongue() });
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Oui, exactement, Adam !'));
    api.getMessages.mockResolvedValue({ data: fenetreServeur('Test Adam coupure 2', 'Oui, exactement, Adam !') });
    envoyerAdam();
    await vider(30);
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(2);
    const [premier, second] = api.envoyerMessageStream.mock.calls.map((c) => c[2]);
    expect(second.envoiId).toBe(premier.envoiId); // le serveur rejoue au lieu de régénérer
    expect(second.muetMs).toBe(7000);
    expect(store.getState().chat.messages.filter((m) => m.contenu === 'Test Adam coupure 2')).toHaveLength(1);
  });

  test('#128 serveur encore en train de générer (« en_cours ») : nouvel essai du même envoi, qu’il rejouera', async () => {
    monter();
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Bravo !'));
    api.getEtatEnvoi.mockResolvedValue({ data: { etat: 'en_cours' } });
    envoyer();
    await vider(30);
    expect(api.getMessages).not.toHaveBeenCalled();
    expect(api.envoyerMessageStream).toHaveBeenCalledTimes(2);
    expect(api.envoyerMessageStream.mock.calls[1][2].envoiId).toBe(api.envoyerMessageStream.mock.calls[0][2].envoiId);
    expect(store.getState().chat.messages.map((m) => m.contenu)).toEqual(['Salut !', '3 + 4 = 7', 'Bravo !']);
  });

  test('#128 « Relancer » repart avec le même identifiant ; un nouveau message en a un autre', async () => {
    monter();
    api.envoyerMessageStream.mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(() => Promise.reject(FluxMuet()))
      .mockImplementationOnce(repondre('Bravo !'))
      .mockImplementationOnce(repondre('Super !'));
    api.getEtatEnvoi.mockRejectedValue(new Error('réseau coupé')); // pas de réponse du tout
    envoyer();
    await vider(40);
    const { relance } = store.getState().chat;
    store.dispatch(relance);
    await vider(30);
    store.dispatch({ type: 'MESSAGE_SEND_REQUEST', payload: { conversationId: 7, contenu: '5 + 5 = 10' } });
    await vider(30);
    const ids = api.envoyerMessageStream.mock.calls.map((c) => c[2].envoiId);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).toBe(ids[0]);
    expect(ids[3]).not.toBe(ids[0]);
    expect(api.getMessages).not.toHaveBeenCalled(); // réseau coupé : on ne relit pas l'historique pour rien
  });

  test('#128 point 6 : réseau coupé pour de bon → « Relancer » au pire vers 20 s (avant ≈ 40 s)', () => {
    const d = { FLUX_LENT_MS: 5000, FLUX_MUET_MS: 10000, FLUX_MUET_RELANCE_MS: 7000, RELECTURE_MS: 1500 };
    jest.isolateModules(() => {
      expect(jest.requireActual('../lib/api/chatApi').delaisFlux).toEqual(d);
    });
    // 1er essai muet + relecture + nouvel essai muet + relecture
    expect(d.FLUX_MUET_MS + d.RELECTURE_MS + d.FLUX_MUET_RELANCE_MS + d.RELECTURE_MS).toBe(20000);
    // le nouvel essai garde au moins 3 battements (2 s) de marge avant d'être jugé mort
    expect(d.FLUX_MUET_RELANCE_MS).toBeGreaterThan(3 * 2000);
  });
});

// ---------------------------------------------------------------------------------------------- 3 et 4. la voix
describe('voix : synthèse muette et graphe endormi', () => {
  let voixService;
  let delaisVoix;
  let requetes;
  let demarrees;
  let horloge;
  let contexte;
  let comportement;

  class FauxContexte {
    constructor() { this.state = 'running'; this.destination = {}; this.sampleRate = 24000; this.ecoutes = []; contexte = this; this.reprises = 0; }
    get currentTime() { return horloge; }
    createBuffer(c, longueur, f) { const d = new Float32Array(longueur); return { duration: longueur / f, getChannelData: () => d }; }
    createBiquadFilter() { return { type: null, frequency: { value: 0 }, connect: (s) => s }; }
    createGain() { return { gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect: (s) => s }; }
    createAnalyser() { return { fftSize: 0, getByteTimeDomainData() {}, connect: (s) => s }; }
    createBufferSource() { return { connect: (s) => s, start: () => demarrees.push(1), stop() {} }; }
    resume() { this.reprises += 1; return new Promise(() => {}); }
    suspend() { return Promise.resolve(); }
    addEventListener(t, f) { this.ecoutes.push(f); }
    removeEventListener() {}
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetModules();
    jest.dontMock('../lib/api/chatApi');
    ({ voixService, delaisVoix } = require('../lib/storage/voixService'));
    if (delaisVoix) delaisVoix.SYNTHESE_MUETTE_MS = 2000; // absent avant le correctif (contre-épreuve)
    horloge = 0;
    requetes = [];
    demarrees = [];
    window.AudioContext = FauxContexte;
    global.fetch = jest.fn((url, options) => {
      const charge = JSON.parse(options.body);
      requetes.push(charge.texte);
      const corps = corpsPilote(options.signal);
      comportement(charge.texte, corps);
      return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, body: corps.body });
    });
    jest.spyOn(console, 'info').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete global.fetch;
  });

  const avancer = async (ms, pas = 250) => {
    for (let t = 0; t < ms; t += pas) {
      horloge += pas / 1000;
      jest.advanceTimersByTime(pas);
      await vider(8);
    }
  };

  // Deux tours de parole : le second ne part que si le premier a rendu la main. Avant le correctif, une synthèse
  // pendue gardait la boucle de lecture pour toujours, et le second tour n'était jamais demandé.
  const deuxTours = async (lecteur) => {
    lecteur.configurer({ avatar: 'adrien', age: 9 });
    lecteur.alimenter('Première phrase du professeur.');
    lecteur.terminer();
    await avancer(30000);
    const libre = !lecteur.estOccupe();
    lecteur.alimenter('Deuxième phrase du professeur.');
    lecteur.terminer();
    await avancer(8000);
    return libre;
  };

  test('une synthèse pendue avant le premier son ne bloque plus la file de lecture', async () => {
    comportement = (texte, corps) => {
      if (texte.startsWith('Deuxième')) { corps.pousser(new Uint8Array(40000)); corps.finir(); }
      // « Première… » : rien, jamais — la connexion est morte.
    };
    const lecteur = voixService.creerLecteur();
    const libre = await deuxTours(lecteur);
    lecteur.arreter();
    expect(libre).toBe(true);
    expect(requetes.filter((t) => t.startsWith('Première')).length).toBeGreaterThanOrEqual(2); // nouvel essai
    expect(requetes.some((t) => t.startsWith('Deuxième'))).toBe(true);
    expect(demarrees.length).toBeGreaterThan(0);
  });

  test('une synthèse coupée EN PLEIN passage rend la main à la suite', async () => {
    comportement = (texte, corps) => {
      corps.pousser(new Uint8Array(40000));
      if (texte.startsWith('Deuxième')) corps.finir();
      // « Première… » : un morceau, puis plus rien.
    };
    const lecteur = voixService.creerLecteur();
    const libre = await deuxTours(lecteur);
    lecteur.arreter();
    expect(libre).toBe(true);
    expect(requetes.some((t) => t.startsWith('Deuxième'))).toBe(true);
  });

  test('graphe endormi en pleine phrase : réveil demandé tout de suite, puis bandeau', async () => {
    // Huit morceaux d'un quart de seconde : la boucle attend l'horloge audio entre deux.
    comportement = (texte, corps) => {
      for (let i = 0; i < 8; i += 1) corps.pousser(new Uint8Array(12000));
      corps.finir();
    };
    const lecteur = voixService.creerLecteur();
    const blocages = [];
    lecteur.surBlocage = () => blocages.push(1);
    lecteur.configurer({ avatar: 'adrien', age: 9 });
    lecteur.alimenter('Une phrase assez longue pour durer un moment.');
    lecteur.terminer();
    await avancer(500, 100);
    expect(demarrees.length).toBeGreaterThan(0);

    contexte.state = 'interrupted'; // notification, appel, autre appli : Safari coupe le son
    const reprisesAvant = contexte.reprises;
    const horlogeFigee = horloge;
    Object.defineProperty(contexte, 'currentTime', { get: () => horlogeFigee, configurable: true });
    await avancer(2000, 100);
    expect(contexte.reprises).toBeGreaterThan(reprisesAvant);
    expect(blocages.length).toBeGreaterThan(0);
    expect(lecteur.estOccupe()).toBe(true);

    // Le clic de l'enfant : `reveillerSon`, puis le graphe repart et la phrase se termine.
    lecteur.reveillerSon?.();
    contexte.state = 'running';
    delete contexte.currentTime;
    contexte.ecoutes.forEach((f) => f());
    await avancer(8000, 100);
    expect(lecteur.estOccupe()).toBe(false);
    lecteur.arreter();
  });
});
