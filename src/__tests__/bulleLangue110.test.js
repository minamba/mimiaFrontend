import { decouper, extraireArdoises, extraireEcoutes, texteParle } from '../lib/storage/ardoise';

/**
 * #110 (Adam, espagnol lot 7) : ce que le professeur dit dans la langue ([ES], [EN]…) s'affiche dans la bulle
 * ET se prononce ; seul un passage ANNONCÉ À ÉCOUTER (compréhension orale) reste caché. Messages d'Adam.
 */
const affiche = (texte) => decouper(texte).map((s) => s.texte ?? s.contenu ?? '').join(' ');

describe('#110 — le texte en langue étrangère s’affiche dans la bulle', () => {
  it('accueil : « Hola Adam, [ES]bienvenido de nuevo[/ES]. » ne donne plus « Hola Adam, . »', () => {
    const message = 'Hola Adam, [ES]bienvenido de nuevo[/ES]. Tu as écrit « hable » : regarde le tableau.';
    expect(affiche(message)).toContain('Hola Adam, bienvenido de nuevo.');
    expect(affiche(message)).not.toContain('[ES]');
    expect(texteParle(message)).toContain('bienvenido de nuevo');
  });

  it('explication : la définition et l’exemple en [ES] s’affichent', () => {
    const message = 'Bonne question !\n[ES]El pretérito indefinido se usa para contar una acción terminada en el pasado.[/ES]\n'
      + 'Par exemple : [ES]Ayer fui al cine.[/ES]';
    const vu = affiche(message);
    expect(vu).toContain('El pretérito indefinido se usa para contar una acción terminada');
    expect(vu).toContain('Ayer fui al cine.');
  });

  it('3e : la question et la correction en [ES] s’affichent', () => {
    const vu = affiche('[ES]Está bien elegido cansada… ¿Qué le falta?[/ES]\n'
      + '[ES]niño se escribe con una letra especial que le falta[/ES]');
    expect(vu).toContain('¿Qué le falta?');
    expect(vu).toContain('niño se escribe con una letra especial');
  });

  it('pendant le flux : un passage ordinaire encore ouvert s’affiche déjà', () => {
    expect(affiche('Hola Adam, [ES]bienvenido de')).toContain('bienvenido de');
  });

  it('modèle à répéter : « Écoute, puis répète : [ES]…[/ES] » s’affiche', () => {
    expect(affiche('Écoute-moi, puis répète : [ES]Ayer hablé con mi amigo.[/ES]')).toContain('Ayer hablé con mi amigo.');
    expect(affiche('Répète : [ES]perro[/ES]')).toContain('perro');
  });

  it('aucune carte de vitesse pour un passage ordinaire (la voix ne s’arrête pas)', () => {
    expect(extraireEcoutes('Hola Adam, [ES]bienvenido de nuevo[/ES].')).toBe('');
    expect(extraireEcoutes('[ES]El pretérito indefinido se usa para contar una acción terminada.[/ES]')).toBe('');
  });
});

describe('#110 — la compréhension orale reste cachée', () => {
  it.each([
    'Écoute bien, je te lis une phrase.\n[ES]Mi hermano tiene doce años.[/ES]\nQu’est-ce que tu as compris ?',
    'Réécoute juste la fin.\n[ES]Mi hermano tiene doce años.[/ES]',
    'Je te relis le texte. [ES]Mi hermano tiene doce años.[/ES]',
  ])('%s', (message) => {
    expect(affiche(message)).not.toContain('Mi hermano');
    expect(extraireEcoutes(message)).toBe('Mi hermano tiene doce años.');
  });

  it('plusieurs passages après une seule annonce restent tous cachés', () => {
    const message = 'Écoute bien, je te lis un court dialogue.\n[ES]¿Cómo te llamas?[/ES]\n[ES]Me llamo Lucía.[/ES]\nQui parle ?';
    const vu = affiche(message);
    expect(vu).not.toContain('Cómo te llamas');
    expect(vu).not.toContain('Me llamo Lucía');
  });

  it('un passage d’écoute encore ouvert (flux) reste caché', () => {
    expect(affiche('Écoute bien. [EN]The cat is')).not.toContain('The cat');
  });
});

