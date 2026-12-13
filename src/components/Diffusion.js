import { useCallback, useEffect, useState } from 'react';
import {
  apercuDiffusion,
  apercuModeleMail,
  diffuserModeleMail,
  getDestinatairesDiffusion,
  getEtatDiffusion,
  getDejaServis,
  getGroupesDiffusion,
} from '../lib/api/adminApi';
import AvertissementsEnvoi from './AvertissementsEnvoi';
import { useModeleMail } from '../lib/hooks/useModeleMail';
import BandeauModele from './BandeauModele';
import BarreOutilsTexte from './BarreOutilsTexte';
import BlocPieces from './BlocPieces';
import ColonneModeles from './ColonneModeles';
import { ChampTheme } from './ListeParTheme';
import { THEMES_MAILS, themesConnus } from '../lib/themesModeles';
import LegendeVariables from './LegendeVariables';
import PlanificationModele from './PlanificationModele';
import { AIDE_CASE_PROMOTION } from '../lib/casePromotion';
import {
  AIDE_CODE_PROMO, PROMOTION_AVEC_CODE, emploieCodePromo, libelleCodePromo, siCodePromo, useCodesPromoActifs,
} from '../lib/codePromo';
import { avecMarqueur as avecMarqueurHtml, estHtmlComplet, sansMarqueur } from '../lib/htmlComplet';
import ApercuCourriel from './ApercuCourriel';
import CarteExpediteur from './CarteExpediteur';
import SectionMail from './SectionMail';

/** Les courriels automatiques qui acceptent le HTML complet (composés par le serveur, `{{…}}` remplis). */
const CODES_HTML_AUTOMATIQUE = ['PRELEVEMENT_REFUSE', 'ESSAI_NON_COMMENCE', 'ESSAI_NON_COMMENCE_SANS_ENFANT', 'AVIS_CADEAU', 'AVIS_DEMANDE_1H',
  // L'ACCUEIL DU NOUVEAU PARENT (13/12/2026, oui 7231) : le HTML de Slimane, collé ici.
  'BIENVENUE_SANS_ENFANT', 'BIENVENUE_AVEC_ENFANT'];

/**
 * Écrire à tous les parents — et régler les courriels automatiques.
 *
 * L'ÉCRAN LE PLUS DANGEREUX DE L'ADMINISTRATION
 * ---------------------------------------------
 * Un clic écrit à tous les clients, et un courriel parti ne se rattrape pas.
 * Toute la mise en page découle de là : l'aperçu avant l'envoi, le nombre de
 * destinataires écrit en toutes lettres dans la confirmation, et un bouton
 * d'envoi qui reste gris tant qu'on n'a pas relu.
 *
 * PAS D'ÉDITEUR ENRICHI, ET C'EST UN CHOIX
 * ----------------------------------------
 * Un éditeur visuel produit du HTML qu'on ne relit jamais, et qui casse dans
 * la moitié des messageries — celles-ci n'implémentent qu'un sous-ensemble du
 * HTML, différent pour chacune. Ici le texte est du texte, les paragraphes
 * viennent des lignes vides, `**gras**` et les images se placent avec un
 * marqueur (voir `useCompositionMessage`). Ce qu'on écrit est ce qui part.
 *
 * LES TEMPLATES, À DROITE — Camara, le 15/09/2026
 * -----------------------------------------------
 * Choisir un template remplit le formulaire et l'enregistre à chaque
 * modification (voir `useModeleMail`), nom et description compris. Un message
 * envoyé sans avoir été enregistré devient un template : ce qui est parti chez
 * tous les parents se retrouve toujours dans la liste.
 *
 * Un COURRIEL AUTOMATIQUE choisi s'édite au même endroit, mais ne s'envoie pas
 * d'ici : il se programme, et part tout seul. « Nouveau message » dans la liste
 * « Automatique » en crée un, qui naît sans règle d'envoi.
 *
 * TROIS CARTES, UNE BARRE D'ACTIONS — le template, le courriel, la
 * programmation ; les boutons restent à portée pendant qu'on écrit.
 *
 * LA CASE « PROMOTION » — décision finale de Min's, le 20/11/2026
 * ---------------------------------------------------------------
 * « Garder la même structure que maintenant » : un seul onglet. Par défaut, le
 * message part à TOUS les parents qui ont une adresse valide, qu'ils aient
 * accepté les offres ou non, sans lien de désinscription ni avertissement.
 * La case « Promotion » (décochée à chaque nouveau message) le réserve aux
 * SEULS parents qui ont accepté les offres par e-mail, avec un lien pour se
 * désinscrire (obligation légale, art. L34-5 CPCE) : c'est ainsi que part une
 * promotion (Black Friday…). Le nombre de destinataires est écrit sur le
 * bouton d'envoi et rappelé dans la confirmation.
 */

