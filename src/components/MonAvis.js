import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { login } from '../lib/actions/authActions';
import { getMonAvis, deposerAvis, retirerMonAvis } from '../lib/api/avisApi';
import { sessionEleve } from '../lib/storage/sessionEleve';
import Etoiles from './Etoiles';
import BarreOutilsTexte from './BarreOutilsTexte';

const LONGUEUR_TITRE = 120;
const LONGUEUR_AVIS = 2000;

/**
 * Déposer, modifier ou retirer son avis.
 *
 * EXTRAIT DE LA SECTION VITRINE, ET MONTÉ AUX DEUX ENDROITS.
 *
 * La page d'accueil est le bon endroit pour LIRE des avis — on les consulte en
 * hésitant, avant de s'inscrire. C'est le mauvais endroit pour en ÉCRIRE un :
 * un parent connecté atterrit sur ses enfants et ne repasse jamais par
 * l'accueil. Le formulaire y serait resté invisible à ceux-là mêmes qui ont
 * quelque chose à dire.
 *
 * Il vit donc aussi dans « Mon compte », où le parent va vraiment. Un seul
 * composant pour les deux : deux formulaires jumeaux divergeraient au premier
 * ajustement, et les longueurs maximales cesseraient d'être les mêmes des deux
 * côtés sans que rien ne le signale.
 */
