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
