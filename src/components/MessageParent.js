import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apercuDiffusion,
  apercuModeleMail,
  envoyerMailParent,
  envoyerModeleParent,
  enregistrerBrouillon,
  getBrouillonLibre,
  getDejaServis,
  getPieceBrouillon,
  remplacerPiecesBrouillon,
  supprimerMessages,
} from '../lib/api/adminApi';
import { useModeleMail } from '../lib/hooks/useModeleMail';
import ApercuCourriel from './ApercuCourriel';
import BandeauModele from './BandeauModele';
import BarreOutilsTexte from './BarreOutilsTexte';
import LegendeVariables from './LegendeVariables';
import { avecMarqueur as avecMarqueurHtml, estHtmlComplet, sansMarqueur } from '../lib/htmlComplet';
import BlocPieces from './BlocPieces';
import CarteExpediteur from './CarteExpediteur';
import ChampAdresses, { adressesValides, lireAdresses } from './ChampAdresses';
import useContactsEquipe from '../lib/hooks/useContactsEquipe';
import ColonneModeles from './ColonneModeles';
import { ChampTheme } from './ListeParTheme';
import { THEMES_MAILS, themesConnus } from '../lib/themesModeles';
import {
  AIDE_CODE_PROMO, PROMOTION_AVEC_CODE, emploieCodePromo, libelleCodePromo, siCodePromo, useCodesPromoActifs,
} from '../lib/codePromo';
import SectionMail from './SectionMail';
import AvertissementsEnvoi from './AvertissementsEnvoi';

const REGEX_MAIL = /^\S+@\S+\.\S+$/;

const correspond = (parent, terme) => {
  const cible = `${parent.mail ?? ''} ${parent.prenom ?? ''} ${parent.nom ?? ''}`.toLowerCase();
  return cible.includes(terme.toLowerCase());
};

/** Sans template : seules les variables du code promo sont remplies (le message part alors par un template). */
const VARIABLES_CODE_PROMO = [
  { cle: 'code_promo', description: 'Le code promo choisi plus bas (Admin › Codes promo)' },
  { cle: 'remise', description: 'La réduction du code : « 20 % »' },
  { cle: 'duree_remise', description: '« sur une seule facture », « pendant 3 mois » ou « tant que l’abonnement dure »' },
  { cle: 'validite_code', description: '« , valable jusqu’au 31 décembre 2026 inclus », ou rien si le code n’expire pas' },
];

const nomAffiche = (parent) => [parent.prenom, parent.nom].filter(Boolean).join(' ') || 'Sans nom';

/**
 * Écrire à UN parent — même mise en page que la diffusion, un seul
 * destinataire.
 *
 * LE CHAMP MAIL RESTE UN CHAMP, LA RECHERCHE N'EST QU'UN RACCOURCI.
 * -------------------------------------------------------------------
 * Choisir une ligne dans la liste remplit l'adresse, mais ne la verrouille
 * pas : on peut toujours l'écrire ou la corriger à la main, pour un parent
 * qui n'apparaît pas encore dans la liste ou une adresse ponctuelle.
 *
 * LES MÊMES TEMPLATES QUE LA DIFFUSION — Camara, le 15/09/2026
 * ------------------------------------------------------------
 * Un template choisi ici s'enregistre à chaque modification, comme dans la
 * diffusion : c'est le même objet. Seuls les templates de diffusion sont
 * proposés — un courriel automatique part tout seul. Un message envoyé à un
 * seul parent sans template n'en crée pas : ce serait remplir la liste de
 * réponses ponctuelles.
 *
 * TROIS CARTES — le template, le destinataire, le courriel — et une barre
 * d'actions qui reste à portée : les trois questions qu'on se pose dans cet
 * ordre, séparées plutôt qu'enfilées dans une seule colonne de champs.
 */
/**
 * LE BROUILLON — Camara, le 17/10/2026 : « tant qu'on ne l'a pas envoyé, qu'il
 * soit sauvegardé en tant que brouillon ». Sans template, le message (adresse,
 * objet, titre, texte) est enregistré au fil de la frappe dans « Ma boîte ›
 * Brouillons », d'où un clic le rouvre ici. Les images et documents ne sont pas
 * gardés : ce sont des fichiers. Avec un template, rien de tout cela : le
 * template s'enregistre déjà lui-même.
 */
/**
 * `boite` (17/10/2026) : « moi » — sa boîte, sa signature — ou « support » — la
 * boîte commune, support@mimia.fr, signé « L'équipe Mimia ». Les brouillons
 * sont rangés dans la boîte d'où le message partira.
 */
