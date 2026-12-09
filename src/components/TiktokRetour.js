import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { connecterTiktok } from '../lib/api/reseauxApi';
import { CLE_SOUS_ONGLET_RESEAUX } from './ReseauxSociauxAdmin';

/**
 * RETOUR DE TIKTOK (09/12/2026) : TikTok renvoie le navigateur sur /admin/reseaux/tiktok-retour?code=…&state=…
 * La page envoie code et state au site (POST, admin connecté) qui vérifie le state, échange le code et enregistre le
 * jeton chiffré, puis ramène sur Admin › Réseaux sociaux › TikTok. Le code ne reste jamais dans le navigateur.
 */
export default function TiktokRetour() {
  const naviguer = useNavigate();
  const [message, setMessage] = useState('Connexion de TikTok…');
  const [echec, setEchec] = useState(false);
  const fait = useRef(false);

  useEffect(() => {
    if (fait.current) return; // une seule fois (le code ne sert qu'une fois)
    fait.current = true;
    const p = new URLSearchParams(window.location.search);
    const code = p.get('code');
    const state = p.get('state');
    const erreur = p.get('error');
    // le code ne reste pas dans l'historique du navigateur
    window.history.replaceState(null, '', window.location.pathname);
    if (erreur || !code) {
      setEchec(true);
      setMessage(`TikTok a refusé la connexion${erreur ? ` (${p.get('error_description') || erreur})` : ' (code absent)'}.`);
      return;
    }
    connecterTiktok(code, state)
      .then(() => {
        try {
          sessionStorage.setItem('mimia-admin-onglet', 'reseaux');
          sessionStorage.setItem(CLE_SOUS_ONGLET_RESEAUX, 'tiktok');
        } catch { /* navigation privée stricte : on arrivera sur l'accueil de l'admin */ }
        naviguer('/admin', { replace: true });
      })
      .catch((e) => {
        setEchec(true);
        setMessage(e?.response?.data?.message ?? 'La connexion TikTok a échoué. Réessayez depuis « Connecter TikTok ».');
      });
  }, [naviguer]);

  return (
    <section className="page" style={{ maxWidth: 640, margin: '48px auto', padding: '0 16px' }}>
      <h1>TikTok</h1>
      <p role={echec ? 'alert' : 'status'}>{message}</p>
      {echec && (
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            try {
              sessionStorage.setItem('mimia-admin-onglet', 'reseaux');
              sessionStorage.setItem(CLE_SOUS_ONGLET_RESEAUX, 'tiktok');
            } catch { /* rien */ }
            naviguer('/admin');
          }}
        >
          Retour à l’onglet TikTok
        </button>
      )}
    </section>
  );
}
