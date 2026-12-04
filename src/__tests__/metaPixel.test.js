/**
 * LE PIXEL META (01/12/2026) : rien d'automatique, rien qui parte endormi, et ses cookies effacés au refus.
 * L'identifiant est posé avant de charger le module (il est lu au chargement, comme au build).
 */

describe('metaPixel', () => {
  let pixel;

  beforeEach(() => {
    jest.resetModules();
    process.env.REACT_APP_META_PIXEL_ID = '123456789';
    delete window.fbq;
    delete window._fbq;
    document.head.innerHTML = '';
    // eslint-disable-next-line global-require
    pixel = require('../lib/analytics/metaPixel');
  });

  afterAll(() => {
    delete process.env.REACT_APP_META_PIXEL_ID;
  });

  const appels = () => window.fbq.queue.map((a) => a.join(' '));

  test('se charge une seule fois, sans configuration automatique ni page vue toute seule', () => {
    expect(pixel.chargerPixel()).toBe(true);
    expect(pixel.chargerPixel()).toBe(false);

    expect(document.head.querySelectorAll('script[src*="fbevents.js"]')).toHaveLength(1);
    expect(window.fbq.disablePushState).toBe(true);
    // Défaut A (01/12/2026) : sans ce drapeau, fbevents.js ignore tout PageView après le 1er.
    expect(window.fbq.allowDuplicatePageViews).toBe(true);
    expect(appels()).toEqual(['set autoConfig false 123456789', 'init 123456789']);
  });

  test('envoie la page vue et le prospect seulement une fois chargé', () => {
    pixel.signalerPage();
    expect(window.fbq).toBeUndefined();

    pixel.chargerPixel();
    pixel.signalerPage();
    pixel.signalerProspect();
    expect(appels()).toContain('track PageView');
    expect(appels()).toContain('track Lead');
  });

  test('un seul PageView par chemin réellement nouveau (pas de doublon au 2e enregistrement ni au retour)', () => {
    const pageVues = () => appels().filter((a) => a === 'track PageView').length;
    window.history.pushState({}, '', '/');
    pixel.chargerPixel();
    pixel.signalerPage();
    pixel.signalerPage(); // 2e « Enregistrer mes choix » sur la même page
    expect(pageVues()).toBe(1);

    pixel.endormirPixel(); // /eleves sans session → ramené sur /
    pixel.reveillerPixel();
    pixel.signalerPage();
    expect(pageVues()).toBe(1);

    window.history.pushState({}, '', '/tarifs');
    pixel.signalerPage();
    window.history.pushState({}, '', '/');
    pixel.signalerPage();
    expect(pageVues()).toBe(3);
    window.history.pushState({}, '', '/');
  });

  test('endormi (espace connecté), il ne dit plus rien jusqu’au réveil', () => {
    pixel.chargerPixel();
    pixel.endormirPixel();
    pixel.signalerPage();
    expect(appels()).toContain('consent revoke');
    expect(appels()).not.toContain('track PageView');

    pixel.reveillerPixel();
    pixel.signalerPage();
    expect(appels()).toContain('consent grant');
    expect(appels()).toContain('track PageView');
  });

  test('au refus, se tait et efface ses cookies', () => {
    pixel.chargerPixel();
    document.cookie = '_fbp=fb.1.123; path=/';
    pixel.refuserPixel();
    pixel.signalerProspect();

    expect(document.cookie).not.toMatch(/_fbp=fb/);
    expect(appels()).toContain('consent revoke');
    expect(appels()).not.toContain('track Lead');
  });

  // 04/12/2026 : le StartTrial navigateur, avec l'identifiant de l'envoi serveur (dédoublonnage chez Meta).
  test('StartTrial : un seul événement, avec l’eventID du serveur, puis le pixel se rendort (pas de page vue)', () => {
    pixel.chargerPixel();
    pixel.endormirPixel(); // /callback = espace connecté
    expect(pixel.signalerEssai('essai-50')).toBe(true);

    const q = window.fbq.queue;
    const i = q.findIndex((a) => a[0] === 'track' && a[1] === 'StartTrial');
    expect(q[i][3]).toEqual({ eventID: 'essai-50' });
    expect(q[i - 1].join(' ')).toBe('consent grant');
    expect(q[i + 1].join(' ')).toBe('consent revoke');
    expect(appels()).not.toContain('track PageView');

    pixel.signalerPage(); // toujours endormi ensuite
    expect(appels()).not.toContain('track PageView');
  });

  test('StartTrial sans pixel encore chargé (retour de connexion) : il se charge sans page vue', () => {
    expect(pixel.signalerEssai('essai-7')).toBe(true);
    expect(appels()).toEqual([
      'set autoConfig false 123456789', 'init 123456789', 'consent grant',
      'track StartTrial [object Object] [object Object]', 'consent revoke',
    ]);
    expect(pixel.signalerEssai('')).toBe(false);
  });

  test('sans identifiant, rien ne se charge', () => {
    jest.resetModules();
    delete process.env.REACT_APP_META_PIXEL_ID;
    // eslint-disable-next-line global-require
    const sansId = require('../lib/analytics/metaPixel');
    expect(sansId.chargerPixel()).toBe(false);
    expect(sansId.pixelConfigure()).toBe(false);
  });

  describe('fbclid de l’arrivée (défaut B, 01/12/2026)', () => {
    const effacerFbc = () => { document.cookie = '_fbc=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'; };
    beforeEach(effacerFbc);
    afterAll(effacerFbc);

    test('rien n’est écrit avant le consentement : le fbclid reste en mémoire', () => {
      pixel.retenirFbclid('?fbclid=TEST_MINAMBA_B1&utm_source=fb');
      expect(document.cookie).not.toMatch(/_fbc=/);
      expect(Object.keys(localStorage)).toHaveLength(0);
      expect(Object.keys(sessionStorage)).toHaveLength(0);
    });

    test('au « oui », _fbc est posé avec le fbclid de l’arrivée, AVANT init', () => {
      pixel.retenirFbclid('?fbclid=TEST_MINAMBA_B2');
      const avant = Date.now();
      pixel.chargerPixel();
      const m = document.cookie.match(/_fbc=fb\.1\.(\d+)\.([^;]+)/);
      expect(m).not.toBeNull();
      expect(m[2]).toBe('TEST_MINAMBA_B2');
      expect(Number(m[1])).toBeGreaterThanOrEqual(avant);
      expect(appels()).toEqual(['set autoConfig false 123456789', 'init 123456789']);
    });

    test('un _fbc déjà présent est gardé tel quel', () => {
      document.cookie = '_fbc=fb.1.1700000000000.ANCIEN; path=/';
      pixel.retenirFbclid('?fbclid=TEST_MINAMBA_B3');
      pixel.chargerPixel();
      expect(document.cookie).toMatch(/_fbc=fb\.1\.1700000000000\.ANCIEN/);
      expect(document.cookie).not.toMatch(/TEST_MINAMBA_B3/);
    });

    test('sans fbclid, ou fbclid invalide, aucun _fbc', () => {
      pixel.retenirFbclid('?utm_source=fb');
      pixel.chargerPixel();
      expect(document.cookie).not.toMatch(/_fbc=/);

      pixel.reinitialiserPixel();
      pixel.retenirFbclid('?fbclid=abc%3Bdomain%3Devil');
      pixel.chargerPixel();
      expect(document.cookie).not.toMatch(/_fbc=/);
    });

    test('au refus, le fbclid retenu est oublié', () => {
      pixel.retenirFbclid('?fbclid=TEST_MINAMBA_B5');
      pixel.refuserPixel();
      pixel.chargerPixel();
      expect(document.cookie).not.toMatch(/_fbc=/);
    });
  });
});
