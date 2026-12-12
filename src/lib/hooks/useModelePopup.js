import { useCallback, useEffect, useRef, useState } from 'react';
import { creerModelePopup, modifierModelePopup } from '../api/popupsApi';
import { useCompositionMessage } from './useCompositionMessage';
import { DELAI_ENREGISTREMENT } from './useModeleMail';

export { DELAI_ENREGISTREMENT };

/** Le brouillon de l'écran « Envoyer » des popups, gardé sur cet appareil (Min's 6589, 11/12/2026). */
export const CLE_BROUILLON_POPUP = 'mimia-admin-popup-brouillon';

// LE THÈME (Min's, 12/12/2026) : regroupe les modèles dans la liste ; enregistré comme les autres champs.
const CHAMPS = ['nom', 'theme', 'titre', 'texte', 'boutonLibelle', 'boutonLien'];

const identiques = (a, b) => Boolean(a && b) && CHAMPS.every((c) => (a[c] ?? '') === (b[c] ?? ''));

/** Même règle que le serveur et la fenêtre (`lienInterne` de PopupConnexion) : une page du site, qui commence par « / ». */
export const lienInterneValide = (lien) => /^\/(?!\/)[^\s\\:]*$/.test(lien);

/**
 * Ce qui manque pour que le serveur accepte le modèle (il refuserait la sauvegarde automatique) ;
 * null si tout est bon. Le nom vide prend le titre, comme l'objet nomme un template de mail.
 */
export function manquePourEnregistrer(v) {
  if (!v.titre.trim()) return 'le titre';
  if (!v.texte.trim()) return 'le texte';
  const libelle = v.boutonLibelle.trim();
  const lien = v.boutonLien.trim();
  if (libelle && !lien) return 'le lien du bouton';
  if (lien && !libelle) return 'le libellé du bouton';
  if (lien && !lienInterneValide(lien)) return 'un lien de bouton interne (qui commence par « / »)';
  return null;
}

const corps = (v) => ({
  nom: v.nom.trim() || v.titre.trim(),
  theme: (v.theme ?? '').trim(),
  titre: v.titre,
  texte: v.texte,
  boutonLibelle: v.boutonLibelle.trim() || null,
  boutonLien: v.boutonLien.trim() || null,
});

export function lireBrouillonPopup() {
  try {
    const brut = window.localStorage.getItem(CLE_BROUILLON_POPUP);
    const b = brut ? JSON.parse(brut) : null;
    return b && typeof b === 'object' ? b : null;
  } catch {
    return null;
  }
}

/**
 * Une popup en cours d'écriture sur l'écran « Envoyer », éventuellement adossée à un modèle — LE MÊME SYSTÈME QUE LES
 * MAILS (`useModeleMail`, Min's 6589) :
 * - un modèle choisi remplit les champs, et chaque pause de frappe (800 ms) l'enregistre sur le serveur ;
 * - sans modèle, rien n'est créé sur le serveur : « Enregistrer comme modèle » le crée ;
 * - EN PLUS des mails : tout l'écran (champs, modèle choisi, destinataires, date de fin) est gardé sur cet appareil
 *   après la même pause, et retrouvé en revenant sur l'onglet.
 */
