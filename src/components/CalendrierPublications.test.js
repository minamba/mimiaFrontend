import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CalendrierPublications, { joursAffiches, cleJour, MESSAGE_PUBLIE_SANS_LIEN } from './CalendrierPublications';
import { ajouterPublication, getCalendrier, importerCalendrier, modifierPublication } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({
  getCalendrier: jest.fn(), ajouterPublication: jest.fn(), modifierPublication: jest.fn(), importerCalendrier: jest.fn(),
}));

const pub = (id, prevuLe, statut, titre, extra = {}) => ({
  id, code: `IG-0${id}`, reseau: 'instagram', format: 'reel', titre, prevuLe, statut, notes: null, lien: null, idExterne: null, publieLe: null, ...extra,
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 10, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

test('jours affichés : 6 semaines du lundi pour le mois, 7 jours du lundi au dimanche pour la semaine', () => {
  const mois = joursAffiches('mois', new Date(2026, 11, 7));
  expect(mois).toHaveLength(42);
  expect(cleJour(mois[0])).toBe('2026-11-30');
  const semaine = joursAffiches('semaine', new Date(2026, 11, 10));
  expect(cleJour(semaine[0])).toBe('2026-12-07');
  expect(cleJour(semaine[6])).toBe('2026-12-13');
});

test('mois : pastilles par statut, fiche au clic, lien du publié, changement de statut', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'prevu', 'La dictée sans larmes'),
    pub(2, '2026-12-09T12:30', 'publie', 'Trois astuces maths', { lien: 'https://www.instagram.com/p/abc/' }),
    pub(3, '2026-12-10T18:00', 'annule', 'Coulisses'),
  ] } });
  modifierPublication.mockImplementation((id, c) => Promise.resolve({ data: { ...pub(1, '2026-12-08T18:00', c.statut, 'La dictée sans larmes') } }));

  render(<CalendrierPublications />);
  expect(await screen.findByText('La dictée sans larmes')).toBeInTheDocument();
  expect(getCalendrier).toHaveBeenCalledWith('2026-11-30', '2027-01-10');
  expect(screen.getByText('Décembre 2026')).toBeInTheDocument();

  expect(screen.getByText('La dictée sans larmes').closest('button').className).toMatch(/cal__pastille--prevu/);
  expect(screen.getByText('Coulisses').closest('button').className).toMatch(/cal__pastille--annule/);
  expect(screen.getByText('La dictée sans larmes').closest('[data-jour]').getAttribute('data-jour')).toBe('2026-12-08');

  fireEvent.click(screen.getByText('Trois astuces maths'));
  const fiche = screen.getByRole('region', { name: 'Fiche de la publication' });
  expect(within(fiche).getByText('Voir la publication ↗').getAttribute('href')).toBe('https://www.instagram.com/p/abc/');

  fireEvent.click(screen.getByText('La dictée sans larmes'));
  fireEvent.click(within(screen.getByRole('group', { name: 'Changer le statut' })).getByText('Prêt'));
  await waitFor(() => expect(modifierPublication).toHaveBeenCalledWith(1, { statut: 'pret' }));
  await waitFor(() => expect(screen.getByText('La dictée sans larmes', { selector: '.cal__titre-pub' }).closest('button').className).toMatch(/--pret/));
});

