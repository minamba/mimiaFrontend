/**
 * LE FILTRE ET LES THÈMES DES LISTES DE MODÈLES — Min's, 12/12/2026 (7061) : Templates mails, mails automatiques, Popups.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ColonneModeles from '../components/ColonneModeles';
import ListeParTheme from '../components/ListeParTheme';
import { getModelesMail } from '../lib/api/adminApi';
import { AUTRES, filtrer, grouper, normaliser, themesConnus } from '../lib/themesModeles';

jest.mock('../lib/api/adminApi', () => ({
  getModelesMail: jest.fn(),
  supprimerModeleMail: jest.fn(),
}));

const MODELES = [
  { id: 30, nom: 'Relance essai', description: 'Après la 1re séance', theme: 'Essai et 1re séance' },
  { id: 5, nom: 'Demande d’avis', description: 'Une semaine après', theme: 'Avis' },
  { id: 40, nom: 'Nouveau sans thème', description: null, theme: null },
  { id: 6, nom: 'Relance avis', description: 'Rappel de l’été', theme: 'Avis' },
  { id: 15, nom: 'Invitation', description: 'Parrainez un ami', theme: 'parrainage ' },
];

describe('themesModeles (fonctions pures)', () => {
  test('normaliser : casse et accents ignorés', () => {
    expect(normaliser('  ÉTÉ  Été ')).toBe('ete ete');
  });

  test('filtrer : Nom + Description, sans casse ni accents ; vide = tout', () => {
    expect(filtrer(MODELES, '', ['nom', 'description'])).toHaveLength(5);
    expect(filtrer(MODELES, 'ETE', ['nom', 'description']).map((m) => m.id)).toEqual([6]);
    expect(filtrer(MODELES, 'relance', ['nom', 'description']).map((m) => m.id)).toEqual([30, 6]);
    expect(filtrer(MODELES, 'seance', ['nom', 'description']).map((m) => m.id)).toEqual([30]);
    expect(filtrer(MODELES, 'zzz', ['nom', 'description'])).toEqual([]);
  });

  test('grouper : thèmes alphabétiques, « Autres » en dernier, ordre reçu gardé dans un groupe', () => {
    const g = grouper(MODELES);
    expect(g.map((x) => x.theme)).toEqual(['Avis', 'Essai et 1re séance', 'parrainage', AUTRES]);
    expect(g[0].modeles.map((m) => m.id)).toEqual([5, 6]);
  });

  test('themesConnus : sans doublon (casse/accents), triés, avec ceux de départ', () => {
    expect(themesConnus(MODELES, ['Parrainage', 'Paiement'])).toEqual(['Avis', 'Essai et 1re séance', 'Paiement', 'Parrainage']);
  });
});

describe('themesModeles : complément 7066 (thème par l’API)', () => {
  test('grouper fusionne casse / accents et « autres » écrit en toutes lettres', () => {
    const g = grouper([
      { id: 1, theme: 'Noël' }, { id: 2, theme: 'noel' }, { id: 3, theme: 'autres' }, { id: 4, theme: '' },
    ]);
    expect(g.map((x) => x.theme)).toEqual(['Noël', AUTRES]);
    expect(g[0].modeles.map((m) => m.id)).toEqual([1, 2]);
    expect(g[1].modeles.map((m) => m.id)).toEqual([3, 4]);
  });
});

describe('ListeParTheme', () => {
  const rendre = (m) => <li key={m.id}>{m.nom}</li>;

  test('7200 : tous les thèmes PLIÉS à l’ouverture (en-tête, flèche ▸, nombre ; aucun modèle visible)', () => {
    render(<ListeParTheme modeles={MODELES} rendre={rendre} />);
    const entetes = screen.getAllByRole('button', { expanded: false });
    expect(entetes).toHaveLength(4);
    entetes.forEach((b) => expect(b).toHaveTextContent('▸'));
    expect(screen.getByRole('button', { name: /Avis\s*2/ })).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  test('en-têtes repliables avec le nombre ; filtre à la frappe ; croix ; aucun résultat', () => {
    render(<ListeParTheme modeles={MODELES} rendre={rendre} />);

    // Clic : ce seul thème se déplie (▾) ; les autres restent pliés ; re-clic : il se replie.
    const avis = screen.getByRole('button', { name: /Avis\s*2/ });
    expect(avis).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(avis);
    expect(avis).toHaveAttribute('aria-expanded', 'true');
    expect(avis).toHaveTextContent('▾');
    expect(screen.getByText('Relance avis')).toBeInTheDocument();
    expect(screen.queryByText('Relance essai')).toBeNull();
    expect(screen.getByRole('button', { name: /Essai/ })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(avis);
    expect(avis).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Relance avis')).toBeNull();
    expect(screen.queryByText('Nouveau sans thème')).toBeNull();

    const filtre = screen.getByPlaceholderText('Filtrer…');
    fireEvent.change(filtre, { target: { value: 'été' } });
    // Pendant le filtre : groupes vides disparus, groupe restant ouvert même s'il était plié.
    expect(screen.getByText('Relance avis')).toBeInTheDocument();
    expect(screen.queryByText('Nouveau sans thème')).toBeNull();
    expect(screen.queryByRole('button', { name: /Autres/ })).toBeNull();

    fireEvent.change(filtre, { target: { value: 'introuvable' } });
    expect(screen.getByText('Aucun modèle ne correspond')).toBeInTheDocument();

    // Filtre vidé : retour à l'état plié.
    fireEvent.click(screen.getByRole('button', { name: 'Vider le filtre' }));
    expect(filtre).toHaveValue('');
    expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(4);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});

describe('ColonneModeles (Templates)', () => {
  test('liste groupée par thème, choix et suppression inchangés, thèmes remontés au formulaire', async () => {
    getModelesMail.mockResolvedValue({ data: MODELES.map((m) => ({ ...m, nature: 'Diffusion', supprimable: true })) });
    const onSelectionner = jest.fn();
    const onThemes = jest.fn();
    render(
      <ColonneModeles nature="Diffusion" natureFixe onSelectionner={onSelectionner} onNouveau={() => {}} onThemes={onThemes} />,
    );

    const groupe = await screen.findByRole('region', { name: 'Avis (2)' });
    // 7200 : plié à l'ouverture ; on déplie les thèmes pour choisir et compter les suppressions.
    expect(screen.queryByText('Demande d’avis')).toBeNull();
    screen.getAllByRole('button', { expanded: false }).forEach((b) => fireEvent.click(b));
    expect(within(groupe).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('region', { name: `${AUTRES} (1)` })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Relance essai'));
    expect(onSelectionner).toHaveBeenCalledWith(30);
    expect(screen.getAllByRole('button', { name: /Supprimer le template/ })).toHaveLength(5);
    expect(onThemes).toHaveBeenCalled();
  });
});