/**
 * L'AUTOREMPLISSAGE DE CHROME REFUSÉ HORS DU DESTINATAIRE (Camara, 04/12/2026 : « quand je sélectionne le mail pour le
 * destinataire, ça me remplit le champ objet »). Chrome ignore `autocomplete="off"` : quand il remplit le formulaire
 * avec une adresse proposée, il la pose aussi dans l'objet. Une valeur qui arrive D'UN COUP (ni frappe ni collage :
 * `inputType` absent ou `insertReplacementText`), qui est une adresse e-mail, dans un champ vide, c'est lui : refusée,
 * et le champ est remis tel qu'il était. Taper ou coller une adresse dans l'objet reste possible.
 */
export function estAutoremplissageAdresse(evenement, ancien) {
  const type = evenement?.nativeEvent?.inputType;
  const dUnCoup = type === undefined || type === 'insertReplacementText';
  const valeur = evenement?.target?.value ?? '';
  return dUnCoup && !(ancien ?? '').trim() && /^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/.test(valeur);
}

function saisieSansAutoremplissage(evenement, ancien, changer) {
  if (estAutoremplissageAdresse(evenement, ancien)) {
    // L'état n'a pas changé, React ne redessinerait pas : on remet le champ à la main.
    evenement.target.value = ancien ?? '';
    return;
  }
  changer(evenement.target.value);
}