test('précédent / suivant / Aujourd’hui et vue Semaine rechargent la bonne période', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  fireEvent.click(screen.getByLabelText('Suivant'));
  expect(await screen.findByText('Janvier 2027')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Aujourd’hui'));
  expect(await screen.findByText('Décembre 2026')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Semaine'));
  expect(await screen.findByText('Semaine du 7 décembre au 13 décembre 2026')).toBeInTheDocument();
  await waitFor(() => expect(getCalendrier).toHaveBeenLastCalledWith('2026-12-07', '2026-12-13'));
  fireEvent.click(screen.getByLabelText('Précédent'));
  await waitFor(() => expect(getCalendrier).toHaveBeenLastCalledWith('2026-11-30', '2026-12-06'));
});

test('+ Ajouter : formulaire, lien non https refusé, puis envoi', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  ajouterPublication.mockImplementation((c) => Promise.resolve({ data: pub(9, c.prevuLe, c.statut, c.titre) }));
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  fireEvent.click(screen.getByText('+ Ajouter'));
  const form = screen.getByRole('form', { name: 'Ajouter une publication' });
  fireEvent.change(within(form).getByLabelText('Titre'), { target: { value: 'Nouveau reel' } });
  fireEvent.change(within(form).getByLabelText('Date'), { target: { value: '2026-12-15' } });
  fireEvent.change(within(form).getByLabelText('Lien (une fois publié)'), { target: { value: 'javascript:alert(1)' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  expect(await screen.findByText('Le lien doit commencer par https://')).toBeInTheDocument();
  expect(ajouterPublication).not.toHaveBeenCalled();
  fireEvent.change(within(form).getByLabelText('Lien (une fois publié)'), { target: { value: '' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  await waitFor(() => expect(ajouterPublication).toHaveBeenCalledWith(expect.objectContaining({ titre: 'Nouveau reel', prevuLe: '2026-12-15T18:00', statut: 'prevu' })));
  expect(await screen.findByText('Nouveau reel', { selector: '.cal__titre-pub' })).toBeInTheDocument();
});

test('import CSV : envoie le texte et affiche le bilan', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  importerCalendrier.mockResolvedValue({ data: { ajoutees: 3, misesAJour: 0, ignorees: 1, remarques: [] } });
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  const fichier = new File(['id;date;titre\nIG-01;2026-12-08;A'], 'calendrier.csv', { type: 'text/csv' });
  fichier.text = () => Promise.resolve('id;date;titre\nIG-01;2026-12-08;A');
  fireEvent.change(screen.getByTestId('import-csv'), { target: { files: [fichier] } });
  expect(await screen.findByText(/3 ajoutée\(s\), 0 mise\(s\) à jour, 1 écartée\(s\)/)).toBeInTheDocument();
  expect(importerCalendrier).toHaveBeenCalledWith('id;date;titre\nIG-01;2026-12-08;A');
});

// ------------------------------------------------------------ corrections Omar (v2, 07/12/2026)

test('cas figé 16 : « Publié » grisé avec explication tant qu’il n’y a pas de lien', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'pret', 'Sans lien'),
    pub(2, '2026-12-09T12:30', 'pret', 'Avec lien', { lien: 'https://www.instagram.com/p/abc/' }),
  ] } });
  modifierPublication.mockImplementation((id, c) => Promise.resolve({ data: pub(2, '2026-12-09T12:30', c.statut, 'Avec lien', { lien: 'https://www.instagram.com/p/abc/' }) }));
  render(<CalendrierPublications />);
  fireEvent.click(await screen.findByText('Sans lien'));
  const groupe = screen.getByRole('group', { name: 'Changer le statut' });
  const publie = within(groupe).getByText('Publié');
  expect(publie).toBeDisabled();
  expect(publie.getAttribute('title')).toMatch(/ajoutez d’abord le lien/);
  expect(screen.getByText(/Pour passer en « Publié », ajoutez d’abord le lien/)).toBeInTheDocument();
  fireEvent.click(publie);
  expect(modifierPublication).not.toHaveBeenCalled();

  fireEvent.click(screen.getByText('Avec lien'));
  const publie2 = within(screen.getByRole('group', { name: 'Changer le statut' })).getByText('Publié');
  expect(publie2).not.toBeDisabled();
  fireEvent.click(publie2);
  await waitFor(() => expect(modifierPublication).toHaveBeenCalledWith(2, { statut: 'publie' }));
});

