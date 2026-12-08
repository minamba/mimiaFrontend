/**
 * BAC PRO : LES ÉPREUVES PONCTUELLES HORS DU BANDEAU DE SESSION — tâche 2026-12-08-2150 (Mins).
 *
 * Les cartes maths, physique-chimie et LVA du bac pro 2027 portent des dates (24 mai – 4 juin, 3 juin) qui ne valent
 * que pour les candidats en épreuve ponctuelle ; les scolaires sont en CCF. L'API les marque `ponctuelle: true` :
 * 1. le bandeau ne les compte pas (session à partir du mardi 8 juin, prochaine épreuve : français) ;
 * 2. leur carte le dit en une ligne ;
 * 3. les autres examens ne changent pas.
 */

import { render, screen, within } from '@testing-library/react';
import PreparationExamen from '../components/PreparationExamen';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));

const MENTION = 'Candidats en épreuve ponctuelle seulement — au lycée : contrôle en cours de formation';

const jour = (iso) => ({ nature: 'JOUR', dateEpreuve: `${iso}T00:00:00`, heureDebut: '08:00:00', heureFin: '10:00:00' });
const periode = (debut, fin) => ({
  nature: 'PERIODE', dateEpreuve: `${debut}T00:00:00`, dateFin: `${fin}T00:00:00`, heureDebut: '08:00:00',
});

const epreuve = (code, libelle, matiere, dateOfficielle, ponctuelle = false) => ({
  code,
  libelle,
  pourcent: 0,
  ponctuelle,
  dateOfficielle,
  matieres: [{
    matiereId: code.length, code: matiere.toUpperCase(), libelle: matiere, nombrePreparations: 0,
    preparation: { pourcent: 0, perimetreConnu: true, total: 10, acquises: 0, notions: [] },
  }],
});

const bacPro = (avecPhysique) => ({
  code: 'BAC_PRO_2027',
  libelle: 'Bac pro',
  titreSection: 'Préparation au bac pro',
  session: 2027,
  pourcent: 0,
  notesControleContinu: [],
  epreuves: [
    epreuve('BAC_PRO_2027_FRANCAIS', 'Écrit de français', 'Français', jour('2027-06-08')),
    epreuve('BAC_PRO_2027_HG_EMC', 'Histoire-géographie et EMC', 'Histoire-Géographie', jour('2027-06-09')),
    epreuve('BAC_PRO_2027_PSE', 'PSE', 'PSE', jour('2027-06-14')),
    epreuve('BAC_PRO_2027_ECO_DROIT', 'Économie-droit', 'Économie-droit', jour('2027-06-15')),
    epreuve('BAC_PRO_2027_MATHS', 'Mathématiques (épreuve ponctuelle)', 'Mathématiques',
      periode('2027-05-24', '2027-06-04'), true),
    ...(avecPhysique
      ? [epreuve('BAC_PRO_2027_PHYSIQUE_CHIMIE', 'Physique-chimie (épreuve ponctuelle)', 'Physique-chimie',
        periode('2027-05-24', '2027-06-04'), true)]
      : []),
    epreuve('BAC_PRO_2027_LVA', 'Langue vivante A : anglais (épreuve ponctuelle)', 'Anglais',
      { nature: 'JOUR', dateEpreuve: '2027-06-03T00:00:00', heureDebut: '08:00:00', heureFin: '09:00:00' }, true),
  ],
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 8)); // mardi 8 décembre 2026
});
afterEach(() => jest.useRealTimers());

const carteDe = (titre) => screen.getByRole('link', { name: titre }).closest('li');

test.each([
  ['industrielle', true, 3],
  ['tertiaire', false, 2],
])('terminale pro %s : bandeau à partir du 8 juin, français en prochaine épreuve, mention sur les cartes ponctuelles',
  (_, avecPhysique, nombre) => {
    const { container } = render(<PreparationExamen eleveId="1" examen={bacPro(avecPhysique)} onPreparer={jest.fn()} />);
    const bandeau = container.querySelector('.session-bandeau');

    expect(bandeau).toHaveTextContent(/8 juin/);
    expect(bandeau).not.toHaveTextContent(/24 mai/);
    expect(bandeau).toHaveTextContent(/Prochaine épreuve : Français/);
    expect(bandeau).not.toHaveTextContent(/Mathématiques/);

    expect(screen.getAllByText(MENTION)).toHaveLength(nombre);
    expect(within(carteDe('Mathématiques (épreuve ponctuelle)')).getByText(MENTION)).toBeInTheDocument();
    expect(within(carteDe('Langue vivante A : anglais (épreuve ponctuelle)')).getByText(MENTION)).toBeInTheDocument();
    expect(within(carteDe('Écrit de français')).queryByText(MENTION)).toBeNull();
  });

test('les autres examens (sans épreuve ponctuelle) gardent le même bandeau et aucune mention', () => {
  const brevet = {
    code: 'DNB_2027', libelle: 'Brevet', titreSection: 'Préparation au brevet', session: 2027, pourcent: 0,
    epreuves: [
      epreuve('DNB_2027_FRANCAIS', 'Brevet de français', 'Français', jour('2027-06-24')),
      epreuve('DNB_2027_MATHS', 'Brevet de mathématiques', 'Mathématiques', jour('2027-06-25')),
    ],
  };
  const { container } = render(<PreparationExamen eleveId="1" examen={brevet} onPreparer={jest.fn()} />);

  expect(container.querySelector('.session-bandeau')).toHaveTextContent(/Prochaine épreuve : Français/);
  expect(screen.queryByText(MENTION)).toBeNull();
});
