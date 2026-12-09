import { SEUILS_META, niveauMeta, texteSeuilsMeta } from './seuilsMeta';

// Cas figés de la tâche 2026-12-09-2115 (Min's 6048) : toutes les bornes, et la borne = couleur la plus favorable.
describe('niveauMeta — CTR (lien) : 🔴 < 1 % · 🟠 1–2 % · 🟢 > 2 %', () => {
  test.each([
    [0.99, 'revoir'], [1, 'surveiller'], [1.5, 'surveiller'], [1.99, 'surveiller'], [2, 'bon'], [2.01, 'bon'], [0, 'revoir'],
  ])('%p %% → %p', (v, n) => expect(niveauMeta('ctrLien', v, 1000)).toBe(n));
});

describe('niveauMeta — CPC (lien) : 🟢 ≤ 1 € · 🟠 ]1 ; 1,50] · 🔴 > 1,50 €', () => {
  test.each([
    [0.5, 'bon'], [1, 'bon'], [1.01, 'surveiller'], [1.5, 'surveiller'], [1.51, 'revoir'], [3, 'revoir'],
  ])('%p € → %p', (v, n) => expect(niveauMeta('cpcLien', v, 1000)).toBe(n));
});

describe('niveauMeta — CPM : 🟢 < 15 € · 🟠 15–20 € · 🔴 > 20 €', () => {
  test.each([
    [14.99, 'bon'], [15, 'surveiller'], [17, 'surveiller'], [20, 'surveiller'], [20.01, 'revoir'],
  ])('%p € → %p', (v, n) => expect(niveauMeta('cpm', v, 1000)).toBe(n));
});

describe('niveauMeta — Hook rate (accroche) : 🔴 < 20 % · 🟠 20–30 % · 🟢 > 30 %', () => {
  test.each([
    [19.99, 'revoir'], [20, 'surveiller'], [29.99, 'surveiller'], [30, 'bon'], [45, 'bon'],
  ])('%p %% → %p', (v, n) => expect(niveauMeta('accroche', v, 1000)).toBe(n));
});

describe('niveauMeta — Hold rate (rétention) : 🔴 < 8 % · 🟠 8–15 % · 🟢 > 15 %', () => {
  test.each([
    [7.99, 'revoir'], [8, 'surveiller'], [14.99, 'surveiller'], [15, 'bon'], [20, 'bon'],
  ])('%p %% → %p', (v, n) => expect(niveauMeta('retention', v, 1000)).toBe(n));
});

describe('niveauMeta — neutre (jamais rouge par défaut)', () => {
  test.each([null, undefined, '', NaN, 'abc'])('valeur absente %p → null', (v) => {
    expect(niveauMeta('ctrLien', v, 1000)).toBeNull();
  });
  test('0 impression → null, même avec une valeur', () => {
    expect(niveauMeta('ctrLien', 0, 0)).toBeNull();
    expect(niveauMeta('cpm', 50, 0)).toBeNull();
    expect(niveauMeta('cpcLien', 5, null)).toBeNull();
  });
  test('mesure sans seuils → null', () => {
    expect(niveauMeta('depense', 10, 1000)).toBeNull();
    expect(niveauMeta('inconnue', 10)).toBeNull();
  });
  test('ROAS : seuil d’Othman pas encore reçu → toujours neutre', () => {
    expect(SEUILS_META.roas.bon).toBeNull();
    expect(niveauMeta('roas', 0.2, 1000)).toBeNull();
    expect(niveauMeta('roas', 9, 1000)).toBeNull();
  });
  test('impressions non fournies → on juge la valeur seule', () => {
    expect(niveauMeta('ctrLien', 2.5)).toBe('bon');
  });
});

describe('niveauMeta — arrondi comme à l’écran (2 décimales)', () => {
  test('1,996 % s’affiche « 2,00 % » → bon', () => expect(niveauMeta('ctrLien', 1.996, 1000)).toBe('bon'));
  test('1,004 € s’affiche « 1,00 € » → bon', () => expect(niveauMeta('cpcLien', 1.004, 1000)).toBe('bon'));
  test('15,004 € s’affiche « 15,00 € » → à surveiller', () => expect(niveauMeta('cpm', 15.004, 1000)).toBe('surveiller'));
});

describe('ROAS une fois le seuil posé (réglage)', () => {
  const avant = { ...SEUILS_META.roas };
  afterAll(() => Object.assign(SEUILS_META.roas, avant));
  test('seuil 1,8 : 1,79 → revoir, 1,8 → bon, jamais orange', () => {
    Object.assign(SEUILS_META.roas, { bon: 1.8, revoir: 1.8 });
    expect(niveauMeta('roas', 1.79, 1000)).toBe('revoir');
    expect(niveauMeta('roas', 1.8, 1000)).toBe('bon');
    expect(niveauMeta('roas', 3, 1000)).toBe('bon');
  });
});

describe('texteSeuilsMeta', () => {
  test('CTR', () => expect(texteSeuilsMeta('ctrLien')).toBe('CTR (lien) : 🟢 ≥ 2 % · 🟠 1 % – 2 % · 🔴 < 1 %'));
  test('CPC', () => expect(texteSeuilsMeta('cpcLien')).toBe('CPC (lien) : 🟢 ≤ 1 € · 🟠 1 € – 1,5 € · 🔴 > 1,5 €'));
  test('CPM (borne bon exclue)', () => expect(texteSeuilsMeta('cpm')).toBe('CPM : 🟢 < 15 € · 🟠 15 € – 20 € · 🔴 > 20 €'));
  test('ROAS sans seuil', () => expect(texteSeuilsMeta('roas')).toMatch(/pas encore fixé/));
  test('colonne sans seuil → vide', () => expect(texteSeuilsMeta('depense')).toBe(''));
});
