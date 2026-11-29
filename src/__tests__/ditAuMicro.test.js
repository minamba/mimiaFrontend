/**
 * DIT AU MICRO (29/11/2026) — le serveur doit savoir si la réponse vient de la reconnaissance vocale.
 *
 * En cours de langue, un mot court dit au micro arrive parfois écrit « à la française » (« se » → « C ») : le
 * professeur doit alors juger le SON. Mais une réponse TAPÉE se juge sur l'orthographe (« yama » pour « llama »
 * reste faux). L'indicateur ne part donc QUE pour un message du micro, et rien de plus pour un message tapé.
 */
import { envoyerMessage, MESSAGE_SEND_REQUEST } from '../lib/actions/chatActions';
import { envoyerMessageStream } from '../lib/api/chatApi';

const corpsEnvoye = async (options) => {
  // eslint-disable-next-line global-require
  global.TextDecoder = global.TextDecoder ?? require('util').TextDecoder;
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    body: { getReader: () => ({ read: () => Promise.resolve({ done: true }), closed: Promise.resolve() }) },
  });
  await envoyerMessageStream(7, 'se', options);
  const corps = JSON.parse(fetchMock.mock.calls[0][1].body);
  fetchMock.mockRestore();
  return corps;
};

test('un message dit au micro part avec ditAuMicro: true', async () => {
  const corps = await corpsEnvoye({ ditAuMicro: true });
  expect(corps).toMatchObject({ contenu: 'se', ditAuMicro: true });
});

test('un message tapé n’envoie aucun indicateur', async () => {
  expect(await corpsEnvoye({})).not.toHaveProperty('ditAuMicro');
  expect(await corpsEnvoye({ ditAuMicro: false })).not.toHaveProperty('ditAuMicro');
});

test('l’action porte l’indicateur, faux par défaut', () => {
  const tape = envoyerMessage(1, 'llama');
  expect(tape.type).toBe(MESSAGE_SEND_REQUEST);
  expect(tape.payload.ditAuMicro).toBe(false);

  const dit = envoyerMessage(1, 'se', null, null, null, null, null, true);
  expect(dit.payload.ditAuMicro).toBe(true);
});
