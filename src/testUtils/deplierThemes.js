import { fireEvent, screen, waitFor } from '@testing-library/react';

/**
 * Min's 13/12/2026 (7200, 7202) : les thèmes des listes de modèles sont PLIÉS par défaut.
 * Pour les tests qui choisissent un modèle : déplie tous les thèmes pliés, puis renvoie le bouton du modèle.
 */
export function trouverModele(nom) {
  return waitFor(() => {
    document.querySelectorAll('.liste-themes__entete[aria-expanded="false"]').forEach((b) => fireEvent.click(b));
    return screen.getByRole('button', { name: nom });
  });
}
