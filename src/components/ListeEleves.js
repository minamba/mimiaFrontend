import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { chargerEleves, selectionnerEleve } from '../lib/actions/elevesActions';
import { getCapaciteEnfants } from '../lib/api/abonnementApi';
import { couleurEleve, couleurEleveClaire } from '../lib/couleurEleve';
import Loader from './Loader';
import QuotaEnfants from './QuotaEnfants';
import CodeEnfant from './CodeEnfant';
import BoutonAvis from './BoutonAvis';
import DemandeAvis from './DemandeAvis';
import ResteForfait, { estEssaiActif, estEssaiTermine } from './ResteForfait';
import { avatarEnfant } from '../lib/avatarEnfant';
import Tutoriel from './tutoriel/Tutoriel';
import { ETAPES_ENFANTS } from '../lib/tutoriel/etapes';
import { getProfil, marquerTutorielEnfantsVu } from '../lib/api/profilApi';
import { enVueParent } from '../lib/storage/vueParent';
import './tutoriel/tutoriel.css';
import './listeElevesIllustre.css';

/**
 * Ancienneté en clair. « 2026-07-26T20:18 » ne dit rien à un parent ;
 * « il y a 2 jours » lui dit s'il doit relancer son enfant.
 */
export function derniereFois(valeur) {
  if (!valeur) return { texte: 'Pas encore commencé', etat: 'neuf' };

  const jours = Math.floor((Date.now() - new Date(valeur).getTime()) / 86400000);

  if (jours <= 0) return { texte: "Travaillé aujourd'hui", etat: 'actif' };
  if (jours === 1) return { texte: 'Travaillé hier', etat: 'actif' };
  if (jours < 7) return { texte: `Il y a ${jours} jours`, etat: 'actif' };
  // De 7 à 13 jours, une seule semaine (#69 v3) : jamais « Il y a 1 semaines ».
  if (jours < 14) return { texte: 'Il y a 1 semaine', etat: 'tiede' };
  if (jours < 30) return { texte: `Il y a ${Math.floor(jours / 7)} semaines`, etat: 'tiede' };

  return {
    texte: `Depuis le ${new Date(valeur).toLocaleDateString('fr-FR')}`,
    etat: 'froid',
  };
}

