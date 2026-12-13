import { trouverModele } from '../testUtils/deplierThemes';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Diffusion from '../components/Diffusion';
import MessageParent from '../components/MessageParent';
import * as api from '../lib/api/adminApi';
import {
  PROMOTION_AVEC_CODE, emploieCodePromo, estEnvoyable, estPourTousLesParents, libelleCodePromo, siCodePromo,
} from '../lib/codePromo';

jest.mock('../lib/api/adminApi');

/**
 * LE CODE PROMO DANS LES MAILS ADMIN (Min's, 05/12/2026) : un template qui affiche {{code_promo}}, {{remise}}… ne part
 * qu'avec un code saisi ; l'aperçu et l'envoi transmettent ce code au serveur, qui le lit dans la table des codes de l’appli (Admin › Codes promo).
 */

const CODES = [
  { id: 1, code: 'NOEL20', pourcentage: 20, duree: 'once', actif: true, portee: 'tous', expireLe: '2099-12-31T22:59:59Z' },
  { id: 2, code: 'ETEINT', pourcentage: 20, duree: 'once', actif: false, portee: 'tous' },
  { id: 3, code: 'VIEUX', pourcentage: 20, duree: 'once', actif: true, portee: 'tous', expireLe: '2020-01-01T00:00:00Z' },
  { id: 4, code: 'ZOE', pourcentage: 30, duree: 'forever', actif: true, portee: 'parent', parentId: 15 },
  { id: 5, code: 'SOLO15', pourcentage: 15, duree: 'once', actif: true, portee: 'formules', formules: ['SOLO'] },
  { id: 6, code: 'ESSAI10', pourcentage: 10, duree: 'once', actif: true, portee: 'essai' },
];

const RESUME = {
  id: 9, nature: 'Diffusion', nom: 'Offre Noël', description: '', sujet: 'Votre code {{code_promo}}', actif: false,
  supprimable: true, nombreImages: 0, nombreDocuments: 0, poidsTotal: 0,
};

const DETAIL = {
  ...RESUME, titre: '', texte: 'Bonjour {{prenom}},\n\n{{remise}} {{duree_remise}} avec {{code_promo}} {{validite_code}}.',
  images: [], documents: [], dateModification: '2026-12-05T10:00:00Z',
};

beforeEach(() => {
  api.getEtatDiffusion.mockResolvedValue({ data: { enCours: false } });
  api.getModelesMail.mockResolvedValue({ data: [RESUME] });
  api.getModeleMail.mockResolvedValue({ data: DETAIL });
  api.modifierModeleMail.mockResolvedValue({ data: { dateModification: '2026-12-05T10:05:00Z' } });
  api.apercuModeleMail.mockResolvedValue({ data: '<html></html>' });
  api.diffuserModeleMail.mockResolvedValue({ data: {} });
  api.getDestinatairesDiffusion.mockResolvedValue({ data: { nombre: 3 } });
  api.getGroupesDiffusion.mockResolvedValue({ data: [] });
  api.getCodesPromo.mockResolvedValue({ data: { codes: CODES } });
});

test('les variables du code promo sont reconnues comme par le serveur', () => {
  expect(emploieCodePromo(null, 'Avec {{ remise }}')).toBe(true);
  expect(emploieCodePromo('{{validite_code}}')).toBe(true);
  expect(emploieCodePromo('Bonjour {{prenom}}', '{{remise_x}}')).toBe(false);
  expect(siCodePromo('  noel20 ')).toEqual({ codePromo: 'noel20' });
  expect(siCodePromo('  ')).toEqual({});
});

