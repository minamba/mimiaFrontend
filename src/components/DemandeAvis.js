import { useEffect, useState } from 'react';
import { arreterDemandeAvis, getDemandeAvis, noterDemandeAvis } from '../lib/api/avisApi';
import { sessionEleve } from '../lib/storage/sessionEleve';
import { enVueParent } from '../lib/storage/vueParent';
import MonAvis from './MonAvis';

/** Une fois par visite au plus : changer de page ne la rouvre pas. */
export const CLE_VISITE = 'mimia:demande-avis-vue';

/** Le temps laissé au parent pour voir sa page avant de lui demander quoi que ce soit. */
export const DELAI_DEMANDE = 4000;

const lireVisite = () => {
  try { return sessionStorage.getItem(CLE_VISITE) === '1'; } catch { return false; }
};
const noterVisite = () => {
  try { sessionStorage.setItem(CLE_VISITE, '1'); } catch { /* navigation privée : tant pis */ }
};

/**
 * POUSSER LES PARENTS À LAISSER UN AVIS — Camara, le 06/12/2026, sans récompense : la fenêtre « Votre avis sur
 * Mimia » s'ouvre d'elle-même sur « Mes enfants » et sur la fiche d'un enfant, quand le parent a du recul.
 *
 * LE SERVEUR DÉCIDE (`GET /avis/demande`) : au moins 3 séances terminées, 3 fois au plus, 10 jours d'écart, jamais
 * après un avis ni après « Ne plus me demander ». Ici : jamais pour un enfant connecté, une fois par visite, après
 * quelques secondes, et pas par-dessus une autre fenêtre (le tutoriel, par exemple).
 */
export default function DemandeAvis() {
  const [seances, setSeances] = useState(null);
  const [merci, setMerci] = useState(false);

  useEffect(() => {
    // « Voir comme le parent » : l'avis appartient au parent, pas à l'admin qui regarde son compte.
    if (sessionEleve() || lireVisite() || enVueParent()) return undefined;

    let vivant = true;
    const minuteur = setTimeout(async () => {
      try {
        const { data } = await getDemandeAvis();
        if (!vivant || !data?.afficher || lireVisite()) return;
        if (document.querySelector('.modale')) return;

        noterVisite();
        setSeances(data.seances ?? 0);
        Promise.resolve().then(noterDemandeAvis).catch(() => {});
      } catch {
        /* rien à demander si le serveur ne répond pas */
      }
    }, DELAI_DEMANDE);

    return () => { vivant = false; clearTimeout(minuteur); };
  }, []);

  if (seances === null) return null;

  const fermer = () => setSeances(null);

  const arreter = () => {
    Promise.resolve().then(arreterDemandeAvis).catch(() => {});
    fermer();
  };

  return (
    <div className="modale" role="dialog" aria-modal="true" aria-label="Votre avis sur Mimia">
      <div className="modale__boite modale__boite--avis">
        <h2>Votre avis sur Mimia</h2>

        {merci ? (
          <p className="demande-avis__intro">Merci beaucoup&nbsp;! Votre avis nous aide à améliorer le professeur.</p>
        ) : (
          <p className="demande-avis__intro">
            {/* « PLUSIEURS SÉANCES », PAS LE NOMBRE (Camara, 06/12/2026). */}
            Vos enfants ont déjà fait plusieurs séances avec Mimia.{' '}
            Qu’en pensez-vous&nbsp;? Une note suffit&nbsp;: le titre et le texte sont facultatifs.
          </p>
        )}

        <MonAvis surEnvoi={() => setMerci(true)} />

        <div className="modale__actions demande-avis__actions">
          {merci ? (
            <button type="button" className="btn" onClick={fermer}>Fermer</button>
          ) : (
            <>
              <button type="button" className="btn-ghost demande-avis__arret" onClick={arreter}>
                Ne plus me demander
              </button>
              <button type="button" className="btn-ghost" onClick={fermer}>Plus tard</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
