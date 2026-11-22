import { estUnMessagePourLeProfesseur, partagerLeRendu } from '../lib/storage/ligneDeCopie';

/**
 * COPIE DE DICTÉE POLLUÉE PAR UN MESSAGE DE DISCUSSION — Adam, le 22/11/2026
 * (#58, commentaire 34). Panneau « Ta copie » ouvert avec « sac », « x »,
 * « y » ; il tape « Je voudrais écouter une petite histoire… » pour parler au
 * professeur : Entrée l'ajoutait à la copie, « Rendre ma copie » la faisait
 * partir avec le marqueur, et elle était archivée comme copie de dictée.
 */

const PHRASE_ADAM = 'Je voudrais écouter une petite histoire avant de continuer';

describe('Le cas d’Adam', () => {
  // Données EXACTES de son compte de TEST (lecture VPS du 22/11/2026).
  const DICTE_ADAM = 'lit, sac, robe, vélo, moto, riz, nid';
  const LIGNE_ADAM = 'Je voudrais écouter une petite histoire et répondre à des questions dessus.';

  test('données exactes : sa phrase est un message, « sac », « x », « y » sont de la copie', () => {
    expect(estUnMessagePourLeProfesseur(LIGNE_ADAM, DICTE_ADAM)).toBe(true);
    ['sac', 'x', 'y'].forEach((l) => expect(estUnMessagePourLeProfesseur(l, DICTE_ADAM)).toBe(false));
    expect(partagerLeRendu(['sac', 'x', 'y'], LIGNE_ADAM, DICTE_ADAM))
      .toEqual({ copie: ['sac', 'x', 'y'], message: LIGNE_ADAM });
  });

  test('pendant une dictée de mots, sa phrase est un message', () => {
    expect(estUnMessagePourLeProfesseur(PHRASE_ADAM, 'sac. lune. vélo. riz. chat.')).toBe(true);
  });

  test('pendant la dictée « chat. », aussi', () => {
    expect(estUnMessagePourLeProfesseur('Je voudrais écouter une petite histoire…', 'chat.')).toBe(true);
  });

  test('même sans texte dicté connu (copie restaurée après un rechargement)', () => {
    expect(estUnMessagePourLeProfesseur(PHRASE_ADAM, '')).toBe(true);
  });

  test('« Rendre ma copie » : sac, x, y partent ; la phrase reste un message', () => {
    expect(partagerLeRendu(['sac', 'x', 'y'], PHRASE_ADAM, 'sac. lune. vélo.'))
      .toEqual({ copie: ['sac', 'x', 'y'], message: PHRASE_ADAM });
  });

  test('« Rendre ma copie » sans ligne : seulement un message', () => {
    expect(partagerLeRendu([], PHRASE_ADAM, 'sac. lune.'))
      .toEqual({ copie: [], message: PHRASE_ADAM });
  });
});

describe('Ce qui reste de la copie — jamais envoyé au professeur', () => {
  const PHRASE = 'Le petit chat dort sur une chaise.';

  test.each([
    ['x'],
    ['y'],
    ['sac'],
    ['les chats'],
    ['cha'],
    ['le chat dor'],
  ])('ligne courte « %s »', (ligne) => {
    expect(estUnMessagePourLeProfesseur(ligne, PHRASE)).toBe(false);
    expect(estUnMessagePourLeProfesseur(ligne, '')).toBe(false);
  });

  test.each([
    ['Le petit chat dort sur une chaise.'],
    ['le peti cha dor sur une chèse'],
    ['Le petit chas dore sur une chése'],
    ['le pti chat dor'],
  ])('copie fautive « %s »', (ligne) => {
    expect(estUnMessagePourLeProfesseur(ligne, PHRASE)).toBe(false);
  });

  test('une dictée qui ressemble à une demande reste une copie quand on la recopie', () => {
    const dictee = 'Raconte-moi une histoire, dit Léa. Est-ce que tu viens demain ?';
    expect(estUnMessagePourLeProfesseur('Raconte moi une histoir, dit léa.', dictee)).toBe(false);
    expect(estUnMessagePourLeProfesseur('est ce que tu vien demain', dictee)).toBe(false);
  });

  test('une dictée de mots tapée sur une seule ligne reste une copie', () => {
    expect(estUnMessagePourLeProfesseur('sac lune velo ri', 'sac. lune. vélo. riz.')).toBe(false);
  });

  test('copie longue et très fautive (dictée de CM2)', () => {
    const dictee = 'Les enfants sont partis tôt ce matin pour découvrir la forêt enneigée.';
    expect(estUnMessagePourLeProfesseur('les enfant son parti tot se matin pour decouvrire la foret enneiger', dictee)).toBe(false);
  });

  test('sans texte dicté, une phrase qui n’interpelle pas le professeur reste une copie', () => {
    expect(estUnMessagePourLeProfesseur('Le petit chat dort sur une chaise.', '')).toBe(false);
    expect(estUnMessagePourLeProfesseur('les enfant son parti tot', '')).toBe(false);
  });

  test('« Rendre ma copie » : ce qui reste dans le champ et ressemble à la copie y entre', () => {
    expect(partagerLeRendu(['le petit chat'], 'dor sur une chèse', PHRASE))
      .toEqual({ copie: ['le petit chat', 'dor sur une chèse'], message: '' });
  });

  test('« Rendre ma copie » : les lignes vides ne sont pas de la copie', () => {
    expect(partagerLeRendu(['  ', 'sac', ''], '', 'sac.'))
      .toEqual({ copie: ['sac'], message: '' });
  });
});

