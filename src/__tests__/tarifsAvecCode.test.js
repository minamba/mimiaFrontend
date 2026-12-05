/**
 * LE PRIX BARRÉ AVEC UN CODE — Camara, le 05/12/2026 : « je ne vois pas les prix changer, avec un prix barré en
 * précisant que c'est pour le premier mois ».
 */
import { codeDeLAdresse, prixAvecCode } from '../components/Tarifs';

jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });

const solo = { code: 'SOLO', prixMensuelCentimes: 3990, prixAnnuelCentimes: 43890 };
const parrainage = { code: 'MINAMBA-WZY9', pourcentage: 10, duree: 'once', formules: [] };

test('un code « une fois » : -10 % le 1er mois', () => {
  expect(prixAvecCode(solo, parrainage, false)).toEqual({ valable: true, prix: 3990, remise: 3591, quand: 'le 1er mois' });
});

test('le même centime que Stripe : 69,90 € à -15 % = 59,41 €', () => {
  const duo = { code: 'DUO', prixMensuelCentimes: 6990, prixAnnuelCentimes: 76890 };
  expect(prixAvecCode(duo, { ...parrainage, pourcentage: 15 }, false).remise).toBe(5941);
});

test('en annuel, c’est la 1re année qui baisse', () => {
  expect(prixAvecCode(solo, parrainage, true)).toMatchObject({ remise: 39501, quand: 'la 1re année' });
});

test('plusieurs mois, ou pour toujours', () => {
  expect(prixAvecCode(solo, { ...parrainage, duree: 'repeating', dureeMois: 3 }, false).quand).toBe('les 3 premiers mois');
  expect(prixAvecCode(solo, { ...parrainage, duree: 'forever' }, false).quand).toBe('chaque mois');
  expect(prixAvecCode(solo, { ...parrainage, duree: 'forever' }, true).quand).toBe('chaque année');
});

test('un abonné qui change de formule : sur sa prochaine facture', () => {
  expect(prixAvecCode(solo, parrainage, false, true).quand).toBe('sur votre prochaine facture');
});

test('un code réservé à d’autres formules ne baisse pas ce prix', () => {
  expect(prixAvecCode(solo, { ...parrainage, formules: ['DUO'] }, false)).toEqual({ valable: false });
  expect(prixAvecCode(solo, { ...parrainage, formules: ['solo'] }, false).valable).toBe(true);
});

test('ni code, ni essai : rien ne change', () => {
  expect(prixAvecCode(solo, null, false)).toBeNull();
  expect(prixAvecCode({ ...solo, estEssai: true }, parrainage, false)).toBeNull();
  expect(prixAvecCode(solo, { ...parrainage, pourcentage: 0 }, false)).toBeNull();
});

test('le lien du bloc « code promo » des mails pré-remplit la case (Min’s 4605)', () => {
  expect(codeDeLAdresse('?code=NOEL20&utm_source=email')).toBe('NOEL20');
  expect(codeDeLAdresse('?code=%20essai10%20')).toBe('essai10');
  expect(codeDeLAdresse('')).toBe('');
  expect(codeDeLAdresse(undefined)).toBe('');
  expect(codeDeLAdresse(`?code=${'A'.repeat(60)}`)).toHaveLength(40);
});
