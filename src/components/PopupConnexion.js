import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import { getPopupsAAfficher, marquerPopupVue } from '../lib/api/popupsApi';
import { sessionEleve } from '../lib/storage/sessionEleve';
import { enVueParent } from '../lib/storage/vueParent';
import './popups.css';

/**
 * MISE EN FORME SIMPLE, SANS HTML : une ligne vide sépare deux paragraphes, un retour à la ligne reste un retour à la
 * ligne, `**texte**` passe en gras (comme le bouton « G » des mails). Rien n'est interprété comme du HTML.
 */
export function TextePopup({ texte }) {
  const paragraphes = String(texte ?? '').replace(/\r\n/g, '\n').split(/\n{2,}/).filter((p) => p.trim() !== '');
  return (
    <>
      {paragraphes.map((p, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <p key={i} className="popup-connexion__paragraphe">
          {p.split('\n').map((ligne, j) => (
            // eslint-disable-next-line react/no-array-index-key
            <span key={j}>
              {j > 0 && <br />}
              {ligne.split(/(\*\*[^*]+\*\*)/g).map((morceau, k) => (
                /^\*\*[^*]+\*\*$/.test(morceau)
                  // eslint-disable-next-line react/no-array-index-key
                  ? <strong key={k}>{morceau.slice(2, -2)}</strong>
                  : morceau
              ))}
            </span>
          ))}
        </p>
      ))}
    </>
  );
}

/** Un lien interne seulement (« /tarifs »), comme le serveur l'exige. */
export const lienInterne = (lien) => typeof lien === 'string' && /^\/(?!\/)[^\s\\:]*$/.test(lien);

/** La fenêtre elle-même : sert à la connexion ET à l'aperçu de l'admin. */
export function FenetrePopup({ popup, onFermer, apercu = false }) {
  const avecBouton = popup.boutonLibelle && lienInterne(popup.boutonLien);
  return (
    <div className="modale popup-connexion" role="dialog" aria-modal="true" aria-labelledby="popup-connexion-titre">
      <div className="modale__boite popup-connexion__boite">
        <h2 id="popup-connexion-titre" className="popup-connexion__titre">{popup.titre}</h2>
        <div className="modale__corps popup-connexion__corps">
          <TextePopup texte={popup.texte} />
        </div>
        <div className="modale__actions popup-connexion__actions">
          <button type="button" className="btn-ghost" onClick={onFermer}>Fermer</button>
          {avecBouton && (apercu
            ? <span className="btn btn--compact popup-connexion__bouton">{popup.boutonLibelle}</span>
            : (
              <Link to={popup.boutonLien} className="btn btn--compact popup-connexion__bouton" onClick={onFermer}>
                {popup.boutonLibelle}
              </Link>
            ))}
        </div>
      </div>
    </div>
  );
}

/**
 * UNE FENÊTRE À LA FOIS (relevé d'Omar, 11/12/2026) : les popups passent APRÈS toutes les autres fenêtres automatiques
 * (conditions, cookies, tutoriel, demande d'avis, « Sur ton téléphone », scanner…). Toute fenêtre `role="dialog"` visible
 * ou le bandeau des cookies qui n'est pas la nôtre compte comme « occupé ».
 */
const SELECTEUR_AUTRES_FENETRES = '[role="dialog"], .cookies';

const visible = (el) => {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    if (n.hidden) return false;
    const style = window.getComputedStyle(n);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
};

export const autreFenetreOuverte = () => Array.from(document.querySelectorAll(SELECTEUR_AUTRES_FENETRES))
  .some((el) => !el.closest('.popup-connexion') && visible(el));

/** Délai avant la 1re ouverture : laisse aux fenêtres montées avec la page le temps d'apparaître (elles passent avant). */
export const DELAI_AVANT_POPUP_MS = 1200;

/**
 * Vrai tant qu'une autre fenêtre est ouverte. Ne surveille la page QUE s'il y a une popup en attente (`actif`), et au
 * plus une fois par image : rien ne tourne pour un visiteur sans popup.
 */
function useAutreFenetreOuverte(actif) {
  const [occupe, setOccupe] = useState(true);
  useEffect(() => {
    if (!actif) return undefined;
    setOccupe(true);
    let image = null;
    const verifier = () => { image = null; setOccupe(autreFenetreOuverte()); };
    const planifier = () => { if (image === null) image = window.requestAnimationFrame(verifier); };
    const depart = window.setTimeout(() => {
      verifier();
      observateur.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'role'],
      });
    }, DELAI_AVANT_POPUP_MS);
    const observateur = new MutationObserver(planifier);
    return () => {
      window.clearTimeout(depart);
      observateur.disconnect();
      if (image !== null) window.cancelAnimationFrame(image);
    };
  }, [actif]);
  return occupe;
}

/**
 * LES POPUPS À LA CONNEXION — Min's, le 11/12/2026 (Telegram 6551). Monté une fois pour tout le site, DERRIÈRE le
 * verrou des conditions (jamais par-dessus la fenêtre des CGV).
 *
 * - Parent et enfant reçoivent CHACUN la leur, à leur propre connexion (le serveur trie : la session enfant passe avant).
 * - Une seule à la fois, la plus ancienne d'abord ; la suivante s'ouvre quand on ferme celle-ci.
 * - « Vue » à la fermeture (bouton Fermer, bouton du message ou Échap) : elle ne revient plus.
 * - En vue parent admin : rien, ni appel ni fenêtre (règle MEP 10n). Ni sur les pages /admin : l'admin y travaille (s'il
 *   est aussi parent, il la verra en revenant dans son espace).
 * - Parent connecté sur les pages élève (/eleves/…) sans session enfant : rien non plus (l'enfant est devant l'écran).
 * - Une panne ne bloque personne : pas de fenêtre, c'est tout.
 */
export default function PopupConnexion() {
  const { authentifie } = useSelector((state) => state.auth);
  const { pathname } = useLocation();
  const surAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  // Vue élève ouverte avec le compte PARENT (/eleves/<id>/…, relevé d'Omar du 11/12) : l'enfant est devant l'écran, les
  // popups du parent n'ont pas à s'y ouvrir (ni à y être marquées vues). Elles reprennent à la sortie des pages élève.
  // « /eleves » seul = « Mes enfants », la page d'arrivée du PARENT : les popups y restent.
  const surPagesEleve = pathname.startsWith('/eleves/');
  const qui = enVueParent() || surAdmin ? null
    : sessionEleve() ? 'enfant'
      : authentifie && !surPagesEleve ? 'parent' : null;
  const [file, setFile] = useState([]);

  useEffect(() => {
    setFile([]);
    if (!qui) return undefined;
    let vivant = true;
    getPopupsAAfficher()
      .then(({ data }) => { if (vivant && Array.isArray(data)) setFile(data); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [qui]);

  const courante = file[0];
  // Une autre fenêtre ouverte → la popup attend, sans être marquée vue ; elle (ré)apparaît quand l'autre se ferme.
  const occupe = useAutreFenetreOuverte(Boolean(qui && courante));
  const affichee = Boolean(qui && courante && !occupe);

  const fermer = () => {
    if (!courante) return;
    Promise.resolve().then(() => marquerPopupVue(courante.id)).catch(() => {});
    setFile((avant) => avant.slice(1));
  };

  useEffect(() => {
    if (!affichee) return undefined;
    const echap = (e) => { if (e.key === 'Escape') fermer(); };
    document.addEventListener('keydown', echap);
    return () => document.removeEventListener('keydown', echap);
  });

  if (!affichee) return null;

  return <FenetrePopup popup={courante} onFermer={fermer} />;
}
