/**
 * LA FIGURE CONSTRUITE PAR L'ÉCRAN (11/11/2026) : le professeur nomme, l'écran calcule. Une perpendiculaire est à
 * 90°, une parallèle l'est vraiment, un segment de 5 cm mesure 5 cm.
 */
import { render } from '@testing-library/react';
import { renderToStaticMarkup as balisageDe } from 'react-dom/server';
import Schema from '../components/Schema';
import {
  construireFigure, envelopperFigures, estUneFigure, figureAvecTexte, lignesIncomprises, simplifierLigne, svgDeFigure,
} from '../lib/figureGeo';
import { analyserSchema, dessinAvecTexte, estUnSchema } from '../lib/storage/schemaSvg';
import { decouper, extraireArdoises, texteParle, ardoiseOuverte } from '../lib/storage/ardoise';

const proche = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const lignePar = (figure, nom) => figure.lignes.get(`(${nom})`);

const PROGRAMME_AIMELINE = `[FIGURE]
point A
point B
droite (AB)
point C
perpendiculaire à (AB) passant par C : (d)
parallèle à (AB) passant par C : (d')
intersection de (d) et (AB) : H
[/FIGURE]`;

describe('la géométrie est exacte', () => {
  const figure = construireFigure(PROGRAMME_AIMELINE);
  const ab = figure.lignes.get('(AB)');
  const d = lignePar(figure, 'd');
  const dPrime = lignePar(figure, "d'");

  test('rien d’ignoré', () => expect(figure.ignorees).toEqual([]));

  test('A, B et C ne sont pas alignés', () => {
    const { A, B, C } = Object.fromEntries(figure.points);
    const aire = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
    expect(Math.abs(aire)).toBeGreaterThan(1);
  });

  test('(d) est perpendiculaire à (AB) et passe par C', () => {
    expect(proche(ab.d.x * d.d.x + ab.d.y * d.d.y, 0)).toBe(true);
    expect(d.p).toEqual(figure.points.get('C'));
  });

  test('(d\') est parallèle à (AB)', () => {
    expect(proche(ab.d.x * dPrime.d.y - ab.d.y * dPrime.d.x, 0)).toBe(true);
  });

  test('H est sur (AB) et sur (d), et l’angle droit est codé en H', () => {
    const { A, H, C } = Object.fromEntries(figure.points);
    const surAB = (H.x - A.x) * ab.d.y - (H.y - A.y) * ab.d.x;
    expect(proche(surAB, 0)).toBe(true);
    expect(proche((H.x - C.x) * d.d.y - (H.y - C.y) * d.d.x, 0)).toBe(true);
    expect(figure.anglesDroits).toHaveLength(1);
    expect(dist(figure.anglesDroits[0].sommet, H)).toBeLessThan(1e-6);
  });
});