export default function MessageParent({
  parents, brouillonAReprendre = null, onBrouillonRepris = null, onConnecterBoite = null, boite = 'moi',
  // LE BOUTON « MAIL » DE LA LIGNE D'UN PARENT (Camara, 04/12/2026) : la fenêtre s'ouvre avec son adresse déjà saisie.
  destinataireInitial = '',
}) {
  const [recherche, setRecherche] = useState('');
  const [listeOuverte, setListeOuverte] = useState(false);
  const [destinataire, setDestinataire] = useState(destinataireInitial ?? '');
  // LES AVERTISSEMENTS AVANT L'ENVOI (Min's, 13/12/2026, oui 7231 point 6) : lus pour l'adresse et l'objet saisis.
  const [dejaServi, setDejaServi] = useState([]);
  // LES COPIES ET COPIES CACHÉES (19/10/2026) — « comme sur Gmail » : un clic
  // sur « Cc » ou « Cci » ouvre leur champ.
  const [copies, setCopies] = useState([]);
  const [cachees, setCachees] = useState([]);
  // L'APERÇU, DANS UN CADRE ISOLÉ (contrôle d'Omar, 24/11/2026) : voir ApercuCourriel.
  const [apercu, setApercu] = useState(null);
  const [ccVisible, setCcVisible] = useState(false);
  const [cciVisible, setCciVisible] = useState(false);
  const equipe = useContactsEquipe();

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
    images, documents, charger: chargerComposition,
    zoneTexte,
    insererMarqueur, insererEmoji, insererGras, insererTexte,
    modele, etat: etatModele, enregistreA, revision, erreurPiece,
    enregistrer, selectionner, deselectionner, creer, ajouterPieces, retirerPiece,
  } = useModeleMail();

  // Relu 0,6 s après la dernière frappe, seulement pour une adresse complète et un objet non vide.
  useEffect(() => {
    const adresse = destinataire.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adresse) || !sujet.trim()) {
      setDejaServi([]);
      return undefined;
    }
    let vivant = true;
    const minuterie = setTimeout(() => {
      Promise.resolve(getDejaServis({ sujet: sujet.trim(), destinataire: adresse }))
        .then(({ data } = {}) => { if (vivant) setDejaServi(Array.isArray(data?.parents) ? data.parents : []); })
        .catch(() => { if (vivant) setDejaServi([]); });
    }, 600);
    return () => { vivant = false; clearTimeout(minuterie); };
  }, [destinataire, sujet]);

  const [confirme, setConfirme] = useState(false);

  // LA CASE « PROMOTION » (décision de Min's, 20/11/2026) : décochée par défaut, le message est une correspondance, au
  // parent choisi. Cochée, une offre : seulement à un parent qui a accepté les offres, sans copie, avec le lien pour se
  // désinscrire — contrôlé par le serveur, qui ne le fait que pour un template (sans template, il en crée un).
  const [promotion, setPromotion] = useState(false);
  // Le code promo de l'appli (Admin › Codes promo, 05/12/2026), vérifié par le serveur pour l'aperçu et l'envoi.
  const [envoi, setEnvoi] = useState(false);
  const [enregistrementEnCours, setEnregistrementEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [envoye, setEnvoye] = useState(null);
  // La confirmation s'efface seule : elle a dit ce qu'elle avait à dire.
  useEffect(() => {
    if (!envoye) return undefined;
    const minuteur = setTimeout(() => setEnvoye(null), 10000);
    return () => clearTimeout(minuteur);
  }, [envoye]);

  // ------------------------------------------------------------ brouillon
  const VIDE = JSON.stringify({ destinataire: '', cc: [], cci: [], sujet: '', titre: '', texte: '', avecPieces: false });
  const brouillonId = useRef(null);
  const dernierBrouillon = useRef(VIDE);
  const enAttente = useRef(null);
  const [etatBrouillon, setEtatBrouillon] = useState(null);

  const sauverBrouillon = useCallback(async (contenu) => {
    enAttente.current = null;
    const cle = JSON.stringify(contenu);
    if (cle === dernierBrouillon.current) return;
    dernierBrouillon.current = cle;

    setEtatBrouillon({ etat: 'enregistrement' });
    try {
      const { status, data } = await enregistrerBrouillon(
        { messageOrigine: null, id: brouillonId.current, ...contenu }, boite);
      brouillonId.current = status === 204 ? null : data?.id ?? brouillonId.current;
      setEtatBrouillon(status === 204 ? null : { etat: 'enregistre', heure: new Date() });
    } catch (e) {
      dernierBrouillon.current = null;
      setEtatBrouillon({ etat: 'erreur', boite: e?.response?.status === 409 });
    }
  }, [boite]);

  /** Ce qui attendait la pause de la frappe part tout de suite. */
  const sauverMaintenant = useCallback(
    () => (enAttente.current ? sauverBrouillon(enAttente.current) : Promise.resolve()),
    [sauverBrouillon],
  );

  // LES IMAGES ET DOCUMENTS DU BROUILLON — Camara, le 18/10/2026 : « en
  // rouvrant le brouillon je n'ai que le marqueur ». Ils sont envoyés au
  // serveur (rangés sur le disque, pas en base) à chaque ajout ou retrait, et
  // effacés quand le message part ou que le brouillon est supprimé.
  const clePieces = (imgs, docs) =>
    JSON.stringify([...imgs.map((f) => ['I', f.name, f.size]), ...docs.map((f) => ['D', f.name, f.size])]);
  const dernieresPieces = useRef(clePieces([], []));
  const actuel = useRef({});
  actuel.current = {
    contenu: { destinataire, cc: copies, cci: cachees, sujet, titre, texte, avecPieces: images.length + documents.length > 0 },
    images,
    documents,
  };

  const sauverPieces = useCallback(async (imgs, docs) => {
    const cle = clePieces(imgs, docs);
    if (cle === dernieresPieces.current) return;

    // Il faut un brouillon pour y ranger des pièces : le texte d'abord.
    if (!brouillonId.current) await sauverBrouillon(actuel.current.contenu);
    if (!brouillonId.current) return;

    dernieresPieces.current = cle;
    setEtatBrouillon({ etat: 'enregistrement' });
    try {
      await remplacerPiecesBrouillon(brouillonId.current, imgs, docs, boite);
      setEtatBrouillon({ etat: 'enregistre', heure: new Date() });
    } catch (e) {
      dernieresPieces.current = null;
      setEtatBrouillon({ etat: 'erreur', message: e?.response?.data?.message });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boite, sauverBrouillon]);

  useEffect(() => {
    if (modele) return undefined;
    if (clePieces(images, documents) === dernieresPieces.current) return undefined;

    const minuteur = setTimeout(() => sauverPieces(images, documents), 600);
    return () => clearTimeout(minuteur);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modele, images, documents, sauverPieces]);

  /** Le message suivant repart d'un brouillon neuf ; le précédent reste dans « Brouillons ». */
  const nouveauBrouillon = useCallback(async () => {
    await sauverMaintenant();
    if (!modele) await sauverPieces(actuel.current.images, actuel.current.documents);
    brouillonId.current = null;
    dernierBrouillon.current = VIDE;
    dernieresPieces.current = clePieces([], []);
    setEtatBrouillon(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sauverMaintenant, sauverPieces, modele]);

  useEffect(() => {
    if (modele) return undefined;

    const contenu = { destinataire, cc: copies, cci: cachees, sujet, titre, texte, avecPieces: images.length + documents.length > 0 };
    if (JSON.stringify(contenu) === dernierBrouillon.current) return undefined;

    const vide = !destinataire.trim() && copies.length === 0 && cachees.length === 0
      && !sujet.trim() && !titre.trim() && !texte.trim() && !contenu.avecPieces;
    if (vide && !brouillonId.current) return undefined;

    enAttente.current = contenu;
    const minuteur = setTimeout(() => sauverBrouillon(contenu), 1500);
    return () => clearTimeout(minuteur);
  }, [modele, destinataire, copies, cachees, sujet, titre, texte, images, documents, sauverBrouillon]);

  // En quittant l'onglet, ce qui restait à enregistrer part quand même.
  const sauverRef = useRef(null);
  sauverRef.current = async () => {
    await sauverMaintenant();
    if (!modele) await sauverPieces(actuel.current.images, actuel.current.documents);
  };
  useEffect(() => () => { sauverRef.current(); }, []);

  // UN BROUILLON CHOISI DANS « MA BOÎTE › BROUILLONS » se rouvre ici.
  useEffect(() => {
    if (!brouillonAReprendre?.identifiant) return;
    let annule = false;

    (async () => {
      try {
        const { data } = await getBrouillonLibre(brouillonAReprendre.identifiant, boite);
        if (annule) return;
        await nouveauBrouillon();
        await deselectionner();

        // Les pièces reviennent en vrais fichiers : l'envoi les reprend tels quels.
        const fichiers = await Promise.all((data.pieces ?? []).map(async (p) => {
          const { data: octets } = await getPieceBrouillon(data.id, p.id, boite);
          return { genre: p.genre, fichier: new File([octets], p.nomFichier, { type: p.typeMime }) };
        }));
        if (annule) return;
        const imgs = fichiers.filter((f) => f.genre === 'Image').map((f) => f.fichier);
        const docs = fichiers.filter((f) => f.genre === 'Document').map((f) => f.fichier);

        const contenu = {
          destinataire: data.destinataire ?? '',
          cc: lireAdresses(data.copies),
          cci: lireAdresses(data.copiesCachees),
          sujet: data.sujet ?? '',
          titre: data.titre ?? '',
          texte: data.texte ?? '',
          avecPieces: imgs.length + docs.length > 0,
        };
        brouillonId.current = data.id;
        dernierBrouillon.current = JSON.stringify(contenu);
        dernieresPieces.current = clePieces(imgs, docs);
        setDestinataire(contenu.destinataire);
        setRecherche(contenu.destinataire);
        setCopies(contenu.cc);
        setCachees(contenu.cci);
        setCcVisible(contenu.cc.length > 0);
        setCciVisible(contenu.cci.length > 0);
        setSujet(contenu.sujet);
        setTitre(contenu.titre);
        chargerComposition({ texte: contenu.texte, images: imgs, documents: docs });
        setConfirme(false);
        setEtatBrouillon({ etat: 'enregistre', heure: new Date(data.dateModification) });
      } catch {
        if (!annule) setErreur("Ce brouillon n'a pas pu être rouvert. Il a peut-être été supprimé.");
      } finally {
        if (!annule) onBrouillonRepris?.();
      }
    })();

    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brouillonAReprendre]);

  const resultats = useMemo(() => {
    const terme = recherche.trim();
    if (terme.length === 0) return [];
    return parents.filter((p) => correspond(p, terme)).slice(0, 8);
  }, [parents, recherche]);

  const choisirParent = (parent) => {
    setDestinataire(parent.mail ?? '');
    setRecherche(`${nomAffiche(parent)} — ${parent.mail ?? ''}`);
    setListeOuverte(false);
  };

  const composition = { sujet, titre: titre || sujet, texte, images, documents };
  const adresseValide = REGEX_MAIL.test(destinataire.trim());
  const contenuPret = sujet.trim().length > 0 && texte.trim().length > 0;
  // `{{lien_desinscription}}` sans la case « Promotion » (sécurité retirée le 06/12/2026) : plus de blocage, mais le
  // message part par un template, seul chemin où le serveur pose le vrai lien de désinscription du parent.
  const lienSansPromotion = !promotion
    && [sujet, titre, texte].some((t) => /\{\{\s*(lien_desinscription|liendesinscription)\s*\}\}/i.test(t ?? ''));
  // Un message qui affiche un code promo ne part pas sans code (le serveur le refuse aussi, et le lit dans la table des codes).
  const avecCodePromo = emploieCodePromo(sujet, titre, texte);
  const codesActifs = useCodesPromoActifs(true, true, true);
  const codePromoManquant = avecCodePromo && codePromo.trim() === '';

  // LE MODE « HTML COMPLET » (05/12/2026) : porté par le texte (marqueur en fin, voir `htmlComplet.js`), comme dans
  // l'éditeur des templates. À l'envoi, il passe par un template : c'est là que le serveur sait le composer.
  const htmlComplet = estHtmlComplet(texte);
  const basculerHtml = (coche) => {
    setConfirme(false);
    setTexte(coche ? avecMarqueurHtml(texte) : sansMarqueur(texte));
  };
  const pret = adresseValide && contenuPret && adressesValides(copies) && adressesValides(cachees) && !codePromoManquant;
  const nombreCopies = copies.length + cachees.length;
  const suggestions = useMemo(
    () => [...equipe, ...(parents ?? []).map((p) => ({ nom: nomAffiche(p), mail: p.mail }))],
    [equipe, parents],
  );

  const voirApercu = async () => {
    setErreur(null);

    try {
      let html;

      if (modele) {
        await enregistrer();
        // LE PARENT CHOISI (04/12/2026) : un template « Paiement refusé » se prévisualise avec SES valeurs.
        ({ data: html } = await apercuModeleMail(modele.id, {
          signature: true, boite, promotion, destinataire: destinataire.trim() || undefined, ...siCodePromo(codePromo),
        }));
      } else {
        ({ data: html } = await apercuDiffusion(composition, {
          signature: true, boite, mode: promotion ? 'offres' : undefined, ...siCodePromo(codePromo),
        }));
      }

      // MÊME GESTE QUE LA DIFFUSION : le courriel à sa taille réelle, dans un cadre
      // isolé plein écran (plus d'onglet `blob:`, qui prenait l'origine du site).
      setApercu(html);
    } catch {
      setErreur("L'aperçu n'a pas pu être généré.");
    }
  };

  const enregistrerTemplate = async () => {
    setErreur(null);
    setEnregistrementEnCours(true);

    try {
      await creer();
    } catch (e) {
      setErreur(e?.response?.data?.message ?? "Le template n'a pas pu être enregistré.");
    } finally {
      setEnregistrementEnCours(false);
    }
  };

  const envoyer = async () => {
    setEnvoi(true);
    setErreur(null);
    setEnvoye(null);

    // Le brouillon en attente ne doit pas renaître après l'envoi.
    enAttente.current = null;
    const brouillonEnvoye = modele ? null : brouillonId.current;

    try {
      const adresse = destinataire.trim();

      let reponse;
      if (modele) {
        await enregistrer();
        reponse = await envoyerModeleParent(modele.id, adresse, boite, { cc: copies, cci: cachees, promotion, ...siCodePromo(codePromo) });
      } else if (promotion || avecCodePromo || htmlComplet || codePromo.trim() || lienSansPromotion) {
        // UNE PROMOTION PASSE TOUJOURS PAR UN TEMPLATE : c'est là que le serveur contrôle le consentement du parent.
        // Un HTML complet aussi (05/12/2026) : seul le composeur des templates sait l'envoyer tel quel.
        // Un code promo aussi (05/12/2026) : c'est là que le serveur le lit dans la table des codes et remplit ses variables.
        // Un code CHOISI sans variable dans le texte aussi (Min's 4605) : le serveur y ajoute le bloc « code promo ».
        const id = await creer();
        reponse = await envoyerModeleParent(id, adresse, boite, { cc: copies, cci: cachees, promotion, ...siCodePromo(codePromo) });
        await deselectionner();
      } else {
        reponse = await envoyerMailParent({ ...composition, destinataire: adresse, cc: copies, cci: cachees }, boite);

        // Sans template, le formulaire se vide comme avant. Avec, il reste
        // ouvert : on écrit souvent le même message à plusieurs parents.
        await deselectionner();
      }

      // Le message est parti : son brouillon n'a plus lieu d'être.
      if (brouillonEnvoye) {
        brouillonId.current = null;
        dernierBrouillon.current = VIDE;
        dernieresPieces.current = clePieces([], []);
        setEtatBrouillon(null);
        supprimerMessages([brouillonEnvoye], boite, 'brouillons').catch(() => {});
      }

      // En développement, le serveur dit vers quelle adresse il a détourné l'envoi.
      setEnvoye({
        adresse,
        redirection: reponse?.data?.redirection ?? null,
        avertissement: reponse?.data?.avertissement ?? null,
      });
      setConfirme(false);
      setPromotion(false);
      setDestinataire('');
      setRecherche('');
      setCopies([]);
      setCachees([]);
      setCcVisible(false);
      setCciVisible(false);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? "Le message n'a pas pu être envoyé.");
    } finally {
      setEnvoi(false);
    }
  };

  const choisir = async (id) => {
    setErreur(null);
    setConfirme(false);
    setPromotion(false);
    await nouveauBrouillon();
    selectionner(id).catch(() => setErreur("Le template n'a pas pu être ouvert."));
  };

  return (
    <div className="atelier-mails">
      <div className="diffusion message-parent">
        {erreur && <div className="alert">{erreur}</div>}

        <CarteExpediteur mode={boite === 'support' ? 'support' : 'boite'} onConnecter={onConnecterBoite} />

        <BandeauModele modele={modele} etat={etatModele} enregistreA={enregistreA} />

        {/* ① LE TEMPLATE — ce qu'on lit dans la liste de droite. */}
        <SectionMail
          numero="1"
          titre="Le template"
          aide={modele
            ? 'Son nom et sa description, tels qu’ils apparaissent dans la liste de droite.'
            : 'Facultatif : pour retrouver ce message dans la liste si vous l’enregistrez.'}
          teinte="sarcelle"
        >
          <div className="champ">
            <label htmlFor="mp-nom">Nom du template</label>
            <input
              id="mp-nom"
              autoComplete="off"
              maxLength={120}
              value={nom}
              onChange={(e) => saisieSansAutoremplissage(e, nom, setNom)}
              placeholder={modele ? '' : '(l’objet, si vous le laissez vide)'}
            />
          </div>

          <div className="champ">
            <label htmlFor="mp-description">Description</label>
            <textarea
              id="mp-description"
              autoComplete="off"
              className="champ-description"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => saisieSansAutoremplissage(e, description, setDescription)}
              placeholder="À quoi sert ce message, en une ou deux phrases."
            />
          </div>

          <ChampTheme id="mp-theme" valeur={theme} onChange={setTheme} themes={themes} />
        </SectionMail>

        {/* ② LE DESTINATAIRE — qui va le recevoir. */}
        <SectionMail
          numero="2"
          titre="Le destinataire"
          aide="Cherchez un parent par son nom, ou tapez directement son adresse."
          teinte="bleu"
        >
          <div className="champ champ--recherche-parent">
            <label htmlFor="mp-recherche">Rechercher un parent</label>
            <input
              id="mp-recherche"
              autoComplete="off"
              value={recherche}
              onChange={(e) => { setRecherche(e.target.value); setListeOuverte(true); }}
              onFocus={() => setListeOuverte(true)}
              // Le délai laisse le clic sur une ligne se produire avant que la
              // liste ne se referme : sans lui, `onBlur` la ferme en premier et
              // le clic tombe dans le vide.
              onBlur={() => setTimeout(() => setListeOuverte(false), 150)}
              placeholder="Nom ou adresse e-mail…"
            />

            {listeOuverte && resultats.length > 0 && (
              <ul className="recherche-parent__liste">
                {resultats.map((p) => (
                  <li key={p.id}>
                    <button type="button" onMouseDown={() => choisirParent(p)}>
                      <span className="recherche-parent__nom">{nomAffiche(p)}</span>
                      <span className="recherche-parent__mail">{p.mail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="champ">
            <label htmlFor="mp-mail">Adresse e-mail du destinataire</label>
            {/* CC ET CCI DANS LE CHAMP, comme dans la réponse (Camara, le 19/10/2026). */}
            <div className={`champ-avec-copies${ccVisible && cciVisible ? '' : ' avec-liens'}`}>
              <input
                id="mp-mail"
                type="email"
                autoComplete="email"
                value={destinataire}
                onChange={(e) => setDestinataire(e.target.value)}
                placeholder="parent@exemple.fr"
              />
              {(!ccVisible || !cciVisible) && (
                <span className="champ-avec-copies__liens">
                  {!ccVisible && <button type="button" onClick={() => setCcVisible(true)}>Cc</button>}
                  {!cciVisible && <button type="button" onClick={() => setCciVisible(true)}>Cci</button>}
                </span>
              )}
            </div>
            <span className="champ__aide">
              Remplie automatiquement en choisissant une ligne ci-dessus, ou à taper
              directement.
            </span>
            {/* « DÉJÀ REÇU CE MODÈLE » / « DÉJÀ UN MAIL AUJOURD'HUI » (13/12/2026, oui 7231 point 6) : exclusion en un clic. */}
            {dejaServi.length > 0 && (
              <>
                <AvertissementsEnvoi parents={dejaServi} exclus={new Set()} />
                <button type="button" className="btn btn--compact btn--fantome" onClick={() => setDestinataire('')}>
                  Ne pas lui envoyer
                </button>
              </>
            )}
          </div>

          {/* CC ET CCI, COMME SUR GMAIL (19/10/2026) : ouverts depuis le champ du destinataire. */}
          {ccVisible && (
            <ChampAdresses
              id="mp-cc"
              libelle="Cc — en copie"
              valeur={copies}
              onChange={setCopies}
              suggestions={suggestions}
              autoFocus={copies.length === 0}
            />
          )}
          {cciVisible && (
            <ChampAdresses
              id="mp-cci"
              libelle="Cci — en copie cachée"
              valeur={cachees}
              onChange={setCachees}
              suggestions={suggestions}
              autoFocus={cachees.length === 0}
              placeholder="Les autres destinataires ne la verront pas"
            />
          )}
        </SectionMail>

        {/* ③ LE COURRIEL — ce que le parent reçoit. */}
        <SectionMail
          numero="3"
          titre="Le courriel"
          aide="Ce que le parent reçoit : l’objet, le message, et ses images ou documents."
          teinte="corail"
        >
          <div className="champ">
            <label htmlFor="mp-sujet">Objet du message</label>
            <input
              id="mp-sujet"
              autoComplete="off"
              maxLength={150}
              value={sujet}
              onChange={(e) => saisieSansAutoremplissage(e, sujet, setSujet)}
              placeholder="Votre question sur Mimia"
            />
          </div>

          {/* LE MODE « HTML COMPLET », COMME DANS L'ÉDITEUR DES TEMPLATES (Camara, 05/12/2026 : « j'aimerais que cette
              case soit là aussi ») : le HTML collé part tel quel, sans le gabarit du site. */}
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
              Pour un courriel déjà mis en page&nbsp;: collez son HTML entier (du <code>&lt;!DOCTYPE html&gt;</code> au{' '}
              <code>&lt;/html&gt;</code>), il part tel quel, sans le gabarit du site. Les variables marchent aussi dedans.
            </span>
          </div>

          {!htmlComplet && (
            <div className="champ">
              <label htmlFor="mp-titre">Titre affiché dans le message</label>
              <input
                id="mp-titre"
                autoComplete="off"
                maxLength={150}
                value={titre}
                onChange={(e) => saisieSansAutoremplissage(e, titre, setTitre)}
                placeholder="(identique à l’objet si vous le laissez vide)"
              />
            </div>
          )}

          <div className="champ">
            <label htmlFor="mp-texte">{htmlComplet ? 'HTML du courriel' : 'Message'}</label>
            {!htmlComplet && <BarreOutilsTexte onGras={insererGras} onEmoji={insererEmoji} />}
            <textarea
              id="mp-texte"
              autoComplete="off"
              ref={zoneTexte}
              rows={12}
              className={htmlComplet ? 'champ-html' : undefined}
              value={htmlComplet ? sansMarqueur(texte) : texte}
              onChange={(e) => setTexte(htmlComplet ? avecMarqueurHtml(e.target.value) : e.target.value)}
              placeholder={htmlComplet
                ? '<!DOCTYPE html>\n<html lang="fr">\n…\n</html>'
                : 'Bonjour,\n\nUne ligne vide sépare deux paragraphes.\n\nÀ bientôt,\nL’équipe Mimia'}
            />
            {!htmlComplet && (
              <span className="champ__aide">
                Une ligne vide crée un paragraphe. <strong>**Ainsi**</strong> devient du gras.
                Une adresse comme <strong>https://mimia.fr</strong> devient un lien ; pour un lien avec
                un texte, écrivez <strong>[voir les formules](https://mimia.fr/tarifs)</strong>.
              </span>
            )}
          </div>

          {/* LES VARIABLES, COMME DANS L'ÉDITEUR DES TEMPLATES (Camara, 05/12/2026 : « où sont ces variables ? je ne
              les vois pas »). Celles du template choisi ; sans template, celles du code promo, qui font passer le
              message par un template à l'envoi (le serveur y lit le code et remplit les valeurs). */}
          <LegendeVariables variables={modele?.variables ?? VARIABLES_CODE_PROMO} onInserer={insererTexte} />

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

          <BlocPieces
            titre="Documents joints"
            items={documents}
            onAjouter={(fichiers) => ajouterPieces('Document', fichiers)}
            onRetirer={(i) => retirerPiece('Document', i)}
            videTexte="Aucun document. Ceux que vous ajoutez seront téléchargeables depuis le courriel."
          />

          {erreurPiece && <div className="alert">{erreurPiece}</div>}

          <p className="diffusion__poids-total">
            Poids total des pièces : <strong>{Math.round(
              [...images, ...documents].reduce((n, f) => n + (f.size ?? 0), 0) / 1024,
            ).toLocaleString('fr-FR')} Ko</strong> sur 5 120 Ko autorisés.
          </p>
        </SectionMail>

        {/* LA CASE « PROMOTION », juste au-dessus du bouton d'envoi. */}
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
          <span className="champ__aide">
            Offre, promotion ou nouveauté à faire découvrir&nbsp;: cochez Promotion (elle ne part que
            si ce parent a accepté les offres, sans copie, avec un lien pour se désinscrire). Sans la
            case&nbsp;: une réponse personnelle ou une information sur le service.
          </span>
          {/* SÉCURITÉ RETIRÉE (Camara, 06/12/2026, averti du risque juridique) : plus de blocage ; le parent reçoit un
              vrai lien de désinscription. */}

          {/* LE CODE PROMO (Min's, 05/12/2026) : lu dans Admin › Codes promo, jamais recopié à la main dans le texte. */}
          <div className="champ diffusion__code-promo">
            <label htmlFor="mp-code-promo">Code promo</label>
            {/* UN SÉLECTEUR, PAS UN CHAMP À TAPER (Camara, 05/12/2026) : les codes actifs valables pour tous. */}
            <select
              id="mp-code-promo"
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

        <div className="diffusion__actions diffusion__actions--barre">
          {!modele && etatBrouillon && (
            <span
              className={`message-parent__brouillon${etatBrouillon.etat === 'erreur' ? ' est-en-erreur' : ''}`}
              role="status"
            >
              {etatBrouillon.etat === 'enregistrement' && 'Enregistrement du brouillon…'}
              {etatBrouillon.etat === 'enregistre' && (
                <>
                  Brouillon enregistré à {etatBrouillon.heure.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  {' '}· Messagerie › {boite === 'support' ? 'Support' : 'Ma boîte'} › Brouillons
                </>
              )}
              {etatBrouillon.etat === 'erreur' && (etatBrouillon.boite
                ? 'Brouillon non enregistré : connectez d’abord votre boîte (Messagerie › Ma boîte).'
                : etatBrouillon.message ?? 'Le brouillon n’a pas pu être enregistré.')}
            </span>
          )}

          <button
            type="button"
            className="btn btn--compact btn--fantome"
            disabled={!contenuPret}
            onClick={voirApercu}
          >
            Voir l’aperçu
          </button>

          {/* Le même bouton que la diffusion : un template se modifie sans
              être envoyé, et on doit pouvoir le voir. */}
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
              className="btn btn--compact btn--fantome"
              disabled={!contenuPret || enregistrementEnCours}
              onClick={enregistrerTemplate}
            >
              {enregistrementEnCours ? 'Enregistrement…' : 'Enregistrer le template'}
            </button>
          )}

          {confirme ? (
            <>
              <button
                type="button"
                className="btn btn--compact diffusion__envoi"
                disabled={envoi}
                onClick={envoyer}
              >
                {envoi ? 'Envoi…' : `Confirmer l’envoi à ${destinataire.trim()}${nombreCopies > 0 ? ` (+ ${nombreCopies} en copie)` : ''}`}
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
              disabled={!pret}
              onClick={() => setConfirme(true)}
            >
              {promotion ? 'Envoyer la promotion à ce parent' : 'Envoyer à ce parent'}
            </button>
          )}
        </div>
      </div>

      {/* LE RÉSULTAT DE L'ENVOI, LÀ OÙ L'ON CLIQUE — Camara, le 17/10/2026 : « je
          n'ai pas eu de message ». La confirmation et l'erreur s'affichaient en
          haut du formulaire, hors de vue quand on envoie depuis la barre du bas. */}
      {envoye && (
        <div className="admin-confirmation" role="status">
          <span className="admin-confirmation__coche" aria-hidden="true">✓</span>
          <span>
            Message envoyé à <strong>{envoye.adresse}</strong>.
            {envoye.redirection && (
              <span className="admin-confirmation__attention">
                En développement : parti en réalité vers {envoye.redirection}.
              </span>
            )}
            {/* « Paiement refusé » à un parent sans facture ouverte (04/12/2026) : dit par le serveur. */}
            {envoye.avertissement && (
              <span className="admin-confirmation__attention">{envoye.avertissement}</span>
            )}
          </span>
          <button type="button" className="admin-confirmation__fermer" aria-label="Fermer" onClick={() => setEnvoye(null)}>×</button>
        </div>
      )}
      {erreur && !envoye && (
        <div className="admin-confirmation admin-confirmation--erreur" role="alert">
          <span className="admin-confirmation__coche" aria-hidden="true">!</span>
          <span>{erreur}</span>
          <button type="button" className="admin-confirmation__fermer" aria-label="Fermer" onClick={() => setErreur(null)}>×</button>
        </div>
      )}

      <ColonneModeles
        nature="Diffusion"
        natureFixe
        selectionId={modele?.id}
        onSelectionner={choisir}
        onNouveau={async () => { setConfirme(false); await nouveauBrouillon(); deselectionner(); }}
        onSupprime={(id) => { if (modele?.id === id) deselectionner({ sansEnregistrer: true }); }}
        revision={revision}
        onThemes={recevoirThemes}
      />

      {apercu !== null && <ApercuCourriel html={apercu} onFermer={() => setApercu(null)} />}
    </div>
  );
}
