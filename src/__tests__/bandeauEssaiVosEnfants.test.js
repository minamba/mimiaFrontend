/**
 * BANDEAU D'ESSAI DE « VOS ENFANTS » REFAIT (oui de Min's 6820, 12/12/2026) — cas figés AVANT de coder :
 * enfant sans cours, 1 cours sans rapport, 1 cours avec rapport, 0 minute restante, plusieurs enfants, essai en pause.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ResteForfait from '../components/ResteForfait';
import { creneauxPremierCours } from '../lib/creneauxPremierCours';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, state, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));

let mockQuota = null;
let mockSuivi = null;
const mockHeure = jest.fn(() => Promise.resolve({ status: 204 }));

jest.mock('../lib/api/abonnementApi', () => ({
  getMonQuota: () => Promise.resolve(mockQuota ? { status: 200, data: mockQuota } : { status: 204, data: '' }),
  getSuiviEssai: () => (mockSuivi ? Promise.resolve({ status: 200, data: mockSuivi }) : Promise.reject(new Error('404'))),
  enregistrerHeurePremierCours: (...a) => mockHeure(...a),
}));

const ESSAI = { offreLibelle: 'Essai', estEssai: true, minutesAllouees: 30, minutesRestantes: 30, partConsommee: 0, enPause: false, enfants: [{ eleveId: 7 }] };
const LEA = { id: 7, prenom: 'Léa', derniereActivite: null };
const TOM = { id: 8, prenom: 'Tom', derniereActivite: null };
const RAPPORT = {
  eleveId: 7, prenom: 'Léa', nombreCours: 1, travaille: 'les fractions', a_revoir: 'mettre au même dénominateur',
  minutesUtilisees: 10, minutesRestantes: 20, dateDernierCours: '2026-12-11T17:42:00Z',
};

beforeEach(() => {
  mockQuota = null;
  mockSuivi = null;
  mockHeure.mockClear();
  localStorage.clear();
});

describe('cas figés', () => {
  test('1. enfant sans cours : Lancer le 1er cours + Préparer son contrôle + créneaux, aucune carte de rapport', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: true, enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);

    expect(await screen.findByRole('link', { name: /Lancer le 1er cours/ })).toHaveAttribute('href', '/eleves/7/matieres');
    expect(screen.getByRole('link', { name: /Préparer son contrôle/ })).toHaveAttribute('href', '/eleves/7/controles?ajouter=1');
    expect(await screen.findByText('Léa n’est pas là maintenant ?')).toBeInTheDocument();
    expect(screen.getByText(/Choisissez l’heure de son 1er cours/)).toBeInTheDocument();
    expect(screen.queryByText(/ce qui a été travaillé/)).toBeNull();
  });

  test('2. 1 cours SANS rapport : Continuer son essai, minutes restantes, pas de carte', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 27, partConsommee: 0.1 };
    mockSuivi = { enfants: [{ ...RAPPORT, travaille: null, a_revoir: null, minutesRestantes: 27 }] };
    render(<ResteForfait eleves={[{ ...LEA, derniereActivite: '2026-12-11T17:40:00Z' }]} />);

    expect(await screen.findByRole('link', { name: /Continuer son essai/ })).toBeInTheDocument();
    expect(screen.getByText('27 min')).toBeInTheDocument();
    expect(screen.queryByText(/ce qui a été travaillé/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Préparer son contrôle/ })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Heure du 1er cours' })).toBeNull();
  });

  test('3. 1 cours AVEC rapport : la carte du 1er cours avec travaillé / à revoir et la jauge', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 20, partConsommee: 0.33 };
    mockSuivi = { enfants: [RAPPORT] };
    render(<ResteForfait eleves={[{ ...LEA, derniereActivite: '2026-12-11T17:40:00Z' }]} />);

    expect(await screen.findByText('Le 1er cours de Léa : ce qui a été travaillé')).toBeInTheDocument();
    expect(screen.getByText('les fractions')).toBeInTheDocument();
    expect(screen.getByText('mettre au même dénominateur')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '10');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '30');
    expect(screen.getByText(/10 min utilisées sur 30/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continuer avec son professeur/ })).toHaveAttribute('href', '/eleves/7/matieres');
    expect(screen.getByRole('link', { name: /Continuer son essai/ })).toBeInTheDocument();
  });

  test('4. 0 minute : Essai terminé, 2 lignes du rapport, Choisir sa formule ; ESSAI10 éteint par défaut', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 0, partConsommee: 1 };
    mockSuivi = { enfants: [{ ...RAPPORT, minutesUtilisees: 30, minutesRestantes: 0 }] };
    render(<ResteForfait eleves={[LEA]} />);

    expect(await screen.findByText('Essai terminé : Léa a utilisé ses 30 minutes offertes')).toBeInTheDocument();
    expect(await screen.findByText('les fractions')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Choisir sa formule/ })).toHaveAttribute('href', '/tarifs');
    expect(screen.queryByText(/Voir mon forfait/)).toBeNull();
    expect(screen.queryByText(/ESSAI10/)).toBeNull();
  });

  test('4 bis. 0 minute avec le réglage allumé : la ligne ESSAI10 apparaît', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 0, partConsommee: 1 };
    mockSuivi = { afficherEssai10: true, enfants: [RAPPORT] };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByText(/ESSAI10/)).toBeInTheDocument();
  });

  test('4 ter. 0 minute sans suivi (route absente) : la carte reste, sans lignes de rapport', async () => {
    mockQuota = { ...ESSAI, minutesRestantes: 0, partConsommee: 1 };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('link', { name: /Choisir sa formule/ })).toBeInTheDocument();
    expect(screen.queryByText(/Travaillé :/)).toBeNull();
  });

  test('5. plusieurs enfants : un bouton contrôle par enfant, titre au pluriel, une carte par rapport', async () => {
    mockQuota = { ...ESSAI, enfants: [{ eleveId: 7 }, { eleveId: 8 }] };
    mockSuivi = { rappelActif: true, enfants: [] };
    render(<ResteForfait eleves={[LEA, TOM]} />);

    expect(await screen.findByRole('link', { name: /Préparer le contrôle de Léa/ })).toHaveAttribute('href', '/eleves/7/controles?ajouter=1');
    expect(screen.getByRole('link', { name: /Préparer le contrôle de Tom/ })).toHaveAttribute('href', '/eleves/8/controles?ajouter=1');
    expect(await screen.findByText('Vos enfants ne sont pas là maintenant ?')).toBeInTheDocument();
    // Ismail F5 : pluriel, plus de « son 1er cours » sous « Vos enfants ».
    expect(screen.getByText(/Choisissez l’heure de leur 1er cours/)).toBeInTheDocument();
    expect(screen.getByText(/Leur 1er cours peut servir/)).toBeInTheDocument();
    expect(screen.queryByText(/Son 1er cours|son 1er cours/)).toBeNull();
    expect(screen.getByRole('link', { name: /Lancer le 1er cours/ })).toHaveAttribute('href', '/eleves');
  });

  test('6. essai en pause : bandeau inchangé (Voir mon forfait), aucune carte', async () => {
    mockQuota = { ...ESSAI, enPause: true };
    mockSuivi = { enfants: [RAPPORT] };
    render(<ResteForfait eleves={[LEA]} />);

    expect(await screen.findByText(/Voir mon forfait/)).toBeInTheDocument();
    expect(screen.queryByText(/Préparer son contrôle|Essai terminé|ce qui a été travaillé/)).toBeNull();
  });

  test('6 bis. essai en pause à 0 minute : pas de carte Essai terminé', async () => {
    mockQuota = { ...ESSAI, enPause: true, minutesRestantes: 0 };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByText(/plus d’heures/)).toBeInTheDocument();
    expect(screen.queryByText(/Essai terminé/)).toBeNull();
  });

  test('c. choisir un créneau : bouton marqué, heure envoyée au serveur et gardée dans le navigateur', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: true, enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);
    const groupe = await screen.findByRole('group', { name: 'Heure du 1er cours' });
    const bouton = groupe.querySelector('button');
    fireEvent.click(bouton);
    await waitFor(() => expect(mockHeure).toHaveBeenCalledTimes(1));
    expect(bouton).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('mimia.essai.heurePremierCours')).toBe(mockHeure.mock.calls[0][0]);
  });
});

describe('correctifs du contrôle Ismail (12/12)', () => {
  test('F2. rappelActif absent : bloc de l’heure masqué ; Préparer son contrôle reste', async () => {
    mockQuota = ESSAI;
    mockSuivi = { enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('link', { name: /Préparer son contrôle/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Heure du 1er cours' })).toBeNull());
    expect(screen.queryByText(/rappel/)).toBeNull();
  });

  test('F2. rappelActif=false : bloc masqué', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: false, enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('link', { name: /Préparer son contrôle/ })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('group', { name: 'Heure du 1er cours' })).toBeNull();
  });

  test('F2. route absente (rejet) : bloc masqué', async () => {
    mockQuota = ESSAI;
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('link', { name: /Préparer son contrôle/ })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('group', { name: 'Heure du 1er cours' })).toBeNull();
  });

  test('F2. rappelActif=true : bloc affiché', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: true, enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('group', { name: 'Heure du 1er cours' })).toBeInTheDocument();
  });

  test('F3. essai de 90 min, 20 utilisées : jauge et texte « sur 90 », en-tête « 1 h 30 offertes »', async () => {
    mockQuota = { ...ESSAI, minutesAllouees: 90, minutesRestantes: 70, partConsommee: 0.22 };
    mockSuivi = { enfants: [{ ...RAPPORT, minutesUtilisees: 20, minutesRestantes: 70 }] };
    render(<ResteForfait eleves={[{ ...LEA, derniereActivite: '2026-12-11T17:40:00Z' }]} />);
    expect(await screen.findByText(/20 min utilisées sur 90/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '90');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText(/1 h 30 offertes · sans engagement/)).toBeInTheDocument();
    expect(screen.queryByText(/sur 30|30 min offertes/)).toBeNull();
  });

  test('F3. essai de 90 min épuisé, 1 enfant : « ses 90 minutes »', async () => {
    mockQuota = { ...ESSAI, minutesAllouees: 90, minutesRestantes: 0, partConsommee: 1 };
    mockSuivi = { enfants: [{ ...RAPPORT, minutesUtilisees: 90, minutesRestantes: 0 }] };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByText('Essai terminé : Léa a utilisé ses 90 minutes offertes')).toBeInTheDocument();
  });

  test('F3. 2 enfants sur le même pot, épuisé : phrase du foyer, vrai total', async () => {
    mockQuota = { ...ESSAI, minutesAllouees: 90, minutesRestantes: 0, partConsommee: 1, enfants: [{ eleveId: 7 }, { eleveId: 8 }] };
    mockSuivi = { enfants: [
      { ...RAPPORT, minutesUtilisees: 90, minutesRestantes: 0 },
      { ...RAPPORT, eleveId: 8, prenom: 'Tom', minutesUtilisees: 90, minutesRestantes: 0 },
    ] };
    render(<ResteForfait eleves={[LEA, TOM]} />);
    expect(await screen.findByText('Essai terminé : vos enfants ont utilisé les 90 minutes offertes')).toBeInTheDocument();
    expect(screen.queryByText(/Léa a utilisé|30 minutes/)).toBeNull();
  });

  test('F3. sans suivi, total pris dans mon-quota (minutesAllouees)', async () => {
    mockQuota = { ...ESSAI, minutesAllouees: 90, minutesRestantes: 0, partConsommee: 1 };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByText('Essai terminé : Léa a utilisé ses 90 minutes offertes')).toBeInTheDocument();
  });

  test('F3. total inconnu : aucun chiffre inventé', async () => {
    mockQuota = { estEssai: true, enPause: false, minutesRestantes: 0, partConsommee: 1 };
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByText('Essai terminé : Léa a utilisé ses minutes offertes')).toBeInTheDocument();
  });

  test('F4. espace insécable avant « ? » et « : »', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: true, enfants: [] };
    const { container } = render(<ResteForfait eleves={[LEA, TOM]} />);
    await screen.findByRole('group', { name: 'Heure du 1er cours' });
    const texte = container.textContent;
    expect(texte).toContain('maintenant\u00A0?');
    expect(texte).toContain('arrive\u00A0?');
    expect(texte).toContain('1er cours\u00A0:');
    expect(texte).not.toMatch(/ [?:!]/);
  });

  test('F6. route absente en prod (200 + page HTML) : traitée comme absente', async () => {
    mockQuota = ESSAI;
    mockSuivi = '<!doctype html><html><body>mimia</body></html>';
    render(<ResteForfait eleves={[LEA]} />);
    expect(await screen.findByRole('link', { name: /Préparer son contrôle/ })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('group', { name: 'Heure du 1er cours' })).toBeNull();
    expect(screen.getByText(/30 min offertes/)).toBeInTheDocument();
  });

  test('F7. heure du serveur déjà passée : aucun créneau présélectionné', async () => {
    mockQuota = ESSAI;
    mockSuivi = { rappelActif: true, heurePremierCours: '2020-01-01T17:30:00Z', enfants: [] };
    localStorage.setItem('mimia.essai.heurePremierCours', '2020-01-01T17:30:00.000Z');
    render(<ResteForfait eleves={[LEA]} />);
    const groupe = await screen.findByRole('group', { name: 'Heure du 1er cours' });
    groupe.querySelectorAll('button').forEach((b) => expect(b).toHaveAttribute('aria-pressed', 'false'));
  });

  test('F7. heure du serveur à venir : présélectionnée', async () => {
    mockQuota = ESSAI;
    const [c] = creneauxPremierCours(new Date());
    mockSuivi = { rappelActif: true, heurePremierCours: c.date.toISOString(), enfants: [] };
    render(<ResteForfait eleves={[LEA]} />);
    const groupe = await screen.findByRole('group', { name: 'Heure du 1er cours' });
    await waitFor(() => expect(groupe.querySelector('button')).toHaveAttribute('aria-pressed', 'true'));
  });
});

describe('c. créneaux selon l’heure d’OUVERTURE de la page (R2 d’Omar)', () => {
  const a = (h, m) => new Date(2026, 11, 12, h, m);
  const libelles = (d) => creneauxPremierCours(d).map((c) => c.libelle);

  test('le matin : 3 créneaux ce soir + demain (4)', () => {
    expect(libelles(a(9, 0))).toEqual(['Ce soir 17 h 30', 'Ce soir 18 h 30', 'Ce soir 19 h 30', 'Demain 18 h 30']);
  });
  test('à 18 h : seulement ceux encore à venir + demain', () => {
    expect(libelles(a(18, 0))).toEqual(['Ce soir 18 h 30', 'Ce soir 19 h 30', 'Demain 18 h 30']);
  });
  test('à 19 h 29 : 19 h 30 encore à venir', () => {
    expect(libelles(a(19, 29))).toEqual(['Ce soir 19 h 30', 'Demain 18 h 30']);
  });
  test('à 19 h 30 et après : 3 créneaux demain soir', () => {
    expect(libelles(a(19, 30))).toEqual(['Demain 17 h 30', 'Demain 18 h 30', 'Demain 19 h 30']);
    expect(libelles(a(23, 50))).toEqual(['Demain 17 h 30', 'Demain 18 h 30', 'Demain 19 h 30']);
  });
  test('demain = le jour suivant (fin de mois)', () => {
    const [c] = creneauxPremierCours(new Date(2026, 11, 31, 22, 0));
    expect([c.date.getFullYear(), c.date.getMonth(), c.date.getDate()]).toEqual([2027, 0, 1]);
  });
});
