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
 * LES POPUPS À LA CONNEXION — Min's, le 11/12/2026 (Telegram 6551). Monté une fois pour tout le site, DERRIÈRE le
 * verrou des conditions (jamais par-dessus la fenêtre des CGV).
 *
 * - Parent et enfant reçoivent CHACUN la leur, à leur propre connexion (le serveur trie : la session enfant passe avant).
 * - Une seule à la fois, la plus ancienne d'abord ; la suivante s'ouvre quand on ferme celle-ci.
 * - « Vue » à la fermeture (bouton Fermer, bouton du message ou Échap) : elle ne revient plus.
 * - En vue parent admin : rien, ni appel ni fenêtre (règle MEP 10n). Ni sur les pages /admin : l'admin y travaille (s'il
 *   est aussi parent, il la verra en revenant dans son espace).
 * - Une panne ne bloque personne : pas de fenêtre, c'est tout.
 */
export default function PopupConnexion() {
  const { authentifie } = useSelector((state) => state.auth);
  const { pathname } = useLocation();
  const surAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const qui = enVueParent() || surAdmin ? null : sessionEleve() ? 'enfant' : authentifie ? 'parent' : null;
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

  const fermer = () => {
    if (!courante) return;
    Promise.resolve().then(() => marquerPopupVue(courante.id)).catch(() => {});
    setFile((avant) => avant.slice(1));
  };

  useEffect(() => {
    if (!courante) return undefined;
    const echap = (e) => { if (e.key === 'Escape') fermer(); };
    document.addEventListener('keydown', echap);
    return () => document.removeEventListener('keydown', echap);
  });

  if (!qui || !courante) return null;

  return <FenetrePopup popup={courante} onFermer={fermer} />;
}
