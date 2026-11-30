/**
 * #120 — Deux au revoir de suite en fin de séance (Adam, espagnol 3e et 5e, 30/11/2026).
 *
 * Cas figés AVANT le code : le message EXACT du professeur (fil-lot15-5e.txt, 16:34:52),
 * puis la forme balisée de la 3e (« [ES]…¡Hasta pronto![/ES] »).
 */

import { aQuelqueChoseAMontrer, clotureDejaDite, sembleDireAuRevoir } from '../lib/storage/ardoise';

const BILAN_5E = '[ARDOISE]\nMi madre está cansada hoy. — estar : un état passager\n[/ARDOISE]\n\n'
  + '¡Perfecto, Adam! Está, con acento, y cansada, en femenino — todo correcto ahora.\n\n'
  + "On s'arrête là pour aujourd'hui. Tu as bien consolidé l'accent écrit (está, estáis) et "
  + "l'accord féminin avec madre. Il nous reste francés à finir et un peu de répétition orale "
  + 'pour la prochaine fois. ¡Hasta pronto, Adam!';

const SECOND_5E = "Le temps est écoulé, Adam ! Tu as bien consolidé l'accent sur está et l'accord "
  + 'féminin de cansada aujourd\'hui. On reprendra francés et un peu de répétition orale la '
  + 'prochaine fois. ¡Hasta pronto!';

// Message EXACT (conversation 69, 16:18:48, fil-lot15-3e.txt copié du VPS).
const BILAN_3E = '[ARDOISE]\nYo se ducho todos los días por la mañana.\n'
  + '✗ « se » : ce pronom ne va pas avec cette personne\n[/ARDOISE]\n\n'
  + '[ES]¡Sí, Adam! "Me ducho". Con "yo" es "me".[/ES]\n\n'
  + '[ES]Vamos a parar aquí por hoy. Hemos trabajado bien ser y estar, que ya dominas solo, y empezamos '
  + 'la pronunciación de la erre fuerte, con "perro" cada vez mejor. La próxima vez seguimos con "carro" '
  + 'y con el pronombre "me" en "ducharse".[/ES]';

const SECOND_3E = '[ES]Se acabó el tiempo, Adam. Hoy avanzaste mucho: ser y estar ya los dominas solo… '
  + '¡Hasta pronto![/ES]';