/**
 * Contrôle d'Omar (v2) : les deux sens du détecteur, et la PORTÉE de l'annonce.
 * Portée : l'annonce vaut pour le passage qui la suit et pour les passages enchaînés juste après
 * (seulement espaces, ponctuation, « et / puis / ou » entre eux). Une phrase en français intercalée l'arrête.
 */
describe('#110 v2 — faux positifs éteints : ces passages S’AFFICHENT', () => {
  it.each([
    ['Écoute, c’est presque ça : [ES]fui[/ES]', 'fui'],
    ['Répète : [ES]el coche[/ES]', 'el coche'],
    ['Écoute, puis répète : [ES]el coche[/ES]', 'el coche'],
    ['Écoute et répète : [EN]I would like a cup of tea.[/EN]', 'I would like a cup of tea.'],
    ['Écoute bien la différence entre [ES]pero[/ES] et [ES]perro[/ES].', 'pero et perro'],
  ])('%s', (message, attendu) => {
    expect(affiche(message)).toContain(attendu);
    expect(affiche(message)).not.toMatch(/\[\/?(ES|EN)\]/);
    expect(extraireEcoutes(message)).toBe('');
  });

  it('prononciation au son (lot 8) : le modèle « Répète : [ES]el coche[/ES] » s’affiche et se prononce', () => {
    const message = 'À toi ! Répète : [ES]el coche[/ES]';
    expect(affiche(message)).toContain('Répète : el coche');
    expect(texteParle(message)).toContain('el coche');
  });
});

describe('#110 v2 — vraies écoutes : CACHÉES + carte de vitesse', () => {
  it.each([
    ['Je vais te lire un texte : [ES]Pedro vive en Madrid con su familia.[/ES]', 'Pedro vive en Madrid con su familia.'],
    ['Compréhension orale : écoute bien. [ES]Pedro vive en Madrid con su familia.[/ES]', 'Pedro vive en Madrid con su familia.'],
    ['Je te relis : [EN]The cat is sleeping on the sofa.[/EN]', 'The cat is sleeping on the sofa.'],
  ])('%s', (message, passage) => {
    expect(affiche(message)).not.toContain(passage);
    expect(extraireEcoutes(message)).toBe(passage);
  });
});

describe('#110 v2 — portée de l’annonce', () => {
  it('Lucía lit un texte puis pose une question en [ES] : texte caché, question AFFICHÉE', () => {
    const message = 'Je te lis le texte : [ES]Pedro vive en Madrid con su familia.[/ES]. '
      + 'Maintenant, réponds : [ES]¿Dónde está Pedro?[/ES]';
    const vu = affiche(message);
    expect(vu).not.toContain('Pedro vive en Madrid');
    expect(vu).toContain('¿Dónde está Pedro?');
    expect(extraireEcoutes(message)).toBe('Pedro vive en Madrid con su familia.');
  });

  it('passages enchaînés sans phrase française entre eux (« et », ponctuation) : tous cachés', () => {
    const message = 'Écoute bien : [ES]Hola.[/ES] — [ES]¿Qué tal?[/ES] et [ES]Muy bien.[/ES]';
    const vu = affiche(message);
    expect(vu).not.toContain('Hola.');
    expect(vu).not.toContain('Qué tal');
    expect(vu).not.toContain('Muy bien');
  });

  it('pendant le flux : la question encore ouverte après la lecture s’affiche déjà', () => {
    expect(affiche('Je te lis : [ES]Pedro vive en Madrid.[/ES] Réponds : [ES]¿Dónde')).toContain('¿Dónde');
  });
});

/**
 * #110 v3 (contrôle d'Omar) : l'écoute des mots de Marine (anglais). Messages RÉELS recopiés à l'identique de l'e2e
 * `revues/bug-57-repetition-en-langue/v3/preuves/e2e-branche.txt` (l. 2-28) et du test back EcouteRepriseNoteDeSeance.
 * Les annonces sont imposées par le back (VerificationSonService, SyntheseVocaleService.AnnoncesFixes).
 */