describe('les mesures sont tenues', () => {
  test('segment [AB] de 5 cm', () => {
    const f = construireFigure('[FIGURE]\nsegment [AB] de 5 cm\n[/FIGURE]');
    expect(proche(dist(f.points.get('A'), f.points.get('B')), 5)).toBe(true);
  });

  test('triangle de côtés 5, 4 et 3 (rectangle en C)', () => {
    const f = construireFigure('triangle ABC de côtés AB = 5, BC = 4, AC = 3');
    const { A, B, C } = Object.fromEntries(f.points);
    expect(proche(dist(A, B), 5)).toBe(true);
    expect(proche(dist(B, C), 4)).toBe(true);
    expect(proche(dist(A, C), 3)).toBe(true);
  });

  test('triangle rectangle en A : l’angle en A est droit', () => {
    const f = construireFigure('triangle ABC rectangle en A');
    const { A, B, C } = Object.fromEntries(f.points);
    expect(proche((B.x - A.x) * (C.x - A.x) + (B.y - A.y) * (C.y - A.y), 0)).toBe(true);
    expect(f.anglesDroits).toHaveLength(1);
  });

  test('triangle équilatéral', () => {
    const f = construireFigure('triangle ABC équilatéral');
    const { A, B, C } = Object.fromEntries(f.points);
    expect(proche(dist(A, B), dist(B, C))).toBe(true);
    expect(proche(dist(A, B), dist(A, C))).toBe(true);
  });

  test('rectangle ABCD de longueur 5 et de largeur 3', () => {
    const f = construireFigure('rectangle ABCD de longueur 5 et de largeur 3');
    const { A, B, C, D } = Object.fromEntries(f.points);
    expect(proche(dist(A, B), 5)).toBe(true);
    expect(proche(dist(B, C), 3)).toBe(true);
    expect(proche(dist(A, C), Math.hypot(5, 3))).toBe(true);
    expect(proche(dist(C, D), 5)).toBe(true);
    expect(f.anglesDroits).toHaveLength(4);
  });

  test('cercle de centre O passant par A', () => {
    const f = construireFigure('point O\npoint A\ncercle de centre O passant par A');
    expect(proche(f.cercles[0].rayon, dist(f.points.get('O'), f.points.get('A')))).toBe(true);
  });

  test('milieu, avec son codage', () => {
    const f = construireFigure('segment [AB] de 6 cm\nmilieu de [AB] : I');
    const { A, B, I } = Object.fromEntries(f.points);
    expect(proche(dist(A, I), 3)).toBe(true);
    expect(proche(dist(I, B), 3)).toBe(true);
    expect(f.codages).toHaveLength(2);
  });

  test('symétrique par rapport à une droite et par rapport à un point', () => {
    const f = construireFigure("point A (0 ; 0)\npoint B (4 ; 0)\ndroite (AB)\npoint M (1 ; 2)\nsymétrique de M par rapport à (AB) : M'\nsymétrique de M par rapport à A : N");
    expect(f.points.get("M'")).toEqual({ x: 1, y: -2 });
    expect(f.points.get('N')).toEqual({ x: -1, y: -2 });
  });

  test('coordonnées données', () => {
    const f = construireFigure('point A (2 ; 3)\npoint B(1,5, -2)');
    expect(f.points.get('A')).toEqual({ x: 2, y: 3 });
  });
});

describe('l’exemple du prompt : Thalès', () => {
  test('E est sur (AC) et (DE) est parallèle à (BC)', () => {
    const f = construireFigure('triangle ABC\npoint D sur (AB)\nparallèle à (BC) passant par D : (d)\nintersection de (d) et (AC) : E');
    expect(f.ignorees).toEqual([]);
    const { A, B, C, D, E } = Object.fromEntries(f.points);
    const aligne = (p, q, r) => proche((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x), 0, 1e-6);
    expect(aligne(A, D, B)).toBe(true);
    expect(aligne(A, E, C)).toBe(true);
    expect(proche((E.x - D.x) * (C.y - B.y) - (E.y - D.y) * (C.x - B.x), 0, 1e-6)).toBe(true);
  });
});

describe('le garde-fou : les tournures du professeur sont comprises', () => {
  test.each([
    ['1. Place le point A', 'point A'],
    ['- Trace la droite AB', 'droite (AB)'],
    ['On trace la droite passant par A et B.', 'droite (AB)'],
    ['Trace le segment AB', 'segment [AB]'],
    ['(AB)', 'droite (AB)'],
    ['[AB] = 5 cm', 'segment [AB] = 5 cm'],
    ['AB = 5 cm', 'segment [AB] de 5 cm'],
    ['A(2;3)', 'point A(2;3)'],
    ['(d) ⊥ (AB) passant par C', 'perpendiculaire à (AB) passant par C : (d)'],
    ['(d) // (AB) passant par C', 'parallèle à (AB) passant par C : (d)'],
    ['(d) perpendiculaire à (AB) en C', 'perpendiculaire à (AB) passant par C : (d)'],
    ['Trace la perpendiculaire à (AB) en C : (d)', 'perpendiculaire à (AB) passant par C : (d)'],
    ['I est le milieu de [AB]', 'milieu de [AB] : I'],
    ['H = intersection de (d) et (AB)', 'intersection de (d) et (AB) : H'],
    ['(d) et (AB) se coupent en H', 'intersection de (d) et (AB) : H'],
    ["M' est le symétrique de M par rapport à (d)", "symétrique de M par rapport à (d) : M'"],
    ['Trace le cercle C de centre O, de rayon 3 cm', 'cercle de centre O de rayon 3 cm'],
  ])('« %s »', (ecrit, attendu) => {
    expect(simplifierLigne(ecrit)).toBe(attendu);
  });

  test('un programme écrit librement se dessine en entier', () => {
    const f = construireFigure(`1. Place les points A, B et C.
2. Trace la droite AB.
3. (d) ⊥ (AB) passant par C
4. (d') // (AB) passant par C
5. (d) et (AB) se coupent en H.`);
    expect(f.ignorees).toEqual([]);
    expect(f.anglesDroits).toHaveLength(1);
    expect(f.points.has('H')).toBe(true);
  });
});

