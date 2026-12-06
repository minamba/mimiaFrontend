import { Link } from 'react-router-dom';

/** L'onglet du code de parrainage dans l'espace parent (la route réelle : `/compte` n'existe pas). */
export const LIEN_PARRAINAGE = '/profil?onglet=parrainage';

/**
 * Un visiteur : `/profil` le renverrait à l'accueil (`RouteProtegee`). La page de connexion sait, elle, ramener sur
 * une page du site après coup (`?suite=`, voir `ConnexionAuto`) — même lien que dans les courriels de parrainage.
 */
export const LIEN_PARRAINAGE_VISITEUR = `/connexion?suite=${encodeURIComponent(LIEN_PARRAINAGE)}`;

/**
 * Les chiffres de l'encart, ou `null` pour le masquer. X (parrain) et Y (filleul) viennent des réglages du parrainage
 * servis avec la grille ; N = le nombre de parents parrainés pour cumuler 100 %, soit un mois offert. Réglages absents
 * ou à 0 : on masque — jamais un chiffre inventé.
 */
export function chiffresParrainage(reglages) {
  const x = Number(reglages?.pourcentageParrain);
  const y = Number(reglages?.pourcentageFilleul);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x <= 0 || y <= 0 || x > 100 || y > 100) return null;
  return { x, y, n: Math.ceil(100 / x) };
}

/**
 * L'ENCART PARRAINAGE DE /tarifs (validé par Min's, 06/12/2026) : sous les formules et l'essai, avant les recharges.
 * Discret : il parle aux parents déjà abonnés, pas au visiteur qui découvre les prix. Jamais le mot « gratuit ».
 */
export default function EncartParrainage({ reglages, authentifie }) {
  const chiffres = chiffresParrainage(reglages);
  if (!chiffres) return null;
  const { x, y, n } = chiffres;

  return (
    <aside className="tarifs-parrainage" aria-labelledby="tarifs-parrainage-titre">
      <h2 id="tarifs-parrainage-titre" className="tarifs-parrainage__titre">
        Déjà abonné&nbsp;? Parrainez et réduisez votre facture
      </h2>
      <p className="tarifs-parrainage__texte">
        Chaque parent qui s'abonne avec votre code vous donne −{x}&nbsp;% sur votre prochaine facture, et lui
        −{y}&nbsp;% sur son premier mois. Les réductions s'additionnent&nbsp;: {n} parents parrainés = 1 mois offert.
      </p>
      <p className="tarifs-parrainage__note">
        Réduction acquise quand le parent parrainé a payé son premier mois. Jusqu'à 100&nbsp;% par facture, le reste
        passe sur la suivante.
      </p>
      <Link className="tarifs-parrainage__lien" to={authentifie ? LIEN_PARRAINAGE : LIEN_PARRAINAGE_VISITEUR}>
        Mon code de parrainage <span aria-hidden="true">→</span>
      </Link>
    </aside>
  );
}
