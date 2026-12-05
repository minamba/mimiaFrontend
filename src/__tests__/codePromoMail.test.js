import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Diffusion from '../components/Diffusion';
import * as api from '../lib/api/adminApi';
import { emploieCodePromo, siCodePromo } from '../lib/codePromo';

jest.mock('../lib/api/adminApi');

/**
 * LE CODE PROMO DANS LES MAILS ADMIN (Min's, 05/12/2026) : un template qui affiche {{code_promo}}, {{remise}}… ne part
 * qu'avec un code saisi ; l'aperçu et l'envoi transmettent ce code au serveur, qui le vérifie chez Stripe.
 */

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

  expect(screen.getByRole('alert')).toHaveTextContent('saisissez le code');
  expect(screen.getByRole('button', { name: /Envoyer à tous les parents/ })).toBeDisabled();

  fireEvent.change(screen.getByLabelText('Code promo'), { target: { value: ' noel20 ' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));
  await waitFor(() => expect(api.apercuModeleMail).toHaveBeenCalledWith(9, { codePromo: 'noel20' }));

  fireEvent.click(await screen.findByRole('button', { name: /Envoyer à tous les parents/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmer l’envoi à 3 parent(s)' }));
  await waitFor(() => expect(api.diffuserModeleMail)
    .toHaveBeenCalledWith(9, { mode: undefined, groupes: [], codePromo: 'noel20' }));
});