test('sans code l’envoi est bloqué ; avec code, l’aperçu et l’envoi le transmettent', async () => {
  render(<Diffusion nombreParents={3} />);
  fireEvent.click(await trouverModele(/^Offre Noël/));
  await screen.findByText('Vous avez choisi un template');

  expect(screen.getByRole('alert')).toHaveTextContent('choisissez un code actif');
  expect(screen.getByRole('button', { name: /Envoyer à tous les parents/ })).toBeDisabled();

  // UN SÉLECTEUR (Camara, 05/12/2026) : seulement les codes actifs, non expirés, valables pour TOUS les parents.
  expect(await screen.findByText(/^NOEL20 — 20.% de réduction sur le premier mois$/)).toHaveValue('NOEL20');
  ['ETEINT', 'VIEUX', 'ZOE', 'SOLO15'].forEach((code) => expect(screen.queryByText(new RegExp(`^${code} —`))).not.toBeInTheDocument());
  expect(screen.getByLabelText('Code promo').tagName).toBe('SELECT');

  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: 'NOEL20' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  // Code choisi ⇒ case « Promotion » cochée (OUI de Min's 4622) : l'aperçu et l'envoi partent en mode « offres ».
  fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));
  await waitFor(() => expect(api.apercuModeleMail).toHaveBeenCalledWith(9, { mode: 'offres', codePromo: 'NOEL20' }));

  fireEvent.click(await screen.findByRole('button', { name: /Envoyer aux 3 parents qui ont accepté les offres/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmer l’envoi à 3 parent(s)' }));
  await waitFor(() => expect(api.diffuserModeleMail)
    .toHaveBeenCalledWith(9, { mode: 'offres', groupes: [], codePromo: 'NOEL20' }));
});

test('codes envoyables et libellés repris de l’appli', () => {
  const maintenant = new Date('2026-12-05T10:00:00Z');
  expect(CODES.filter((c) => estEnvoyable(c, false, maintenant)).map((c) => c.code)).toEqual(['NOEL20', 'ZOE', 'SOLO15', 'ESSAI10']);
  expect(CODES.filter((c) => estEnvoyable(c, true, maintenant)).map((c) => c.code)).toEqual(['NOEL20', 'SOLO15', 'ESSAI10']);
  // Le sélecteur des mails : tous les parents seulement.
  expect(CODES.filter((c) => estPourTousLesParents(c, maintenant)).map((c) => c.code)).toEqual(['NOEL20', 'ESSAI10']);
  expect(libelleCodePromo(CODES[0])).toBe('NOEL20 — 20 % de réduction sur le premier mois');
  expect(libelleCodePromo({ code: 'X', pourcentage: 10, duree: 'repeating', dureeMois: 3 })).toBe('X — 10 % de réduction pendant 3 mois');
  expect(libelleCodePromo(CODES[3])).toBe('ZOE — 30 % de réduction tant que l’abonnement dure');
  // Min's 4631 : le libellé de la liste déroulante.
  expect(libelleCodePromo(CODES.find((c) => c.code === 'ESSAI10'))).toMatch(/^ESSAI10 — 10.% de réduction sur le premier mois$/);
});

/**
 * CODE CHOISI ⇒ CASE « PROMOTION » COCHÉE (OUI de Min's, 4622, 05/12/2026) : un code promo fait du mail une offre ;
 * la case se coche d'elle-même au choix du code, et l'admin peut encore la décocher.
 */
test('le drapeau est allumé', () => {
  expect(PROMOTION_AVEC_CODE).toBe(true);
});

test('diffusion : choisir un code coche « Promotion » ; l’admin peut la décocher', async () => {
  render(<Diffusion nombreParents={3} />);
  fireEvent.click(await trouverModele(/^Offre Noël/));
  await screen.findByText('Vous avez choisi un template');
  await screen.findByText(/^NOEL20 — /);

  const caseOffre = screen.getByRole('checkbox', { name: 'Promotion' });
  expect(caseOffre).not.toBeChecked();
  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: 'NOEL20' } });
  expect(caseOffre).toBeChecked();

  fireEvent.click(caseOffre);
  expect(caseOffre).not.toBeChecked();
  // Revenir à « Aucun code » ne recoche rien.
  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: '' } });
  expect(caseOffre).not.toBeChecked();
});

test('écrire à un parent : choisir un code coche « Promotion » ; l’admin peut la décocher', async () => {
  render(<MessageParent parents={[]} />);
  await screen.findByText(/^ESSAI10 — /);

  const caseOffre = screen.getByRole('checkbox', { name: 'Promotion' });
  expect(caseOffre).not.toBeChecked();
  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: 'ESSAI10' } });
  expect(caseOffre).toBeChecked();

  fireEvent.click(caseOffre);
  expect(caseOffre).not.toBeChecked();
});