export default function ListeEleves() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { liste, loading, error } = useSelector((state) => state.eleves);

  // Sert UNIQUEMENT à montrer la porte : l API refuse ses routes de son côté,
  // et la route /admin est déjà protégée par RouteProtegee.
  const { estAdmin } = useSelector((state) => state.auth);

  // Ce que la formule autorise. Null tant qu'on ne sait pas : on n'affiche
  // alors aucun blocage, pour ne pas interdire à tort le temps d'un chargement.
  const [capacite, setCapacite] = useState(null);

  useEffect(() => {
    dispatch(chargerEleves());

    getCapaciteEnfants()
      .then(({ data }) => setCapacite(data))
      .catch(() => {
        // Sans cette information, on laisse l'ajout ouvert : le serveur
        // refusera de toute façon, avec un message précis.
      });
  }, [dispatch]);

  // L'enfant dont on regarde le code, ou null. Une seule fenêtre pour toute
  // la liste : jamais deux codes à l'écran en même temps.
  const [codeDe, setCodeDe] = useState(null);

  // Échap referme, comme partout ailleurs dans l'application.
  useEffect(() => {
    if (!codeDe) return undefined;

    const auClavier = (e) => { if (e.key === 'Escape') setCodeDe(null); };
    document.addEventListener('keydown', auClavier);
    return () => document.removeEventListener('keydown', auClavier);
  }, [codeDe]);

  const complet = capacite !== null && !capacite.peutAjouter;

  /**
   * L'ENCART DE FORMULE SE TAIT PENDANT L'ESSAI (reco 4, Min's 07/12/2026).
   * Un parent en essai avec son enfant (dans la limite de l'essai) n'a pas à
   * lire « passez à une formule plus large » avant même son 1er cours. Il
   * revient s'il clique « Ajouter un enfant » (`ajoutDemande`) ou s'il dépasse
   * la formule ; il reste toujours affiché pour les formules payantes.
   */
  const [quota, setQuota] = useState(null);
  const [ajoutDemande, setAjoutDemande] = useState(false);
  const encartMasque = complet
    && !ajoutDemande
    // ESSAI TERMINÉ AUSSI (point d, 12/12/2026) : la carte « Essai terminé » remplace l'encart de formule.
    && (estEssaiActif(quota) || estEssaiTermine(quota))
    && !capacite.droitRetire
    && capacite.actuels > 0
    && capacite.actuels <= capacite.maximum;
  const encartRef = useRef(null);
  useEffect(() => {
    if (ajoutDemande) encartRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [ajoutDemande]);

  // LE TUTORIEL DE « VOS ENFANTS » (17/11/2026) : une fois par compte parent, quand la page montre au moins un enfant
  // (un nouvel inscrit n'a encore aucune carte à expliquer : il le voit en revenant ici après son premier enfant).
  // Noté « vu » dès le départ, comme les deux autres. Les comptes d'avant l'ont déjà « vu » (migration).
  const [tutoriel, setTutoriel] = useState(false);
  const dejaDemande = useRef(false);
  const aDesEnfants = !loading && liste.length > 0;

  useEffect(() => {
    // « Voir comme le parent » : jamais de tuto automatique pour l'admin, ni de « vu » noté au nom du parent.
    if (!aDesEnfants || dejaDemande.current || enVueParent()) return undefined;
    dejaDemande.current = true;
    let vivant = true;

    getProfil()
      .then(({ data }) => {
        if (!vivant || data?.tutorielEnfantsVu !== false) return;
        setTutoriel(true);
        marquerTutorielEnfantsVu().catch(() => {});
      })
      .catch(() => {});

    return () => { vivant = false; };
  }, [aDesEnfants]);

  const ouvrir = (eleve) => {
    dispatch(selectionnerEleve(eleve));
    navigate(`/eleves/${eleve.id}/matieres`);
  };

  if (loading) return <Loader texte="Chargement des profils…" />;

  return (
    <section className="page page--large page--enfants-illu">
      {tutoriel && <Tutoriel etapes={ETAPES_ENFANTS} onFin={() => setTutoriel(false)} />}

      <div className="page__entete">
        {/* « VOIR LE TUTO » — Camara, le 17/11/2026 : sur la ligne de « Vos enfants », tout à droite (téléphone) ; sur
            ordinateur, fixé en haut à droite de l'écran, à la place de « Signaler » mais en haut. Il relance la visite. */}
        {liste.length > 0 && (
          <button type="button" className="bouton-tuto page__tuto-enfants" data-tuto="revoir-enfants" onClick={() => setTutoriel(true)}>
            <span aria-hidden="true">🎓</span> Voir le tuto
          </button>
        )}

        <div>
          <h1>Vos enfants</h1>
          <p className="page__sous-titre">
            Chacun a son espace, ses professeurs et sa progression.
          </p>
        </div>

        {/* PAS DE BOUTON D'AJOUT ICI.

            Il y en avait un, et son propre commentaire disait pourquoi il ne
            fallait pas le doubler quand la formule est pleine : « deux boutons
            vers la même page, à dix centimètres l'un de l'autre, ne donnent
            aucun choix supplémentaire ». L'argument valait aussi contre lui —
            la tuile en fin de grille mène exactement au même endroit.

            C'est elle qui reste, et pas l'inverse : elle est à côté des enfants
            dont on veut la compagnie, elle se trouve encore quand la liste
            s'allonge, et elle disparaît d'elle-même quand la formule est
            pleine.

            C'EST DONC ICI QU'ON MET « MON COMPTE ».
            La pastille du menu, en haut de page, est trop discrète pour
            servir de point d'entrée principal — elle est faite pour un
            visiteur qui SAIT déjà où cliquer, pas pour l'annoncer. Sur la
            première page qu'un parent voit après connexion, ce bouton-ci se
            voit tout de suite.

            LE CONTOUR SEUL NE SUFFISAIT PAS, ET LA PASTILLE NON PLUS.
            Un bouton à peine plus marqué que le fond de la page reste un
            détail qu'on doit chercher — c'est exactement le défaut qu'on
            reprochait à la pastille de la barre. `btn` est le VRAI bouton
            d'appel du site, le même corail que « Créer le premier profil » :
            il n'y a plus à le repérer, il saute aux yeux. Et sans icône, il
            n'y a rien d'autre à lire que son texte. */}
        <div className="page__entete-actions">
          {/* Le bouton de thème est dans la barre du haut depuis le
              15/09/2026 (voir Navbar.js). */}

          {/* LE MÊME BOUTON D'AVIS QUE SUR LA PAGE DES MATIÈRES — Camara, le
              15/09/2026. C'est la première page qu'un parent voit après
              connexion : il doit pouvoir laisser son avis sans passer par la
              page d'un enfant. */}
          <BoutonAvis />
          {/* LA FENÊTRE D'AVIS D'ELLE-MÊME (06/12/2026) : le serveur décide si c'est le moment. */}
          {!tutoriel && <DemandeAvis />}

          {/* L'ENTRÉE DE L'ADMINISTRATION EST ICI — Camara, le 17/09/2026.

              C'est la première page qu'un administrateur voit après s'être
              connecté, et jusqu'ici il n'y avait aucun chemin visible vers son
              tableau de bord : il fallait connaître /admin et le taper. Un
              accès qu'on ouvre à quelqu'un doit se voir, sinon on le lui
              explique à chaque fois.

              LE MÊME BOUTON QUE « MON COMPTE » — Camara, le 17/09/2026. Je
              l'avais fait en fantôme pour qu'il reste discret ; à l'écran, un
              contour sur fond sombre ne se lit pas comme un bouton mais comme
              un champ désactivé. Les deux accès sont posés côte à côte et se
              valent : celui-ci mène au tableau de bord, celui-là au compte. */}
          {estAdmin && (
            <Link to="/admin" className="btn page__bouton-admin">
              Administration
            </Link>
          )}

          <Link to="/profil" className="btn page__bouton-compte">
            Mon compte
          </Link>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      {/* LE TEMPS QUI RESTE, VISIBLE DÈS L'ARRIVÉE — voir ResteForfait.js. */}
      <ResteForfait onEtat={setQuota} eleves={liste} />

      {complet && !encartMasque && (
        <div ref={encartRef}>
          <QuotaEnfants capacite={capacite} enPage />
        </div>
      )}

      {/* LE COMPTE VIDE ET BLOQUÉ N’A RIEN À PROPOSER — Camara, le
          18/09/2026 : « j’ai créé un compte, je lui ai empêché de pouvoir
          ajouter un enfant, mais la fenêtre d’ajout est toujours là ».

          LE DÉFAUT NE SE VOYAIT QUE SUR UN COMPTE NEUF, et c’est ce qui l’a
          fait passer : la tuile « + Ajouter un enfant » de la grille était
          bien conditionnée, mais un compte sans aucun enfant ne voit jamais
          la grille — il voit ce bloc d’accueil, qui ne demandait rien à
          personne. Deux chemins vers le même geste, un seul gardé.

          RIEN PLUTÔT QU’UN BLOC SANS BOUTON : « Créez le profil de votre
          enfant… deux minutes et son professeur est prêt » au-dessus d’un
          refus serait une invitation malhonnête. L’encadré de quota, juste
          au-dessus, dit déjà ce qu’il y a à dire. */}
      {liste.length === 0 && complet ? null : liste.length === 0 ? (
        <div className="accueil-vide">
          <span className="accueil-vide__illu" aria-hidden="true">
            👋
          </span>
          <h2>Créez le profil de votre enfant</h2>
          <p>
            Son prénom, sa classe et son âge suffisent. Son professeur l'attend
            derrière, et se souviendra de lui d'une séance à l'autre.
          </p>
          <Link to="/eleves/nouveau" className="btn">
            Créer le premier profil
          </Link>
        </div>
      ) : (
        <ul className="eleves">
          {liste.map((eleve) => {
            const activite = derniereFois(eleve.derniereActivite);
            const couleur = couleurEleve(eleve);
            const portrait = avatarEnfant(eleve);

            return (
              <li key={eleve.id}>
                {/* LE CALENDRIER EST UN LIEN À CÔTÉ DU BOUTON, PAS DEDANS —
                    même construction que les fiches de révision sous une
                    matière (voir `CarteMatiere` dans `GrilleMatieres.js`) : un
                    lien imbriqué dans un bouton n'est pas du HTML valide, et
                    se comporte mal au clavier. */}
                <div className="eleve-case" style={{ '--teinte': couleur }}>
                  <button
                    type="button"
                    className="eleve-carte"
                    onClick={() => ouvrir(eleve)}
                  >
                    {/* Bandeau de couleur : la carte se reconnaît de loin, avant
                        même que le prénom soit lisible. */}
                    <span className="eleve-carte__bande" aria-hidden="true" />

                    <span className="eleve-carte__haut">
                      {/* LE PORTRAIT DE L'ENFANT — maquette de Camara, 16/11/2026 (voir lib/avatarEnfant.js) ;
                          l'initiale reste quand il n'y en a pas. */}
                      {portrait ? (
                        <img className="eleve-carte__portrait" src={portrait} alt="" />
                      ) : (
                        <span className="eleve-carte__initiale">
                          {eleve.prenom?.charAt(0)?.toUpperCase()}
                        </span>
                      )}

                      <span className="eleve-carte__identite">
                        {/* TOUJOURS SUR UNE LIGNE — Camara, le 16/11/2026 : « Zakariya » passait sur deux lignes. Le
                            nombre de lettres règle la taille du texte (listeElevesIllustre.css). */}
                        <strong style={{ '--lettres': Math.max(4, eleve.prenom?.length ?? 0) }}>{eleve.prenom}</strong>
                        <span className="eleve-carte__badges">
                          <span className="badge">{eleve.niveauLibelle}</span>
                          <span className="badge badge--discret">{eleve.age} ans</span>
                        </span>
                      </span>
                    </span>

                    <span className={`eleve-carte__activite eleve-carte__activite--${activite.etat}`}>
                      <span className="pastille" aria-hidden="true" />
                      {activite.texte}
                    </span>

                    <span className="eleve-carte__action">
                      <span className="eleve-carte__lecture" aria-hidden="true" />
                      {eleve.derniereActivite ? 'Reprendre le cours' : 'Commencer'}
                      <span aria-hidden="true">→</span>
                    </span>
                  </button>

                  {/* MÊME PAGE QUE CELLE DE L'ENFANT, littéralement : pas une
                      vue « admin » du calendrier, le même composant, la même
                      route — seul le lecteur change. */}
                  <Link
                    to={`/eleves/${eleve.id}/calendrier`}
                    className="eleve-bandeau eleve-bandeau--calendrier"
                  >
                    <span className="eleve-bandeau__emoji" aria-hidden="true">📅</span>
                    Calendrier de {eleve.prenom}
                    <span className="eleve-bandeau__fleche" aria-hidden="true">→</span>
                  </Link>

                  <Link
                    to={`/eleves/${eleve.id}/fiche`}
                    // D'OÙ ON VIENT, PAS SEULEMENT OÙ ON VA.
                    // La fiche a deux portes d'entrée — celle-ci et « Mon
                    // compte » — et son bouton retour doit ramener par la
                    // même porte, pas toujours vers l'une des deux (voir
                    // `PageEleve.js`).
                    state={{ depuis: 'mes-enfants' }}
                    className="eleve-bandeau eleve-bandeau--fiche"
                  >
                    <span className="eleve-bandeau__emoji" aria-hidden="true">📋</span>
                    Fiche de {eleve.prenom}
                    <span className="eleve-bandeau__fleche" aria-hidden="true">→</span>
                  </Link>

                  {/* « VOIR SON CODE » — Camara, le 14/09/2026. Le parent vient
                      ici quand l'enfant dit « j'ai oublié mon code » : c'est la
                      première page qu'il voit, pas « Mon compte ». Un bouton et
                      non un lien : il ouvre une fenêtre, il ne mène nulle part.
                      Le code n'est chargé qu'à l'ouverture (voir `CodeEnfant`). */}
                  <button
                    type="button"
                    className="eleve-bandeau eleve-bandeau--code"
                    onClick={() => setCodeDe(eleve)}
                  >
                    <span className="eleve-bandeau__emoji" aria-hidden="true">🔑</span>
                    Voir son code
                    <span className="eleve-bandeau__fleche" aria-hidden="true">→</span>
                  </button>
                </div>
              </li>
            );
          })}

          {/* Tuile d'ajout en fin de grille, et seul chemin vers l'ajout depuis
              cette page. À sa place : avec six enfants, un bouton isolé en haut
              devenait difficile à retrouver. Elle disparaît quand la formule
              est pleine — un « + » qui mène à un refus est une invitation
              malhonnête, et l'encadré de quota prend alors le relais avec
              l'explication. */}
          {!complet && (
            <li>
              <Link to="/eleves/nouveau" className="eleve-ajout">
                <span className="eleve-ajout__signe" aria-hidden="true">
                  +
                </span>
                Ajouter un enfant
              </Link>
            </li>
          )}

          {/* Essai, encart masqué (reco 4) : la tuile reste, mais elle ne mène
              pas au formulaire voué au refus — elle montre l'encart. */}
          {encartMasque && (
            <li>
              <button type="button" className="eleve-ajout" onClick={() => setAjoutDemande(true)}>
                <span className="eleve-ajout__signe" aria-hidden="true">
                  +
                </span>
                Ajouter un enfant
              </button>
            </li>
          )}
        </ul>
      )}

      {codeDe && (
        <div
          className="modale"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titre-code-enfant"
        >
          {/* AUX COULEURS DE L'ENFANT, voulu par Camara le 15/09/2026 : la
              fenêtre reprend la teinte de sa carte et son initiale. On sait
              de qui on lit le code avant même d'avoir lu le prénom — et avec
              plusieurs enfants, c'est ce qui évite de dicter le mauvais. */}
          <div
            className="modale__boite modale__boite--code"
            style={{ '--teinte': couleurEleve(codeDe), '--teinte-claire': couleurEleveClaire(codeDe) }}
          >
            <header className="code-modale__entete">
              <span className="code-modale__initiale" aria-hidden="true">
                {codeDe.prenom?.charAt(0)?.toUpperCase()}
              </span>
              <div className="code-modale__titres">
                <p className="code-modale__surtitre">
                  <span aria-hidden="true">🔑 </span>Code d’accès
                </p>
                <h2 id="titre-code-enfant">Le code de {codeDe.prenom}</h2>
              </div>
            </header>

            <CodeEnfant eleve={codeDe} avecActions={false} />

            <p className="code-enfant__renvoi">
              Pour suspendre son accès ou lui créer un nouveau code, passez
              par <Link to="/profil">Mon compte</Link>.
            </p>

            <div className="modale__actions">
              <button type="button" className="btn-ghost" onClick={() => setCodeDe(null)}>
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
