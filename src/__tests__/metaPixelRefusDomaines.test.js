/**
 * RETOUR ISMAIL (04/12/2026) : un NON au bandeau sur www.mimia.fr doit effacer `_fbp`/`_fbc` là où fbevents.js les pose,
 * c'est-à-dire sur `.mimia.fr` (domaine parent) — sinon auth.mimia.fr les reçoit encore et les prend pour un « oui ».
 *
 * jsdom de Jest 27 tourne sur localhost : on capte donc chaque écriture de `document.cookie` faite par `refuserPixel`
 * depuis l'hôte www.mimia.fr, et on la rejoue dans un vrai bocal de cookies (tough-cookie, le moteur RFC 6265 de
 * jsdom) qui contient les cookies tels que Meta les pose. Le contrôle final se fait comme le navigateur : quels cookies
 * www.mimia.fr et auth.mimia.fr enverraient-ils encore ?
 */
const { CookieJar } = require('tough-cookie');

const WWW = 'https://www.mimia.fr/';
const AUTH = 'https://auth.mimia.fr/connect/authorize';

function bocalAvecCookiesMeta() {
  const bocal = new CookieJar();
  // Comme fbevents.js (domaine enregistrable) + les variantes possibles (hôte seul, .www).
  bocal.setCookieSync('_fbp=fb.1.1.111; Domain=.mimia.fr; Path=/', WWW);
  bocal.setCookieSync('_fbc=fb.1.1.IwAR_pub; Domain=.mimia.fr; Path=/', WWW);
  bocal.setCookieSync('_fbp=fb.1.1.222; Path=/', WWW);
  bocal.setCookieSync('_fbc=fb.1.1.IwAR_www; Domain=www.mimia.fr; Path=/', WWW);
  bocal.setCookieSync('autre=garde; Domain=.mimia.fr; Path=/', WWW);
  return bocal;
}

function ecrituresDuRefus(pixel, hote) {
  const ecritures = [];
  const espion = jest.spyOn(document, 'cookie', 'set').mockImplementation((v) => { ecritures.push(v); });
  try {
    // L'hôte est lu dans window.location.hostname : on fait comme si la page était servie par `hote`.
    const vraiLocation = window.location;
    delete window.location;
    window.location = { ...vraiLocation, hostname: hote, search: '', pathname: '/' };
    try { pixel.refuserPixel(); } finally { window.location = vraiLocation; }
  } finally {
    espion.mockRestore();
  }
  expect(ecritures.length).toBeGreaterThan(0);
  return ecritures;
}

describe('refuserPixel depuis www.mimia.fr', () => {
  let pixel;

  beforeEach(() => {
    jest.resetModules();
    process.env.REACT_APP_META_PIXEL_ID = '123456789';
    // eslint-disable-next-line global-require
    pixel = require('../lib/analytics/metaPixel');
  });

  afterAll(() => { delete process.env.REACT_APP_META_PIXEL_ID; });

  test('domainesAEffacer : l\'hôte et chaque parent, jamais le suffixe public', () => {
    expect(pixel.domainesAEffacer('www.mimia.fr')).toEqual(['', 'www.mimia.fr', '.www.mimia.fr', 'mimia.fr', '.mimia.fr']);
    expect(pixel.domainesAEffacer('mimia.fr')).toEqual(['', 'mimia.fr', '.mimia.fr']);
    expect(pixel.domainesAEffacer('localhost')).toEqual(['', 'localhost']);
    expect(pixel.domainesAEffacer('127.0.0.1')).toEqual(['', '127.0.0.1']);
    expect(pixel.domainesAEffacer('www.mimia.fr')).not.toContain('fr');
    expect(pixel.domainesAEffacer('www.mimia.fr')).not.toContain('.fr');
  });

  test('le NON sur www efface _fbp/_fbc de .mimia.fr : auth.mimia.fr ne les reçoit plus', () => {
    const bocal = bocalAvecCookiesMeta();
    expect(bocal.getCookieStringSync(AUTH)).toMatch(/_fbp=fb\.1\.1\.111/); // avant : auth voit le _fbp de Meta

    ecrituresDuRefus(pixel, 'www.mimia.fr').forEach((e) => {
      try { bocal.setCookieSync(e, WWW); } catch { /* écriture refusée par le navigateur : ignorée, comme lui */ }
    });

    const cotesWww = bocal.getCookieStringSync(WWW);
    const cotesAuth = bocal.getCookieStringSync(AUTH);
    expect(cotesWww).not.toMatch(/_fb[pc]=/);
    expect(cotesAuth).not.toMatch(/_fb[pc]=/);
    expect(cotesAuth).toMatch(/autre=garde/); // on n'efface que les cookies du pixel
  });

  test('contre-épreuve : l\'ancien effacement (hôte, .hôte, sans domaine) laissait _fbp sur .mimia.fr', () => {
    const bocal = bocalAvecCookiesMeta();
    const hote = 'www.mimia.fr';
    ['_fbp', '_fbc'].forEach((nom) => [hote, `.${hote}`, ''].forEach((d) => {
      bocal.setCookieSync(`${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`, WWW);
    }));
    expect(bocal.getCookieStringSync(AUTH)).toMatch(/_fbp=fb\.1\.1\.111/);
  });
});
