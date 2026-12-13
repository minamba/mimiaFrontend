/**
 * LES POPUPS À LA CONNEXION — Min's, le 11/12/2026 (Telegram 6551). Cas figés F1 à F8 du compte rendu ; F8 à F12 refaits pour l’écran « Envoyer » comme les mails (6589).
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useSelector } from 'react-redux';
import PopupConnexion, { TextePopup, lienInterne } from '../components/PopupConnexion';
import PopupsAdmin, { exemple } from '../components/PopupsAdmin';
import {
  chercherParentsPopup, creerModelePopup, envoyerPopup, getEnfantsPourPopup, getEnvoisPopup, getModelesPopup, getPopupsAAfficher, marquerPopupVue,
  modifierModelePopup,
} from '../lib/api/popupsApi';
import { sessionEleve } from '../lib/storage/sessionEleve';
import { CLE_VUE_PARENT } from '../lib/storage/vueParent';

/** 7202 : les thèmes sont pliés par défaut → déplier le thème avant de choisir le modèle. */
async function choisirModele(nom) {
  fireEvent.click(await screen.findByRole('button', { name: /Autres/, expanded: false }));
  fireEvent.click(screen.getByRole('button', { name: nom }));
}

jest.mock('react-redux', () => ({ useSelector: jest.fn() }));
let mockChemin = '/eleves';
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useLocation: () => ({ pathname: mockChemin }),
}));
jest.mock('../lib/storage/sessionEleve', () => ({ sessionEleve: jest.fn(() => null) }));
jest.mock('../lib/api/popupsApi', () => ({
  getPopupsAAfficher: jest.fn(),
  marquerPopupVue: jest.fn(() => Promise.resolve()),
  getModelesPopup: jest.fn(),
  creerModelePopup: jest.fn(),
  modifierModelePopup: jest.fn(),
  supprimerModelePopup: jest.fn(),
  getEnfantsPourPopup: jest.fn(),
  chercherParentsPopup: jest.fn(),
  envoyerPopup: jest.fn(),
  getEnvoisPopup: jest.fn(),
  getEnvoiPopup: jest.fn(),
  retirerEnvoiPopup: jest.fn(),
}));

const connecte = (authentifie = true) =>
  useSelector.mockImplementation((choix) => choix({ auth: { authentifie, loading: false } }));

const DEUX = [
  { id: 7, titre: 'La plus ancienne', texte: 'Bonjour Alice', boutonLibelle: 'Voir les tarifs', boutonLien: '/tarifs' },
  { id: 9, titre: 'La suivante', texte: 'Deuxième', boutonLibelle: null, boutonLien: null },
];

// La popup attend DELAI_AVANT_POPUP_MS (1,2 s) que les fenêtres montées avec la page apparaissent.
const ATTENTE = { timeout: 4000 };
const autres = []; // fenêtres « autres » posées par F13-F15, retirées après chaque test

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockChemin = '/eleves';
  sessionEleve.mockReturnValue(null);
  getPopupsAAfficher.mockResolvedValue({ data: DEUX });
});

