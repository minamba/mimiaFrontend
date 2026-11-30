/**
 * #120 — Deux au revoir de suite en fin de séance (Adam, espagnol 3e et 5e, 30/11/2026).
 *
 * Cas figés AVANT le code : le message EXACT du professeur (fil-lot15-5e.txt, 16:34:52),
 * puis la forme balisée de la 3e (« [ES]…¡Hasta pronto![/ES] »).
 */

import { clotureDejaDite, sembleDireAuRevoir } from '../lib/storage/ardoise';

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

  test('entrées vides', () => {
    expect(clotureDejaDite('')).toBe(false);
    expect(clotureDejaDite(null)).toBe(false);
    expect(clotureDejaDite(undefined)).toBe(false);
    expect(clotureDejaDite('[FIN_SEANCE]')).toBe(false);
  });
});