describe('#110 v3 — écoute des mots : le mot à deviner reste CACHÉ', () => {
  it.each([
    ['Voici le prochain mot.  [EN]Blue[/EN]  Qu\'as-tu entendu ?', 'Blue'],
    ['Ah, "bleu" c\'est bien le mot en français, tu as compris le sens !  Je te le redis.  [EN]Blue[/EN]  Qu\'as-tu entendu ? ', 'Blue'],
    ['Ça veut dire "bleu" en français, tu as bien compris le sens ! Mais je veux que tu me dises le mot anglais, pas sa traduction.  Je te le redis.  [EN]Blue[/EN]  Qu\'as-tu entendu ? ', 'Blue'],
    ['Presque ! "Rouge", c\'est bien le sens du mot, mais là je te demande comment il sonne en anglais, pas la traduction.  Réécoute bien :  Je te le redis.  [EN]Red[/EN]  Qu\'as-tu entendu ? ', 'Red'],
    ['Tu as bien compris le sens, c\'est malin ! Mais là, je veux le mot en anglais, pas en français.  Je te le redis.  [EN]Red[/EN]  Qu\'as-tu entendu ? ', 'Red'],
    ['Ah, tu as compris le sens, c\'est bien "tigre" en français ! Mais je veux le mot anglais, celui que tu entends dans ma voix.  Je te le redis.  [EN]Tiger[/EN]  Qu\'as-tu entendu ? ', 'Tiger'],
    ['[TABLEAU_EFFACE]  On reprend l\'écoute du mot.  Je te le redis.  [EN]red[/EN]', 'red'],
    ['On reprend l\'écoute des mots.\n\n[EN]Two[/EN]\n\nQu\'as-tu entendu ?', 'Two'],
    ['Voici le premier mot.  [EN]Cat[/EN]  Qu\'as-tu entendu ?', 'Cat'],
    ['Voici la première syllabe.  [EN]sh[/EN]  Qu\'as-tu entendu ?', 'sh'],
    ['Voici la prochaine syllabe.  [EN]ee[/EN]  Qu\'as-tu entendu ?', 'ee'],
    ['Je te la redis.  [EN]ee[/EN]  Qu\'as-tu entendu ?', 'ee'],
    ['Pas de souci, je te le répète encore une fois.  [EN]Dog[/EN]  Qu\'as-tu entendu ?', 'Dog'],
  ])('%s', (message, mot) => {
    expect(affiche(message)).not.toMatch(new RegExp(`(?<![\\p{L}])${mot}(?![\\p{L}])`, 'u'));
    expect(extraireEcoutes(message)).toBe(mot);
  });

  it('« Bravo, c\'est bien ça : [EN]blue[/EN] ! » : la correction s\'affiche, le mot suivant reste caché', () => {
    const message = 'Bravo, c\'est bien ça : [EN]blue[/EN] !  Voici le prochain mot.  [EN]Dog[/EN]  Qu\'as-tu entendu ?';
    const vu = affiche(message);
    expect(vu).toContain('blue');
    expect(vu).not.toContain('Dog');
    expect(extraireEcoutes(message)).toBe('Dog');
  });

  it('« redis » adressé à l\'élève reste un modèle à répéter (affiché)', () => {
    expect(affiche('Redis après moi : [EN]Blue[/EN]')).toContain('Blue');
    expect(affiche('Écoute bien et redis-le : [EN]Tiger[/EN]')).toContain('Tiger');
    expect(affiche('Écoute, puis répète : [EN]Red[/EN]')).toContain('Red');
  });
});

describe('#110 v3 — « Écoute, » + annonce d\'un texte', () => {
  it('« Écoute, voici le texte : [ES]…[/ES] » est CACHÉ', () => {
    const message = 'Écoute, voici le texte : [ES]Pedro vive en Madrid.[/ES]';
    expect(affiche(message)).not.toContain('Pedro');
    expect(extraireEcoutes(message)).toBe('Pedro vive en Madrid.');
  });

  it('« Écoute, c\'est presque ça : [ES]fui[/ES] » reste AFFICHÉ', () => {
    expect(affiche('Écoute, c\'est presque ça : [ES]fui[/ES]')).toContain('fui');
    expect(extraireEcoutes('Écoute, c\'est presque ça : [ES]fui[/ES]')).toBe('');
  });
});

