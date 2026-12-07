import { bornesPeriode, texteReleveDuJour } from './reseaux';

// Demande de Min's 5193 (07/12/2026) : périodes « Aujourd'hui » et « 3 jours » des Pubs Meta.
describe('Pubs Meta — périodes Aujourd’hui et 3 jours', () => {
  test('Aujourd’hui = jour calendaire de Paris (du = au = ce jour)', () => {
    expect(bornesPeriode('auj', {}, new Date('2026-12-07T10:00:00+01:00'))).toEqual({ du: '2026-12-07', au: '2026-12-07' });
    // 00h30 à Paris = encore la veille en UTC : c'est bien le jour de Paris qui compte
    expect(bornesPeriode('auj', {}, new Date('2026-12-06T23:30:00Z'))).toEqual({ du: '2026-12-07', au: '2026-12-07' });
    // 23h30 à Paris : toujours le même jour
    expect(bornesPeriode('auj', {}, new Date('2026-12-06T23:30:00+01:00'))).toEqual({ du: '2026-12-06', au: '2026-12-06' });
    // été (UTC+2) : 23h30 UTC le 30/06 = 01h30 le 01/07 à Paris
    expect(bornesPeriode('auj', {}, new Date('2026-06-30T23:30:00Z'))).toEqual({ du: '2026-07-01', au: '2026-07-01' });
  });

  test('3 jours = aujourd’hui + les 2 jours précédents (même convention que 7 j, aujourd’hui inclus)', () => {
    const auj = new Date('2026-12-07T10:00:00+01:00');
    expect(bornesPeriode('3j', {}, auj)).toEqual({ du: '2026-12-05', au: '2026-12-07' });
    expect(bornesPeriode('7j', {}, auj)).toEqual({ du: '2026-12-01', au: '2026-12-07' });
    expect(bornesPeriode('30j', {}, auj)).toEqual({ du: '2026-11-08', au: '2026-12-07' });
    // changement de mois et d'année
    expect(bornesPeriode('3j', {}, new Date('2026-12-01T08:00:00+01:00'))).toEqual({ du: '2026-11-29', au: '2026-12-01' });
    expect(bornesPeriode('3j', {}, new Date('2027-01-01T08:00:00+01:00'))).toEqual({ du: '2026-12-30', au: '2027-01-01' });
    // passage à l'heure d'été (29/03/2026) : pas de jour sauté ni doublé
    expect(bornesPeriode('3j', {}, new Date('2026-03-30T12:00:00+02:00'))).toEqual({ du: '2026-03-28', au: '2026-03-30' });
    // les autres choix ne bougent pas
    expect(bornesPeriode('tout', {}, auj)).toEqual({ du: '', au: '' });
    expect(bornesPeriode('libre', { du: '2026-12-02', au: '2026-12-04' }, auj)).toEqual({ du: '2026-12-02', au: '2026-12-04' });
  });

  test('mention « Données du relevé de HHhMM » (heure de Paris)', () => {
    const maintenant = new Date('2026-12-07T15:00:00+01:00');
    expect(texteReleveDuJour('2026-12-07T13:17:00+01:00', maintenant)).toBe('Données du relevé de 13h17.');
    expect(texteReleveDuJour('2026-12-07T00:17:00Z', maintenant)).toBe('Données du relevé de 01h17.');
    // été : 11h17 UTC = 13h17 à Paris
    expect(texteReleveDuJour('2026-07-01T11:17:00Z', new Date('2026-07-01T14:00:00+02:00'))).toBe('Données du relevé de 13h17.');
    // avant le relevé de 1h17 : on dit de quand datent les données
    expect(texteReleveDuJour('2026-12-06T19:17:00+01:00', new Date('2026-12-07T00:40:00+01:00')))
      .toBe('Données du relevé du 06/12 à 19h17 (pas encore de relevé aujourd’hui).');
    // aucun relevé / date illisible : rien (le bandeau du relevé le dit déjà)
    expect(texteReleveDuJour(null, maintenant)).toBe('');
    expect(texteReleveDuJour('pas une date', maintenant)).toBe('');
  });
});