test('formulaire : « Publié » sans lien refusé avant l’envoi ; légende, lien du visuel et responsable envoyés', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  ajouterPublication.mockImplementation((c) => Promise.resolve({ data: pub(9, c.prevuLe, c.statut, c.titre, {
    legende: c.legende, lienVisuel: c.lienVisuel, responsable: c.responsable, lien: c.lien,
  }) }));
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  fireEvent.click(screen.getByText('+ Ajouter'));
  const form = screen.getByRole('form', { name: 'Ajouter une publication' });
  fireEvent.change(within(form).getByLabelText('Titre'), { target: { value: 'Reel publié' } });
  fireEvent.change(within(form).getByLabelText('Date'), { target: { value: '2026-12-15' } });
  fireEvent.change(within(form).getByLabelText(/^Statut/), { target: { value: 'publie' } });
  expect(within(form).getByText(/« Publié » exige le lien/)).toBeInTheDocument();
  fireEvent.change(within(form).getByLabelText('Légende'), { target: { value: 'Ma légende' } });
  fireEvent.change(within(form).getByLabelText('Lien du visuel'), { target: { value: 'livraisons/x/reel.mp4' } });
  fireEvent.change(within(form).getByLabelText('Responsable'), { target: { value: 'Slimane' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  expect(await screen.findByText(MESSAGE_PUBLIE_SANS_LIEN)).toBeInTheDocument();
  expect(ajouterPublication).not.toHaveBeenCalled();

  fireEvent.change(within(form).getByLabelText('Lien (une fois publié)'), { target: { value: 'https://www.instagram.com/p/xyz/' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  await waitFor(() => expect(ajouterPublication).toHaveBeenCalledWith(expect.objectContaining({
    statut: 'publie', lien: 'https://www.instagram.com/p/xyz/', legende: 'Ma légende', lienVisuel: 'livraisons/x/reel.mp4', responsable: 'Slimane',
  })));
  // EN FENÊTRES (07/12/2026) : enregistré, la fenêtre se ferme.
  await waitFor(() => expect(screen.queryByRole('form', { name: 'Ajouter une publication' })).not.toBeInTheDocument());
});

test('modifier : les nouveaux champs sont pré-remplis ; pastille Idée lisible sans la couleur', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'idee', 'Une idée', { legende: 'L', lienVisuel: 'https://drive.example/v', responsable: 'Zakariya' }),
  ] } });
  render(<CalendrierPublications />);
  const pastille = (await screen.findByText('Une idée')).closest('button');
  expect(within(pastille).getByText('Idée')).toHaveClass('cal__statut-court');
  // EN FENÊTRES (07/12/2026) : le clic ouvre directement la modification, avec le visuel à un clic.
  fireEvent.click(pastille);
  expect(screen.getByText('Ouvrir le visuel ↗').getAttribute('href')).toBe('https://drive.example/v');
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  expect(within(form).getByLabelText('Légende')).toHaveValue('L');
  expect(within(form).getByLabelText('Lien du visuel')).toHaveValue('https://drive.example/v');
  expect(within(form).getByLabelText('Responsable')).toHaveValue('Zakariya');
});

test('un jour se clique : ses publications, l’ouverture en modification, et l’ajout à cette date', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'prevu', 'Le reel du soir'),
    pub(2, '2026-12-08T09:30', 'pret', 'La story du matin'),
  ] } });
  render(<CalendrierPublications />);
  await screen.findByText('Le reel du soir');

  fireEvent.click(document.querySelector('[data-jour="2026-12-08"]'));
  const jour = screen.getByRole('dialog', { name: 'Publications du 2026-12-08' });
  expect(within(jour).getByText('Mardi 8 décembre 2026')).toBeInTheDocument();
  const lignes = within(jour).getAllByRole('button').filter((b) => b.className.includes('cal__jour-ligne'));
  expect(lignes.map((b) => b.textContent)).toEqual([expect.stringMatching(/^09h30.*La story du matin/), expect.stringMatching(/^18h00.*Le reel du soir/)]);

  fireEvent.click(within(jour).getByText('La story du matin'));
  expect(screen.getByRole('form', { name: 'Modifier la publication' })).toBeInTheDocument();
  expect(screen.getByLabelText('Titre')).toHaveValue('La story du matin');

  fireEvent.click(screen.getByText('Annuler'));
  const retour = screen.getByRole('dialog', { name: 'Publications du 2026-12-08' });
  fireEvent.click(within(retour).getByText('+ Ajouter une publication ce jour'));
  const ajout = screen.getByRole('form', { name: 'Ajouter une publication' });
  expect(within(ajout).getByLabelText('Date')).toHaveValue('2026-12-08');
});

// ------------------------------------------------------------ TikTok (09/12/2026, Min's 5964)