export default function Diffusion({ nombreParents }) {
  // LA CASE « PROMOTION » : décochée par défaut, et à chaque message choisi ou nouveau.
  const [promotion, setPromotion] = useState(false);
  // Le code promo de l'appli (Admin › Codes promo, 05/12/2026), vérifié par le serveur pour l'aperçu et l'envoi.

  // LES GROUPES DE PARENTS (Camara, 04/12/2026) : aucun coché = tous les parents ; plusieurs = un parent reçoit le
  // message s'il est dans au moins un. Chaque groupe montre combien de parents il compte (case « Promotion » comprise).
  const [groupesCoches, setGroupesCoches] = useState([]);
  const [groupes, setGroupes] = useState(null);

  // L'APERÇU, DANS UN CADRE ISOLÉ PLEIN ÉCRAN (contrôle d'Omar, 24/11/2026) : plus d'onglet `blob:`, qui prenait
  // l'origine du site admin (un script collé s'y serait exécuté). Voir ApercuCourriel.
  const [apercu, setApercu] = useState(null);

  // Les thèmes proposés dans le champ « Thème » : ceux de la liste de droite + ceux de départ (12/12/2026).
  const [themes, setThemes] = useState(THEMES_MAILS);
  const recevoirThemes = useCallback((liste) => setThemes(themesConnus(liste, THEMES_MAILS)), []);

  const {
    nom, setNom,
    description, setDescription,
    theme, setTheme,
    sujet, setSujet,
    titre, setTitre,
    // LE CODE PROMO VIT DANS LE TEMPLATE (05/12/2026) : enregistré avec lui, retrouvé à la réouverture.
    codePromo, setCodePromo,
    texte, setTexte,
    images, documents,
    zoneTexte,
    insererMarqueur, insererEmoji, insererGras, insererTexte,
    modele, etat: etatModele, enregistreA, revision, erreurPiece,
    enregistrer, selectionner, deselectionner, creer, ajouterPieces, retirerPiece,
    mettreAJourModele,
  } = useModeleMail();

  const [nature, setNature] = useState('Diffusion');

  // Un nouveau courriel automatique en cours d'écriture, pas encore créé.
  const [creationAuto, setCreationAuto] = useState(false);
  const [enregistrementEnCours, setEnregistrementEnCours] = useState(false);

  const [confirme, setConfirme] = useState(false);

  // À COMBIEN ÇA PART VRAIMENT — Min's, le 20/11/2026 : le nombre est écrit SUR le bouton d'envoi, et rappelé dans la
  // confirmation. Il est lu par la même requête que l'envoi — tous les parents joignables, ou les seuls consentants
  // case cochée —, relu à chaque changement de la case et au moment de confirmer. null : en cours ; 'erreur' : illisible.
  const [destinataires, setDestinataires] = useState(null);

  useEffect(() => {
    let vivant = true;
    setDestinataires(null);
    getDestinatairesDiffusion(promotion ? 'offres' : undefined, groupesCoches)
      .then(({ data }) => { if (vivant) setDestinataires(Number.isFinite(data?.nombre) ? data.nombre : 'erreur'); })
      .catch(() => { if (vivant) setDestinataires('erreur'); });

    return () => { vivant = false; };
  }, [confirme, promotion, groupesCoches]);

  // « DÉJÀ REÇU CE MODÈLE » / « DÉJÀ UN MAIL AUJOURD'HUI » (Min's, 13/12/2026, oui 7231 point 6) : lus à la confirmation,
  // sur les mêmes destinataires que l'envoi. L'admin exclut en un clic ; rien n'est bloqué.
  const [dejaServis, setDejaServis] = useState(null);
  const [exclus, setExclus] = useState(() => new Set());

  useEffect(() => {
    let vivant = true;
    setDejaServis(null);
    setExclus(new Set());
    if (!confirme) return undefined;
    // Promise.resolve : une API simulée (tests) peut ne rien rendre ; l'avertissement est alors simplement vide.
    Promise.resolve(getDejaServis({ sujet, mode: promotion ? 'offres' : undefined, groupes: groupesCoches }))
      .then(({ data } = {}) => { if (vivant) setDejaServis(Array.isArray(data?.parents) ? data.parents : []); })
      .catch(() => { if (vivant) setDejaServis([]); });

    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirme, promotion, groupesCoches]);

  const basculerExclu = (id) => setExclus((avant) => {
    const suite = new Set(avant);
    if (suite.has(id)) suite.delete(id); else suite.add(id);
    return suite;
  });

  // Le décompte de chaque groupe, relu quand la case « Promotion » change.
  useEffect(() => {
    let vivant = true;
    getGroupesDiffusion(promotion ? 'offres' : undefined)
      .then(({ data }) => { if (vivant) setGroupes(Array.isArray(data) ? data : 'erreur'); })
      .catch(() => { if (vivant) setGroupes('erreur'); });

    return () => { vivant = false; };
  }, [promotion]);

  const basculerGroupe = (code) => {
    setConfirme(false);
    setGroupesCoches((avant) => (avant.includes(code) ? avant.filter((c) => c !== code) : [...avant, code]));
  };

  const ciblee = groupesCoches.length > 0;

  const nombreDestinataires = typeof destinataires === 'number' ? Math.max(0, destinataires - exclus.size) : null;
  const libelleDestinataires = nombreDestinataires === null ? '…' : nombreDestinataires;

  // LE NOMBRE SUR LE BOUTON (confirmé par Min's, 20/11/2026, 05 h 06).
  let libelleEnvoi;
  if (promotion) {
    libelleEnvoi = destinataires === 'erreur'
      ? 'Envoyer aux parents qui ont accepté les offres'
      : (nombreDestinataires === 1
        ? 'Envoyer à 1 parent qui a accepté les offres'
        : `Envoyer aux ${libelleDestinataires} parents qui ont accepté les offres`);
  } else if (ciblee) {
    libelleEnvoi = destinataires === 'erreur'
      ? 'Envoyer aux parents des groupes choisis'
      : `Envoyer aux parents des groupes choisis (${libelleDestinataires})`;
  } else {
    libelleEnvoi = destinataires === 'erreur'
      ? 'Envoyer à tous les parents'
      : `Envoyer à tous les parents (${libelleDestinataires})`;
  }

  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [etat, setEtat] = useState(null);

  // Suit l'avancement pendant l'envoi. L'intervalle s'arrête dès que la
  // diffusion se termine : continuer à interroger une API pour un état qui ne
  // bougera plus est du bruit pur.
  useEffect(() => {
    let vivant = true;

    const lire = () => {
      getEtatDiffusion()
        .then(({ data }) => { if (vivant) setEtat(data); })
        .catch(() => {});
    };

    lire();
    const minuteur = setInterval(lire, 2000);

    return () => { vivant = false; clearInterval(minuteur); };
  }, []);

  const enCours = etat?.enCours === true;
  const estAutomatique = modele?.nature === 'Automatique';

  // Automatique, choisi ou en création : pas d'envoi d'ici.
  const cadreAutomatique = estAutomatique || creationAuto;

  // Les bilans se composent par enfant : on n'y règle que l'objet et un mot
  // d'introduction, placé au-dessus du bilan.
  const bilans = modele?.code === 'BILANS';

  // LE MODE « HTML COMPLET » (Min's, le 24/11/2026) : porté par le texte (marqueur en fin, voir `htmlComplet.js`).
  // Réservé au message de diffusion : ni courriel automatique, ni mot d'introduction des bilans.
  // SAUF « Paiement refusé » (Min's, 04/12/2026 : maquette de Slimane) : un seul courriel, composé par le serveur avec
  // le même composeur que la diffusion, qui respecte le marqueur et remplit les `{{…}}` (dans les href compris).
  // ET « Essai pas encore commencé » A / B (Min's, 07/12/2026) : les templates HTML de Mins, passés en automatique.
  const htmlPossible = (!cadreAutomatique || CODES_HTML_AUTOMATIQUE.includes(modele?.code)) && !bilans;
  const htmlComplet = htmlPossible && estHtmlComplet(texte);
  const texteAffiche = htmlComplet ? sansMarqueur(texte) : texte;

  let libelleTexte = 'Message';
  if (bilans) libelleTexte = 'Message d’introduction';
  else if (htmlComplet) libelleTexte = 'HTML du courriel';

  let placeholderTexte = 'Bonjour,\n\nUne ligne vide sépare deux paragraphes.\n\nÀ bientôt,\nL’équipe Mimia';
  if (bilans) placeholderTexte = 'Quelques mots placés au-dessus du bilan de chaque enfant. Laissez vide pour n’en mettre aucun.';
  else if (htmlComplet) placeholderTexte = '<!DOCTYPE html>\n<html lang="fr">\n…\n</html>';

  const basculerHtml = (coche) => {
    setConfirme(false);
    setTexte(coche ? avecMarqueurHtml(texte) : sansMarqueur(texte));
  };

  const composition = { sujet, titre: titre || sujet, texte, images, documents };

  const voirApercu = async () => {
    setErreur(null);

    try {
      if (modele) {
        // Ce qui est tapé d'abord : l'aperçu montre ce qui est enregistré.
        await enregistrer();
        const { data } = await apercuModeleMail(modele.id, {
          ...(promotion ? { mode: 'offres' } : {}),
          ...siCodePromo(codePromo),
        });
        setApercu(data);
      } else {
        // Le code choisi (Min's 4605) : l'aperçu montre le bloc « code promo » comme l'envoi.
        const options = { ...(promotion ? { mode: 'offres' } : {}), ...siCodePromo(codePromo) };
        const { data } = await (Object.keys(options).length ? apercuDiffusion(composition, options) : apercuDiffusion(composition));
        setApercu(data);
      }
    } catch {
      setErreur("L'aperçu n'a pas pu être généré.");
    }
  };

  const enregistrerTemplate = async () => {
    setErreur(null);
    setEnregistrementEnCours(true);

    try {
      await creer({ nature: creationAuto ? 'Automatique' : 'Diffusion' });
      setCreationAuto(false);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? "Le template n'a pas pu être enregistré.");
    } finally {
      setEnregistrementEnCours(false);
    }
  };


  // Un message qui affiche un code promo ne part pas sans code (le serveur le refuse aussi, et le lit dans la table des codes).
  const avecCodePromo = !cadreAutomatique && emploieCodePromo(sujet, titre, texte);
  const codePromoManquant = avecCodePromo && codePromo.trim() === '';
  // Les codes actifs proposés ; ceux réservés à un parent précis ne partent jamais en diffusion.
  const codesActifs = useCodesPromoActifs(true, true, true);

  const envoyer = async () => {
    setEnvoi(true);
    setErreur(null);

    try {
      // UN MESSAGE ENVOYÉ EST TOUJOURS UN TEMPLATE — Camara, le 15/09/2026.
      // Sans template choisi, il est enregistré d'abord ; avec, ce qui vient
      // d'être tapé est enregistré avant de partir.
      let id = modele?.id;

      if (id) await enregistrer();
      else id = await creer();

      await diffuserModeleMail(id, {
        mode: promotion ? 'offres' : undefined, groupes: groupesCoches, ...siCodePromo(codePromo),
        ...(exclus.size > 0 ? { exclus: [...exclus] } : {}),
      });
      setConfirme(false);
      setPromotion(false);
      setGroupesCoches([]);

      const { data } = await getEtatDiffusion();
      setEtat(data);
    } catch (e) {
      setErreur(
        e?.response?.status === 409
          ? 'Une diffusion est déjà en cours. Attendez qu’elle se termine.'
          : e?.response?.data?.message ?? "La diffusion n'a pas pu être lancée.",
      );
    } finally {
      setEnvoi(false);
    }
  };

  const choisir = (id) => {
    setErreur(null);
    setConfirme(false);
    setPromotion(false);
    setGroupesCoches([]);
    setCreationAuto(false);
    selectionner(id).catch(() => setErreur("Le template n'a pas pu être ouvert."));
  };

  // « Nouveau message » : un formulaire vide — pour une diffusion, ou pour un
  // nouveau courriel automatique quand c'est la liste « Automatique ».
  const nouveau = () => {
    setConfirme(false);
    setPromotion(false);
    setGroupesCoches([]);
    setErreur(null);
    deselectionner();
    setCreationAuto(nature === 'Automatique');
  };

  // Changer de liste quitte le template ouvert : un courriel automatique et
  // une diffusion ne se confondent pas dans le même formulaire.
  const changerNature = (cle) => {
    if (cle === nature) return;

    setConfirme(false);
    setErreur(null);
    setCreationAuto(false);
    if (modele) deselectionner();
    setNature(cle);
  };

  const pret = sujet.trim().length > 0 && texteAffiche.trim().length > 0;

  return (
    <div className="atelier-mails">
      {nature === 'Automatique' && !modele && !creationAuto ? (
        <div className="diffusion diffusion--attente">
          <p className="diffusion__vide-auto">
            Choisissez un courriel automatique dans la liste : son contenu et sa programmation
            s’afficheront ici. « Nouveau message » en crée un nouveau.
          </p>
        </div>
      ) : (
        <div className="diffusion">
          {erreur && <div className="alert">{erreur}</div>}

          {/* L'avancement d'abord : quand un envoi tourne, c'est la seule chose
              qu'on vient regarder. */}
          {!cadreAutomatique && etat && (etat.enCours || etat.fin) && (
            <div className={`diffusion__etat ${enCours ? 'est-active' : ''}`}>
              <strong>
                {enCours
                  ? `Envoi en cours — ${etat.traites} / ${etat.total}`
                  : `${etat.mode === 'offres' ? 'Dernière promotion' : 'Dernière diffusion'} : ${etat.envoyes} envoyé(s), ${etat.echecs} échec(s)${etat.ecartes ? `, ${etat.ecartes} écarté(s) (code promo déjà utilisé ou formule non visée)` : ''}`}
              </strong>

              {etat.sujet && <span className="diffusion__etat-sujet">« {etat.sujet} »</span>}

              {etat.erreur && <span className="diffusion__etat-erreur">{etat.erreur}</span>}
            </div>
          )}

          <CarteExpediteur mode="diffusion" />

          <BandeauModele modele={modele} etat={etatModele} enregistreA={enregistreA} />

          {creationAuto && (
            <p className="diffusion__note-creation">
              <strong>Nouveau courriel automatique.</strong> Une fois créé, choisissez à qui il
              part et quand, dans « La programmation ».
            </p>
          )}

          {/* ① LE TEMPLATE — ce qu'on lit dans la liste de droite. */}
          <SectionMail
            numero="1"
            titre={cadreAutomatique ? 'Le courriel automatique' : 'Le template'}
            aide={modele
              ? 'Son nom et sa description, tels qu’ils apparaissent dans la liste de droite.'
              : 'Pour le retrouver dans la liste de droite. Sans nom, c’est l’objet qui le nomme.'}
            teinte="sarcelle"
          >
            <div className="champ">
              <label htmlFor="dif-nom">
                {cadreAutomatique ? 'Nom du courriel automatique' : 'Nom du template'}
              </label>
              <input
                id="dif-nom"
                autoComplete="off"
                maxLength={120}
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder={cadreAutomatique
                  ? 'Relance après une semaine sans cours'
                  : (modele ? '' : '(l’objet, si vous le laissez vide)')}
              />
            </div>

            <div className="champ">
              <label htmlFor="dif-description">Description</label>
              <textarea
                id="dif-description"
                autoComplete="off"
                className="champ-description"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="À quoi sert ce courriel, en une ou deux phrases."
              />
            </div>

            <ChampTheme id="dif-theme" valeur={theme} onChange={setTheme} themes={themes} />
          </SectionMail>

          {/* ② LE COURRIEL — ce que reçoivent les parents. */}
          <SectionMail
            numero="2"
            titre="Le courriel"
            aide={bilans
              ? 'L’objet et le mot d’introduction placé au-dessus du bilan de chaque enfant.'
              : 'Ce que reçoivent les parents : l’objet, le message, et ses images ou documents.'}
            teinte="corail"
          >
            <div className="champ">
              <label htmlFor="dif-sujet">Objet du message</label>
              <input
                id="dif-sujet"
                autoComplete="off"
                maxLength={150}
                value={sujet}
                onChange={(e) => setSujet(e.target.value)}
                placeholder={promotion ? 'Une offre pour les fêtes' : 'Évolution de nos prix au 1er janvier'}
              />
              <span className="champ__aide">
                C’est la seule ligne que le parent lit avant de décider d’ouvrir.
              </span>
            </div>

            {/* LE MODE « HTML COMPLET » : la maquette porte son titre, son en-tête et son pied. */}
            {htmlPossible && (
              <div className="diffusion__html">
                <label className="diffusion__promotion-case">
                  <input
                    type="checkbox"
                    checked={htmlComplet}
                    disabled={envoi}
                    onChange={(e) => basculerHtml(e.target.checked)}
                  />
                  <span>HTML complet</span>
                </label>
                <span className="champ__aide">
                  Pour un courriel déjà mis en page (une maquette de Slimane, par exemple)&nbsp;: collez son HTML, il
                  part tel quel, sans le gabarit du site.
                </span>
              </div>
            )}

            {!bilans && !htmlComplet && (
              <div className="champ">
                <label htmlFor="dif-titre">Titre affiché dans le message</label>
                <input
                  id="dif-titre"
                  autoComplete="off"
                  maxLength={150}
                  value={titre}
                  onChange={(e) => setTitre(e.target.value)}
                  placeholder="(identique à l’objet si vous le laissez vide)"
                />
              </div>
            )}

            <div className="champ">
              <label htmlFor="dif-texte">{libelleTexte}</label>
              {!htmlComplet && <BarreOutilsTexte onGras={insererGras} onEmoji={insererEmoji} />}
              <textarea
                id="dif-texte"
                autoComplete="off"
                ref={zoneTexte}
                className={htmlComplet ? 'champ-html' : undefined}
                spellCheck={htmlComplet ? false : undefined}
                rows={bilans ? 5 : (htmlComplet ? 20 : 12)}
                value={texteAffiche}
                onChange={(e) => setTexte(htmlComplet ? avecMarqueurHtml(e.target.value) : e.target.value)}
                placeholder={placeholderTexte}
              />
              {htmlComplet ? (
                <span className="champ__aide">
                  Le HTML part tel quel, une fois nettoyé&nbsp;: «&nbsp;Voir l’aperçu&nbsp;» le montre comme le parent le
                  recevra. Le serveur retire ce qui pourrait s’exécuter (scripts, cadres, SVG, attributs
                  <strong> on…</strong>, adresses autres que <strong>https</strong>, <strong>http</strong>,
                  <strong> mailto</strong>, <strong>tel</strong>, <strong>sms</strong>, <strong>cid</strong> ou, pour
                  une image, <strong>data:image</strong>) et les commentaires, sauf ceux d’Outlook. Avec «&nbsp;Promotion&nbsp;»,
                  <strong> {'{{lien_desinscription}}'}</strong> devient le lien de désinscription de chaque parent (dans
                  un <strong>href</strong>, l’adresse seule)&nbsp;; s’il manque, le pied légal est ajouté en bas. Sans
                  «&nbsp;Promotion&nbsp;», le pied «&nbsp;Vous recevez ce message parce que vous avez un compte
                  Mimia&nbsp;» est ajouté s’il manque. Les images de
                  <strong> mimia.fr/email/</strong> (logo…) sont jointes au courriel.
                </span>
              ) : (
                <span className="champ__aide">
                  Une ligne vide crée un paragraphe. <strong>**Ainsi**</strong> devient du gras.
                  Une adresse comme <strong>https://mimia.fr</strong> devient un lien ; pour un lien avec
                  un texte, écrivez <strong>[voir les formules](https://mimia.fr/tarifs)</strong>.
                  Pour un bouton, seul dans son paragraphe (ligne vide avant et après)&nbsp;:{' '}
                  <strong>[[Voir les formules]](https://mimia.fr/tarifs)</strong>.
                </span>
              )}
            </div>

            {/* `{{lien_desinscription}}` est proposé avec sa règle : « seulement si Promotion est cochée ». */}
            <LegendeVariables variables={modele?.variables} onInserer={insererTexte} />

            {!bilans && (
              <>
                {/* Un HTML complet cite ses images par leur adresse : pas de marqueur `[image:N]`. */}
                {!htmlComplet && (
                  <BlocPieces
                    titre="Images dans le message"
                    items={images}
                    onAjouter={(fichiers) => ajouterPieces('Image', fichiers)}
                    onRetirer={(i) => retirerPiece('Image', i)}
                    onInserer={insererMarqueur}
                    accept="image/*"
                    videTexte="Aucune image. Ajoutez-en une, puis cliquez sur « Insérer ici » pour la placer à l’endroit du curseur dans votre texte."
                    avecMarqueur
                  />
                )}

                <BlocPieces
                  titre="Documents joints"
                  items={documents}
                  onAjouter={(fichiers) => ajouterPieces('Document', fichiers)}
                  onRetirer={(i) => retirerPiece('Document', i)}
                  videTexte="Aucun document. Ceux que vous ajoutez seront téléchargeables depuis le courriel, et listés à la fin du message."
                />

                {erreurPiece && <div className="alert">{erreurPiece}</div>}

                {/* CINQ MÉGAOCTETS, ET C'EST UNE LIMITE DE DÉLIVRABILITÉ.
                    Au-delà, beaucoup de messageries refusent le message ou le
                    classent en indésirable — le parent ne reçoit alors rien. */}
                <p className="diffusion__poids-total">
                  Poids total des pièces : <strong>{Math.round(
                    [...images, ...documents].reduce((n, f) => n + (f.size ?? 0), 0) / 1024,
                  ).toLocaleString('fr-FR')} Ko</strong> sur 5 120 Ko autorisés.
                </p>
              </>
            )}
          </SectionMail>

          {/* ③ LA PROGRAMMATION — pour un courriel automatique seulement. Pendant
              la création, la section est annoncée : elle se règle une fois le
              courriel créé (Camara, le 17/10/2026 : « je n'ai pas le bloc »). */}
          {creationAuto && !estAutomatique && (
            <SectionMail
              numero="3"
              titre="La programmation"
              aide="À qui il part et quand, à l’heure de Paris."
              teinte="bleu"
            >
              <p className="planification__attente">
                Créez d’abord le courriel avec le bouton du bas : vous choisirez ensuite ici ses
                destinataires, sa fréquence, son jour et son heure.
              </p>
            </SectionMail>
          )}

          {estAutomatique && (
            <SectionMail
              numero="3"
              titre="La programmation"
              aide="Quand ce courriel part, à l’heure de Paris."
              teinte="bleu"
            >
              <PlanificationModele modele={modele} onPlanifie={mettreAJourModele} />
            </SectionMail>
          )}

          {/* LES GROUPES DE PARENTS (Camara, 04/12/2026), au-dessus de la case « Promotion ». */}
          {!cadreAutomatique && (
            <fieldset className="diffusion__groupes" disabled={envoi}>
              <legend>À qui l’envoyer&nbsp;?</legend>
              <span className="champ__aide">
                Rien de coché&nbsp;: tous les parents. Plusieurs groupes&nbsp;: chaque parent qui est dans au moins un
                d’entre eux, un seul courriel par adresse.
              </span>
              {groupes === null && <p className="champ__aide">Chargement des groupes…</p>}
              {groupes === 'erreur' && <p className="champ__aide" role="alert">Les groupes n’ont pas pu être lus.</p>}
              {Array.isArray(groupes) && (
                <div className="diffusion__groupes-liste">
                  {groupes.map((g) => (
                    <label key={g.code} className={`diffusion__groupe${groupesCoches.includes(g.code) ? ' est-coche' : ''}`}>
                      <input
                        type="checkbox"
                        checked={groupesCoches.includes(g.code)}
                        onChange={() => basculerGroupe(g.code)}
                      />
                      <span className="diffusion__groupe-nom">{g.libelle}</span>
                      <span className="diffusion__groupe-nombre" aria-label={`${g.nombre} parent(s)`}>{g.nombre}</span>
                    </label>
                  ))}
                </div>
              )}
              {ciblee && (
                <p className="diffusion__groupes-total">
                  Groupes choisis&nbsp;: <strong>{libelleDestinataires === 'erreur' ? '?' : libelleDestinataires} parent(s)</strong>
                  {' '}<button type="button" className="diffusion__groupes-effacer" onClick={() => { setGroupesCoches([]); setConfirme(false); }}>
                    Tout décocher
                  </button>
                </p>
              )}
            </fieldset>
          )}

          {/* LA CASE « PROMOTION », juste au-dessus du bouton qu'elle change. */}
          {!cadreAutomatique && (
            <div className="diffusion__promotion">
              <label className="diffusion__promotion-case">
                <input
                  type="checkbox"
                  checked={promotion}
                  disabled={envoi}
                  onChange={(e) => { setPromotion(e.target.checked); setConfirme(false); }}
                />
                <span>Promotion</span>
              </label>
              {/* « NOUVEAUTÉS » = PROMOTION (revue d'Omar du lot v4, 20/11/2026) : le consentement porte sur les
                  « offres et nouveautés ». Sans la case, seulement une information sur le service. */}
              <span className="champ__aide">
                {AIDE_CASE_PROMOTION}
              </span>
              {/* SÉCURITÉ RETIRÉE (Camara, 06/12/2026, averti du risque juridique) : `{{lien_desinscription}}` sans la case
                  ne bloque plus l'envoi à tous ; chaque parent y reçoit un vrai lien de désinscription. */}

              {/* LE CODE PROMO (Min's, 05/12/2026) : lu dans Admin › Codes promo, jamais recopié à la main dans le texte. */}
              <div className="champ diffusion__code-promo">
                <label htmlFor="dif-code-promo">Code promo</label>
                {/* UN SÉLECTEUR, PAS UN CHAMP À TAPER (Camara, 05/12/2026) : les codes actifs valables pour tous. */}
                <select
                  id="dif-code-promo"
                  value={codePromo}
                  disabled={envoi}
                  onChange={(e) => {
                    setCodePromo(e.target.value);
                    if (PROMOTION_AVEC_CODE && e.target.value) setPromotion(true);
                    setConfirme(false);
                  }}
                >
                  <option value="">Aucun code</option>
              {/* Un code enregistré dans le template mais éteint, expiré ou supprimé depuis : montré, l'envoi le refusera. */}
              {codePromo && !codesActifs.some((c) => c.code === codePromo) && (
                <option value={codePromo}>{codePromo} — n’est plus actif</option>
              )}
                  {codesActifs.map((c) => <option key={c.id} value={c.code}>{libelleCodePromo(c)}</option>)}
                </select>
                <span className="champ__aide">{AIDE_CODE_PROMO}</span>
              </div>
              {codePromoManquant && (
                <p className="diffusion__lien-offre" role="alert">
                  Ce message affiche un code promo&nbsp;: choisissez un code actif de l’onglet « Codes promo » pour l’envoyer.
                </p>
              )}
            </div>
          )}

          {confirme && !cadreAutomatique && (
            <div className="diffusion__avertissement">
              <p>
                {destinataires === 'erreur' ? (
                  <>Le nombre de destinataires n’a pas pu être lu.</>
                ) : (
                  <>
                    Ce message partira à <strong>{libelleDestinataires} parent(s)</strong>
                    {Number.isFinite(nombreParents) && <> sur {nombreParents} compte(s)</>}
                    {ciblee && Array.isArray(groupes) && (
                      <> (groupes&nbsp;: {groupes.filter((g) => groupesCoches.includes(g.code)).map((g) => g.libelle).join(', ')})</>
                    )}, chacun
                    dans son propre courriel.
                  </>
                )}{' '}
                {promotion && (
                  <>
                    Promotion&nbsp;: seuls les parents qui ont accepté de recevoir les offres et
                    nouveautés par e-mail la reçoivent, avec un lien pour se désinscrire.{' '}
                  </>
                )}
                <strong>Un envoi ne s’annule pas.</strong>{' '}
                Avez-vous relu l’aperçu ?
              </p>
              <AvertissementsEnvoi
                parents={dejaServis}
                exclus={exclus}
                onBasculer={basculerExclu}
                onExclureTous={(ids) => setExclus(new Set(ids))}
              />
            </div>
          )}

          {/* LA BARRE D'ACTIONS RESTE EN BAS DE L'ÉCRAN pendant qu'on écrit :
              relire, enregistrer ou envoyer sans redescendre sous le message. */}
          <div className="diffusion__actions diffusion__actions--barre">
            <button
              type="button"
              className="btn btn--compact btn--fantome"
              disabled={estAutomatique ? false : !pret}
              onClick={voirApercu}
            >
              Voir l’aperçu
            </button>

            {/* « ENREGISTRER LES MODIFICATIONS », EN PLUS DE L'ENREGISTREMENT
                AUTOMATIQUE — Camara, le 15/09/2026 : sans bouton, rien ne dit
                qu'on peut modifier un template sans l'envoyer. Actif tant qu'il
                reste quelque chose à enregistrer, et après un échec. */}
            {modele && (
              <button
                type="button"
                className="btn btn--compact btn--fantome"
                disabled={etatModele !== 'modifie' && etatModele !== 'erreur'}
                onClick={() => enregistrer()}
              >
                {etatModele === 'enregistrement' ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </button>
            )}

            {!modele && (
              <button
                type="button"
                className={`btn btn--compact ${creationAuto ? '' : 'btn--fantome'}`}
                disabled={(creationAuto ? nom.trim().length === 0 : !pret) || enregistrementEnCours}
                onClick={enregistrerTemplate}
              >
                {enregistrementEnCours && 'Enregistrement…'}
                {!enregistrementEnCours && (creationAuto ? 'Créer le courriel automatique' : 'Enregistrer le template')}
              </button>
            )}

            {!cadreAutomatique && (confirme ? (
              <>
                <button
                  type="button"
                  className="btn btn--compact btn--danger"
                  disabled={envoi || enCours || nombreDestinataires === null || nombreDestinataires === 0
                    || codePromoManquant}
                  onClick={envoyer}
                >
                  {envoi ? 'Lancement…' : `Confirmer l’envoi à ${libelleDestinataires} parent(s)`}
                </button>

                <button
                  type="button"
                  className="btn btn--compact btn--fantome"
                  onClick={() => setConfirme(false)}
                >
                  Annuler
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--compact diffusion__envoi"
                disabled={!pret || enCours || codePromoManquant}
                onClick={() => setConfirme(true)}
              >
                {libelleEnvoi}
              </button>
            ))}
          </div>
        </div>
      )}

      <ColonneModeles
        nature={nature}
        onNature={changerNature}
        selectionId={modele?.id}
        onSelectionner={choisir}
        onNouveau={nouveau}
        onSupprime={(id) => { if (modele?.id === id) deselectionner({ sansEnregistrer: true }); }}
        revision={revision}
        onThemes={recevoirThemes}
      />

      {apercu !== null && <ApercuCourriel html={apercu} onFermer={() => setApercu(null)} />}
    </div>
  );
}
