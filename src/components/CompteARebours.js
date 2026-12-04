import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOffreLancement } from '../lib/storage/modeTest';
import { accord } from '../lib/accord';
import './bandeauOffre.css';

/**
 * LE COMPTE À REBOURS DE L'OFFRE DE LANCEMENT.
 *
 * Jours et heures, comme sur un site marchand : c'est le seul élément de la
 * page d'accueil dont le rôle est de faire décider maintenant plutôt que
 * « plus tard », et « plus tard » est le premier concurrent d'un abonnement.
 *
 * JOURS ET HEURES, PAS DE SECONDES
 * --------------------------------
 * Des secondes qui défilent obligent à un rendu par seconde pendant toute la
 * visite, et donnent au produit un air de vente-flash douteuse. Une offre de
 * lancement qui court sur plusieurs semaines se compte en jours ; les minutes
 * n'apparaissent que dans les dernières heures, là où elles veulent enfin
 * dire quelque chose.
 *
 * IL NE SURVIT PAS À SA PROPRE ÉCHÉANCE
 * -------------------------------------
 * À zéro, il disparaît — il ne s'affiche pas « 0 j 0 h ». Et il ne décide de
 * rien : c'est le SERVEUR qui dit si l'offre est vivante, échéance comprise.
 * Un compte à rebours qui déciderait tout seul se fierait à l'horloge du
 * visiteur, qu'il suffit de reculer pour rouvrir une promotion fermée.
 *
 * Le rendu local sert donc à afficher, jamais à autoriser.
 */

/** Le battement. Une minute suffit quand l'unité la plus fine est l'heure. */

/**
 * Le temps qui reste, découpé.
 *
 * Rendu `null` quand c'est fini ou illisible : l'appelant n'a alors rien à
 * dessiner, et n'a pas à distinguer les deux cas.
 */
function restant(fin) {
  if (!fin) return null;

  const cible = new Date(fin).getTime();
  if (Number.isNaN(cible)) return null;

  const delta = cible - Date.now();
  if (delta <= 0) return null;

  const heuresTotal = Math.floor(delta / 3_600_000);

  return {
    jours: Math.floor(heuresTotal / 24),
    heures: heuresTotal % 24,
    minutes: Math.floor(delta / 60_000) % 60,
    secondes: Math.floor(delta / 1000) % 60,
  };
}