/** Rejeu du détecteur sur des messages ordinaires de même forme : rien ne doit être caché. */
describe('#110 v3 — messages ordinaires : AFFICHÉS', () => {
  it.each([
    ['Bravo ! Le mot suivant est facile : [EN]cat[/EN].', 'cat'],
    ['Écoute, tu as presque trouvé : [EN]sheep[/EN] et pas ship.', 'sheep'],
    ['Écoute, la bonne réponse était [ES]el perro[/ES].', 'el perro'],
    ['Super ! On dit [EN]Good morning[/EN] le matin.', 'Good morning'],
    ['Je te redemande : comment dit-on chien ? C\'est [EN]dog[/EN].', 'dog'],
  ])('%s', (message, mot) => {
    expect(affiche(message)).toContain(mot);
  });
});

/**
 * v4 (retest lot 8, messages EXACTS d'Adam) : annonce de lecture DITE EN ESPAGNOL ; « à répéter » avant « Voici le prochain mot » ;
 * « Réessaie en m'écoutant bien » ; passage recopié au tableau.
 */
describe('#110 v4 — annonce de lecture en espagnol : passage CACHÉ + carte de vitesse', () => {
  it('Seconde : « [ES]¡Vale, vamos a hacer una comprensión oral! Escucha bien, te voy a leer un texto corto.[/ES] [ES]Pedro…[/ES] »', () => {
    const message = '[ES]¡Vale, vamos a hacer una comprensión oral! Escucha bien, te voy a leer un texto corto.[/ES] '
      + '[ES]Pedro se levantó temprano y fue al mercado con su abuela.[/ES]';
    const vu = affiche(message);
    expect(vu).toContain('te voy a leer un texto corto');
    expect(vu).not.toContain('Pedro');
    expect(extraireEcoutes(message)).toBe('Pedro se levantó temprano y fue al mercado con su abuela.');
  });

  it('3e : « Voy a leer otra vez el texto. Escucha bien. » puis le passage', () => {
    const message = '[ES]¡Muy bien, Adam! "Me levanto a las siete" está perfecto.[/ES]\n\n[ARDOISE]\nMe levanto a las siete.\n[/ARDOISE]\n\n'
      + '[ES]Ahora volvemos a la comprensión oral de antes. Voy a leer otra vez el texto. Escucha bien.[/ES]\n\n'
      + '[ES]Todos los días, mi hermano se despierta a las siete y media. Se ducha rápido y desayuna con su madre antes de ir al instituto en autobús.[/ES]\n\n'
      + '¿Qué hace el hermano por la mañana? Dis-moi ce que tu as compris, en espagnol si tu peux.';
    const vu = affiche(message);
    expect(vu).toContain('Voy a leer otra vez el texto. Escucha bien.');
    expect(vu).toContain('está perfecto');
    expect(vu).not.toContain('Todos los días');
    expect(vu).toContain('¿Qué hace el hermano');
    expect(extraireEcoutes(message)).toMatch(/^Todos los días/);
  });

  it('3e : « Escucha bien, voy a leer un texto corto. » — passage caché ET pas recopié au tableau', () => {
    const message = '[ES]¡Muy bien, Adam! Lo has entendido todo.[/ES]\n\n'
      + '[ARDOISE]\nEsta mañana, mi hermana se levantó temprano, se vistió deprisa y salió de casa sin desayunar.\n[/ARDOISE]\n\n'
      + '[ES]Escucha bien, voy a leer un texto corto.[/ES]\n\n'
      + '[ES]Esta mañana, mi hermana se levantó temprano, se vistió deprisa y salió de casa sin desayunar.[/ES]\n\n'
      + '¿Qué hizo la hermana esta mañana? Dime en español lo que has entendido.';
    expect(affiche(message)).not.toContain('Esta mañana');
    expect(extraireArdoises(message)).toEqual([]);
    expect(extraireEcoutes(message)).toMatch(/^Esta mañana/);
  });

  it('annonce en espagnol HORS balise : « Escucha bien. [ES]…[/ES] » est caché', () => {
    expect(affiche('Escucha bien. [ES]Marta vive en Sevilla con sus padres.[/ES]')).not.toContain('Marta');
    expect(affiche('Te lo repito: [ES]Marta vive en Sevilla.[/ES]')).not.toContain('Marta');
  });
});

