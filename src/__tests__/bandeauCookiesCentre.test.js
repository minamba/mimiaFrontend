/**
 * LA FENÊTRE DE CONSENTEMENT CENTRÉE — Min's, le 05/12/2026.
 *
 * CE QUE CES TESTS PROTÈGENT
 * --------------------------
 * - c'est une vraie fenêtre (role="dialog", aria-modal) posée sur un voile ;
 * - le focus y entre, Tab y tourne, Échap ne vaut NI acceptation NI refus ;
 * - « Tout refuser » et « Tout accepter » ferment la fenêtre et enregistrent
 *   le bon choix ; Clarity/Meta ne sont chargés qu'après un « oui » ;
 * - « Choisir » ouvre les deux cases comme avant ;
 * - un visiteur qui a déjà répondu ne voit rien ;
 * - sur /confidentialite (« En savoir plus »), pas de voile : on doit pouvoir
 *   lire la page.
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import BandeauCookies from '../components/BandeauCookies';
import { chargerClarity, refuserClarity } from '../lib/analytics/clarity';
import { chargerPixel, refuserPixel } from '../lib/analytics/metaPixel';

let mockChemin = '/';
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useLocation: () => ({ pathname: mockChemin }),
}));

jest.mock('../lib/analytics/clarity', () => ({
  chargerClarity: jest.fn(),
  clarityConfigure: () => true,
  refuserClarity: jest.fn(),
}));

jest.mock('../lib/analytics/metaPixel', () => ({
  chargerPixel: jest.fn(() => true),
  endormirPixel: jest.fn(),
  pixelConfigure: () => true,
  refuserPixel: jest.fn(),
  reveillerPixel: jest.fn(),
  signalerPage: jest.fn(),
}));

const CLE = 'mimia-consentement-2';

function afficher(chemin = '/') {
  mockChemin = chemin;
  return render(<BandeauCookies />);
}

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

test('fenêtre centrée, modale, sur un voile, avec le texte validé', () => {
  const { container } = afficher();
  const fenetre = screen.getByRole('dialog', { name: 'Vos cookies, votre choix' });
  expect(fenetre).toHaveAttribute('aria-modal', 'true');
  expect(fenetre).toHaveClass('cookies--centre');
  expect(container.querySelector('.cookies-voile')).not.toBeNull();
  expect(fenetre).toHaveTextContent(
    'Nous utilisons des cookies de mesure et publicitaires (Meta). Si vous refusez, le site marche exactement pareil.',
  );
  // Les deux réponses, jumelles : même classe de gabarit.
  const refuser = screen.getByRole('button', { name: 'Tout refuser' });
  const accepter = screen.getByRole('button', { name: 'Tout accepter' });
  expect(refuser).toHaveClass('cookies__bouton');
  expect(accepter).toHaveClass('cookies__bouton');
  // Min's 4559 : « Tout accepter » garde l'orange du site (btn), « Tout refuser »
  // la pilule marron (btn-ghost) ; côte à côte, dans le même rang.
  expect(accepter).toHaveClass('btn', 'btn--principal');
  expect(refuser).toHaveClass('btn-ghost');
  expect(refuser).not.toHaveClass('btn');
  expect(refuser.parentElement).toBe(accepter.parentElement);
  expect(screen.getByRole('link', { name: 'En savoir plus' })).toHaveAttribute('href', '/confidentialite');
  expect(screen.getByRole('button', { name: 'Choisir' })).toBeInTheDocument();
});

test('le focus entre dans la fenêtre, et Échap ne décide rien', () => {
  afficher();
  const fenetre = screen.getByRole('dialog');
  expect(fenetre).toHaveFocus();
  fireEvent.keyDown(fenetre, { key: 'Escape' });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(localStorage.getItem(CLE)).toBeNull();
  expect(chargerClarity).not.toHaveBeenCalled();
  expect(chargerPixel).not.toHaveBeenCalled();
});

test('Tab tourne dans la fenêtre (dernier → premier, Maj+Tab premier → dernier)', () => {
  afficher();
  const refuser = screen.getByRole('button', { name: 'Tout refuser' });
  const choisir = screen.getByRole('button', { name: 'Choisir' });
  choisir.focus();
  fireEvent.keyDown(choisir, { key: 'Tab' });
  expect(refuser).toHaveFocus();
  fireEvent.keyDown(refuser, { key: 'Tab', shiftKey: true });
  expect(choisir).toHaveFocus();
});

test('Tout refuser : fenêtre fermée, refus enregistré, rien de chargé', () => {
  const { container } = afficher();
  act(() => { fireEvent.click(screen.getByRole('button', { name: 'Tout refuser' })); });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(container.querySelector('.cookies-voile')).toBeNull();
  expect(JSON.parse(localStorage.getItem(CLE))).toEqual({ mesure: false, publicite: false });
  expect(refuserClarity).toHaveBeenCalled();
  expect(refuserPixel).toHaveBeenCalled();
  expect(chargerClarity).not.toHaveBeenCalled();
  expect(chargerPixel).not.toHaveBeenCalled();
});

test('Tout accepter : fenêtre fermée, Clarity et Meta chargés', () => {
  afficher();
  act(() => { fireEvent.click(screen.getByRole('button', { name: 'Tout accepter' })); });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(JSON.parse(localStorage.getItem(CLE))).toEqual({ mesure: true, publicite: true });
  expect(chargerClarity).toHaveBeenCalled();
  expect(chargerPixel).toHaveBeenCalled();
});

test('Choisir : les deux cases décochées, puis enregistrer un choix partiel', () => {
  afficher();
  fireEvent.click(screen.getByRole('button', { name: 'Choisir' }));
  const cases = screen.getAllByRole('checkbox');
  expect(cases).toHaveLength(2);
  cases.forEach((c) => expect(c).not.toBeChecked());
  expect(screen.queryByRole('button', { name: 'Choisir' })).toBeNull();
  fireEvent.click(cases[0]);
  act(() => { fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mes choix' })); });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(JSON.parse(localStorage.getItem(CLE))).toEqual({ mesure: true, publicite: false });
  expect(chargerClarity).toHaveBeenCalled();
  expect(chargerPixel).not.toHaveBeenCalled();
});

test('visiteur qui a déjà répondu : aucune fenêtre', () => {
  localStorage.setItem(CLE, JSON.stringify({ mesure: false, publicite: false }));
  const { container } = afficher();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(container.querySelector('.cookies')).toBeNull();
});

test('sur /confidentialite : la carte sans voile, la page reste lisible', () => {
  const { container } = afficher('/confidentialite');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(container.querySelector('.cookies-voile')).toBeNull();
  expect(screen.getByRole('region', { name: 'Vos cookies, votre choix' })).toBeInTheDocument();
});