describe('ce que l’écran n’a pas su dessiner remonte', () => {
  const message = "Voici.\n[ARDOISE]\n[FIGURE]\npoint A\npoint B\ntrace un joli angle de 60° en A\ndroite (AB)\n[/FIGURE]\n[/ARDOISE]";

  test('telle que le professeur l’a écrite', () => {
    expect(lignesIncomprises(message)).toEqual(['trace un joli angle de 60° en A']);
  });

  test('rien quand tout est compris, ou sans figure', () => {
    expect(lignesIncomprises('[FIGURE]\npoint A\n[/FIGURE]')).toEqual([]);
    expect(lignesIncomprises('Bonjour')).toEqual([]);
  });
});

describe('une ligne incomprise n’arrête rien', () => {
  test('elle est ignorée, la figure se dessine', () => {
    const f = construireFigure('point A\nfais un joli dessin\npoint B\nsegment [AB]');
    expect(f.ignorees).toEqual(['fais un joli dessin']);
    expect(f.points.size).toBe(2);
  });
});

describe('le dessin', () => {
  test('un SVG que l’assainisseur garde : droites, angle droit, croix, noms', () => {
    const svg = svgDeFigure(PROGRAMME_AIMELINE);
    expect(svg.startsWith('<svg')).toBe(true);

    const arbre = analyserSchema(PROGRAMME_AIMELINE);
    expect(arbre).not.toBeNull();
    const balises = JSON.stringify(arbre);
    expect(balises).toContain('"balise":"line"');
    expect(balises).toContain('"balise":"polyline"');
    expect(balises).toContain('"balise":"path"');
    ['A', 'B', 'C', 'H', '(d)', "(d')"].forEach((nom) => expect(balises).toContain(`"${nom}"`));
  });

  test('le composant du tableau la dessine', () => {
    const { container } = render(<Schema contenu={PROGRAMME_AIMELINE} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    const noms = [...svg.querySelectorAll('text')].map((t) => t.textContent);
    expect(noms).toEqual(expect.arrayContaining(['A', 'B', 'C', 'H', '(d)', "(d')"]));
    expect(svg.querySelectorAll('line').length).toBeGreaterThanOrEqual(3);
  });

  test('c’est un schéma du tableau', () => {
    expect(estUneFigure(PROGRAMME_AIMELINE)).toBe(true);
    expect(estUnSchema(PROGRAMME_AIMELINE)).toBe(true);
  });
});

describe('au tableau, jamais dans la voix', () => {
  const message = `Voici ta figure.\n[ARDOISE]\n${PROGRAMME_AIMELINE}\n[/ARDOISE]\nRegarde bien l'angle en H.`;

  test('le tableau reçoit la figure', () => {
    const [contenu] = extraireArdoises(message);
    expect(estUneFigure(contenu)).toBe(true);
  });

  test('la voix ne lit aucune commande', () => {
    const dit = texteParle(message);
    expect(dit).not.toMatch(/perpendiculaire|point A|FIGURE/);
    expect(dit).toContain('Voici ta figure.');
  });

  test('une figure posée hors du tableau y est rangée', () => {
    const horsTableau = `Voici ta figure.\n${PROGRAMME_AIMELINE}\nÀ toi.`;
    expect(envelopperFigures(horsTableau)).toContain('[ARDOISE][FIGURE]');
    expect(estUneFigure(extraireArdoises(horsTableau)[0])).toBe(true);
    expect(texteParle(horsTableau)).not.toMatch(/perpendiculaire/);
    expect(decouper(horsTableau).filter((s) => s.type === 'texte').map((s) => s.contenu).join('')).not.toMatch(/point A/);
  });

  test('pendant le flux, une figure pas encore refermée ne se dit pas', () => {
    const enCours = 'Je te la trace.\n[FIGURE]\npoint A\npoint B\nperpendic';
    expect(texteParle(enCours)).not.toMatch(/point|perpendic/);
    expect(ardoiseOuverte(enCours)).toBe(true);
  });
});

// 29/11/2026, Camara : « c'est un exercice, là ? Y'a aucune question, juste un dessin ». La figure de Thalès PUIS
// l'énoncé, dans le même tableau : les deux s'affichent.
describe('une figure et son énoncé sur le même tableau', () => {
  const TABLEAU = '[FIGURE]\ntriangle ABC\npoint D sur [AB]\n[/FIGURE]\n\nExercice (4 points)\n1. Calculer AE.';

  test('la figure et le texte sont séparés, le texte garde ses lignes', () => {
    const parts = figureAvecTexte(TABLEAU);
    expect(parts.figure).toBe('[FIGURE]\ntriangle ABC\npoint D sur [AB]\n[/FIGURE]');
    expect(parts.texte).toBe('Exercice (4 points)\n1. Calculer AE.');
    expect(svgDeFigure(parts.figure)).toContain('<svg');
  });

  test('une figure seule reste un dessin, un texte seul reste du texte', () => {
    expect(figureAvecTexte('[FIGURE]\ntriangle ABC\n[/FIGURE]\n')).toBeNull();
    expect(figureAvecTexte('A = 7/2 + 10/4')).toBeNull();
  });

  test('un texte écrit AVANT la figure compte aussi', () => {
    expect(figureAvecTexte('Voici la figure :\n[FIGURE]\ntriangle ABC\n[/FIGURE]').texte).toBe('Voici la figure :');
  });

  // « Valable pour tout type d'exercice » : un schéma de la bibliothèque ou un SVG suivi d'un énoncé aussi.
  test('un schéma de la bibliothèque suivi de questions', () => {
    const parts = dessinAvecTexte('SCHEMA:sc-cycle-vie-plante\n\n1. Nomme les étapes.\n2. Que devient la fleur ?');
    expect(parts.figure).toBe('SCHEMA:sc-cycle-vie-plante');
    expect(parts.texte).toBe('1. Nomme les étapes.\n2. Que devient la fleur ?');
    expect(estUnSchema(parts.figure)).toBe(true);
  });

  test('un SVG dessiné suivi de questions, et les dessins seuls inchangés', () => {
    const parts = dessinAvecTexte('<svg viewBox="0 0 10 10"><circle r="3"/></svg>\nQuestion : quel est le rayon ?');
    expect(parts.figure).toBe('<svg viewBox="0 0 10 10"><circle r="3"/></svg>');
    expect(parts.texte).toBe('Question : quel est le rayon ?');
    expect(dessinAvecTexte('SCHEMA:sc-cycle-vie-plante')).toBeNull();
    expect(dessinAvecTexte('<svg viewBox="0 0 10 10"></svg>')).toBeNull();
    expect(dessinAvecTexte('SCHEMA:cle-inventee\n1. Question')).toBeNull();
  });
});

/**
 * LA PIZZA PARTAGÉE (signalement #79, 25/11/2026) : « Regarde cette pizza : » au-dessus d'un tableau qui ne portait
 * que la phrase « Pizza coupée en 2 parts égales ». Une fraction se montre : l'écran trace un disque ou un rectangle
 * partagé en parts vraiment égales, quelques parts coloriées.
 */
describe('les fractions se montrent (#79)', () => {
  const PIZZA = '[FIGURE]\ndisque partagé en 2 parts égales, 1 coloriée\n[/FIGURE]';
  const lignesDe = (svg) => [...svg.matchAll(/<line x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)]
    .map((m) => m.slice(1).map(Number));

  test('la ligne du prompt est comprise, rien d’ignoré', () => {
    const f = construireFigure(PIZZA);
    expect(f.ignorees).toEqual([]);
    expect(f.partages).toEqual([{ forme: 'disque', parts: 2, coloriees: 1, origine: { x: 0, y: 0 } }]);
    expect(lignesIncomprises(PIZZA)).toEqual([]);
  });

  test.each([
    ['une pizza coupée en 4 parts égales dont 1 coloriée', 'disque', 4, 1],
    ['1. Trace un disque partagé en 3 parts égales, 2 coloriées.', 'disque', 3, 2],
    ['disque partagé en deux parts égales, une coloriée', 'disque', 2, 1],
    ['gâteau coupé en 8 parts, 3 parts mangées', 'disque', 8, 3],
    ['Rectangle partagé en 4 parts égales, 3 coloriées', 'bande', 4, 3],
    ['tablette de chocolat partagée en 6 parts égales', 'bande', 6, 0],
    ['bande partagée en 10 parts égales et 7 coloriées', 'bande', 10, 7],
  ])('« %s »', (ligne, forme, parts, coloriees) => {
    const f = construireFigure(ligne);
    expect(f.ignorees).toEqual([]);
    expect(f.partages).toHaveLength(1);
    expect(f.partages[0]).toMatchObject({ forme, parts, coloriees });
  });

  test.each([
    'disque partagé en 1 part',
    'disque partagé en 20 parts égales',
    'disque partagé en 2 parts égales, 3 coloriées',
    'Pizza coupée en 2 parts égales et mangée',
  ])('ce que l’écran ne sait pas tracer remonte au professeur : « %s »', (ligne) => {
    expect(construireFigure(ligne).partages).toEqual([]);
    expect(lignesIncomprises(`[FIGURE]\n${ligne}\n[/FIGURE]`)).toEqual([ligne]);
  });

  test('« rectangle partagé » n’est pas un rectangle ABCD aux sommets p, a, r, t', () => {
    const f = construireFigure('rectangle partagé en 4 parts égales');
    expect(f.points.size).toBe(0);
    expect(f.lignes.size).toBe(0);
    expect(f.anglesDroits).toEqual([]);
  });

  test('le disque : un contour, autant de coupes que de parts, des parts égales, la part coloriée dessinée', () => {
    const svg = svgDeFigure('disque partagé en 4 parts égales, 1 coloriée');
    expect(svg.match(/<circle /g)).toHaveLength(1);
    expect(svg.match(/<path [^>]*fill="currentColor"[^>]*opacity=/g)).toHaveLength(1);
    const coupes = lignesDe(svg);
    expect(coupes).toHaveLength(4);
    // Les 4 bouts des coupes forment un carré : 4 cordes égales, donc 4 parts égales.
    const bouts = coupes.map(([, , x2, y2]) => ({ x: x2, y: y2 }));
    const cordes = bouts.map((p, i) => dist(p, bouts[(i + 1) % 4]));
    cordes.forEach((c) => expect(Math.abs(c - cordes[0])).toBeLessThan(0.5));
  });

  test('le rectangle : parts − 1 coupes à égale distance, les parts coloriées dessinées', () => {
    const svg = svgDeFigure('rectangle partagé en 3 parts égales, 2 coloriées');
    const coupes = lignesDe(svg).map(([x1]) => x1);
    expect(coupes).toHaveLength(2);
    expect(svg.match(/<rect [^>]*fill="currentColor"[^>]*opacity=/g)).toHaveLength(2);
    const [x0, largeur] = svg.match(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[^>]*fill="none"/).slice(1).map(Number);
    expect(Math.abs(coupes[0] - (x0 + largeur / 3))).toBeLessThan(0.2);
    expect(Math.abs(coupes[1] - (x0 + (2 * largeur) / 3))).toBeLessThan(0.2);
  });

  test('deux fractions se rangent côte à côte, sans se chevaucher', () => {
    const f = construireFigure('disque partagé en 2 parts égales, 1 coloriée\ndisque partagé en 4 parts égales, 1 coloriée');
    expect(f.partages).toHaveLength(2);
    expect(f.partages[1].origine.x).toBeGreaterThanOrEqual(f.partages[0].origine.x + 5);
  });

  test('l’assainisseur garde tout, et le composant du tableau la dessine', () => {
    const arbre = analyserSchema(PIZZA);
    expect(arbre).not.toBeNull();
    const balises = JSON.stringify(arbre);
    expect(balises).toContain('"balise":"circle"');
    expect(balises).toContain('"fill":"currentColor"');
    expect(balises).toContain('"opacity":"0.4"');
    expect(estUnSchema(PIZZA)).toBe(true);

    const balisage = balisageDe(<Schema contenu={PIZZA} />);
    expect(balisage.match(/<svg[\s>]/g)).toHaveLength(1);
    expect(balisage.match(/<circle[\s>]/g)).toHaveLength(1);
    expect(balisage.match(/<path[\s>]/g)).toHaveLength(1);
    expect(balisage.match(/<line[\s>]/g)).toHaveLength(2);
  });

  test('au tableau, la pizza ; dans la voix, rien de la commande', () => {
    const message = `Pour les fractions, on commence par la moitié. Regarde cette pizza :\n[ARDOISE]\n${PIZZA}\n[/ARDOISE]\nQuelle part est coloriée ?`;
    const [contenu] = extraireArdoises(message);
    expect(estUneFigure(contenu)).toBe(true);
    expect(texteParle(message)).not.toMatch(/disque|partagé|FIGURE/);
  });
});