describe('#110 v4 — Marine CP : « à répéter » AVANT « Voici le prochain mot » → mot caché', () => {
  it.each([
    ["D'abord, un petit mot à répéter. Voici le prochain mot. [EN]Yellow[/EN] Qu'as-tu entendu ?", 'Yellow'],
    ["D'accord, on continue avec un mot à répéter ! Voici le prochain mot. [EN]cow[/EN]", 'cow'],
    ['On va répéter des syllabes. Voici la prochaine syllabe. [EN]ba[/EN]', 'ba'],
  ])('%s', (message, mot) => {
    expect(affiche(message)).not.toMatch(new RegExp(`(?<![\p{L}])${mot}(?![\p{L}])`, 'u'));
  });

  it('mais une consigne de répétition APRÈS l\'annonce fixe affiche le modèle', () => {
    expect(affiche('Voici le prochain mot. Répète-le : [EN]cow[/EN]')).toContain('cow');
  });
});

describe('#110 v4 — modèles à imiter et messages ordinaires (FR et ES) : AFFICHÉS', () => {
  it.each([
    ["Réessaie en m'écoutant bien : [ES]carro[/ES]", 'carro'],
    ['Réessaie en écoutant bien : [ES]perro[/ES]', 'perro'],
    ['[ES]Escucha y repite: el carro.[/ES]', 'el carro'],
    ['[ES]Escucha la diferencia: pero, perro.[/ES]', 'pero, perro'],
    ['[ES]Escucha, casi lo tienes.[/ES] [ES]Se dice fui.[/ES]', 'Se dice fui'],
    ['[ES]¡Muy bien, Adam! Lo has entendido todo.[/ES] [ES]Ahora un ejercicio de vocabulario.[/ES]', 'Ahora un ejercicio'],
    ['[ES]Vamos a leer juntos la regla.[/ES] [ES]Ser se usa para la identidad.[/ES]', 'Ser se usa'],
    ['Bravo ! [ES]Muy bien.[/ES] [ES]Ahora conjuga el verbo ser.[/ES]', 'Ahora conjuga'],
  ])('%s', (message, mot) => {
    expect(affiche(message)).toContain(mot);
  });

  it('le tableau garde une ardoise ordinaire (même si un mot court du passage y figure)', () => {
    const message = '[ARDOISE]\nhermana\n[/ARDOISE]\nÉcoute bien : [ES]Mi hermana se levantó temprano.[/ES]';
    expect(extraireArdoises(message)).toEqual(['hermana']);
  });
});

/**
 * v5 (CORRIGER d'Omar, lot 8) : l'héritage depuis le passage précédent ne lit que sa DERNIÈRE PHRASE, et en espagnol
 * seuls l'impératif « escucha(d) » et les annonces de lecture comptent. Les 6 messages relevés par Omar s'affichent.
 */
describe('#110 v5 — messages ordinaires de Lucía (relevés par Omar) : AFFICHÉS', () => {
  it.each([
    ['[ES]¡Muy bien, Adam! Te escucho.[/ES] [ES]¿Cómo se dice "chien" en español?[/ES]', '¿Cómo se dice "chien" en español?'],
    ['[ES]Hola Adam, hoy vamos a practicar la comprensión oral y el vocabulario.[/ES] [ES]Primero, dime cómo estás.[/ES] [ES]¿Qué tal?[/ES]', 'Primero, dime cómo estás.'],
    ['[ES]Hola Adam, hoy vamos a practicar la comprensión oral y el vocabulario.[/ES] [ES]Primero, dime cómo estás.[/ES] [ES]¿Qué tal?[/ES]', '¿Qué tal?'],
    ['[ES]¿Has escuchado bien?[/ES] [ES]Ahora responde a la pregunta.[/ES]', 'Ahora responde a la pregunta.'],
    ['[ES]Escuchar es muy importante.[/ES] [ES]Hoy aprendemos el pretérito.[/ES]', 'Hoy aprendemos el pretérito.'],
    ['Te lo repito: se dice [ES]fui[/ES].', 'se dice fui'],
    ['[ES]Casi. Te lo repito: se dice "fui".[/ES] [ES]Yo fui al cine ayer.[/ES]', 'Yo fui al cine ayer.'],
  ])('%s → « %s » affiché, sans carte de vitesse', (message, attendu) => {
    expect(affiche(message)).toContain(attendu);
    expect(extraireEcoutes(message)).toBe('');
  });

  it('les annonces d\'Adam restent reconnues dans la DERNIÈRE phrase du passage précédent', () => {
    expect(affiche('[ES]¡Muy bien! Te escucho. Escucha bien.[/ES] [ES]Marta vive en Sevilla.[/ES]')).not.toContain('Marta');
    expect(affiche('[ES]Casi. Te lo repito:[/ES] [ES]Yo fui al cine ayer.[/ES]')).not.toContain('Yo fui');
    expect(affiche('[ES]Escucha bien. Hoy aprendemos el pretérito.[/ES] [ES]Ser se usa para la identidad.[/ES]')).toContain('Ser se usa');
  });
});