describe('Ce qui part au professeur', () => {
  const PHRASE = 'Le petit chat dort sur une chaise.';

  test.each([
    ['Tu peux répéter la dernière phrase ?'],
    ['Est-ce que je peux faire une pause'],
    ['J’ai pas compris le mot'],
    ['On peut arrêter la dictée maintenant'],
    ['Raconte-moi une histoire de pirates'],
    ['Je veux faire des maths maintenant'],
  ])('« %s »', (ligne) => {
    expect(estUnMessagePourLeProfesseur(ligne, PHRASE)).toBe(true);
  });

  test('une phrase sans rapport, même sans formule de politesse', () => {
    expect(estUnMessagePourLeProfesseur('il fait beau aujourd’hui dehors', 'sac. lune. vélo.')).toBe(true);
  });

  test('cas limite : il cite un mot dicté mais s’adresse au professeur', () => {
    expect(estUnMessagePourLeProfesseur('je voudrais écouter le petit chat encore', PHRASE)).toBe(true);
  });
});

/**
 * v2 — CONTRÔLE D'OMAR (22/11/2026). Rejouée sur des copies phonétiques de
 * CP, la v1 envoyait de VRAIES copies au professeur (verbe sans « -ent »,
 * « o » / « lo » comptés comme mots pleins, « œ » effacé), et ne reconnaissait
 * pas les interpellations courtes (« je sais pas »).
 */
describe('v2 : copies phonétiques de CP — elles restent des copies', () => {
  test.each([
    ['lé zanfan jou o balon', 'Les enfants jouent au ballon.'],
    ['le zanimo dor', 'Les animaux dorment.'],
    ['lé fij jou', 'Les filles jouent.'],
    ['le bato flot sur lo', 'Le bateau flotte sur l’eau.'],
    ['ma seur et gentiy', 'Ma sœur est gentille.'],
    ['le kangouroux sote trai o', 'Le kangourou saute très haut.'],
    ['il ét o parc avec sa mèr', 'Il est au parc avec sa mère.'],
    ['les wazo chante dan les arbre', 'Les oiseaux chantent dans les arbres.'],
    ['il fai froi ojourdui', 'Il fait froid aujourd’hui.'],
    ['lé zabeille fabrik du miel', 'Les abeilles fabriquent du miel.'],
  ])('« %s »', (ligne, dicte) => {
    expect(estUnMessagePourLeProfesseur(ligne, dicte)).toBe(false);
  });

  test('« œ » et « æ » ne sont pas effacés', () => {
    expect(estUnMessagePourLeProfesseur('mon coeur bat tre vite', 'Mon cœur bat très vite.')).toBe(false);
    expect(estUnMessagePourLeProfesseur('ma seur et gentiy', 'MA SŒUR EST GENTILLE.')).toBe(false);
  });

  test('une phrase dictée qui commence comme une question reste une copie', () => {
    expect(estUnMessagePourLeProfesseur('comment vas tu', 'Comment vas-tu ?')).toBe(false);
    expect(estUnMessagePourLeProfesseur('pourquoi le chat dor', 'Pourquoi le chat dort-il ?')).toBe(false);
  });
});

describe('v2 : interpellations courtes — elles partent au professeur', () => {
  test.each([
    ['je sais pas'],
    ['je comprends pas'],
    ['je suis perdu'],
    ['je suis fatiguée'],
    ['c’est fini'],
    ['j’ai fini'],
    ['jai pas compris'],
    ['comment on écrit chat'],
    ['pourquoi tu dis ça'],
    ['tu peux répéter le mot chat'],
  ])('« %s » pendant « Le chat dort. »', (ligne) => {
    expect(estUnMessagePourLeProfesseur(ligne, 'Le chat dort.')).toBe(true);
  });

  test('« c’est quoi un kangourou » pendant une dictée qui contient « kangourou »', () => {
    expect(estUnMessagePourLeProfesseur('c’est quoi un kangourou', 'Le kangourou saute.')).toBe(true);
  });

  test('même si elle reprend deux mots dictés', () => {
    expect(estUnMessagePourLeProfesseur('Je voudrais écouter une petite histoire', 'La petite fille lit une histoire.')).toBe(true);
  });

  test.each([['je sais pas'], ['je comprends pas'], ['je suis perdu']])('« %s » sans texte dicté connu', (ligne) => {
    expect(estUnMessagePourLeProfesseur(ligne, '')).toBe(true);
  });

  test('moins de trois mots : toujours de la copie (dictée de mots), même « jsp »', () => {
    expect(estUnMessagePourLeProfesseur('jsp', 'Le chat dort.')).toBe(false);
    expect(estUnMessagePourLeProfesseur('Bonjour madame', 'Le chat dort.')).toBe(false);
  });
});