describe('PopupConnexion', () => {
  test('F1 parent : une à la fois, la plus ancienne d’abord ; « vue » à la fermeture puis la suivante', async () => {
    connecte();
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
    expect(screen.queryByText('La suivante')).not.toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(7));
    expect(await screen.findByRole('heading', { name: 'La suivante' }, ATTENTE)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(9));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F2 le bouton du message est un lien interne, et le suivre la marque vue', async () => {
    connecte();
    render(<PopupConnexion />);
    const lien = await screen.findByRole('link', { name: 'Voir les tarifs' }, ATTENTE);
    expect(lien).toHaveAttribute('href', '/tarifs');
    fireEvent.click(lien);
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(7));
  });

  test('F3 enfant connecté : l’appel part aussi (le serveur rend SES popups)', async () => {
    connecte(false);
    sessionEleve.mockReturnValue({ eleveId: 11 });
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
    expect(getPopupsAAfficher).toHaveBeenCalledTimes(1);
  });

  test('F4 vue parent admin : ni appel ni fenêtre', async () => {
    connecte();
    sessionStorage.setItem(CLE_VUE_PARENT, JSON.stringify({
      billet: 'b', parentId: 1, expire: new Date(Date.now() + 3600_000).toISOString(),
    }));
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F4b sur les pages /admin : ni appel ni fenêtre (l’admin y travaille)', async () => {
    connecte();
    mockChemin = '/admin';
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F18 parent connecté sur la vue élève (/eleves/12/matieres, sans session enfant) : ni appel ni fenêtre ; reprise en sortant', async () => {
    connecte();
    mockChemin = '/eleves/12/matieres';
    const { rerender } = render(<PopupConnexion />);
    await act(async () => { await new Promise((r) => setTimeout(r, 1500)); });
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(marquerPopupVue).not.toHaveBeenCalled();

    mockChemin = '/';
    rerender(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
    expect(getPopupsAAfficher).toHaveBeenCalledTimes(1);

    // « /eleves » seul (« Mes enfants ») est une page du parent : les popups y restent permises (F1 y tourne).
  });

  test('F5 personne de connecté, ou panne du serveur : rien', async () => {
    connecte(false);
    const { unmount } = render(<PopupConnexion />);
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    unmount();

    connecte();
    getPopupsAAfficher.mockRejectedValue(new Error('panne'));
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // Relevé d'Omar (11/12) : jamais en même temps qu'une autre fenêtre automatique (CG, cookies, tuto, avis, téléphone).
  const autreFenetre = (props = { role: 'dialog' }) => {
    const el = document.createElement('div');
    Object.entries(props).forEach(([k, v]) => (k === 'className' ? (el.className = v) : el.setAttribute(k, v)));
    autres.push(el);
    document.body.appendChild(el);
    return el;
  };

  test('F13 une autre fenêtre est déjà ouverte (demande d’avis, cookies) : la popup attend sa fermeture, sans être marquée vue', async () => {
    connecte();
    const avis = autreFenetre();
    const cookies = autreFenetre({ className: 'cookies', role: 'region' });
    render(<PopupConnexion />);
    await expect(screen.findByRole('heading', { name: 'La plus ancienne' }, { timeout: 2500 })).rejects.toThrow();
    avis.remove();
    await expect(screen.findByRole('heading', { name: 'La plus ancienne' }, { timeout: 500 })).rejects.toThrow();
    cookies.remove();
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
    expect(marquerPopupVue).not.toHaveBeenCalled();
  });

  test('F14 une fenêtre s’ouvre PAR-DESSUS la popup affichée : la popup s’efface (non vue), puis revient après', async () => {
    connecte();
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
    const tuto = autreFenetre();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'La plus ancienne' })).not.toBeInTheDocument());
    fireEvent.keyDown(document, { key: 'Escape' }); // Échap ferme l'autre fenêtre, pas la popup cachée
    expect(marquerPopupVue).not.toHaveBeenCalled();
    tuto.remove();
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
  });

  test('F15 une fenêtre cachée (display:none ou hidden) ne bloque pas', async () => {
    connecte();
    autreFenetre({ role: 'dialog', style: 'display:none' });
    autreFenetre({ role: 'dialog', hidden: '' });
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' }, ATTENTE)).toBeInTheDocument();
  });
});

afterEach(() => { autres.splice(0).forEach((el) => el.remove()); });

describe('Mise en forme et lien', () => {
  test('F6 gras, paragraphes, retours à la ligne ; aucun HTML interprété', () => {
    const { container } = render(<TextePopup texte={'Un **mot** fort\nligne 2\n\n<img src=x onerror=alert(1)>'} />);
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access -- balises de mise en forme, sans rôle
    expect(container.querySelectorAll('p')).toHaveLength(2);
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('strong')).toHaveTextContent('mot');
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('br')).not.toBeNull();
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)>');
  });

  test('F7 lien interne seulement', () => {
    expect(lienInterne('/tarifs')).toBe(true);
    expect(lienInterne('https://ailleurs.example')).toBe(false);
    expect(lienInterne('//ailleurs.example')).toBe(false);
    // eslint-disable-next-line no-script-url -- c'est justement le lien qu'on refuse
    expect(lienInterne('javascript:alert(1)')).toBe(false);
    expect(lienInterne('tarifs')).toBe(false);
  });
});

