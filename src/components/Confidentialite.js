import { Link } from 'react-router-dom';

/**
 * Politique de confidentialité et RGPD.
 *
 * ELLE DÉCRIT CE QUE LE CODE FAIT, PAS UN MODÈLE
 * ----------------------------------------------
 * Chaque durée, chaque destinataire et chaque transfert écrits ici a été relevé
 * dans l'application : les douze mois viennent de `DatePurge`, appliquée par le
 * worker de purge ; les sous-traitants viennent des services réellement
 * appelés. Une politique recopiée d'ailleurs décrirait un autre produit, et
 * mentirait aux parents sur les données de leurs enfants.
 *
 * Toute évolution du traitement doit être répercutée ici le même jour.
 */
export default function Confidentialite() {
  return (
    <article className="legal">
      <header className="legal__entete">
        <p className="legal__surtitre">RGPD</p>
        <h1 className="legal__titre">Confidentialité</h1>
        {/* MISE À JOUR DU 20/11/2026 — Min's, le 19/11/2026 : les offres et nouveautés par email (finalité, base
            légale = consentement, durée de conservation, retrait et désinscription) et le service d'envoi (Brevo).
            C'est CE TEXTE que les parents déjà inscrits acceptent à leur prochaine connexion (`VerrouConditions`) ; les
            CGV ne changent pas. La date doit être celle de la mise en ligne, comme `ConditionsEnVigueur.Depuis` côté
            API. Texte À VALIDER PAR MIN'S. */}
        <p className="legal__maj">Dernière mise à jour&nbsp;: 22 novembre 2026</p>
      </header>

      <section className="legal__section">
        <p>
          Mimia est utilisé par des enfants. Cette page dit exactement quelles
          données nous conservons, combien de temps, qui d'autre y accède, et
          comment vous en reprenez le contrôle. Elle est écrite pour être lue,
          pas pour être opposée.
        </p>
      </section>

      <section className="legal__section">
        <h2>Qui est responsable</h2>
        <p>
          Le responsable du traitement est <strong>Minanba Camara</strong>,
          entrepreneur individuel exerçant sous le nom commercial
          «&nbsp;Mins&nbsp;Corp&nbsp;», 2&nbsp;rue Jules Vallès,
          91000&nbsp;Évry-Courcouronnes.
        </p>
        <p>
          Pour toute question ou demande&nbsp;:{' '}
          <a href="mailto:support@mimia.fr">support@mimia.fr</a>, ou le{' '}
          <Link to="/contact">formulaire de contact</Link>.
        </p>
      </section>

      <section className="legal__section">
        <h2>Ce que nous collectons</h2>

        <h3>Du parent</h3>
        <ul>
          <li>Prénom, nom, adresse e-mail</li>
          <li>Formule souscrite, historique de paiement</li>
          <li>Date de création du compte</li>
          <li>
            La version des conditions générales et de la présente politique que
            vous avez acceptée, et sa date&nbsp;; votre choix de recevoir ou non
            nos offres par e-mail, avec la date de votre accord et, le cas
            échéant, celle de son retrait
          </li>
        </ul>

        <h3>De l'enfant</h3>
        <ul>
          <li>Prénom, nom, âge, sexe, classe</li>
          <li>
            <strong>Le contenu des séances</strong>&nbsp;: ce que l'enfant écrit
            ou dit, et ce que le professeur lui répond
          </li>
          <li>Ses fiches de révision, ses évaluations, les comptes rendus de séance</li>
          <li>Sa progression&nbsp;: les compétences travaillées et leur niveau de maîtrise</li>
          <li>Le temps de cours consommé</li>
          <li>
            <em>Si vous le renseignez</em>, son établissement scolaire (nom,
            commune, code officiel), pour que la conseillère d'orientation
            parle des formations proches de chez lui
          </li>
          <li>
            <em>S'il en parle avec la conseillère d'orientation et qu'il est
            d'accord</em>, son projet&nbsp;: le métier ou la voie qu'il vise, et
            ce qu'il aurait à consolider pour y arriver. Ses professeurs en
            reçoivent chacun la ligne de leur matière, et vous le voyez sur sa
            fiche. Seule la conseillère le met à jour.
          </li>
          <li>
            Les <em>rapports d'orientation</em> que la conseillère écrit après
            chaque séance avec lui&nbsp;: ce qu'ils se sont dit, les pistes et
            les prochaines étapes. Votre enfant et vous les lisez&nbsp;; aucun
            professeur.
          </li>
          <li>
            <em>Si vous les cochez</em>, ses besoins particuliers&nbsp;: dyslexie,
            dyscalculie, TDAH — voir plus bas
          </li>
        </ul>

        <p>
          Nous ne demandons ni adresse postale, ni date de naissance exacte, ni
          numéro de téléphone. L'établissement scolaire est facultatif. Nous
          n'utilisons aucun traceur publicitaire et ne pratiquons aucun profilage
          commercial.
        </p>
      </section>

      <section className="legal__section">
        <h2>La voix de votre enfant</h2>
        <p>
          C'est le point le plus sensible, et nous préférons l'écrire noir sur
          blanc plutôt que le noyer dans un tableau.
        </p>
        <p>
          Quand votre enfant parle au professeur, <strong>son audio est
          transmis à OpenAI</strong> pour être transcrit en texte, et le texte
          de la réponse y est renvoyé pour être lu à voix haute. Ces
          transmissions ont lieu pendant la séance, en direct. À l'école
          primaire, du CP au CM2, en français, quand le professeur demande de
          dire une syllabe ou de lire un mot, ce son peut aussi être analysé par
          OpenAI pour vérifier ce que votre enfant a prononcé.
        </p>
        <p>
          <strong>Nous n'enregistrons aucun fichier audio.</strong> La voix
          n'est ni stockée sur nos serveurs, ni conservée après la séance&nbsp;:
          seule la transcription en texte est gardée, comme le serait un message
          écrit au clavier.
        </p>
        <p>
          Un enfant peut travailler entièrement au clavier. Dans ce cas, aucune
          donnée audio n'est produite ni transmise.
        </p>
      </section>

      <section className="legal__section">
        <h2>Les documents que votre enfant envoie</h2>
        <p>
          Votre enfant peut photographier son exercice ou envoyer un PDF pour
          que le professeur le lise. Ces documents méritent la même franchise
          que la voix&nbsp;: ce sont souvent des copies portant son nom, celui
          de son établissement, parfois son écriture.
        </p>
        <p>
          Le document est <strong>enregistré sur nos serveurs</strong>, dans la
          même base que la conversation, et <strong>transmis à Anthropic</strong>{' '}
          avec le message auquel il est joint, puis à chaque tour de la séance
          tant qu'il reste dans la mémoire immédiate du professeur. C'est ce qui
          lui permet de continuer à s'y référer sans que votre enfant ait à le
          renvoyer.
        </p>
        <p>
          Nous n'acceptons que les images et les PDF, cinq mégaoctets et dix
          pages au maximum. Un document déposé puis jamais envoyé est effacé
          dans les vingt-quatre heures.
        </p>
        <p>
          <strong>L'image elle-même n'est conservée que trois jours.</strong>{' '}
          Passé ce délai, elle est effacée automatiquement et seul son contenu
          relevé en texte subsiste — l'énoncé de l'exercice, pas la photo. Le
          professeur peut ainsi se souvenir de ce sur quoi vous avez travaillé
          sans que nous gardions l'écriture de votre enfant.
        </p>
        <p>
          Ce texte suit ensuite le sort de la conversation&nbsp;: il est effacé
          en même temps qu'elle, au bout de douze mois — ou immédiatement si
          vous nous le demandez.
        </p>
        <p>
          <strong>Le cours importé avec un contrôle</strong> (photo, PDF,
          document Word, Excel ou PowerPoint) est gardé sur nos serveurs, et
          non chez un tiers, pour que votre enfant puisse le revoir pendant sa
          préparation. Une photo ou un PDF est transmis à Anthropic pour être
          relevé en texte ; le texte d'un document Word, Excel ou PowerPoint est
          lu sur nos serveurs, sans tiers. <strong>Le fichier est effacé une
          semaine après la date du contrôle</strong> (et jamais moins d'une
          semaine après son envoi), ou plus tôt si votre enfant le retire ou si
          vous supprimez le contrôle ; il n'est pas sauvegardé. Le texte relevé
          reste attaché au contrôle, pour que le professeur prépare et corrige
          avec la leçon de votre enfant, puis il est <strong>effacé un mois
          après la date du contrôle</strong> (deux si le bilan n'a pas encore
          été fait).
        </p>
        <p>
          <strong>Les contrôles passés</strong> sont allégés au même moment&nbsp;:
          il ne reste que leur date, leur matière, leur sujet, la note et le
          ressenti de votre enfant, pour son calendrier. Ils sont
          supprimés entièrement à la fin de l'année scolaire, le 1er août.
          Ce que votre enfant a montré maîtriser, notion par notion, reste dans
          son suivi.
        </p>
        <p>
          Les documents ne sont lisibles que depuis votre compte. Ils ne portent
          pas d'adresse publique&nbsp;: une image ne s'affiche qu'après
          vérification de votre session.
        </p>
        <p>
          Cette fonctionnalité est facultative. Un enfant peut travailler
          entièrement sans jamais envoyer de document.
        </p>
      </section>

      {/* LES FICHES DE RÉVISION DE L'ÉLÈVE — 14/10/2026. Relevé dans le code :
          `CoursImporte` et ses pages (octets en base), `RedacteurFichesService`
          (transmission à Anthropic, pages en tête de chaque appel), la purge
          de `FichesDeCoursRepository` (brouillons 24 h ; pages supprimées dès que
          le cours est fini, au plus tard 24 h après sa lecture — 15/10/2026),
          `MesFichesController` (accès par le compte, rien vers les professeurs). */}
      <section className="legal__section">
        <h2>Les fiches de révision que votre enfant crée</h2>
        <p>
          Votre enfant peut importer son cours — des photos de son cahier, une
          image ou un PDF — pour en tirer des fiches de révision. Le cours est{' '}
          <strong>enregistré sur nos serveurs le temps de créer les fiches</strong> et{' '}
          <strong>transmis à Anthropic</strong>, qui le lit pour en trouver les
          notions, puis pour rédiger chaque fiche.
        </p>
        <p>
          Nous n'acceptons que les images et les PDF, cinq mégaoctets par
          fichier et vingt pages par cours. Un cours déposé mais jamais envoyé
          est effacé dans les vingt-quatre heures.
        </p>
        <p>
          <strong>Le cours n'est pas gardé</strong>&nbsp;: ses pages sont
          supprimées dès que ses fiches sont prêtes, ou dès que sa lecture
          échoue. Si votre enfant doit choisir les notions à réviser et ne le
          fait pas, elles sont supprimées vingt-quatre heures après la lecture.
          Seuls le titre du cours et la liste de ses notions restent, pour
          ranger les fiches.{' '}
          <strong>Les fiches, elles, restent</strong> tant que votre enfant ne
          les supprime pas ; il peut supprimer une fiche ou un cours entier à
          tout moment, et tout disparaît avec son profil.
        </p>
        <p>
          Ces fiches restent dans son espace&nbsp;: elles ne sont{' '}
          <strong>pas transmises à ses professeurs</strong> et n'entrent pas
          dans le suivi de ses progrès. Elles ne sont lisibles que depuis votre
          compte et celui de votre enfant.
        </p>
      </section>

      {/* LES BESOINS PARTICULIERS — 11/10/2026. Une dyslexie, une dyscalculie,
          un TDAH sont des DONNÉES DE SANTÉ (article 9 du RGPD) : leur traitement
          est interdit sauf exception, ici le consentement explicite du parent,
          donné en cochant. Tout ce qui est écrit ci-dessous a été relevé dans le
          code : `BesoinsParticuliers.cs`, `PromptsBesoins.cs`, la session de
          l'enfant (qui ne reçoit que l'affichage, jamais les cases),
          `EleveRepository` (date d'accord, effacement). */}
      <section className="legal__section">
        <h2>Les besoins particuliers de votre enfant</h2>
        <p>
          Dans le profil de votre enfant, une rubrique facultative vous permet
          d'indiquer une <strong>dyslexie</strong> (ou dysorthographie), une{' '}
          <strong>dyscalculie</strong> ou un <strong>TDAH</strong>. Ce sont des
          données de santé&nbsp;: la loi les protège plus que les autres, et nous
          aussi.
        </p>
        <p>
          <strong>Ce qu'elles changent.</strong> Le professeur adapte sa manière
          d'expliquer&nbsp;: consignes plus courtes, une étape à la fois, pas de
          reproche sur l'orthographe hors du français, et ainsi de suite. Si
          vous le laissez allumé, l'affichage s'adapte aussi&nbsp;: texte plus
          aéré, décor plus calme, séance courte conseillée. Le professeur ne
          nomme jamais le trouble devant votre enfant et ne pose aucun
          diagnostic.
        </p>
        <p>
          <strong>Votre accord.</strong> Rien n'est enregistré tant que vous ne
          cochez pas. Cocher vaut accord explicite, au sens de
          l'article&nbsp;9 du RGPD&nbsp;; nous en gardons la date. Décocher retire
          cet accord&nbsp;: les cases et leur date sont effacées sur-le-champ, et
          le professeur reprend sa manière habituelle dès la séance suivante.
        </p>
        <p>
          <strong>Le strict nécessaire.</strong> Trois cases, rien d'autre&nbsp;:
          ni certificat, ni compte rendu de bilan, ni nom de médecin, ni texte
          libre.
        </p>
        <p>
          <strong>Qui les voit.</strong> Vous, dans le profil de votre enfant.
          Le professeur, pendant la séance&nbsp;: elles sont transmises à
          Anthropic avec le reste du dialogue, comme le prénom et la classe.
          Personne d'autre&nbsp;: votre enfant ne voit pas les cases, seulement
          l'affichage qui en découle, et elles ne figurent ni dans les bilans,
          ni dans les e-mails, ni dans les outils d'administration de Mimia.
        </p>
        <p>
          <strong>Combien de temps.</strong> Tant que les cases restent cochées.
          Elles disparaissent quand vous les décochez, quand vous effacez les
          données de l'enfant ou quand vous supprimez votre compte.
        </p>
      </section>

      {/* LES OFFRES ET NOUVEAUTÉS PAR E-MAIL — 19/11/2026. Relevé dans le code :
          colonnes `Parent.offres_email`, `offres_email_consenti_le`,
          `offres_email_retire_le` ; case d'inscription et case de la fenêtre de
          mise à jour (jamais cochées d'avance) ; filtre d'envoi de la case
          « Promotion » de l'admin — message de diffusion, courriel programmé,
          envoi à un parent (`EnvoiAutomatiqueRepository.Joignables`, catégorie
          « diffusion ») ; case décochée, le « Message de diffusion »
          (informations sur Mimia, décision de Min's du 20/11/2026) part à tous ;
          une « nouveauté » à faire découvrir = case « Promotion » (revue d'Omar
          du lot v4 : le consentement porte sur les « offres et nouveautés ») ;
          lien de désinscription signé, en-tête List-Unsubscribe et interrupteur
          de Mon compte › Paramètres › Mes courriels ; suppression du compte =
          suppression de la ligne Parent. */}
      <section className="legal__section">
        <h2>Nos offres et nouveautés par e-mail</h2>
        <p>
          <strong>Seulement si vous l'acceptez.</strong> Nous vous envoyons nos
          offres, promotions et nouveautés par e-mail uniquement si vous avez
          coché la case prévue à cet effet, à l'inscription ou plus tard. Cette
          case n'est jamais cochée d'avance, elle est facultative et distincte de
          l'acceptation de nos conditions et de cette politique&nbsp;: vous pouvez
          utiliser Mimia sans la cocher.
        </p>
        <p>
          <strong>Ce que nous utilisons.</strong> Votre prénom et votre adresse
          e-mail, rien d'autre. Aucune donnée de votre enfant n'entre dans ces
          envois, et nous ne les personnalisons pas à partir de ses séances.
        </p>
        <p>
          <strong>Ce qui n'en dépend pas.</strong> Les e-mails liés à votre compte
          (confirmation de votre adresse, factures, bilan hebdomadaire, fin de
          l'essai ou du quota, réponses du support) font partie du service et
          vous parviennent dans tous les cas. Il en va de même des informations
          sur Mimia et son service, envoyées à tous les parents&nbsp;: un
          changement de nos prix ou du fonctionnement du service (annoncé avant
          de s'appliquer), un incident, un changement de nos conditions ou de
          cette politique. Ces informations ne contiennent jamais d'offre, de
          promotion ni de nouveauté à vous faire découvrir&nbsp;: celles-ci ne
          partent qu'aux parents qui les ont acceptées. Les demandes d'avis, les relances
          et les rappels se désactivent chacun dans Mon compte&nbsp;›
          Paramètres&nbsp;› Mes courriels, ou par le lien présent dans chacun
          d'eux.
        </p>
        <p>
          <strong>Vous désinscrire.</strong> À tout moment, sans frais ni
          justification&nbsp;: par le lien «&nbsp;Me désinscrire de ces
          e-mails&nbsp;» présent dans chaque e-mail d'offre (sans avoir à vous
          connecter), ou depuis Mon compte&nbsp;› Paramètres&nbsp;› Mes
          courriels. Le retrait prend effet immédiatement. Il ne remet pas en
          cause les envois faits avant, et vous pouvez redonner votre accord plus
          tard depuis le même réglage.
        </p>
        <p>
          <strong>Combien de temps.</strong> Les envois s'arrêtent dès votre
          retrait. Nous gardons la date de votre accord et, le cas échéant, celle
          de votre retrait, comme preuve, tant que votre compte existe&nbsp;; elles
          sont effacées avec lui.
        </p>
      </section>

      <section className="legal__section">
        <h2>Pourquoi, et sur quelle base</h2>
        <ul>
          <li>
            <strong>Fournir les cours</strong> — exécution du contrat qui nous
            lie au parent.
          </li>
          <li>
            <strong>Suivre la progression et envoyer le bilan hebdomadaire</strong>{' '}
            — exécution du contrat&nbsp;: c'est l'objet même du service.
          </li>
          <li>
            <strong>Facturer et prévenir de la fin du quota</strong> — exécution
            du contrat et obligations comptables.
          </li>
          <li>
            <strong>Vous informer d'un changement du service</strong> (prix,
            fonctionnement, incident, conditions ou politique) — exécution du contrat et
            obligation de vous informer avant tout changement de prix.
          </li>
          <li>
            <strong>Adapter les séances aux besoins particuliers</strong> —
            consentement explicite du parent (article&nbsp;9, paragraphe&nbsp;2,
            point&nbsp;a du RGPD), retirable à tout moment en décochant.
          </li>
          <li>
            <strong>Orienter à partir de l'établissement</strong> — exécution du
            contrat, et seulement si vous l'avez renseigné.
          </li>
          <li>
            <strong>Assurer la sécurité et prévenir les abus</strong> — intérêt
            légitime.
          </li>
          <li>
            <strong>Vous envoyer nos offres et nouveautés par e-mail</strong> —
            votre consentement (article&nbsp;6, paragraphe&nbsp;1, point&nbsp;a du
            RGPD et article L34-5 du Code des postes et des communications
            électroniques). Il est facultatif, demandé par une case à part, jamais
            cochée d'avance, et sans lien avec l'acceptation des conditions
            générales ou de la présente politique&nbsp;: refuser ne change rien à
            votre accès au service. Seuls votre prénom et votre adresse e-mail
            servent à ces envois. Vous pouvez retirer votre accord à tout moment,
            sans frais ni justification (voir «&nbsp;Vos droits&nbsp;»). Aucune
            donnée de votre enfant n'est utilisée pour ces envois.
          </li>
        </ul>
        <p>
          L'enfant n'ouvre pas de compte lui-même. C'est le parent, titulaire de
          l'autorité parentale, qui crée son profil et consent au traitement —
          conformément à l'article&nbsp;8 du RGPD pour les mineurs de moins de
          quinze ans.
        </p>
      </section>

      <section className="legal__section">
        <h2>Qui d'autre y accède</h2>
        <p>
          Nous ne vendons ni ne louons aucune donnée. Nous faisons appel aux
          prestataires suivants, et à eux seuls&nbsp;:
        </p>

        <div className="legal__tableau">
          <table>
            <thead>
              <tr>
                <th>Prestataire</th>
                <th>Ce qui lui est transmis</th>
                <th>Où</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Anthropic (Claude)</td>
                <td>
                  Prénom de l'enfant, sa classe, le contenu du dialogue&nbsp;; et,
                  s'ils existent, son établissement, ses besoins particuliers et
                  son projet d'orientation
                </td>
                <td>Hors&nbsp;UE</td>
              </tr>
              <tr>
                <td>OpenAI</td>
                <td>L'audio de la voix, le texte à lire à voix haute</td>
                <td>Hors&nbsp;UE</td>
              </tr>
              <tr>
                <td>Stripe</td>
                <td>Données de paiement du parent</td>
                <td>UE et hors&nbsp;UE</td>
              </tr>
              {/* GOOGLE PORTE DEUX RÔLES DEPUIS LE 25/09/2026 : la connexion,
                  et l'hébergement de la sauvegarde de nuit. Celle-ci est chiffrée
                  sur notre serveur AVANT d'être envoyée ; Google en détient donc
                  les octets sans pouvoir les lire. À dire, plutôt qu'à taire :
                  la liste vaut par ce qu'elle n'omet pas. */}
              <tr>
                <td>Google</td>
                <td>
                  Identité, si vous choisissez la connexion Google&nbsp;; la
                  sauvegarde de nuit de la base, chiffrée avant son envoi et
                  illisible pour Google
                </td>
                <td>Hors&nbsp;UE</td>
              </tr>
              {/* BREVO EST ENTRÉ DANS LA LISTE LE 19/11/2026 : c'est lui qui
                  expédie les e-mails (`SmtpHost` = smtp-relay.brevo.com) ; LWS
                  ne fait plus que recevoir les messages du support. À VÉRIFIER
                  sur la configuration de production avant la mise en ligne. */}
              <tr>
                <td>Brevo</td>
                <td>
                  Adresse e-mail et prénom du parent, contenu des e-mails que nous
                  vous envoyons (compte, bilans, factures et, si vous l'avez
                  accepté, offres et nouveautés)
                </td>
                <td>UE</td>
              </tr>
              <tr>
                <td>LWS</td>
                <td>Les messages que vous écrivez au support, et nos réponses</td>
                <td>France</td>
              </tr>
              <tr>
                <td>IONOS</td>
                <td>Hébergement du serveur et de la base de données</td>
                <td>France</td>
              </tr>
              {/* MICROSOFT EST ENTRÉ DANS LA LISTE LE 23/09/2026, en même temps
                  que Microsoft Clarity. Une section qui énumère les tiers et
                  qui en oublie un est pire qu'une section absente. */}
              <tr>
                <td>Microsoft (Clarity)</td>
                <td>
                  Mesure d'audience sur les pages publiques, si vous l'acceptez
                </td>
                <td>Hors&nbsp;UE</td>
              </tr>
              {/* META EST ENTRÉ DANS LA LISTE LE 01/12/2026, avec le pixel publicitaire. */}
              <tr>
                <td>Meta (pixel Meta)</td>
                <td>
                  Mesure des publicités Facebook et Instagram sur les pages publiques, si vous l'acceptez
                </td>
                <td>Irlande, avec transferts hors&nbsp;UE</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          Les transferts hors Union européenne s'appuient sur les clauses
          contractuelles types de la Commission européenne, prévues aux contrats
          de sous-traitance de ces prestataires.
        </p>
        <p>
          Vos données ne sont utilisées par aucun de ces prestataires pour
          entraîner leurs modèles, conformément aux conditions applicables aux
          usages professionnels de leurs interfaces de programmation.
        </p>
      </section>

      <section className="legal__section">
        <h2>Combien de temps nous conservons</h2>

        <div className="legal__tableau">
          <table>
            <thead>
              <tr>
                <th>Donnée</th>
                <th>Durée</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Échanges verbatim des séances</td>
                <td><strong>12 mois</strong>, puis effacement automatique</td>
              </tr>
              <tr>
                <td>Fiches, évaluations, comptes rendus, progression</td>
                <td>Durée de vie du compte</td>
              </tr>
              <tr>
                <td>Compte parent et profils enfants</td>
                <td>Jusqu'à suppression par le parent</td>
              </tr>
              <tr>
                <td>Besoins particuliers et date de votre accord</td>
                <td>Tant qu'ils sont cochés&nbsp;; effacés dès que vous décochez</td>
              </tr>
              <tr>
                <td>Votre accord pour recevoir nos offres par e-mail</td>
                <td>
                  Envois arrêtés dès votre retrait. La date de votre accord et
                  celle de votre retrait sont gardées comme preuve tant que le
                  compte existe, puis effacées avec lui
                </td>
              </tr>
              <tr>
                <td>Rapports d'orientation</td>
                <td>Durée de vie du compte, comme les fiches et les comptes rendus</td>
              </tr>
              <tr>
                <td>Fichier du cours importé avec un contrôle (photo, PDF, Word, Excel, PowerPoint)</td>
                <td><strong>Une semaine après le contrôle</strong> (jamais moins d'une semaine après l'envoi), puis effacement du fichier&nbsp;; plus tôt si l'enfant le retire ou si le contrôle est supprimé. Non sauvegardé</td>
              </tr>
              <tr>
                <td>Contrôles passés et texte du cours importé avec eux</td>
                <td>Texte du cours et détail effacés <strong>un mois après le contrôle</strong> (deux sans bilan)&nbsp;; date, sujet et note gardés jusqu'au 1er août, puis suppression</td>
              </tr>
              <tr>
                <td>Pages d'un cours importé pour des fiches de révision</td>
                <td><strong>Le temps de créer les fiches</strong>, puis suppression automatique (24 heures au plus pour un cours jamais envoyé, ou dont les notions n'ont pas été choisies)</td>
              </tr>
              <tr>
                <td>Fiches de révision créées par votre enfant</td>
                <td>Jusqu'à ce qu'il les supprime, ou avec son profil</td>
              </tr>
              <tr>
                <td>Projet d'orientation</td>
                <td>Jusqu'à ce que la conseillère le remplace ou le retire, à la demande de l'enfant</td>
              </tr>
              <tr>
                <td>Enfant retiré du compte</td>
                <td>Archivé, puis anonymisé à la demande</td>
              </tr>
              <tr>
                <td>Pièces comptables</td>
                <td>10 ans (article L123-22 du Code de commerce)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          La distinction entre les deux premières lignes est volontaire. Les
          <strong> paroles</strong> échangées pendant un cours s'effacent au bout
          d'un an&nbsp;: elles n'ont pas à survivre à leur utilité. Les{' '}
          <strong>travaux</strong> qui en sortent — fiches, évaluations,
          progression — sont conservés tant que le compte existe, parce que le
          suivi d'une année sur l'autre est précisément ce que vous êtes venus
          chercher.
        </p>
      </section>

      <section className="legal__section">
        <h2>Retirer un enfant</h2>
        <p>
          Depuis votre espace, vous pouvez à tout moment&nbsp;:
        </p>
        <ul>
          <li>
            <strong>Retirer un enfant</strong> — son profil disparaît de votre
            espace, ses données sont conservées le temps que vous changiez
            d'avis.
          </li>
          <li>
            <strong>Effacer ses données</strong> — ses échanges, ses fiches,
            ses évaluations, son établissement, ses besoins particuliers, son
            projet et ses rapports d'orientation sont supprimés définitivement. Seule subsiste la
            trace anonyme du temps de cours consommé, nécessaire à la
            comptabilité.
          </li>
        </ul>
        <p>
          Cette seconde action est irréversible. Elle vous demande de taper le
          prénom de l'enfant pour confirmer&nbsp;: un clic malheureux ne doit pas
          détruire deux ans de travail.
        </p>
      </section>

      {/* CE QUE LA SUPPRESSION DE COMPTE EMPORTE, ET CE QU'ELLE LAISSE.
          Cette section manquait. Le mail de confirmation affirme « il ne reste
          rien » — c'est presque vrai, et « presque » n'est pas une formulation
          acceptable en matière de données personnelles. Ce qui subsiste est
          énuméré, avec sa raison d'être. */}
      <section className="legal__section">
        <h2>Supprimer votre compte</h2>
        <p>
          Depuis <strong>Mon compte&nbsp;› Mes informations</strong>, vous pouvez
          supprimer l'ensemble du compte. C'est définitif et immédiat&nbsp;: nous
          n'avons aucun moyen de revenir en arrière, y compris si vous nous le
          demandez.
        </p>
        <p>Sont effacés de nos serveurs&nbsp;:</p>
        <ul>
          <li>
            Les profils de vos enfants, leur âge, leur classe, leur établissement,
            leurs besoins particuliers, leur projet et leurs rapports
            d'orientation.
          </li>
          <li>
            Tous leurs cours et l'intégralité de ce qu'ils y ont écrit ou dit.
          </li>
          <li>
            Leurs évaluations, leurs copies, les comptes rendus de séance et
            leurs fiches de révision.
          </li>
          <li>Leur progression et leurs compétences acquises.</li>
          <li>Vos identifiants de connexion.</li>
        </ul>
        <p>
          Votre abonnement est résilié auprès de notre prestataire de paiement
          dans le même mouvement&nbsp;: aucun prélèvement ne peut survivre à la
          suppression du compte.
        </p>

        <h3>Ce qui subsiste, et pourquoi</h3>
        <ul>
          <li>
            <strong>Les factures déjà émises</strong> — le code de commerce nous
            impose de les conserver dix ans. Elles portent votre nom et le
            montant réglé, rien sur vos enfants.
          </li>
          <li>
            <strong>Une empreinte de votre adresse e-mail</strong>, si vous avez
            utilisé l'essai gratuit. Ce n'est pas votre adresse&nbsp;: c'est une
            suite de caractères calculée à partir d'elle, dont on ne peut pas
            revenir en arrière. Elle ne permet ni de vous contacter, ni de savoir
            qui vous êtes&nbsp;; elle sert uniquement à répondre à la question
            «&nbsp;cette adresse a-t-elle déjà bénéficié de l'essai&nbsp;?&nbsp;»
            si elle se réinscrit un jour. Sans elle, il suffirait de supprimer
            son compte et d'en recréer un pour obtenir des essais gratuits à
            l'infini. Cette conservation repose sur notre intérêt légitime à
            prévenir les abus, et se limite à cette seule empreinte.
          </li>
          <li>
            <strong>Le décompte anonyme du temps de cours consommé</strong>,
            nécessaire à notre comptabilité. Il n'est plus rattaché à aucun nom.
          </li>
          {/* LES SAUVEGARDES SONT LE TROU DE TOUTE PROMESSE D'EFFACEMENT, et
              celui qu'on oublie de déclarer. On ne retire pas une ligne d'une
              sauvegarde déjà chiffrée sans la rendre inutilisable : une copie de
              nuit expire, elle ne se retouche pas. Le dire vaut mieux que de
              laisser croire à un effacement plus absolu qu'il ne l'est. */}
          <li>
            <strong>
              Les sauvegardes chiffrées des quatre-vingt-dix derniers jours
            </strong>
            . Nous copions la base chaque nuit, chiffrée, pour pouvoir tout
            rétablir en cas de panne. Une copie de nuit ne se modifie
            pas&nbsp;: vos données y demeurent jusqu&apos;à son expiration, au
            plus tard trois mois après la suppression, puis elle est détruite.
            Elles ne sont ni consultées, ni exploitées&nbsp;; elles ne servent
            qu&apos;à remettre le service en marche.
          </li>
        </ul>
        <p>
          Si vous vous réinscrivez plus tard avec la même adresse, ce sera un
          compte entièrement neuf&nbsp;: rien de ce qui précède n'y sera
          rattaché, et nous n'aurons aucun moyen de retrouver l'ancien.
        </p>
      </section>

      <section className="legal__section">
        <h2>Vos droits</h2>
        <p>
          Vous disposez, pour vous comme pour vos enfants, d'un droit d'accès,
          de rectification, d'effacement, de limitation, d'opposition et de
          portabilité.
        </p>
        <p>
          Vous pouvez aussi <strong>retirer à tout moment votre accord</strong>{' '}
          aux offres par e-mail (lien de désinscription dans chaque e-mail, ou
          Mon compte&nbsp;› Paramètres&nbsp;› Mes courriels) et aux besoins
          particuliers (en décochant les cases). Le retrait vaut pour
          l'avenir&nbsp;; il ne change rien au reste du service.
        </p>
        <p>
          Écrivez à <a href="mailto:support@mimia.fr">support@mimia.fr</a>.
          Nous répondons sous un mois. Nous pourrons vous demander de confirmer
          votre identité&nbsp;: sans cette précaution, n'importe qui pourrait
          réclamer les données de vos enfants.
        </p>
        <p>
          Si notre réponse ne vous satisfait pas, vous pouvez saisir la
          Commission nationale de l'informatique et des libertés&nbsp;:{' '}
          <a href="https://www.cnil.fr" target="_blank" rel="noreferrer">www.cnil.fr</a>.
        </p>
      </section>

      {/* RÉÉCRITE LE 23/09/2026, EN MÊME TEMPS QUE L'ARRIVÉE DE CLARITY.
          Cette section affirmait « aucun cookie publicitaire ni de mesure
          d'audience » et « aucune bannière ne vous barre la route » : deux
          phrases devenues fausses le jour où l'outil de mesure se charge. Elle
          niait au passage le compteur de visites, qui existe depuis bien plus
          longtemps — décrit ici, au lieu d'être nié. Une page de confidentialité qui
          se trompe sur son propre site vaut moins que pas de page du tout. */}
      <section className="legal__section">
        <h2>Cookies, mesure d'audience et publicité</h2>

        <h3>Ce qui fait fonctionner le site</h3>
        <p>
          Votre session de connexion et vos préférences d'affichage (thème
          clair ou sombre, choix déjà faits) sont rangées sur votre appareil.
          Elles sont indispensables au service, ne partent vers aucun autre
          site, et sont à ce titre exemptées de consentement.
        </p>

        <h3>Le comptage des visites</h3>
        <p>
          Nous comptons combien de personnes passent sur les pages publiques.
          Pour cela, votre navigateur tire un numéro au sort et le garde&nbsp;;
          il nous l'envoie au plus une fois par heure. <strong>Aucun cookie</strong>,
          aucune page consultée, aucun référent, aucune adresse IP conservée. Ce
          numéro ne va nulle part ailleurs et disparaît au premier nettoyage de
          votre historique. Il nous dit «&nbsp;quarante personnes sont venues
          cette semaine&nbsp;», jamais qui, ni d'où.
        </p>

        <h3>Microsoft Clarity, si vous l'acceptez</h3>
        <p>
          Pour comprendre où l'on hésite et où l'on s'arrête sur les pages
          publiques, nous utilisons <strong>Microsoft Clarity</strong>. Il
          enregistre les parcours&nbsp;: déplacements de la souris, clics,
          défilement, pages vues. Il dépose deux cookies,{' '}
          <code>_clck</code> (un an) et <code>_clsk</code> (un jour), qui
          servent à relier les pages d'une même visite.
        </p>
        <p>
          <strong>Il ne se charge qu'après votre accord</strong>, demandé par le
          bandeau à votre arrivée, et jamais si vous refusez. Surtout&nbsp;: il
          ne fonctionne que sur les pages publiques — accueil, tarifs, avis,
          pages légales et page de création de compte (auth.mimia.fr), où
          votre réponse est retrouvée grâce au cookie{' '}
          <code>mimia-consentement</code> (six mois), qui ne retient que ce
          choix. <strong>Il est absent de l'espace connecté</strong>, et
          donc de toutes les séances&nbsp;: ni le dialogue avec le professeur,
          ni le tableau, ni les copies, ni les prénoms des enfants ne sont vus
          par cet outil. Aucune séance n'est enregistrée.
        </p>
        <p>
          Microsoft est établi hors de l'Union européenne&nbsp;; le transfert
          s'appuie sur les clauses contractuelles types, comme pour nos autres
          prestataires.
        </p>

        {/* AJOUTÉ LE 01/12/2026 avec le pixel Meta : une finalité de plus, avec sa propre réponse dans le bandeau. */}
        <h3>Le pixel Meta, si vous acceptez la publicité</h3>
        <p>
          Pour savoir quelles publicités Facebook et Instagram vous ont fait
          connaître Mimia, nous utilisons le <strong>pixel Meta</strong>. Il
          signale à Meta les pages publiques que vous visitez et le moment où
          vous partez créer un compte parent. Il dépose deux cookies,{' '}
          <code>_fbp</code> et <code>_fbc</code> (trois mois), qui permettent à
          Meta de relier votre visite à une publicité vue sur ses services.
        </p>
        <p>
          C'est une réponse à part dans le bandeau&nbsp;: vous pouvez accepter
          la mesure d'audience et refuser la publicité, ou l'inverse.{' '}
          <strong>Le pixel ne se charge qu'après votre accord</strong> et ne
          fonctionne que sur les pages publiques. Il ne reçoit ni votre nom, ni
          votre adresse électronique, ni rien de ce qui se passe dans l'espace
          connecté. Les données sont traitées par Meta Platforms Ireland, avec
          des transferts possibles hors de l'Union européenne encadrés par les
          clauses contractuelles types.
        </p>
        {/* AJOUTÉ LE 01/12/2026 : l'essai et l'abonnement signalés par notre serveur (API Conversions). */}
        <p>
          Si vous avez accepté la publicité, nous signalons aussi à Meta, depuis
          notre serveur, le début de votre essai gratuit et la souscription d'un
          abonnement, avec son montant. Seuls l'identifiant du pixel déposé dans
          votre navigateur et le type de navigateur accompagnent ce
          signalement&nbsp;: <strong>jamais votre nom, votre adresse ni rien
          concernant vos enfants</strong>. Cet identifiant est conservé au plus
          quatre-vingt-dix jours, puis effacé.
        </p>

        <h3>Revenir sur votre choix</h3>
        <p>
          À tout moment, le lien <strong>«&nbsp;Cookies&nbsp;»</strong> en bas de
          chaque page rouvre le bandeau&nbsp;: accepter après avoir refusé, ou
          refuser après avoir accepté, pour chaque usage séparément. Un refus
          efface les cookies concernés et arrête l'outil. Effacer les données du site depuis votre navigateur
          revient au même, à ceci près que la question vous sera reposée.
        </p>
      </section>

      <section className="legal__section">
        <h2>Sécurité</h2>
        <p>
          Les échanges avec le site sont chiffrés. Les mots de passe ne sont
          jamais stockés en clair. L'accès aux données d'un enfant est réservé au
          parent qui l'a inscrit&nbsp;: aucune famille ne peut voir les données
          d'une autre.
        </p>
        <p>
          Si vous constatez une faille, écrivez-nous plutôt que de la publier —
          nous la traiterons vite et sans hostilité.
        </p>
      </section>
    </article>
  );
}
