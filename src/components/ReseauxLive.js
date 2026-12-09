import { useCallback, useEffect, useRef, useState } from 'react';
import { actualiserLive } from '../lib/api/reseauxApi';
import { texteLive } from '../lib/reseaux';

/**
 * EN DIRECT AU CLIC (08/12/2026, Min's 5706) : à l'ouverture d'un onglet (Instagram, YouTube, Pubs Meta), l'écran affiche
 * d'abord les chiffres en base, demande au site de lire la plateforme, puis se recharge si des chiffres neufs sont arrivés.
 * « Actualiser » refait la lecture (le site la limite à une toutes les 15 s). En cas d'échec, rien ne casse : l'onglet garde
 * le dernier relevé et le dit.
 */
export function useLive(reseau, recharger, params) {
  const [live, setLive] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const [, setTic] = useState(0);
  const rechargerRef = useRef(recharger);
  rechargerRef.current = recharger;
  // TikTok (09/12) : la période part avec la lecture (du, au) ; les autres réseaux n'en passent pas.
  const cleParams = params ? JSON.stringify(params) : '';
  const actif = useRef(true);

  const lancer = useCallback(async (forcer) => {
    setEnCours(true);
    try {
      const { data } = await (cleParams ? actualiserLive(reseau, forcer, JSON.parse(cleParams)) : actualiserLive(reseau, forcer));
      if (!actif.current) return;
      setLive(data);
      if (data?.etat === 'direct') await rechargerRef.current?.();
    } catch (e) {
      if (actif.current) setLive({ etat: 'erreur' });
    } finally {
      if (actif.current) setEnCours(false);
    }
  }, [reseau, cleParams]);

  useEffect(() => {
    actif.current = true;
    lancer(false);
    // « il y a X s » avance tout seul
    const t = setInterval(() => setTic((n) => n + 1), 5000);
    return () => { actif.current = false; clearInterval(t); };
  }, [lancer]);

  return { live, enCours, actualiser: () => lancer(true) };
}

export function BandeauLive({ live, enCours, actualiser }) {
  const t = texteLive(live);
  return (
    <div className={`reseaux__live reseaux__live--${t.etat}`} role="status">
      <span className="reseaux__live-point" aria-hidden="true" />
      <span className="reseaux__live-texte">{enCours && live ? 'Actualisation…' : t.texte}</span>
      <button type="button" className="btn-ghost btn-ghost--mini reseaux__live-bouton" onClick={actualiser} disabled={enCours}>
        Actualiser
      </button>
    </div>
  );
}