describe('Aperçu', () => {
  test('F19 aperçu : {{prenomEnfant}} devient « votre enfant » pour la cible « parents », « Léa » sinon', () => {
    const t = 'Bonjour {{prenom}}, {{prenomEnfant}} progresse';
    expect(exemple(t, 'parents')).toBe('Bonjour Camille, votre enfant progresse');
    expect(exemple(t, 'tous')).toBe('Bonjour Camille, Léa progresse');
    expect(exemple(t, 'parent')).toBe('Bonjour Camille, Léa progresse');
    expect(exemple(t)).toBe('Bonjour Camille, Léa progresse');
    // vrais prénoms (Min's 6769) ; un prénom absent garde l'exemple ; la cible « parents » garde « votre enfant »
    expect(exemple(t, 'parent', { prenom: 'Alice', prenomEnfant: 'Tom' })).toBe('Bonjour Alice, Tom progresse');
    expect(exemple(t, 'parent', { prenom: null, prenomEnfant: 'Tom' })).toBe('Bonjour Camille, Tom progresse');
    expect(exemple(t, 'parent', { prenom: 'Alice', prenomEnfant: null })).toBe('Bonjour Alice, Léa progresse');
    expect(exemple(t, 'parents', { prenom: 'Alice', prenomEnfant: 'Tom' })).toBe('Bonjour Alice, votre enfant progresse');
  });
});

