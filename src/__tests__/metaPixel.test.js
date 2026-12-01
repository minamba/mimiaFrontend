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

  test('sans identifiant, rien ne se charge', () => {
    jest.resetModules();
    delete process.env.REACT_APP_META_PIXEL_ID;
    // eslint-disable-next-line global-require
    const sansId = require('../lib/analytics/metaPixel');
    expect(sansId.chargerPixel()).toBe(false);
    expect(sansId.pixelConfigure()).toBe(false);
  });
});
