import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Diffusion from '../components/Diffusion';
import * as api from '../lib/api/adminApi';
import {
  emploieCodePromo, estEnvoyable, libelleCodePromo, siCodePromo,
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
  fireEvent.click(await screen.findByRole('button', { name: /^Offre Noël/ }));
  await screen.findByText('Vous avez choisi un template');

  expect(screen.getByRole('alert')).toHaveTextContent('choisissez un code actif');
  expect(screen.getByRole('button', { name: /Envoyer à tous les parents/ })).toBeDisabled();

  // La liste propose les codes ACTIFS de l'onglet « Codes promo », sans ceux réservés à un parent (jamais en diffusion).
  expect(await screen.findByText(/^NOEL20 — 20.% sur une seule facture$/)).toHaveValue('NOEL20');
  ['ETEINT', 'VIEUX', 'ZOE'].forEach((code) => expect(screen.queryByText(new RegExp(`^${code} —`))).not.toBeInTheDocument());

  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: ' noel20 ' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));
  await waitFor(() => expect(api.apercuModeleMail).toHaveBeenCalledWith(9, { codePromo: 'noel20' }));

  fireEvent.click(await screen.findByRole('button', { name: /Envoyer à tous les parents/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmer l’envoi à 3 parent(s)' }));
  await waitFor(() => expect(api.diffuserModeleMail)
    .toHaveBeenCalledWith(9, { mode: undefined, groupes: [], codePromo: 'noel20' }));
});

test('codes envoyables et libellés repris de l’appli', () => {
  const maintenant = new Date('2026-12-05T10:00:00Z');
  expect(CODES.filter((c) => estEnvoyable(c, false, maintenant)).map((c) => c.code)).toEqual(['NOEL20', 'ZOE']);
  expect(CODES.filter((c) => estEnvoyable(c, true, maintenant)).map((c) => c.code)).toEqual(['NOEL20']);
  expect(libelleCodePromo(CODES[0])).toBe('NOEL20 — 20 % sur une seule facture');
  expect(libelleCodePromo({ code: 'X', pourcentage: 10, duree: 'repeating', dureeMois: 3 })).toBe('X — 10 % pendant 3 mois');
  expect(libelleCodePromo(CODES[3])).toBe('ZOE — 30 % tant que l’abonnement dure');
});