describe('PopupsAdmin — écran « Envoyer » comme les mails (Min’s 6589)', () => {
  const PARENTS = [{ id: 1, prenom: 'Alice', nom: 'Test', mail: 'alice@exemple.invalid' }];
  const NOEL = {
    id: 3, nom: 'Noël', titre: 'Joyeux Noël', texte: 'Bonjour {{prenom}}', boutonLibelle: null, boutonLien: null,
    modifieLe: '2026-12-11T17:00:00Z',
  };

  beforeEach(() => {
    localStorage.clear();
    getModelesPopup.mockResolvedValue({ data: [NOEL] });
    getEnvoisPopup.mockResolvedValue({ data: [] });
    getEnfantsPourPopup.mockResolvedValue({ data: [{ id: 11, prenom: 'Léa' }, { id: 12, prenom: 'Tom' }] });
    chercherParentsPopup.mockImplementation((q) => Promise.resolve({
      data: PARENTS.filter((x) => `${x.mail} ${x.prenom} ${x.nom}`.toLowerCase().includes(q.toLowerCase())),
    }));
    envoyerPopup.mockResolvedValue({ data: { id: 1, destinataires: 2 } });
    jest.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => window.confirm.mockRestore());

  /** Le parent se choisit dans l'autocomplétion (Min's 6763) : on tape, la proposition apparaît, on clique. */
  const choisirAlice = async () => {
    fireEvent.change(screen.getByLabelText('Chercher un parent'), { target: { value: 'ali' } });
    fireEvent.click(await screen.findByRole('option', { name: /alice@exemple\.invalid/ }));
  };

  test('F8 de zéro, sans modèle : titre + texte + bouton saisis sur l’écran d’envoi ; l’envoi crée le modèle puis part (une seule fois)', async () => {
    creerModelePopup.mockImplementation((corps) => Promise.resolve({ data: { id: 40, ...corps, modifieLe: '2026-12-11T19:00:00Z' } }));
    render(<PopupsAdmin parents={PARENTS} />);
    // L'onglet s'ouvre sur « Envoyer », les champs sont là, vides et saisissables.
    expect(screen.getByRole('tab', { name: 'Envoyer' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.change(screen.getByLabelText('Titre de la popup'), { target: { value: 'Les fiches sont là' } });
    fireEvent.change(screen.getByLabelText('Texte de la popup'), { target: { value: 'Bonjour {{prenom}},\n\n**Nouveau** : les fiches.' } });
    fireEvent.change(screen.getByLabelText('Bouton (facultatif) : libellé'), { target: { value: 'Voir' } });
    fireEvent.change(screen.getByLabelText('Lien interne'), { target: { value: '/mes-fiches' } });
    await choisirAlice();
    fireEvent.click(await screen.findByLabelText('Tom'));
    fireEvent.change(screen.getByLabelText(/Date de fin/), { target: { value: '2027-01-15T18:00' } });

    // l'aperçu montre ce qui est tapé, variables remplacées
    fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));
    expect(screen.getByRole('heading', { name: 'Les fiches sont là' })).toBeInTheDocument();
    // parent choisi (Min's 6769) : SON prénom, plus l'exemple
    expect(screen.getByText('Bonjour Alice,', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Camille', { exact: false })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(envoyerPopup).toHaveBeenCalledWith({
      modeleId: 40, cible: 'parent', parentId: 1, eleveIds: [11], finLe: new Date('2027-01-15T18:00').toISOString(),
    }));
    expect(creerModelePopup).toHaveBeenCalledWith({
      nom: 'Les fiches sont là', theme: '', titre: 'Les fiches sont là', texte: 'Bonjour {{prenom}},\n\n**Nouveau** : les fiches.',
      boutonLibelle: 'Voir', boutonLien: '/mes-fiches',
    });
    expect(await screen.findByText(/Popup envoyée à 2 destinataire/)).toBeInTheDocument();
    // contre le double envoi : le bouton reste gris tant que rien ne change
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Tom'));
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeEnabled();
  });

  test('F24 (Min’s 7202) : thèmes des modèles PLIÉS à l’ouverture ; clic = déplie, re-clic = replie', async () => {
    render(<PopupsAdmin parents={PARENTS} />);
    const entete = await screen.findByRole('button', { name: /Autres/, expanded: false });
    expect(entete).toHaveTextContent('▸');
    expect(screen.queryByRole('button', { name: /Noël/ })).toBeNull();
    fireEvent.click(entete);
    expect(entete).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Noël/ })).toBeInTheDocument();
    fireEvent.click(entete);
    expect(screen.queryByRole('button', { name: /Noël/ })).toBeNull();
  });

  test('F9 un modèle choisi remplit les champs ; une modification s’enregistre toute seule (pause de 800 ms), indicateur « Enregistré »', async () => {
    modifierModelePopup.mockImplementation((id, corps) => Promise.resolve({ data: { id, ...corps, modifieLe: '2026-12-11T19:30:00Z' } }));
    render(<PopupsAdmin parents={PARENTS} />);
    await choisirModele(/Noël/);
    await waitFor(() => expect(screen.getByLabelText('Titre de la popup')).toHaveValue('Joyeux Noël'));
    expect(screen.getByLabelText('Texte de la popup')).toHaveValue('Bonjour {{prenom}}');
    expect(screen.getByText('Vous avez choisi un template')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Texte de la popup'), { target: { value: 'Bonjour {{prenom}}, bonnes fêtes' } });
    expect(screen.getByText('Modifications en attente…')).toBeInTheDocument();
    expect(modifierModelePopup).not.toHaveBeenCalled();
    await waitFor(() => expect(modifierModelePopup).toHaveBeenCalledWith(3, {
      nom: 'Noël', theme: '', titre: 'Joyeux Noël', texte: 'Bonjour {{prenom}}, bonnes fêtes', boutonLibelle: null, boutonLien: null,
    }), { timeout: 2000 });
    expect(await screen.findByText(/^Enregistré à /)).toBeInTheDocument();
    expect(modifierModelePopup).toHaveBeenCalledTimes(1);
  });

  test('F10 incomplet (libellé sans lien) : rien n’est envoyé au serveur, l’écran dit ce qui manque', async () => {
    render(<PopupsAdmin parents={PARENTS} />);
    await choisirModele(/Noël/);
    await waitFor(() => expect(screen.getByLabelText('Titre de la popup')).toHaveValue('Joyeux Noël'));
    fireEvent.change(screen.getByLabelText('Bouton (facultatif) : libellé'), { target: { value: 'Voir' } });
    expect(await screen.findByText('Pas encore enregistré : il manque le lien du bouton.')).toBeInTheDocument();
    await act(() => new Promise((r) => { setTimeout(r, 1000); }));
    expect(modifierModelePopup).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
  });

  test('F11 le brouillon est gardé sur l’appareil et retrouvé en revenant sur l’onglet (champs, destinataires, date de fin)', async () => {
    const { unmount } = render(<PopupsAdmin parents={PARENTS} />);
    fireEvent.change(screen.getByLabelText('Titre de la popup'), { target: { value: 'Brouillon' } });
    fireEvent.change(screen.getByLabelText('Texte de la popup'), { target: { value: 'Un texte pas fini' } });
    await choisirAlice();
    fireEvent.click(await screen.findByLabelText('Léa'));
    expect(await screen.findByText(/^Brouillon enregistré à /, {}, { timeout: 2000 })).toBeInTheDocument();
    unmount();

    render(<PopupsAdmin parents={PARENTS} />);
    expect(screen.getByLabelText('Titre de la popup')).toHaveValue('Brouillon');
    expect(screen.getByLabelText('Texte de la popup')).toHaveValue('Un texte pas fini');
    expect(screen.getByTestId('popup-parent-choisi')).toHaveTextContent('Parent choisi : Alice Test — alice@exemple.invalid');
    expect(screen.getByLabelText('Chercher un parent')).toHaveValue('alice@exemple.invalid');
    await waitFor(() => expect(screen.getByLabelText('Tom')).toBeChecked());
    expect(screen.getByLabelText('Léa')).not.toBeChecked();
  });

  test('F12 « Nouvelle popup » vide les champs ; « Enregistrer comme modèle » crée le modèle et le choisit', async () => {
    creerModelePopup.mockImplementation((corps) => Promise.resolve({ data: { id: 41, ...corps, modifieLe: '2026-12-11T19:00:00Z' } }));
    render(<PopupsAdmin parents={PARENTS} />);
    await choisirModele(/Noël/);
    await waitFor(() => expect(screen.getByLabelText('Titre de la popup')).toHaveValue('Joyeux Noël'));
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle popup' }));
    await waitFor(() => expect(screen.getByLabelText('Titre de la popup')).toHaveValue(''));
    fireEvent.change(screen.getByLabelText('Nom du modèle (pour vous)'), { target: { value: 'Rentrée' } });
    fireEvent.change(screen.getByLabelText('Titre de la popup'), { target: { value: 'Bonne rentrée' } });
    fireEvent.change(screen.getByLabelText('Texte de la popup'), { target: { value: 'Bonjour' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer comme modèle' }));
    await waitFor(() => expect(creerModelePopup).toHaveBeenCalledWith({
      nom: 'Rentrée', theme: '', titre: 'Bonne rentrée', texte: 'Bonjour', boutonLibelle: null, boutonLien: null,
    }));
    expect(await screen.findByText('Vous avez choisi un template')).toBeInTheDocument();
    expect(getModelesPopup.mock.calls.length).toBeGreaterThan(1);
  });

  test('F24 aperçu (Min’s 6769) : vrais prénoms du parent choisi et du 1er enfant coché ; exemple sans parent ou pour « Tous… »', async () => {
    render(<PopupsAdmin parents={PARENTS} />);
    fireEvent.change(screen.getByLabelText('Titre de la popup'), { target: { value: 'Bravo' } });
    fireEvent.change(screen.getByLabelText('Texte de la popup'), { target: { value: 'Bonjour {{prenom}}, {{prenomEnfant}} progresse' } });
    const apercu = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));
      const texte = screen.getByRole('dialog').textContent;
      fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
      return texte;
    };
    // aucun parent choisi : l'exemple
    expect(apercu()).toContain('Bonjour Camille, Léa progresse');
    // Alice choisie, Léa décochée : Alice + Tom (1er enfant coché)
    await choisirAlice();
    fireEvent.click(await screen.findByLabelText('Léa'));
    expect(apercu()).toContain('Bonjour Alice, Tom progresse');
    // « Tous les parents et tous les enfants » : retour à l'exemple, même avec un parent choisi avant
    fireEvent.click(screen.getByLabelText('Tous les parents et tous les enfants'));
    expect(apercu()).toContain('Bonjour Camille, Léa progresse');
    expect(envoyerPopup).not.toHaveBeenCalled();
  });

  test('F16 « Tous les parents (sans les enfants) » (Min’s 6640) : cible « parents », aucun parent ni enfant à choisir, confirmation claire, gardée au brouillon', async () => {
    const { unmount } = render(<PopupsAdmin parents={PARENTS} />);
    await choisirModele(/Noël/);
    await waitFor(() => expect(screen.getByLabelText('Titre de la popup')).toHaveValue('Joyeux Noël'));
    fireEvent.click(screen.getByLabelText('Tous les parents (sans les enfants)'));
    expect(screen.queryByLabelText('Chercher un parent')).not.toBeInTheDocument(); // pas de parent ni d'enfants à cocher
    // modèle choisi : pas d'indicateur « Brouillon enregistré », mais le brouillon est bien écrit sur l'appareil
    await waitFor(() => expect(JSON.parse(localStorage.getItem('mimia-admin-popup-brouillon') || '{}').cible).toBe('parents'), { timeout: 2000 });
    unmount();

    render(<PopupsAdmin parents={PARENTS} />);
    expect(screen.getByLabelText('Tous les parents (sans les enfants)')).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(envoyerPopup).toHaveBeenCalledWith(expect.objectContaining({
      modeleId: 3, cible: 'parents', parentId: null, eleveIds: [],
    })));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/TOUS les parents, SANS les enfants.*aucun élève/));
    expect(envoyerPopup).toHaveBeenCalledTimes(1);
  });

  test('F17 suivi : chaque cible a son libellé (« Tous les parents (sans les enfants) », « Tous (parents et enfants) », le parent)', async () => {
    const envoi = (id, cible, parent = null) => ({
      id, titre: `Popup ${id}`, cible, parentId: parent ? 1 : null, parent, envoyeLe: '2026-12-11T20:00:00Z',
      finLe: null, retireLe: null, statut: 'active', total: 2, vues: 1,
    });
    getEnvoisPopup.mockResolvedValue({ data: [envoi(1, 'parents'), envoi(2, 'tous'), envoi(3, 'parent', 'Alice Test')] });
    render(<PopupsAdmin parents={PARENTS} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Suivi (3)' }));
    const ligne = (titre) => screen.getByText(titre).closest('tr');
    expect(ligne('Popup 1')).toHaveTextContent('Tous les parents (sans les enfants)');
    expect(ligne('Popup 1')).toHaveTextContent('1 / 2');
    expect(ligne('Popup 2')).toHaveTextContent('Tous (parents et enfants)');
    expect(ligne('Popup 3')).toHaveTextContent('Alice Test');
  });

  // ---------------------------------------------------- « Chercher un parent » = vraie autocomplétion (Min's 6763)
  const RAY = [
    { id: 5, prenom: 'Rayan', nom: 'Dupont', mail: 'ray.dupont@exemple.invalid' },
    { id: 6, prenom: 'Élodie', nom: 'Raymond', mail: 'elo@exemple.invalid' },
  ];

  test('F20 dès 2 caractères et après ~250 ms : la liste sous le champ montre mail + nom ; rien à 1 caractère ; plus de liste « Parent » séparée', async () => {
    chercherParentsPopup.mockResolvedValue({ data: RAY });
    render(<PopupsAdmin parents={PARENTS} />);
    expect(screen.queryByLabelText('Parent')).not.toBeInTheDocument(); // l'ancienne liste séparée n'existe plus
    const champ = screen.getByRole('combobox', { name: 'Chercher un parent' });

    fireEvent.change(champ, { target: { value: 'r' } });
    await expect(screen.findByRole('listbox', {}, { timeout: 600 })).rejects.toThrow();
    expect(chercherParentsPopup).not.toHaveBeenCalled();

    fireEvent.change(champ, { target: { value: 'ra' } });
    fireEvent.change(champ, { target: { value: 'ray' } });
    const options = await screen.findAllByRole('option');
    expect(chercherParentsPopup).toHaveBeenCalledTimes(1); // l'attente regroupe la frappe
    expect(chercherParentsPopup).toHaveBeenCalledWith('ray', expect.anything());
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent('ray.dupont@exemple.invalid');
    expect(options[0]).toHaveTextContent('Rayan Dupont');
    expect(champ).toHaveAttribute('aria-expanded', 'true');
  });

  test('F21 clic sur une proposition : liste fermée, parent choisi, ses enfants à cocher ; aucun résultat : message clair', async () => {
    chercherParentsPopup.mockResolvedValue({ data: RAY });
    render(<PopupsAdmin parents={PARENTS} />);
    const champ = screen.getByLabelText('Chercher un parent');
    fireEvent.change(champ, { target: { value: 'ray' } });
    fireEvent.click(await screen.findByRole('option', { name: /elo@exemple/ }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(champ).toHaveValue('elo@exemple.invalid');
    expect(screen.getByTestId('popup-parent-choisi')).toHaveTextContent('Parent choisi : Élodie Raymond — elo@exemple.invalid');
    await waitFor(() => expect(getEnfantsPourPopup).toHaveBeenCalledWith('6'));
    expect(await screen.findByLabelText('Léa')).toBeChecked();

    // retaper défait le choix (le texte et le parent choisi ne se contredisent jamais)
    chercherParentsPopup.mockResolvedValue({ data: [] });
    fireEvent.change(champ, { target: { value: 'zzz' } });
    expect(screen.queryByTestId('popup-parent-choisi')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Léa')).not.toBeInTheDocument();
    expect(await screen.findByText('Aucun parent trouvé pour « zzz »')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
  });

  test('F22 clavier : flèches bas/haut, Entrée choisit (sans envoyer), Échap ferme', async () => {
    chercherParentsPopup.mockResolvedValue({ data: RAY });
    render(<PopupsAdmin parents={PARENTS} />);
    const champ = screen.getByLabelText('Chercher un parent');
    fireEvent.change(champ, { target: { value: 'ray' } });
    await screen.findAllByRole('option');
    fireEvent.keyDown(champ, { key: 'ArrowDown' });
    fireEvent.keyDown(champ, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(champ, { key: 'ArrowUp' });
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
    expect(champ).toHaveAttribute('aria-activedescendant', 'popup-proposition-5');
    fireEvent.keyDown(champ, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.keyDown(champ, { key: 'ArrowDown' }); // rouvre
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(champ, { key: 'ArrowDown' });
    fireEvent.keyDown(champ, { key: 'ArrowDown' });
    fireEvent.keyDown(champ, { key: 'Enter' });
    expect(screen.getByTestId('popup-parent-choisi')).toHaveTextContent('Élodie Raymond');
    expect(envoyerPopup).not.toHaveBeenCalled();
  });

  test('F23 la croix ✕ vide le champ ET la sélection', async () => {
    render(<PopupsAdmin parents={PARENTS} />);
    await choisirAlice();
    expect(await screen.findByLabelText('Léa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vider la recherche' }));
    expect(screen.getByLabelText('Chercher un parent')).toHaveValue('');
    expect(screen.queryByTestId('popup-parent-choisi')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Léa')).not.toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('mimia-admin-popup-brouillon') || '{}').parentId).toBeFalsy(), { timeout: 2000 });
  });
});
