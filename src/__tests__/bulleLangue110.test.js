import { decouper, extraireEcoutes, texteParle } from '../lib/storage/ardoise';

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
