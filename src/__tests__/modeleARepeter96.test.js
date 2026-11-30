import { decouper, extraireEcoutes } from '../lib/storage/ardoise';
import { carteVitesseVisible } from '../lib/storage/vitesseEcoute';

/**
 * #96 KO lot 13 (Adam, 30/11, élève 3e, Lucía, prononciation à la voix) : une phrase À RÉPÉTER annoncée
 * EN ESPAGNOL (« [ES]Escucha otra vez, despacio.[/ES] [ES]phrase[/ES] ») était prise pour une compréhension
 * orale : cachée + carte « À quelle vitesse… ? » qui bloque la voix. Messages exacts du fil fil-lot13-es3e.txt.
 */
const affiche = (texte) => decouper(texte).map((s) => s.texte ?? s.contenu ?? '').join(' ');
const carte = (texte) => carteVitesseVisible({
  passageEcoute: extraireEcoutes(texte), passageChoisi: null, tourDuChoix: null, tourEleve: 2,
});
const MODELE = 'Mi hermano juega con su perro en el jardín.';

const TOUR_0 = '[ES]¡Muy buena idea, Adam! Vamos a trabajar la pronunciación.[/ES]\n\n'
  + 'Je vais te dire une phrase, tu l\'écoutes bien et tu la répètes après moi. Écoute :\n\n'
  + `[ES]${MODELE}[/ES]\n\n[ES]Ahora repite tú, despacio.[/ES]`;
const TOUR_1 = '[ES]Adam, no era exactamente la frase que te pedí, pero no importa. Escucha bien la pronunciación de tu frase.[/ES]\n\n'
  + '[ES]Él se llama Pedro.[/ES]\n\n'
  + '[ES]Está bien pronunciada. Ahora, ¿puedes repetir la frase que te había pedido antes?[/ES]\n\n\n\n'
  + `[ES]Escucha otra vez, despacio.[/ES]\n\n[ES]${MODELE}[/ES]`;
const TOUR_2 = '[ES]Muy bien pronunciado, Adam: "Tengo doce años". Pero esa no era la frase que te pedí antes.[/ES]\n\n'
  + `¿Puedes repetir la frase del ejercicio? Écoute bien encore une fois :\n\n[ES]${MODELE}[/ES]\n\n`
  + '[ES]Ahora repítela tú, despacio.[/ES]';

describe('#96 lot 13 — fil exact d’Adam : la phrase à répéter est AFFICHÉE et DITE, sans carte de vitesse', () => {
  it.each([['tour 0 (annonce en français)', TOUR_0], ['tour 1 (annonce EN ESPAGNOL, le KO)', TOUR_1], ['tour 2', TOUR_2]])(
    '%s', (_, message) => {
      expect(affiche(message)).toContain(MODELE);
      expect(extraireEcoutes(message)).toBe('');
      expect(carte(message)).toBe(false);
    },
  );

  it('pendant le flux (tour 1, phrase encore ouverte) : déjà affichée, pas de carte', () => {
    const flux = TOUR_1.slice(0, TOUR_1.lastIndexOf('[/ES]'));
    expect(affiche(flux)).toContain('Mi hermano juega con su perro');
    expect(carte(flux)).toBe(false);
  });
});

describe('#96 lot 13 — variantes d’annonce : modèle à répéter AFFICHÉ', () => {
  it.each([
    // espagnol, consigne de répéter dans le passage d'avant
    `[ES]¿Puedes repetir la frase?[/ES] [ES]Escucha otra vez, despacio.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Repite después de mí.[/ES] [ES]Escucha bien:[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Escucha bien y repítela.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Escucha y repite.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Vamos a practicar la pronunciación. Escucha:[/ES] [ES]${MODELE}[/ES]`,
    // consigne en français, annonce en espagnol
    `Répète après moi. [ES]Escucha otra vez.[/ES] [ES]${MODELE}[/ES]`,
    // français
    `Écoute, puis répète : [ES]${MODELE}[/ES]`,
    `Réécoute et répète : [ES]${MODELE}[/ES]`,
  ])('%s', (message) => {
    expect(affiche(message)).toContain(MODELE);
    expect(extraireEcoutes(message)).toBe('');
  });
});