export function useModelePopup({ autres = {}, restaurer = null } = {}) {
  const composition = useCompositionMessage();
  const { texte, setTexte } = composition;

  const depart = useRef(restaurer);
  const [nom, setNom] = useState(depart.current?.nom ?? '');
  const [theme, setTheme] = useState(depart.current?.theme ?? '');
  const [titre, setTitre] = useState(depart.current?.titre ?? '');
  const [boutonLibelle, setBoutonLibelle] = useState(depart.current?.boutonLibelle ?? '');
  const [boutonLien, setBoutonLien] = useState(depart.current?.boutonLien ?? '');
  const [modele, setModele] = useState(depart.current?.modele ?? null);

  // aucun | charge | modifie | incomplet | enregistrement | enregistre | erreur
  const [etat, setEtat] = useState(depart.current?.modele ? 'charge' : 'aucun');
  const [enregistreA, setEnregistreA] = useState(depart.current?.modele?.modifieLe ?? null);
  const [brouillonA, setBrouillonA] = useState(depart.current?.enregistreLe ?? null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (depart.current?.texte) setTexte(depart.current.texte);
  }, [setTexte]);

  const modeleId = modele?.id ?? null;
  const valeurs = useRef(null);
  valeurs.current = { nom, theme, titre, texte, boutonLibelle, boutonLien };

  const idCourant = useRef(modeleId);
  idCourant.current = modeleId;

  // Ce que le serveur a : le brouillon restauré le garde, pour ne pas réenregistrer un modèle inchangé.
  const dernierEnregistre = useRef(depart.current?.reference ?? null);
  const minuteur = useRef(null);
  const minuteurBrouillon = useRef(null);
  const enCours = useRef(null);
  const autresRef = useRef(autres);
  autresRef.current = autres;
  const modeleRef = useRef(modele);
  modeleRef.current = modele;

  const ecrireBrouillon = useCallback(() => {
    const maintenant = new Date().toISOString();
    try {
      window.localStorage.setItem(CLE_BROUILLON_POPUP, JSON.stringify({
        ...valeurs.current,
        ...autresRef.current,
        modele: modeleRef.current,
        reference: dernierEnregistre.current,
        enregistreLe: maintenant,
      }));
      setBrouillonA(maintenant);
    } catch {
      // Stockage plein ou interdit : le brouillon reste à l'écran.
    }
  }, []);

  const enregistrer = useCallback(async () => {
    clearTimeout(minuteur.current);
    const id = idCourant.current;
    if (!id) return true;

    if (enCours.current) await enCours.current;

    const aEnregistrer = valeurs.current;
    if (identiques(aEnregistrer, dernierEnregistre.current)) return true;
    if (manquePourEnregistrer(aEnregistrer)) {
      setEtat('incomplet');
      return false;
    }

    setEtat('enregistrement');
    let ok = false;
    const promesse = modifierModelePopup(id, corps(aEnregistrer))
      .then(({ data }) => {
        if (idCourant.current !== id) return;
        ok = true;
        dernierEnregistre.current = aEnregistrer;
        setModele((m) => (m && m.id === id ? { ...m, ...data } : m));
        setEnregistreA(data?.modifieLe ?? new Date().toISOString());
        setEtat(identiques(valeurs.current, aEnregistrer) ? 'enregistre' : 'modifie');
        setRevision((r) => r + 1);
      })
      .catch(() => {
        if (idCourant.current === id) setEtat('erreur');
      })
      .finally(() => {
        enCours.current = null;
      });

    enCours.current = promesse;
    await promesse;
    return ok;
  }, []);

  // La pause de frappe : le modèle sur le serveur (s'il y en a un), comme les mails.
  useEffect(() => {
    if (!modeleId) return;
    if (identiques(valeurs.current, dernierEnregistre.current)) {
      // Revenu à ce que le serveur a (fin de la restauration d'un brouillon, ou frappe annulée).
      clearTimeout(minuteur.current);
      setEtat((e) => (e === 'incomplet' || e === 'modifie' ? 'enregistre' : e));
      return;
    }

    if (manquePourEnregistrer(valeurs.current)) {
      clearTimeout(minuteur.current);
      setEtat('incomplet');
      return;
    }
    setEtat('modifie');
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(enregistrer, DELAI_ENREGISTREMENT);
  }, [modeleId, nom, theme, titre, texte, boutonLibelle, boutonLien, enregistrer]);

  // La même pause : tout l'écran, sur cet appareil.
  const cleAutres = JSON.stringify(autres);
  const premier = useRef(true);
  useEffect(() => {
    if (premier.current) { premier.current = false; return undefined; }
    clearTimeout(minuteurBrouillon.current);
    minuteurBrouillon.current = setTimeout(ecrireBrouillon, DELAI_ENREGISTREMENT);
    return undefined;
  }, [nom, theme, titre, texte, boutonLibelle, boutonLien, modeleId, cleAutres, ecrireBrouillon]);

  // Quitter l'onglet pendant la pause ne perd pas la dernière phrase (ni sur le serveur, ni sur l'appareil).
  useEffect(() => () => {
    clearTimeout(minuteur.current);
    if (minuteurBrouillon.current) {
      clearTimeout(minuteurBrouillon.current);
      ecrireBrouillon();
    }
    const v = valeurs.current;
    if (idCourant.current && !identiques(v, dernierEnregistre.current) && !manquePourEnregistrer(v)) {
      modifierModelePopup(idCourant.current, corps(v)).catch(() => {});
    }
  }, [ecrireBrouillon]);

  /** Remplit les champs avec un modèle tel que le serveur l'a rendu. */
  const appliquer = (m) => {
    const v = {
      nom: m.nom ?? '',
      theme: m.theme ?? '',
      titre: m.titre ?? '',
      texte: m.texte ?? '',
      boutonLibelle: m.boutonLibelle ?? '',
      boutonLien: m.boutonLien ?? '',
    };
    dernierEnregistre.current = v;
    setNom(v.nom);
    setTheme(v.theme);
    setTitre(v.titre);
    setTexte(v.texte);
    setBoutonLibelle(v.boutonLibelle);
    setBoutonLien(v.boutonLien);
    setModele(m);
    setEnregistreA(m.modifieLe ?? null);
  };

  const selectionner = async (m) => {
    if (m.id === idCourant.current) return;
    await enregistrer();
    appliquer(m);
    setEtat('charge');
  };

  /** « Nouvelle popup » : on quitte le modèle, les champs se vident. */
  const deselectionner = async ({ sansEnregistrer = false } = {}) => {
    if (!sansEnregistrer) await enregistrer();
    clearTimeout(minuteur.current);
    dernierEnregistre.current = null;
    setModele(null);
    setNom('');
    setTheme('');
    setTitre('');
    setTexte('');
    setBoutonLibelle('');
    setBoutonLien('');
    setEtat('aucun');
    setEnregistreA(null);
  };

  /** Le modèle a été supprimé ailleurs : on garde ce qui est écrit, sans modèle (plus rien n'est écrit sur le serveur). */
  const oublierModele = useCallback(() => {
    clearTimeout(minuteur.current);
    dernierEnregistre.current = null;
    setModele(null);
    setEtat('aucun');
    setEnregistreA(null);
  }, []);

  /** Enregistre la popup comme nouveau modèle, et le choisit. Rend le modèle. */
  const creer = async () => {
    const { data } = await creerModelePopup(corps(valeurs.current));
    appliquer(data);
    setEtat('enregistre');
    setRevision((r) => r + 1);
    return data;
  };

  return {
    ...composition,
    nom, setNom,
    theme, setTheme,
    titre, setTitre,
    boutonLibelle, setBoutonLibelle,
    boutonLien, setBoutonLien,
    modele,
    etat,
    enregistreA,
    brouillonA,
    revision,
    manque: manquePourEnregistrer({ nom, theme, titre, texte, boutonLibelle, boutonLien }),
    enregistrer,
    selectionner,
    deselectionner,
    oublierModele,
    creer,
  };
}
