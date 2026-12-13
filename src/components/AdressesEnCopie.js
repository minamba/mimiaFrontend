import { useEffect, useState } from 'react';

/**
 * LES ADRESSES EN COPIE — Camara, le 13/12/2026 : jusqu'à deux adresses de plus, qui reçoivent TOUS les courriels de
 * l'API envoyés au compte (pas ceux du serveur d'identité : confirmation, mot de passe). Elles ne servent JAMAIS à se
 * connecter. Vider une case supprime l'adresse.
 * Un formulaire à lui : il n'attend pas « Enregistrer » du nom, et une adresse refusée n'empêche pas de corriger un
 * prénom.
 */
export default function AdressesEnCopie({ adresses, onEnregistrer, idPrefixe = 'p-copie' }) {
  const [champs, setChamps] = useState(['', '']);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    setChamps([adresses?.[0] ?? '', adresses?.[1] ?? '']);
  }, [adresses]);

  const soumettre = async (evenement) => {
    evenement.preventDefault();
    setEnCours(true);
    setMessage(null);
    try {
      const retenues = await onEnregistrer(champs.map((c) => c.trim()).filter(Boolean));
      setChamps([retenues?.[0] ?? '', retenues?.[1] ?? '']);
      setMessage({ succes: true, texte: 'Adresses en copie enregistrées.' });
    } catch (e) {
      setMessage({
        succes: false,
        texte: e?.response?.data?.message ?? 'Les adresses n’ont pas pu être enregistrées. Réessayez.',
      });
    } finally {
      setEnCours(false);
    }
  };

  return (
    <form onSubmit={soumettre} className="adresses-copie">
      <h3 className="adresses-copie__titre">Adresses en copie</h3>
      <p className="champ__aide">
        Jusqu’à deux adresses de plus reçoivent tous les courriels de Mimia, en plus de l’adresse principale :
        bilans, alertes, factures, nouveautés. Elles ne permettent pas de se connecter, et les liens de connexion ou de
        mot de passe n’y sont jamais envoyés. Videz une case pour supprimer l’adresse.
      </p>

      <div className="duo">
        {[0, 1].map((i) => (
          <div className="champ" key={i}>
            <label htmlFor={`${idPrefixe}-${i}`}>Adresse en copie {i + 1}</label>
            <input
              id={`${idPrefixe}-${i}`}
              type="email"
              inputMode="email"
              autoComplete="off"
              maxLength={256}
              placeholder="facultatif"
              value={champs[i]}
              onChange={(e) => setChamps(champs.map((c, j) => (j === i ? e.target.value : c)))}
            />
          </div>
        ))}
      </div>

      {message && (
        <div className={message.succes ? 'alert alert--succes' : 'alert'} role={message.succes ? 'status' : 'alert'}>
          {message.texte}
        </div>
      )}

      <button type="submit" className="btn" disabled={enCours}>
        {enCours ? 'Enregistrement…' : 'Enregistrer les adresses'}
      </button>
    </form>
  );
}