describe('#96 lot 13 — non-régression #110 : vraie compréhension orale annoncée en espagnol CACHÉE + carte', () => {
  const TEXTE = 'Pedro se levantó temprano y fue al mercado con su hermana.';
  it.each([
    `[ES]Escucha bien, voy a leer un texto corto.[/ES] [ES]${TEXTE}[/ES]`,
    `[ES]¡Muy bien! Ahora, escucha otra vez, despacio.[/ES] [ES]${TEXTE}[/ES]`,
    `[ES]Escucha otra vez, despacio.[/ES] [ES]${TEXTE}[/ES] [ES]¿Qué compró Pedro? Dime lo que has entendido.[/ES]`,
    `Écoute bien, je te lis un texte. [ES]${TEXTE}[/ES]`,
  ])('%s', (message) => {
    expect(affiche(message)).not.toContain('Pedro se levantó');
    expect(extraireEcoutes(message)).toBe(TEXTE);
    expect(carte(message)).toBe(true);
  });
});

describe('#96 lot 14 (Omar) — faux négatifs : une MENTION de répétition ne transforme pas une vraie écoute en modèle', () => {
  const TEXTE = 'Pedro se levantó temprano y fue al mercado con su hermana.';
  const QUESTION = '¿Qué compró Pedro? Dime lo que has entendido.';
  it.each([
    ['a) « Ya sabes repetir. »', `[ES]¡Muy bien! Ya sabes repetir. Ahora escucha bien, voy a leer un texto.[/ES] [ES]${TEXTE}[/ES]`],
    ['b) « lo has repetido muy bien »', `[ES]¡Perfecto, lo has repetido muy bien![/ES] [ES]Ahora escucha bien, voy a leer un texto corto.[/ES] [ES]${TEXTE}[/ES]`],
    ['c) « Ya no hace falta repetir. »', `[ES]Ya no hace falta repetir.[/ES] [ES]Escucha otra vez, despacio.[/ES] [ES]${TEXTE}[/ES] [ES]${QUESTION}[/ES]`],
    ['d) « La pronunciación está mejor. »', `[ES]La pronunciación está mejor. Ahora, comprensión oral: escucha bien.[/ES] [ES]${TEXTE}[/ES]`],
    ['e) « Bravo pour la prononciation ! »', `Bravo pour la prononciation ! [ES]Ahora escucha bien, te leo un texto.[/ES] [ES]${TEXTE}[/ES]`],
  ])('%s : texte CACHÉ + carte', (_, message) => {
    expect(affiche(message)).not.toContain('Pedro se levantó');
    expect(extraireEcoutes(message)).toBe(TEXTE);
    expect(carte(message)).toBe(true);
  });

  it('c) la question posée après le texte reste affichée', () => {
    const message = `[ES]Ya no hace falta repetir.[/ES] [ES]Escucha otra vez, despacio.[/ES] [ES]${TEXTE}[/ES] [ES]${QUESTION}[/ES]`;
    expect(affiche(message)).toContain('¿Qué compró Pedro?');
  });

  it.each([
    `[ES]¿Puedes repetir la frase?[/ES] [ES]Escucha otra vez, despacio.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Escucha bien y repite conmigo.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Escucha otra vez, despacio, y después repítela.[/ES] [ES]${MODELE}[/ES]`,
    `[ES]Vamos a trabajar la pronunciación.[/ES] [ES]Escucha bien:[/ES] [ES]${MODELE}[/ES]`,
  ])('modèle à répéter toujours AFFICHÉ : %s', (message) => {
    expect(affiche(message)).toContain(MODELE);
    expect(extraireEcoutes(message)).toBe('');
  });
});
