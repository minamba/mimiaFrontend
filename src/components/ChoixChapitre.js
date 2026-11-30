import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getChapitres } from '../lib/api/elevesApi';
import { messageDuChapitre } from '../lib/choixDuChapitre';
import './choixChapitre.css';

/**
 * « CHOISIR MON CHAPITRE » — Camara, le 30/11/2026 : dans les cours classiques, un bouton qui ouvre la liste des
 * notions du programme de sa classe, rangées par domaine comme sur sa carte, chacune avec un bouton « Choisir ». Le
 * professeur passe directement au chapitre choisi.
 *
 * LA CONFIRMATION EST DANS LA FENÊTRE, PAS CHEZ LE PROFESSEUR (choix de Camara) : si la séance a déjà commencé, la
 * fenêtre demande « Tu travaillais sur… : on passe à … ? ». Confirmé, le message part et le professeur n'a pas son mot
 * à dire (le serveur lui donne le fait du chapitre).
 *
 * `desactive` : pendant un contrôle noté, une pause ou une séance finie, le bouton est grisé.
 */
export default function ChoixChapitre({ eleveId, matiereId, professeur, desactive, seanceCommencee, sujetActuel, onChoisir }) {
  const [ouvert, setOuvert] = useState(false);
  const [chapitres, setChapitres] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [aConfirmer, setAConfirmer] = useState(null);

  // EN DESSOUS DU CHRONO QUAND LA COLONNE EST ÉTROITE — Camara, le 30/11/2026 : quand le tableau montre une grande image,
  // la colonne du cours rétrécit et la pastille était écrasée (« Cha… »). Sous 700 px d'en-tête, elle prend sa propre
  // ligne. Une classe posée sur l'en-tête, sans état React : sa largeur vient de la colonne, pas de son contenu, donc
  // passer à la ligne ne la change pas et rien ne boucle.
  const boutonRef = useRef(null);
  useEffect(() => {
    const entete = boutonRef.current?.closest('.chat__entete');
    if (!entete || typeof ResizeObserver === 'undefined') return undefined;
    const CLASSE = 'chat__entete--chapitre-dessous';
    const ajuster = () => entete.classList.toggle(CLASSE, entete.clientWidth < 700);
    ajuster();
    const observateur = new ResizeObserver(ajuster);
    observateur.observe(entete);
    return () => {
      observateur.disconnect();
      entete.classList.remove(CLASSE);
    };
  }, []);

  useEffect(() => {
    if (!ouvert || chapitres) return undefined;
    let vivant = true;
    getChapitres(eleveId, matiereId)
      .then(({ data }) => { if (vivant) setChapitres(data?.chapitres ?? []); })
      .catch(() => { if (vivant) setErreur('La liste des chapitres n’a pas pu être chargée.'); });
    return () => { vivant = false; };
  }, [ouvert, chapitres, eleveId, matiereId]);

  // Échap ferme la fenêtre (ou revient de la confirmation à la liste).
  useEffect(() => {
    if (!ouvert) return undefined;
    const touche = (e) => {
      if (e.key !== 'Escape') return;
      if (aConfirmer) setAConfirmer(null);
      else setOuvert(false);
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouvert, aConfirmer]);

  const fermer = () => { setOuvert(false); setAConfirmer(null); };

  const envoyer = (chapitre) => {
    fermer();
    onChoisir(messageDuChapitre(chapitre.libelle), chapitre.libelle);
  };

  const choisir = (chapitre) => {
    if (seanceCommencee) setAConfirmer(chapitre);
    else envoyer(chapitre);
  };

  const domaines = [...new Set((chapitres ?? []).map((c) => c.domaine ?? ''))];

  return (
    <>
      <button
        type="button"
        ref={boutonRef}
        className="chapitre-bouton"
        onClick={() => setOuvert(true)}
        disabled={desactive}
        title={desactive ? 'Pas pendant un contrôle ni une pause' : (sujetActuel ? `Chapitre : ${sujetActuel} — en choisir un autre` : 'Choisir mon chapitre')}
        aria-label="Choisir mon chapitre"
        aria-haspopup="dialog"
      >
        <span className="chapitre-bouton__icone" aria-hidden="true">📖</span>
        <span className="chapitre-bouton__texte" aria-hidden="true">
          {sujetActuel ? <>Chapitre : <span className="chapitre-bouton__nom">{sujetActuel}</span></> : 'Choisir mon chapitre'}
        </span>
        <svg className="chapitre-bouton__chevron" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {ouvert && createPortal(
        <div className="chapitre-voile" role="presentation" onClick={fermer}>
          <div
            className="chapitre-fenetre"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chapitre-titre"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="chapitre-fenetre__tete">
              <h2 id="chapitre-titre">{aConfirmer ? 'On change de chapitre ?' : 'Choisis ton chapitre'}</h2>
              <button type="button" className="chapitre-fenetre__fermer" onClick={fermer} aria-label="Fermer">×</button>
            </header>

            {aConfirmer ? (
              <div className="chapitre-confirmation">
                <p>
                  {sujetActuel
                    ? <>Tu travaillais sur <strong>« {sujetActuel} »</strong> avec {professeur}.</>
                    : <>Tu es déjà en train de travailler avec {professeur}.</>}
                </p>
                <p>On passe à <strong>« {aConfirmer.libelle} »</strong> ?</p>
                <div className="chapitre-confirmation__actions">
                  <button type="button" className="btn" onClick={() => envoyer(aConfirmer)}>Oui, on change</button>
                  <button type="button" className="btn-ghost" onClick={() => setAConfirmer(null)}>Non, je continue</button>
                </div>
              </div>
            ) : erreur ? (
              <div className="alert">{erreur}</div>
            ) : !chapitres ? (
              <p className="chapitre-vide">Chargement…</p>
            ) : chapitres.length === 0 ? (
              <p className="chapitre-vide">Pas encore de chapitres pour cette matière.</p>
            ) : (
              <div className="chapitre-liste">
                {domaines.map((domaine) => (
                  <section key={domaine || 'sans'} className="chapitre-domaine">
                    {domaine && <h3 className="chapitre-domaine__nom">{domaine}</h3>}
                    <ul>
                      {chapitres.filter((c) => (c.domaine ?? '') === domaine).map((c) => (
                        <li key={c.id} className={`chapitre-ligne est-${c.etat}`}>
                          <span className="chapitre-ligne__puce" aria-hidden="true" />
                          <span className="chapitre-ligne__libelle">{c.libelle}</span>
                          <button type="button" className="chapitre-ligne__choisir" onClick={() => choisir(c)}>
                            Choisir
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
