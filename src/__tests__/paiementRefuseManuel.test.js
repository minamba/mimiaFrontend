import { trouverModele } from '../testUtils/deplierThemes';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MessageParent from '../components/MessageParent';
import * as api from '../lib/api/adminApi';

/*
 * LE TEMPLATE MANUEL « PAIEMENT REFUSÉ » (Min's, 04/12/2026) : envoyé à UN parent, il se remplit avec SES valeurs
 * (montant, facture Stripe…). L'aperçu passe donc l'adresse choisie au serveur, et la confirmation d'envoi répète
 * l'avertissement du serveur quand ce parent n'a pas de facture ouverte.
 */
jest.mock('../lib/api/adminApi');

const RESUME = {
  id: 12, nature: 'Diffusion', nom: 'Paiement refusé - carte à mettre à jour', description: '',
  sujet: 'Votre paiement n’est pas passé', actif: false, supprimable: true, nombreImages: 0, nombreDocuments: 0, poidsTotal: 0,
};

beforeEach(() => {
  jest.clearAllMocks();
  api.getModelesMail.mockResolvedValue({ data: [RESUME] });
  api.getModeleMail.mockResolvedValue({
    data: {
      ...RESUME, titre: '', texte: '<a href="{{lienReglement}}">Régler maintenant</a>\n<!--mimia:html-complet-->',
      images: [], documents: [], dateModification: '2026-12-04T05:00:00Z',
    },
  });
  api.modifierModeleMail.mockResolvedValue({ data: { dateModification: '2026-12-04T05:01:00Z' } });
});

const choisir = async () => {
  fireEvent.click(await trouverModele(/^Paiement refusé/));
  await screen.findByText('Vous avez choisi un template');
};

it('l’aperçu d’un template envoyé à un parent passe l’adresse choisie', async () => {
  api.apercuModeleMail.mockResolvedValue({ data: '<p>courriel</p>' });
  render(<MessageParent parents={[]} boite="support" />);
  await choisir();

  fireEvent.change(screen.getByLabelText('Adresse e-mail du destinataire'), { target: { value: ' parent@exemple.test ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));

  await waitFor(() => expect(api.apercuModeleMail).toHaveBeenCalledWith(
    12, expect.objectContaining({ signature: true, boite: 'support', destinataire: 'parent@exemple.test' }),
  ));
});

it('sans adresse, l’aperçu garde les valeurs d’exemple (pas de destinataire envoyé)', async () => {
  api.apercuModeleMail.mockResolvedValue({ data: '<p>courriel</p>' });
  render(<MessageParent parents={[]} />);
  await choisir();

  fireEvent.click(screen.getByRole('button', { name: 'Voir l’aperçu' }));

  await waitFor(() => expect(api.apercuModeleMail).toHaveBeenCalled());
  expect(api.apercuModeleMail.mock.calls[0][1].destinataire).toBeUndefined();
});

it('l’avertissement du serveur (aucune facture ouverte) s’affiche avec la confirmation d’envoi', async () => {
  api.envoyerModeleParent.mockResolvedValue({
    data: { redirection: null, avertissement: 'Aucune facture impayée (ouverte) chez Stripe pour ce parent.' },
  });
  render(<MessageParent parents={[]} />);
  await choisir();

  fireEvent.change(screen.getByLabelText('Adresse e-mail du destinataire'), { target: { value: 'parent@exemple.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Envoyer à ce parent' }));
  fireEvent.click(await screen.findByRole('button', { name: /Confirmer l’envoi/ }));

  expect(await screen.findByText(/Aucune facture impayée/)).toBeInTheDocument();
});