test('TikTok : sigle TT, filtre TikTok, fiche (date/heure, lien, Id TikTok), ajout en Vidéo', async () => {
  const lienTt = 'https://www.tiktok.com/@mimia.fr/video/7717283780020473110';
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'pret', 'Le reel du soir'),
    pub(2, '2026-12-09T13:42', 'publie', 'En direct', { code: 'TT-01', reseau: 'tiktok', format: 'video', lien: lienTt, idExterne: '7717283780020473110', legende: 'Légende TT' }),
  ] } });
  ajouterPublication.mockImplementation((c) => Promise.resolve({ data: pub(9, c.prevuLe, c.statut, c.titre, { reseau: c.reseau, format: c.format }) }));
  render(<CalendrierPublications />);
  const pastille = (await screen.findByText('En direct')).closest('button');
  expect(within(pastille).getByText('TT')).toHaveClass('cal__reseau--tiktok');

  const filtres = screen.getByRole('group', { name: 'Réseau' });
  fireEvent.click(within(filtres).getByText('TikTok'));
  expect(screen.queryByText('Le reel du soir')).not.toBeInTheDocument();
  expect(screen.getByText('En direct')).toBeInTheDocument();

  fireEvent.click(screen.getByText('En direct'));
  const fiche = screen.getByRole('region', { name: 'Fiche de la publication' });
  expect(within(fiche).getByText(/TikTok · Vidéo · mercredi 9 décembre 2026 à 13h42 · TT-01/)).toBeInTheDocument();
  expect(within(fiche).getByText('Voir la publication ↗').getAttribute('href')).toBe(lienTt);
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  expect(within(form).getByLabelText('Id TikTok')).toHaveValue('7717283780020473110');
  // l'id fait 19 chiffres : champ sur toute la largeur de la ligne (retour Omar 1405)
  expect(within(form).getByLabelText('Id TikTok').closest('label')).toHaveClass('cal__champ--large');
  expect(within(form).getByLabelText('Légende')).toHaveValue('Légende TT');
  fireEvent.click(screen.getByText('Annuler'));

  fireEvent.click(screen.getByText('+ Ajouter'));
  const ajout = screen.getByRole('form', { name: 'Ajouter une publication' });
  fireEvent.change(within(ajout).getByLabelText('Réseau'), { target: { value: 'tiktok' } });
  expect(within(ajout).getByLabelText('Format')).toHaveValue('video');
  expect(within(ajout).getByLabelText('Lien (une fois publié)').getAttribute('placeholder')).toMatch(/tiktok\.com/);
  fireEvent.change(within(ajout).getByLabelText('Titre'), { target: { value: 'Vidéo TT' } });
  fireEvent.click(within(ajout).getByText('Enregistrer'));
  await waitFor(() => expect(ajouterPublication).toHaveBeenCalledWith(expect.objectContaining({ reseau: 'tiktok', format: 'video' })));
});

// ------------------------------------------------------------ X (10/12/2026, Min's 6083)

test('X : sigle X, filtre X, fiche (code X-01, lien, Id X), ajout avec lien x.com', async () => {
  const lienX = 'https://x.com/mimia_fr/status/1866000000000000001';
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'pret', 'Le reel du soir'),
    pub(2, '2026-12-09T18:00', 'publie', 'Devoirs du soir', { code: 'X-01', reseau: 'x', format: 'post', lien: lienX, idExterne: '1866000000000000001' }),
  ] } });
  ajouterPublication.mockImplementation((c) => Promise.resolve({ data: pub(9, c.prevuLe, c.statut, c.titre, { reseau: c.reseau, format: c.format }) }));
  render(<CalendrierPublications />);
  const pastille = (await screen.findByText('Devoirs du soir')).closest('button');
  expect(within(pastille).getByText('X')).toHaveClass('cal__reseau--x');

  // Omar 10/12 (🟡) : filtre « X » seul (le sigle vaut déjà le nom), les autres gardent sigle + nom
  const groupe = screen.getByRole('group', { name: 'Réseau' });
  expect(groupe.querySelector('.cal__filtre-reseau--x').textContent).toBe('X');
  expect(groupe.querySelector('.cal__filtre-reseau--instagram').textContent).toBe('IG Instagram');
  expect(groupe.querySelector('.cal__filtre-reseau--tiktok').textContent).toBe('TT TikTok');
  fireEvent.click(screen.getByRole('group', { name: 'Réseau' }).querySelector('.cal__filtre-reseau--x'));
  expect(screen.queryByText('Le reel du soir')).not.toBeInTheDocument();

  fireEvent.click(screen.getByText('Devoirs du soir'));
  const fiche = screen.getByRole('region', { name: 'Fiche de la publication' });
  expect(within(fiche).getByText(/X · Post · mercredi 9 décembre 2026 à 18h00 · X-01/)).toBeInTheDocument();
  expect(within(fiche).getByText('Voir la publication ↗').getAttribute('href')).toBe(lienX);
  const form = screen.getByRole('form', { name: 'Modifier la publication' });
  expect(within(form).getByLabelText('Id X')).toHaveValue('1866000000000000001');
  fireEvent.click(screen.getByText('Annuler'));

  fireEvent.click(screen.getByText('+ Ajouter'));
  const ajout = screen.getByRole('form', { name: 'Ajouter une publication' });
  fireEvent.change(within(ajout).getByLabelText('Réseau'), { target: { value: 'x' } });
  expect(within(ajout).getByLabelText('Format')).toHaveValue('post');
  expect(within(ajout).getByLabelText('Lien (une fois publié)').getAttribute('placeholder')).toMatch(/x\.com/);
  fireEvent.change(within(ajout).getByLabelText('Titre'), { target: { value: 'Post X' } });
  fireEvent.click(within(ajout).getByText('Enregistrer'));
  await waitFor(() => expect(ajouterPublication).toHaveBeenCalledWith(expect.objectContaining({ reseau: 'x', format: 'post' })));
});
