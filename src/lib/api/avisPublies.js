import { useEffect, useState } from 'react';
import { getAvisPublics } from './avisApi';

/**
 * Y A-T-IL AU MOINS UN AVIS PUBLIÉ ? — Camara, le 03/12/2026 : tant qu'aucun avis n'est publié, rien n'en parle (ni
 * la section de l'accueil, ni le lien du pied de page). Lu une fois par visite, partagé entre les écrans.
 */
let promesse = null;

export function lireAvisPublies() {
  if (!promesse) {
    promesse = getAvisPublics(1)
      .then(({ data }) => (data?.total ?? 0) > 0)
      .catch(() => {
        promesse = null; // une panne passagère sera relue à la prochaine page
        return false;
      });
  }
  return promesse;
}

/** Pour les tests : oublie la lecture. */
export function oublierAvisPublies() {
  promesse = null;
}

export function useAvisPublies() {
  const [publies, setPublies] = useState(false);
  useEffect(() => {
    let vivant = true;
    lireAvisPublies().then((v) => { if (vivant) setPublies(v); });
    return () => { vivant = false; };
  }, []);
  return publies;
}
