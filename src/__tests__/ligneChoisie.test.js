/**
 * LA LIGNE CHOISIE (Admin, Parents et Élèves, Camara 07/12/2026) : un clic la surligne, un 2e l'enlève, un bouton de
 * la ligne ne la choisit pas.
 */
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { choisirLigne } from '../lib/ligneChoisie';

function Tableau() {
  const [ligne, setLigne] = useState(null);
  return (
    <table><tbody>
      {[1, 2].map((id) => (
        <tr key={id} data-testid={`l${id}`} className={ligne === id ? 'ligne-choisie' : undefined}
          aria-selected={ligne === id} onClick={(ev) => choisirLigne(ev, id, setLigne)}>
          <td>Parent {id}</td>
          <td><button type="button">Fiche {id}</button></td>
        </tr>
      ))}
    </tbody></table>
  );
}

test('clic : surlignée ; autre ligne : le surlignage la suit ; 2e clic : enlevé ; bouton : rien', () => {
  render(<Tableau />);
  fireEvent.click(screen.getByText('Parent 1'));
  expect(screen.getByTestId('l1')).toHaveClass('ligne-choisie');

  fireEvent.click(screen.getByText('Parent 2'));
  expect(screen.getByTestId('l1')).not.toHaveClass('ligne-choisie');
  expect(screen.getByTestId('l2')).toHaveClass('ligne-choisie');

  fireEvent.click(screen.getByText('Parent 2'));
  expect(screen.getByTestId('l2')).not.toHaveClass('ligne-choisie');

  fireEvent.click(screen.getByText('Fiche 1'));
  expect(screen.getByTestId('l1')).not.toHaveClass('ligne-choisie');
});
