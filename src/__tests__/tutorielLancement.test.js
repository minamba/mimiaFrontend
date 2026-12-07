/**
 * LA DERNIÈRE BULLE DU TUTO LANCE LE 1ER COURS (Min's, le 07/12/2026).
 *
 * Constat (Omar, Chrome, variante 2) : la bulle de la dernière étape, celle qui éclaire « Lancer mon 1er cours »,
 * proposait « Terminer » ; ce bouton fermait le tuto sans cours, le parent croyait avoir fini.
 *
 * Attendu :
 * 1. dernière étape AVEC le bloc du 1er cours : « Lancer le 1er cours » (même action que le bouton orange) et,
 *    dessous, « Plus tard » qui ferme seulement le tuto ;
 * 2. dernière étape SANS le bloc : « Terminer », comme avant ;
 * 3. les autres étapes : inchangées.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import Tutoriel from '../components/tutoriel/Tutoriel';
import { ETAPES } from '../lib/tutoriel/etapes';

const etape = (id) => ETAPES.find((e) => e.id === id);
const PARCOURS = [etape('bouton'), etape('premier-cours')];

const titre = (texte) => screen.findByText(texte, { selector: '.tuto__titre' }, { timeout: 4000 });

beforeEach(() => {
  Element.prototype.scrollIntoView = jest.fn();
  // jsdom ne mesure rien : tout y serait de taille nulle, donc hors de l'écran.
  Element.prototype.getBoundingClientRect = () => ({
    top: 100, bottom: 200, left: 10, right: 110, width: 100, height: 100,
  });
});

const page = (avecPremierCours, props) => render(
  <>
    <button type="button" data-tuto="revoir">Voir le tuto</button>
    {avecPremierCours && (
      <div data-tuto="premier-cours"><button type="button">Lancer mon 1er cours</button></div>
    )}
    <Tutoriel etapes={PARCOURS} {...props} />
  </>,
);

test('cas 1 : dernière étape avec le bloc du 1er cours → « Lancer le 1er cours » lance, « Plus tard » ferme', async () => {
  const onFin = jest.fn();
  const onLancer = jest.fn();
  page(true, { onFin, onLancer });

  await titre('Revoir le tutoriel');
  fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
  await titre('Son premier cours');

  expect(screen.queryByRole('button', { name: 'Terminer' })).not.toBeInTheDocument();
  const lancer = screen.getByRole('button', { name: 'Lancer le 1er cours' });
  expect(lancer).toHaveClass('tuto-bouton', 'tuto__suite');
  expect(screen.getByRole('button', { name: 'Plus tard' })).toBeInTheDocument();

  fireEvent.click(lancer);
  expect(onLancer).toHaveBeenCalledTimes(1);
  expect(onFin).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
  expect(onFin).toHaveBeenCalledTimes(1);
  expect(onLancer).toHaveBeenCalledTimes(1);
});

test('cas 2 : sans le bloc du 1er cours, la dernière bulle reste « Terminer », sans « Plus tard »', async () => {
  const onFin = jest.fn();
  const onLancer = jest.fn();
  page(false, { onFin, onLancer });

  await titre('Revoir le tutoriel');
  expect(screen.queryByRole('button', { name: 'Lancer le 1er cours' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Plus tard' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
  expect(onFin).toHaveBeenCalledTimes(1);
  expect(onLancer).not.toHaveBeenCalled();
});

test('cas 3 : les autres étapes gardent « Suivant », sans « Lancer » ni « Plus tard »', async () => {
  render(<Tutoriel onFin={() => {}} onLancer={() => {}} />);

  await titre(ETAPES[0].titre);
  expect(screen.getByRole('button', { name: ETAPES[0].suivant ?? 'Suivant' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Lancer le 1er cours' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Plus tard' })).not.toBeInTheDocument();
});

test('sans `onLancer` (tuto de la fiche, par exemple), la dernière étape garde « Terminer »', async () => {
  const onFin = jest.fn();
  page(true, { onFin });

  await titre('Revoir le tutoriel');
  fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
  await titre('Son premier cours');

  expect(screen.queryByRole('button', { name: 'Plus tard' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
  expect(onFin).toHaveBeenCalledTimes(1);
});