export default function MonAvis({ surEnvoi, noteInitiale = null }) {
  const dispatch = useDispatch();
  const { authentifie } = useSelector((state) => state.auth);

  // `state.auth.authentifie` NE COUVRE QUE LA SESSION DU PARENT.
  //
  // Un enfant connecté avec son propre code a sa session à part (voir
  // `sessionEleve.js`) — sans cette seconde vérification, il tombait sur
  // « Connectez-vous » alors qu'il l'est déjà, exactement le même piège déjà
  // corrigé pour le bouton « Signaler » (voir `BoutonSignalement.js`). Et
  // c'est justement lui qu'`AvisModale.js` doit pouvoir ouvrir : un avis
  // déposé par l'enfant reste celui du foyer (voir `AvisController.cs`),
  // mais un enfant qui n'a pas le droit d'ouvrir le formulaire ne peut pas
  // le déposer.
  const connecte = authentifie || Boolean(sessionEleve());

  const [mien, setMien] = useState(null);
  const [ouvert, setOuvert] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);

  // AUCUNE NOTE PRÉREMPLIE (Min's, 07/12/2026) : un avis récompensé ne doit pas être orienté ; le parent choisit.
  const [note, setNote] = useState(0);
  const [titre, setTitre] = useState('');
  const [commentaire, setCommentaire] = useState('');

  // L'émoticône se pose là où était le curseur (à la fin s'il n'y en a pas), sans dépasser la longueur permise.
  const zoneCommentaire = useRef(null);
  const insererEmoji = (emoji) => {
    const zone = zoneCommentaire.current;
    const debut = zone?.selectionStart ?? commentaire.length;
    const fin = zone?.selectionEnd ?? commentaire.length;
    const suivant = commentaire.slice(0, debut) + emoji + commentaire.slice(fin);
    if (suivant.length > LONGUEUR_AVIS) return;
    setCommentaire(suivant);
    requestAnimationFrame(() => {
      if (!zone) return;
      zone.focus();
      zone.setSelectionRange(debut + emoji.length, debut + emoji.length);
    });
  };

  useEffect(() => {
    if (!connecte) { setMien(null); return undefined; }

    let vivant = true;

    getMonAvis()
      .then(({ data, status }) => {
        if (!vivant) return;

        // 204 : pas encore d'avis. `data` est alors une chaîne vide.
        const sien = status === 204 || !data ? null : data;
        setMien(sien);

        if (sien) {
          setNote(sien.note ?? 0);
          setTitre(sien.titre ?? '');
          setCommentaire(sien.commentaire ?? '');
        } else if (noteInitiale >= 1 && noteInitiale <= 5) {
          // LA NOTE CLIQUÉE DANS LE COURRIEL (modèle 19, Min's 12/12/2026) : c'est le choix
          // du parent, pas une note imposée ; formulaire ouvert, étoiles posées, modifiables.
          // Avis déjà déposé : on ne touche à rien (branche du dessus, pas de doublon).
          setNote(noteInitiale);
          setOuvert(true);
        }
      })
      .catch(() => { if (vivant) setMien(null); });

    return () => { vivant = false; };
  }, [connecte, noteInitiale]);

  const envoyer = async (evenement) => {
    evenement.preventDefault();

    if (!(note >= 1 && note <= 5)) {
      setErreur('Choisissez une note de 1 à 5 étoiles.');
      return;
    }

    setEnvoi(true);
    setErreur(null);

    try {
      const { data } = await deposerAvis(note, titre, commentaire);
      setMien(data);
      setOuvert(false);
      surEnvoi?.();
    } catch (e) {
      setErreur(
        e?.response?.data?.message
        ?? "Votre avis n'a pas pu être envoyé. Réessayez dans un instant.",
      );
    } finally {
      setEnvoi(false);
    }
  };

  const retirer = async () => {
    if (!window.confirm('Retirer votre avis ? Cette action est définitive.')) return;

    try {
      await retirerMonAvis();
      setMien(null);
      setNote(0);
      setTitre('');
      setCommentaire('');
      setOuvert(false);
      surEnvoi?.();
    } catch {
      setErreur("Votre avis n'a pas pu être retiré.");
    }
  };

  if (!connecte) {
    return (
      <p className="avis__invite">
        Vous êtes client ?{' '}
        <button type="button" className="avis__lien" onClick={() => dispatch(login())}>
          Connectez-vous
        </button>{' '}
        pour laisser votre avis.
      </p>
    );
  }

  if (!ouvert) {
    return (
      <div className="avis__etat">
        {mien ? (
          <>
            <Etoiles note={mien.note} />

            {/* LA COCHE ET LA PHRASE NE FONT QU'UN. Séparées, la coche tombait
                seule sur sa ligne dans la fenêtre — un rond vert au milieu de
                rien, qui ne disait plus ce qu'il validait. */}
            <span className={`avis__badge ${mien.publie ? '' : 'avis__badge--attente'}`}>
              {mien.publie && <span className="avis__coche" aria-hidden="true">✓</span>}
              <span>
                Votre avis {mien.publie ? 'est publié.' : 'sera publié après relecture.'}
              </span>
            </span>

            {/* ET ON LUI REMONTRE CE QU'IL A ÉCRIT. Sans cela, la fenêtre
                annonçait un avis sans jamais le montrer : on ne pouvait pas
                relire avant de choisir entre « Modifier » et « Retirer », et il
                restait beaucoup de vide autour de trois lignes. Masqué sur la
                page d'accueil, où l'état tient volontairement sur une ligne. */}
            {(mien.titre || mien.commentaire) && (
              <div className="avis__rappel">
                {mien.titre && <p className="avis__rappel-titre">{mien.titre}</p>}
                {mien.commentaire && (
                  <p className="avis__rappel-texte">{mien.commentaire}</p>
                )}
              </div>
            )}
            {/* LES DEUX BOUTONS ENSEMBLE, PAS CHACUN LIBRE DE SON CÔTÉ.
                Sans ce regroupement, une ligne trop étroite pour tout tenir
                (la fenêtre d'avis sur `AvisModale.js`, par exemple) faisait
                retomber « Retirer » seul sur sa propre ligne, décentré par
                rapport à tout le reste. */}
            <span className="avis__etat-actions">
              <button type="button" className="btn-ghost btn-ghost--mini" onClick={() => setOuvert(true)}>
                Modifier
              </button>
              <button type="button" className="btn-ghost btn-ghost--mini btn-ghost--danger" onClick={retirer}>
                Retirer
              </button>
            </span>
          </>
        ) : (
          <button type="button" className="btn btn--principal" onClick={() => setOuvert(true)}>
            Donner mon avis
          </button>
        )}
      </div>
    );
  }

  return (
    <form className="avis__formulaire" onSubmit={envoyer}>
      <label className="avis__champ">
        <span>Votre note</span>
        <Etoiles note={note} saisie taille="grande" onChange={setNote} />
      </label>

      <label className="avis__champ">
        <span>Un titre <em>(facultatif)</em></span>
        <input
          type="text"
          maxLength={LONGUEUR_TITRE}
          value={titre}
          placeholder="Très content"
          onChange={(e) => setTitre(e.target.value)}
        />
      </label>

      <label className="avis__champ">
        <span>Votre avis <em>(facultatif)</em></span>
        {/* LES ÉMOTICÔNES — Camara, le 06/12/2026 : la même palette que les courriels, insérée au curseur. */}
        <BarreOutilsTexte onEmoji={insererEmoji} />
        <textarea
          ref={zoneCommentaire}
          rows={4}
          maxLength={LONGUEUR_AVIS}
          value={commentaire}
          placeholder="Ce qui a changé pour votre enfant, ce qui vous a plu, ce qui manque…"
          onChange={(e) => setCommentaire(e.target.value)}
        />
        <small>{commentaire.length} / {LONGUEUR_AVIS}</small>
      </label>

      {erreur && <p className="alert">{erreur}</p>}

      {/* DIT AVANT L'ENVOI, PAS APRÈS. Un avis qui n'apparaît pas
          immédiatement se lit comme une panne, ou pire comme une censure.
          Annoncer la relecture coûte une phrase. */}
      <p className="avis__mention">
        Votre avis est relu avant publication. Il apparaîtra signé de votre
        prénom, suivi de « Parent » ou « Étudiant » selon qui l'a rédigé.
      </p>

      <div className="avis__actions">
        <button type="submit" className="btn btn--principal" disabled={envoi || !note}>
          {envoi ? 'Envoi…' : 'Envoyer mon avis'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOuvert(false)}>
          Annuler
        </button>
      </div>
    </form>
  );
}