export default function CompteARebours() {
  const offre = useOffreLancement();

  const [temps, setTemps] = useState(() => restant(offre.fin));

  // COLLÉ SOUS LA BARRE (ordinateur), BARRE COMPACTE EN DÉFILANT (téléphone) — Camara, le 03/12/2026.
  //
  // LA VERSION COMPACTE EST UNE AUTRE BARRE, FIXE, QUI GLISSE — pas le grand bandeau qui rétrécit. Rétrécir le bandeau
  // faisait remonter toute la page (le défilement repassait sous le seuil, il se ré-agrandissait : boucle), et animer
  // sa hauteur recalculait la page à chaque image : « freeze et artefacts » sur Android (Camara). Ici le grand bandeau
  // ne change jamais de taille ; la barre compacte n'anime que `transform` et `opacity` (carte graphique), et apparaît
  // quand le grand bandeau est sorti de l'écran.
  const bandeau = useRef(null);
  const [horsEcran, setHorsEcran] = useState(false);
  const [hautBarre, setHautBarre] = useState(0);

  useEffect(() => {
    const barre = document.querySelector('.navbar');
    const mesurer = () => setHautBarre(barre ? Math.round(barre.getBoundingClientRect().height) : 0);
    mesurer();
    const redim = typeof ResizeObserver !== 'undefined' && barre ? new ResizeObserver(mesurer) : null;
    redim?.observe(barre);
    return () => redim?.disconnect();
  }, []);

  // Sorti de l'écran = son bas est passé sous la barre. Lu au plus une fois par image (requestAnimationFrame) ; le
  // bandeau ne changeant jamais de taille, cette lecture ne peut pas boucler.
  useEffect(() => {
    let image = 0;
    const lire = () => {
      image = 0;
      const cible = bandeau.current;
      if (cible) setHorsEcran(cible.getBoundingClientRect().bottom < hautBarre);
    };
    const surDefilement = () => { if (!image) image = requestAnimationFrame(lire); };
    lire();
    window.addEventListener('scroll', surDefilement, { passive: true });
    return () => {
      window.removeEventListener('scroll', surDefilement);
      if (image) cancelAnimationFrame(image);
    };
  }, [hautBarre]);

  useEffect(() => {
    // Recalculé à chaque changement d'échéance ET tout de suite : sans ce
    // premier appel, un visiteur qui arrive juste après le chargement des
    // réglages attendrait une minute avant de voir le décompte.
    setTemps(restant(offre.fin));

    if (!offre.fin) return undefined;

    const battement = setInterval(() => setTemps(restant(offre.fin)), 1000);

    return () => clearInterval(battement);
  }, [offre.fin]);

  // TROIS CONDITIONS, ET AUCUNE N'EST DE TROP.
  //
  // Sans offre vivante, il n'y a rien à annoncer. Sans échéance, une
  // promotion sans terme n'a pas de compte à rebours et en inventer un
  // serait un mensonge. Et `bandeau` est le choix de l'exploitant : les
  // premiers jours d'une campagne, l'urgence ne veut rien dire — il reste
  // trois semaines — et on préfère allumer le décompte à la fin.
  if (!offre.active || !offre.bandeau || !offre.heures || !temps) return null;

  const dernierJour = temps.jours === 0;
  const deux = (n) => String(n).padStart(2, '0');

  // LE NOM DE L'OFFRE, SANS « OFFRE » DEVANT (« Offre Cyber Week » → « CYBER WEEK »), son dernier mot en couleur.
  const nom = (offre.texte ?? '').replace(/^\s*offre\s+/i, '').trim() || offre.texte;
  const mots = nom.split(/\s+/);
  const accent = mots.length > 1 ? mots.pop() : null;

  const cases = [
    { valeur: deux(temps.jours), long: temps.jours > 1 ? 'jours' : 'jour', court: 'j' },
    { valeur: deux(temps.heures), long: temps.heures > 1 ? 'heures' : 'heure', court: 'h' },
    { valeur: deux(temps.minutes), long: 'min', court: 'min' },
    { valeur: deux(temps.secondes), long: 'sec', court: 's' },
  ];

  /* LE BANDEAU DE L'OFFRE — Camara, le 03/12/2026 (maquettes ordinateur et téléphone) : une bande fine sous la barre,
     pour TOUS les thèmes, présents et à venir. Ordinateur : ⚡ NOM / 3 h de cours offertes / ⏱ Fin de l'offre dans :
     [jours][heures][min][sec] / Voir l'offre →. Téléphone : deux lignes (nom + gain, puis « Fin dans : » et le bouton).
     Ses couleurs viennent de variables (--offre-*), qu'un thème peut redéfinir sans toucher au gabarit. */
  return (
    <>
    {/* LA BARRE COMPACTE (téléphone, une fois le bandeau sorti de l'écran) : une ligne, fixe sous la barre. Cachée sur
        ordinateur (bandeauOffre.css). Inerte tant qu'elle est rentrée : ni lue, ni atteinte au clavier. */}
    <div
      className={`offre-compacte${horsEcran ? ' est-visible' : ''}`}
      style={{ top: hautBarre }}
      aria-hidden={!horsEcran}
      inert={!horsEcran}
    >
      <p className="offre-compacte__ligne">
        <strong>{`${offre.heures}`.replace('.', ',')} h {accord(offre.heures, 'offerte')}</strong>
        <span aria-hidden="true"> · </span>
        Fin dans {temps.jours > 0 ? `${temps.jours}j ` : ''}{temps.heures}h{temps.jours === 0 ? ` ${deux(temps.minutes)}min` : ''}
        <Link className="offre-compacte__lien" to="/tarifs">Voir l’offre →</Link>
      </p>
    </div>

    <div
      ref={bandeau}
      className={`offre-bandeau${dernierJour ? ' offre-bandeau--urgent' : ''}`}
      style={{ '--haut-barre': `${hautBarre}px` }}
    >

      <p className="offre-bandeau__nom" data-testid="offre-nom">
        <svg className="offre-bandeau__eclair" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M13.5 1.5 4 13.5h6.5L9 22.5l10.5-13H13l.5-8Z" />
        </svg>
        <span>
          {mots.join(' ')}
          {accent && <> <em>{accent}</em></>}
        </span>
      </p>

      <span className="offre-bandeau__trait" aria-hidden="true" />

      <p className="offre-bandeau__gain">
        {/* LE NOMBRE VIENT DU SERVEUR, réglé en administration ; le participe s'accorde (#69 v5). */}
        <strong>{`${offre.heures}`.replace('.', ',')} h de cours <em>{accord(offre.heures, 'offerte')}</em></strong>
        {/* LES CONDITIONS restent dites : en petit sur ordinateur, pour les lecteurs d'écran partout. */}
        <span className="offre-bandeau__conditions">
          {' '}sur {offre.toutesLesFormules
            ? 'toutes les formules'
            : offre.formulesTexte ? `la formule ${offre.formulesTexte}` : 'nos formules'}, le premier mois
        </span>
      </p>

      <span className="offre-bandeau__trait" aria-hidden="true" />

      <div className="offre-bandeau__fin">
        <span className="offre-bandeau__libelle">
          <svg className="offre-bandeau__chrono" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="13.5" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M12 13.5V9.5M9.5 2.5h5M12 2.5V5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="offre-bandeau__libelle-long">{dernierJour ? 'Dernier jour — plus que' : 'Fin de l’offre dans'} :</span>
          <span className="offre-bandeau__libelle-court">{dernierJour ? 'Dernier jour :' : 'Fin dans :'}</span>
        </span>

        {/* `aria-hidden` sur les cases, et une phrase lisible à côté : un lecteur d'écran épellerait sinon une
            bouillie de chiffres. */}
        <div className="offre-bandeau__cases" aria-hidden="true">
          {cases.map((c) => (
            <span key={c.long} className="offre-bandeau__case">
              <strong>{c.valeur}</strong>
              <small className="offre-bandeau__unite-longue">{c.long}</small>
              <small className="offre-bandeau__unite-courte">{c.court}</small>
            </span>
          ))}
        </div>

        <span className="visuellement-cache">
          Cette offre se termine dans
          {temps.jours > 0 && ` ${temps.jours} jour${temps.jours > 1 ? 's' : ''} et`}
          {` ${temps.heures} heure${temps.heures > 1 ? 's' : ''}.`}
        </span>
      </div>

      <Link className="btn offre-bandeau__bouton" to="/tarifs">
        Voir l’offre <span aria-hidden="true">→</span>
      </Link>
    </div>
    </>
  );
}