/**
 * #110 lot 10 (retest d'Adam, 3e) : la QUESTION posée APRÈS le passage lu, dans sa PROPRE balise [ES], héritait de l'écoute
 * (passages enchaînés) et disparaissait → bulle « Claro, te leo otro texto corto. Escucha bien. » puis un blanc.
 */
describe('#110 lot 10 — la question [ES] posée après le passage lu reste AFFICHÉE', () => {
  it('tour 5 : « Claro, te leo otro texto corto. Escucha bien. » + texte + « ¿Qué hicieron los padres…? Dime… »', () => {
    const message = '[ES]Claro, te leo otro texto corto. Escucha bien.[/ES]\n\n'
      + '[ES]El sábado pasado, mis padres fueron al mercado y compraron fruta para toda la semana.[/ES]\n\n'
      + '[ES]¿Qué hicieron los padres el sábado pasado? Dime en español lo que has entendido.[/ES]';
    const vu = affiche(message);
    expect(vu).toContain('Claro, te leo otro texto corto. Escucha bien.');
    expect(vu).not.toContain('El sábado pasado, mis padres');
    expect(vu).toContain('¿Qué hicieron los padres el sábado pasado? Dime en español lo que has entendido.');
    expect(extraireEcoutes(message)).toBe('El sábado pasado, mis padres fueron al mercado y compraron fruta para toda la semana.');
  });

  it('accueil : « Escucha bien, voy a leer un texto corto. » + texte + « ¿Qué hizo la hermana esta mañana? Dime… »', () => {
    const message = '[ES]¡Hola, Adam! Hoy vamos a practicar la comprensión oral.[/ES] [ES]Escucha bien, voy a leer un texto corto.[/ES]\n\n'
      + '[ES]Esta mañana, mi hermana se levantó temprano, se vistió deprisa y salió de casa sin desayunar.[/ES]\n\n'
      + '[ES]¿Qué hizo la hermana esta mañana? Dime en español lo que has entendido.[/ES]';
    const vu = affiche(message);
    expect(vu).toContain('Escucha bien, voy a leer un texto corto.');
    expect(vu).not.toContain('Esta mañana, mi hermana');
    expect(vu).toContain('¿Qué hizo la hermana esta mañana? Dime en español lo que has entendido.');
    expect(extraireEcoutes(message)).toMatch(/^Esta mañana/);
    expect(extraireEcoutes(message)).not.toContain('Dime');
  });

  it('annonce en français et question en [ES] enchaînée : question affichée', () => {
    const message = 'Je te la relis. [ES]Marta vive en Sevilla con sus padres.[/ES] [ES]¿Dónde vive Marta? Responde en español.[/ES]';
    const vu = affiche(message);
    expect(vu).not.toContain('Marta vive en Sevilla');
    expect(vu).toContain('¿Dónde vive Marta? Responde en español.');
  });

  it('une réplique du texte lu (dialogue) reste cachée, même avec « Dime, … » de dialogue', () => {
    const vu = affiche('Escucha bien: [ES]—Hola, Pedro.[/ES] [ES]—Dime, ¿qué quieres comer?[/ES] [ES]—Una pizza.[/ES]');
    expect(vu).not.toContain('Hola, Pedro');
    expect(vu).not.toContain('qué quieres comer');
    expect(vu).not.toContain('Una pizza');
  });
});
