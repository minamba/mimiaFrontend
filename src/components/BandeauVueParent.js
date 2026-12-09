import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EVT_ECRITURE_BLOQUEE, vueParent } from '../lib/storage/vueParent';
import { quitterVueParent } from '../lib/api/vueParentApi';
import '../styles/bandeauVueParent.css';

/**
 * LE GROS BANDEAU ROUGE DU MODE « VOIR COMME LE PARENT » (Min's, 09/12/2026).
 *
 * En haut de TOUTES les pages tant que l'onglet est en mode : l'admin doit savoir à chaque instant sur quel compte il
 * est, et en sortir d'un clic. Il colle en haut de l'écran ; la barre de navigation (collante elle aussi) se range
 * juste dessous grâce à la variable CSS `--hauteur-vue-parent`, mesurée car le texte passe sur plusieurs lignes à 390 px.
 *
 * Une écriture refusée par le serveur (lecture seule) s'y affiche aussi, en clair.
 */
export default function BandeauVueParent() {
  const [visite] = useState(() => vueParent());
  const [bloque, setBloque] = useState(null);
  const [sortie, setSortie] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!visite) return undefined;
    const surBlocage = (e) => setBloque(e.detail || 'Mode admin en lecture seule : action non faite.');
    window.addEventListener(EVT_ECRITURE_BLOQUEE, surBlocage);
    return () => window.removeEventListener(EVT_ECRITURE_BLOQUEE, surBlocage);
  }, [visite]);

  useLayoutEffect(() => {
    if (!visite || !ref.current) return undefined;
    const racine = document.documentElement;
    racine.classList.add('vue-parent-active');
    const mesurer = () => racine.style.setProperty('--hauteur-vue-parent', `${ref.current?.offsetHeight ?? 0}px`);
    mesurer();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mesurer) : null;
    obs?.observe(ref.current);
    return () => {
      obs?.disconnect();
      racine.classList.remove('vue-parent-active');
      racine.style.removeProperty('--hauteur-vue-parent');
    };
  }, [visite, bloque]);

  if (!visite) return null;

  const nom = [visite.prenom, visite.nom].filter(Boolean).join(' ') || `parent n° ${visite.parentId}`;

  return (
    <div className="bandeau-vue-parent" role="alert" ref={ref}>
      <div className="bandeau-vue-parent__ligne">
        <strong className="bandeau-vue-parent__texte">
          Mode admin — vous êtes sur le compte de {nom}
          {visite.mailMasque ? ` (${visite.mailMasque})` : ''}
          <span className="bandeau-vue-parent__lecture"> · lecture seule</span>
        </strong>
        <button
          type="button"
          className="bandeau-vue-parent__quitter"
          disabled={sortie}
          onClick={() => { setSortie(true); quitterVueParent(); }}
        >
          Quitter
        </button>
      </div>
      {bloque && <p className="bandeau-vue-parent__bloque">⛔ {bloque}</p>}
    </div>
  );
}
