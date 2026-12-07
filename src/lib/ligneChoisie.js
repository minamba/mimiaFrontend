/**
 * Un clic sur une ligne de tableau la choisit (ou l'enlève si elle l'était déjà). Un clic sur un bouton, un lien ou
 * un champ de la ligne fait son travail sans toucher au choix.
 */
export function choisirLigne(ev, id, setLigne) {
  if (ev.target.closest('button, a, input, select, textarea, label, summary')) return;
  setLigne((courante) => (courante === id ? null : id));
}
