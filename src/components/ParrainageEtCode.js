import { useEffect, useState } from 'react';
import { appliquerCode, getParrainage } from '../lib/api/abonnementApi';
import { lienDeParrainage, partagerLienParrain } from '../lib/storage/parrainLien';

/**
 * « MON FORFAIT » : LE PARRAINAGE ET LE CODE PROMO — Camara, le 05/12/2026.
 *
 * LE PARRAINAGE (seulement quand l'administration l'a ouvert) : le code du parent, un bouton pour le copier, ce que
 * gagnent le filleul et le parrain, combien de parents il a parrainés et ce qui attend encore sa prochaine facture.
 *
 * LE CODE PROMO D'UN ABONNÉ : posé sur l'abonnement en cours, il porte sur la PROCHAINE facture (le mois en cours est
 * déjà payé). Sans abonnement payant, le serveur répond de le saisir en choisissant sa formule.
 */
export default function ParrainageEtCode() {
  const [parrainage, setParrainage] = useState(null);
  const [copie, setCopie] = useState(false);
  const [lienCopie, setLienCopie] = useState(false);
  const partageNatif = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const [saisie, setSaisie] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState(null);

  useEffect(() => {
    let vivant = true;
    getParrainage()
      .then(({ data }) => vivant && setParrainage(data))
      .catch(() => vivant && setParrainage(null));
    return () => { vivant = false; };
  }, []);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(parrainage.code);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      setCopie(false);
    }
  };

  const partager = async () => {
    const issue = await partagerLienParrain({
      code: parrainage.code, pourcentageFilleul: parrainage.pourcentageFilleul,
    });
    // 'annule' (menu fermé) ou 'echec' : rien à dire au parent, le lien reste affiché juste à côté.
    if (issue === 'copie') {
      setLienCopie(true);
      setTimeout(() => setLienCopie(false), 2000);
    }
  };

  const appliquer = async (e) => {
    e.preventDefault();
    const valeur = saisie.trim();
    if (!valeur) return;
    setEnCours(true);
    setResultat(null);
    try {
      const { data } = await appliquerCode(valeur);
      setResultat({ ok: true, texte: `Code ${data.code} appliqué : ${data.libelle}, à partir de votre prochaine facture.` });
      setSaisie('');
    } catch (echec) {
      setResultat({ ok: false, texte: echec?.response?.data?.message ?? 'Ce code n’a pas pu être appliqué.' });
    } finally {
      setEnCours(false);
    }
  };

  return (
    <>
      {parrainage?.actif && parrainage.code && (
        <div className="bloc-profil parrainage">
          <h2>Parrainez vos proches</h2>
          <p className="bloc-profil__intro">
            Partagez votre code. {parrainage.pourcentageFilleul > 0 && (
              <>Le parent qui s’abonne avec lui a <strong>−{parrainage.pourcentageFilleul}&nbsp;%</strong> sur son premier
              mois. </>
            )}
            {parrainage.pourcentageParrain > 0 && (
              <>Et vous, <strong>−{parrainage.pourcentageParrain}&nbsp;% sur votre prochain mois d’abonnement</strong> dès
              qu’il a payé son premier mois. Les réductions s’additionnent à chaque parent parrainé.</>
            )}
          </p>

          <div className="parrainage__code">
            <span className="parrainage__valeur">{parrainage.code}</span>
            <button type="button" className="btn btn--compact" onClick={copier}>
              {copie ? 'Copié !' : 'Copier le code'}
            </button>
          </div>

          {/* LE LIEN PARTAGEABLE (Min's 6391, 11/12/2026) : menu de partage du téléphone, sinon « Copier le lien ». */}
          {lienDeParrainage(parrainage.code) && (
            <div className="parrainage__lien">
              <span className="parrainage__url">{lienDeParrainage(parrainage.code)}</span>
              <button type="button" className="btn btn--compact btn--principal" onClick={partager}>
                {lienCopie ? 'Lien copié !' : partageNatif ? 'Partager mon lien' : 'Copier le lien'}
              </button>
            </div>
          )}

          <p className="parrainage__bilan">
            {parrainage.filleuls === 0
              ? 'Aucun parent parrainé pour l’instant.'
              : `${parrainage.filleuls} parent${parrainage.filleuls > 1 ? 's' : ''} parrainé${parrainage.filleuls > 1 ? 's' : ''}.`}
            {parrainage.reductionEnAttente > 0
              && ` ${parrainage.reductionEnAttente} % de réduction attendent encore une prochaine facture.`}
          </p>
        </div>
      )}

      <form className="bloc-profil code-promo-forfait" onSubmit={appliquer}>
        <h2>Un code promo ?</h2>
        <p className="bloc-profil__intro">
          Il s’applique à votre prochaine facture : le mois en cours est déjà payé.
        </p>
        <div className="code-promo-forfait__ligne">
          <label htmlFor="forfait-code" className="visuellement-cache">Code promo</label>
          <input
            id="forfait-code"
            autoComplete="off"
            maxLength={40}
            value={saisie}
            onChange={(e) => { setSaisie(e.target.value); setResultat(null); }}
            placeholder="Votre code"
          />
          <button type="submit" className="btn btn--compact" disabled={enCours || !saisie.trim()}>
            {enCours ? 'Vérification…' : 'Appliquer'}
          </button>
        </div>
        {resultat && (
          <p className={resultat.ok ? 'code-promo-forfait__ok' : 'code-promo-forfait__erreur'} role="status">
            {resultat.texte}
          </p>
        )}
      </form>
    </>
  );
}