describe('#120 — la conclusion est déjà dite', () => {
  test("5e : message exact d'Adam (bilan + ¡Hasta pronto, Adam!)", () => {
    expect(clotureDejaDite(BILAN_5E)).toBe(true);
    // Le filet d'avant (français seul, dernière phrase) ne le voyait pas : c'est le bug.
    expect(sembleDireAuRevoir(BILAN_5E)).toBe(false);
  });

  test('3e : « Vamos a parar aquí por hoy » au milieu, prochaine fois en dernier', () => {
    expect(clotureDejaDite(BILAN_3E)).toBe(true);
  });

  test('balises [ES] autour de la dernière phrase', () => {
    expect(clotureDejaDite(SECOND_3E)).toBe(true);
    expect(sembleDireAuRevoir(SECOND_3E)).toBe(false);
    expect(clotureDejaDite(SECOND_5E)).toBe(true);
  });

  test('autres langues et formules', () => {
    expect(clotureDejaDite('Great job on the past tense today. See you next time, Adam!')).toBe(true);
    expect(clotureDejaDite("That's all for today. You worked well on the plurals.")).toBe(true);
    expect(clotureDejaDite('Gut gemacht! Bis bald, Adam.')).toBe(true);
    expect(clotureDejaDite('Bravo pour les fractions. À bientôt Bilal !')).toBe(true);
    expect(clotureDejaDite("C'est tout pour aujourd'hui, la prochaine fois on reprend les accords.")).toBe(true);
    expect(clotureDejaDite('[ES]Lo dejamos aquí por hoy.[/ES] La prochaine fois, on finit francés.')).toBe(true);
  });

  test('un message de cours ordinaire ne compte pas', () => {
    expect(clotureDejaDite('Repite, por favor : [ES]Mi padre habla español y francés.[/ES]')).toBe(false);
    expect(clotureDejaDite('¿Cómo se dice « fatiguée » en español?')).toBe(false);
    expect(clotureDejaDite('Bilan : tu as bien travaillé ser et estar. Tu veux essayer une dernière phrase ?')).toBe(false);
    // Un adieu cité en passant, pas en dernière phrase.
    expect(clotureDejaDite('Hier on s\'est dit « hasta luego ». Maintenant, écris « je suis fatigué » en espagnol.')).toBe(false);
    // Une phrase à traduire qui contient « adiós » mais finit par la consigne.
    expect(clotureDejaDite('Traduis : [ES]Adiós, mamá.[/ES] Qu\'est-ce que ça veut dire ?')).toBe(false);
  });

  // #120 v2 — les 10 faux positifs relevés par Omar (rejeu : ancien filet false, v1 TRUE).
  test.each([
    'Répète après moi : [ES]¡Adiós![/ES]',
    'Écris la phrase : [ES]Hasta luego, Pedro.[/ES]',
    'Lis à voix haute : [ES]Nos vemos mañana en la escuela.[/ES]',
    '[ES]¿Cómo te despides de tu profesor? Puedes decir: hasta mañana.[/ES]',
    '[EN]Read this sentence aloud: See you later, Tom.[/EN]',
    'Traduis en espagnol : « À demain, Marie ! »',
    'Lis ce dialogue : « Bonjour ! — Bonne journée ! »',
    "Time's up est une expression anglaise. Que veut-elle dire ?",
    'Le temps est écoulé ! La réponse était 56. Suivante : 8 x 7 ?',
    'Le temps est écoulé pour cette question, passons à la suivante. Combien font 7 x 8 ?',
  ])('v2 — exercice, pas une conclusion : %s', (message) => {
    expect(clotureDejaDite(message)).toBe(false);
  });

  // Les mêmes, sans le « ? » final ni le « : » : chaque garde joue seule.
  test('v2 — gardes isolées', () => {
    // guillemets seuls (pas de « : », pas de question)
    expect(clotureDejaDite('Voici le dialogue. « Bonjour ! — Bonne journée ! »')).toBe(false);
    expect(clotureDejaDite('Voici le dialogue. "Hola. — Hasta luego."')).toBe(false);
    // consigne seule, sans « : »
    expect(clotureDejaDite('Répète après moi [ES]¡Adiós![/ES]')).toBe(false);
    expect(clotureDejaDite('[EN]Repeat after me, see you later.[/EN]')).toBe(false);
    // explication de mot, sans question
    expect(clotureDejaDite("Time's up est une expression anglaise. Retiens-la.")).toBe(false);
    // minuteur d'exercice, sans question
    expect(clotureDejaDite('Le temps est écoulé ! La réponse était 56. Passons à la suivante.')).toBe(false);
    // … mais un vrai « le temps est écoulé » de fin de séance compte toujours
    expect(clotureDejaDite("Le temps est écoulé, Adam ! Bravo pour aujourd'hui.")).toBe(true);
  });

  // 🟡 #3 d'Omar : formules manquantes.
  test.each([
    'À la semaine prochaine, Adam !',
    'Merci Adam, à plus tard !',
    'Bonne fin de séance, Adam !',
    'On a fini. À plus, Adam !',
  ])('v2 — formule d\'adieu ajoutée : %s', (message) => {
    expect(clotureDejaDite(message)).toBe(true);
  });

  test('v2 — « à plus » au sens de « davantage » ne compte pas', () => {
    expect(clotureDejaDite('Dans ce panier, il y a plus de pommes que de poires.')).toBe(false);
    expect(clotureDejaDite('Bravo, tu as plus de points qu\'hier. Continue comme ça.')).toBe(false);
  });

  // ⚪ d'Omar : le message de la fin silencieuse, persisté réduit aux blocs, ne
  // s'affiche pas au rechargement de la page (Chat.js filtre l'historique par
  // aQuelqueChoseAMontrer) — ni bulle vide, ni 2e au revoir.
  test('v2 — un message réduit aux blocs ne s\'affiche pas au retour', () => {
    expect(aQuelqueChoseAMontrer('[FIN_SEANCE]')).toBe(false);
    expect(aQuelqueChoseAMontrer('[FICHE]Ser y estar : ...[/FICHE]\n\n'
      + '[RAPPORT]Adam a consolidé l\'accent écrit.[/RAPPORT]\n\n[FIN_SEANCE]')).toBe(false);
  });

  // 🟠 v3 d'Omar : format réel de l'app — consigne, retour à la ligne, modèle
  // balisé ; ou consigne dans la phrase PRÉCÉDENTE.
  test.each([
    'Écoute bien :\n\n[ES]¡Hasta luego, Pedro![/ES]',
    'Répète après moi :\n[ES]¡Adiós![/ES]',
    'Nouvelle phrase à écrire :\n\n[ES]Hasta mañana, profesor.[/ES]',
    'Lis à voix haute :\n[ES]Nos vemos el lunes.[/ES]',
    '[ES]Escucha bien:[/ES]\n\n[ES]Adiós, mamá.[/ES]',
    'Répète après moi. [ES]¡Adiós, mamá![/ES]',
    '[EN]Listen and repeat. Goodbye![/EN]',
    '[ES]Repite conmigo. Hasta mañana.[/ES]',
    'Lis bien la phrase du tableau. [ES]Nos vemos el lunes.[/ES]',
    'Ta dernière phrase à traduire. [EN]Goodbye, see you soon.[/EN]',
  ])('v3 — modèle à répéter après la consigne, pas une conclusion : %s', (message) => {
    expect(clotureDejaDite(message)).toBe(false);
  });

  test('v3 — une vraie clôture sur plusieurs lignes compte toujours', () => {
    expect(clotureDejaDite("On s'arrête là pour aujourd'hui.\n\n[ES]¡Hasta pronto, Adam![/ES]")).toBe(true);
    expect(clotureDejaDite('Bravo Adam, tu as bien travaillé.\n[ES]¡Hasta pronto![/ES]')).toBe(true);
    expect(clotureDejaDite('Voici ton bilan : tu maîtrises ser et estar.\n\nÀ bientôt, Adam !')).toBe(true);
  });

  test('entrées vides', () => {
    expect(clotureDejaDite('')).toBe(false);
    expect(clotureDejaDite(null)).toBe(false);
    expect(clotureDejaDite(undefined)).toBe(false);
    expect(clotureDejaDite('[FIN_SEANCE]')).toBe(false);
  });
});
