/**
 * LE BANDEAU DE COOKIES, ET CE QU'IL AUTORISE — Camara, le 23/09/2026 ; deux finalités depuis le 01/12/2026.
 *
 * CE QUE CES TESTS PROTÈGENT
 * --------------------------
 *   1. RIEN NE SE CHARGE SANS UN « OUI » EXPLICITE, et chaque outil sur SON « oui » : la mesure (Clarity) et la
 *      publicité (pixel Meta) sont deux réponses. Un « oui » à l'une ne charge pas l'autre.
 *   2. RIEN NE SE MESURE DANS L'ESPACE CONNECTÉ. Le pixel chargé dehors y est mis en sommeil.
 *   3. REFUSER EST AUSSI FACILE QU'ACCEPTER : deux boutons de même gabarit, le refus en premier au clavier.
 *   4. L'ANCIEN « OUI » (mesure seule) NE VAUT PAS POUR LA PUBLICITÉ : la question est reposée.
 *
 * `clarity.js` et `metaPixel.js` sont simulés : sans identifiant, les vrais modules se taisent, ce qui rendrait ces
 * tests verts sans rien prouver.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BandeauCookies from '../components/BandeauCookies';
import {
  TOUT_ACCEPTE, TOUT_REFUSE, consentement, definirConsentement, oublierConsentement,
} from '../lib/storage/consentement';

const mockClarity = { charger: jest.fn(), refuser: jest.fn() };
const mockPixel = {
  charger: jest.fn(() => true), refuser: jest.fn(), page: jest.fn(), endormir: jest.fn(), reveiller: jest.fn(),
};
let mockConfigure = true;
let mockChemin = '/';

// Convention de la maison : le routeur est simulé, pas monté.
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: mockChemin }),
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));

jest.mock('../lib/analytics/clarity', () => ({
  clarityConfigure: () => mockConfigure,
  chargerClarity: (...a) => mockClarity.charger(...a),
  refuserClarity: (...a) => mockClarity.refuser(...a),
}));

jest.mock('../lib/analytics/metaPixel', () => ({
  pixelConfigure: () => mockConfigure,
  chargerPixel: (...a) => mockPixel.charger(...a),
  refuserPixel: (...a) => mockPixel.refuser(...a),
  signalerPage: (...a) => mockPixel.page(...a),
  endormirPixel: (...a) => mockPixel.endormir(...a),
  reveillerPixel: (...a) => mockPixel.reveiller(...a),
}));

function afficher(chemin = '/') {
  mockChemin = chemin;
  return render(<BandeauCookies />);
}

beforeEach(() => {
  localStorage.clear();
  [...Object.values(mockClarity), ...Object.values(mockPixel)].forEach((f) => f.mockClear());
  mockPixel.charger.mockImplementation(() => true);
  mockConfigure = true;
});

describe('le choix, dans le stockage local', () => {
  test('n’existe pas tant que le visiteur n’a pas répondu', () => {
    expect(consentement()).toBeNull();
  });

  test('garde les deux réponses séparément', () => {
    definirConsentement({ mesure: true, publicite: false });
    expect(consentement()).toEqual({ mesure: true, publicite: false });

    definirConsentement(TOUT_REFUSE);
    expect(consentement()).toEqual(TOUT_REFUSE);
  });

  test('se rouvre, pour revenir sur un accord donné plus tôt', () => {
    definirConsentement(TOUT_ACCEPTE);
    oublierConsentement();
    expect(consentement()).toBeNull();
  });

  test('ignore une valeur inconnue plutôt que de la croire', () => {
    localStorage.setItem('mimia-consentement-2', '{"mesure":"oui"}');
    expect(consentement()).toBeNull();
  });

  test('ne prend pas l’ancien « oui » (mesure seule) pour un accord à la publicité', () => {
    localStorage.setItem('mimia-consentement', 'accepte');
    expect(consentement()).toBeNull();
  });
});

describe('le bandeau', () => {
  test('demande son avis au visiteur qui n’a pas encore répondu, sans rien charger', () => {
    afficher('/');

    expect(screen.getByRole('button', { name: /tout accepter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tout refuser/i })).toBeInTheDocument();
    expect(mockClarity.charger).not.toHaveBeenCalled();
    expect(mockPixel.charger).not.toHaveBeenCalled();
  });

  test('offre le refus aussi visiblement que l’accord', () => {
    afficher('/');

    const [refus, accord] = screen.getAllByRole('button');
    expect(refus).toHaveTextContent(/tout refuser/i);
    expect(accord).toHaveTextContent(/tout accepter/i);
    [refus, accord].forEach((bouton) => expect(bouton).toHaveClass('cookies__bouton'));
  });

  test('« Tout accepter » charge les deux, et envoie la page vue', async () => {
    afficher('/');
    await userEvent.click(screen.getByRole('button', { name: /tout accepter/i }));

    expect(consentement()).toEqual(TOUT_ACCEPTE);
    expect(mockClarity.charger).toHaveBeenCalled();
    expect(mockPixel.charger).toHaveBeenCalledTimes(1);
    expect(mockPixel.page).toHaveBeenCalledTimes(1);
  });

  test('« Tout refuser » ne charge rien, et efface ce qui traînait', async () => {
    afficher('/');
    await userEvent.click(screen.getByRole('button', { name: /tout refuser/i }));

    expect(consentement()).toEqual(TOUT_REFUSE);
    expect(mockClarity.charger).not.toHaveBeenCalled();
    expect(mockPixel.charger).not.toHaveBeenCalled();
    expect(mockClarity.refuser).toHaveBeenCalled();
    expect(mockPixel.refuser).toHaveBeenCalled();
  });

  test('« Choisir » : les cases sont décochées, et chaque outil suit SA case', async () => {
    afficher('/');
    await userEvent.click(screen.getByRole('button', { name: /^choisir$/i }));

    const [mesure, publicite] = screen.getAllByRole('checkbox');
    expect(mesure).not.toBeChecked();
    expect(publicite).not.toBeChecked();

    await userEvent.click(mesure);
    await userEvent.click(screen.getByRole('button', { name: /enregistrer mes choix/i }));

    expect(consentement()).toEqual({ mesure: true, publicite: false });
    expect(mockClarity.charger).toHaveBeenCalled();
    expect(mockPixel.charger).not.toHaveBeenCalled();
    expect(mockPixel.refuser).toHaveBeenCalled();
  });

  test('la publicité seule ne charge pas la mesure', () => {
    definirConsentement({ mesure: false, publicite: true });
    afficher('/tarifs');

    expect(mockPixel.charger).toHaveBeenCalledTimes(1);
    expect(mockClarity.charger).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('n’existe pas dans l’espace connecté — ni la question, ni la mesure, ni la publicité', () => {
    ['/eleves', '/eleves/12/matieres/3/chat', '/profil', '/admin'].forEach((chemin) => {
      localStorage.clear();
      mockClarity.charger.mockClear();
      mockPixel.charger.mockClear();

      const { unmount } = afficher(chemin);

      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(mockClarity.charger).not.toHaveBeenCalled();
      expect(mockPixel.charger).not.toHaveBeenCalled();

      unmount();
    });
  });

  test('met le pixel en sommeil dans l’espace connecté pour qui a accepté dehors', () => {
    definirConsentement(TOUT_ACCEPTE);
    afficher('/eleves/12/matieres/3/chat');

    expect(mockPixel.endormir).toHaveBeenCalled();
    expect(mockPixel.charger).not.toHaveBeenCalled();
    expect(mockPixel.page).not.toHaveBeenCalled();
    expect(mockClarity.charger).not.toHaveBeenCalled();
  });

  test('ne demande rien en production tant qu’aucun outil n’est configuré', () => {
    mockConfigure = false;
    afficher('/');

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

// LA COPIE DU CHOIX POUR auth.mimia.fr (09/12/2026) : le serveur d'identité ne charge Clarity sur l'inscription
// que si ce cookie commence par « m1 ». Il doit suivre le choix, et disparaître quand la question est rouverte.
describe('cookie mimia-consentement (reflet pour auth.mimia.fr)', () => {
  const lireCookie = () => (document.cookie.match(/(?:^|; )mimia-consentement=([^;]*)/) || [])[1];

  test('suit le choix enregistré, et s’efface quand on rouvre la question', () => {
    definirConsentement({ mesure: true, publicite: false });
    expect(lireCookie()).toBe('m1p0');

    definirConsentement(TOUT_REFUSE);
    expect(lireCookie()).toBe('m0p0');

    definirConsentement(TOUT_ACCEPTE);
    expect(lireCookie()).toBe('m1p1');

    oublierConsentement();
    expect(lireCookie()).toBeUndefined();
  });

  test('un choix donné avant (stockage local seul) est recopié à la visite suivante', () => {
    oublierConsentement();
    localStorage.setItem('mimia-consentement-2', JSON.stringify({ mesure: true, publicite: true }));
    afficher('/');

    expect(lireCookie()).toBe('m1p1');
  });
});
