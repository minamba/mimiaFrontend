/**
 * UNE PHRASE DE DISCUSSION N'EST PAS UNE LIGNE DE COPIE.
 *
 * POURQUOI CE FICHIER EXISTE
 * --------------------------
 * Relevé par Adam le 22/11/2026 (#58, commentaire 34) : pendant une dictée au
 * clavier, le panneau « Ta copie » était ouvert (« sac », « x », « y » déjà
 * validés). Il a tapé « Je voudrais écouter une petite histoire… » pour
 * parler au professeur. Entrée l'a AJOUTÉE À LA COPIE au lieu de l'envoyer, et
 * « Rendre ma copie » l'a fait partir avec le marqueur de copie rendue. La
 * phrase s'est retrouvée archivée comme copie de dictée — et le professeur l'a
 * lue comme une demande de l'élève au milieu de la correction.
 *
 * Tant que le panneau est ouvert, Entrée valide une ligne : c'est voulu, le
 * professeur doit se taire pendant qu'on écrit. Mais l'écran SAIT ce qui a été
 * dicté. Une ligne qui n'en reprend presque aucun mot, et qui fait une vraie
 * phrase, n'est pas une ligne de copie : c'est l'élève qui parle. Elle part au
 * professeur comme un message ordinaire, et la copie reste intacte.
 *
 * PRUDENT PAR CONSTRUCTION. Une copie très fautive reste une copie : les mots
 * sont comparés « à une ou deux lettres près », les mots outils ne comptent
 * pas, et une ligne de moins de trois mots (un mot de dictée de mots, « x »,
 * « les chats ») est TOUJOURS une ligne de copie. Sans texte dicté connu, seuls
 * les débuts de phrase qui s'adressent sans aucun doute au professeur
 * (« je voudrais… », « tu peux… », « est-ce que… ») sont reconnus.
 */

/** Le texte réduit à ses mots nus : sans accents, sans ponctuation, en bas de casse. */
function mots(texte) {
  return (texte ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

/**
 * Les mots qui ne disent rien du texte : ils sont dans toutes les phrases,
 * dictées ou non. Les compter ferait ressembler n'importe quelle phrase à
 * n'importe quelle dictée.
 */
const MOTS_OUTILS = new Set([
  'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'au', 'aux',
  'et', 'ou', 'a', 'en', 'dans', 'sur', 'sous', 'pour', 'par', 'avec', 'sans',
  'je', 'j', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  'me', 'm', 'te', 't', 'se', 's', 'ne', 'n', 'pas', 'plus', 'que', 'qu', 'qui',
  'ce', 'c', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses',
  'est', 'es', 'suis', 'sont', 'y',
]);

/** Distance d'édition, bornée : au-delà de `max`, la valeur exacte n'importe plus. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i += 1) {
    const courante = [i];
    let minimum = i;

    for (let j = 1; j <= b.length; j += 1) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      courante[j] = Math.min(precedente[j] + 1, courante[j - 1] + 1, precedente[j - 1] + cout);
      minimum = Math.min(minimum, courante[j]);
    }

    if (minimum > max) return max + 1;
    precedente = courante;
  }

  return precedente[b.length];
}

/**
 * Le mot de l'élève est-il un mot dicté, fautes comprises ?
 *
 * Une lettre d'écart jusqu'à cinq lettres (« cha » pour « chat », « dor »
 * pour « dort »), deux au-delà (« souvrirent » pour « s'ouvrirent ») : ce sont
 * les fautes d'une copie, pas un autre mot.
 */
function estUnMotDicte(mot, dictes) {
  if (dictes.has(mot)) return true;

  const tolerance = mot.length <= 5 ? 1 : 2;
  for (const dicte of dictes) {
    if (distance(mot, dicte, tolerance) <= tolerance) return true;
  }
  return false;
}

/**
 * Ce qui ouvre, à coup sûr, une phrase adressée au professeur. Ne sert QUE
 * lorsque le texte dicté est inconnu de l'écran (copie restaurée après un
 * rechargement, dictée pas encore arrivée) — ou pour confirmer un cas limite.
 */
const ADRESSE_AU_PROFESSEUR = new RegExp(
  '^\\s*(?:'
  + "je\\s+(?:voudrais|veux|voulais|peux|comprends|n['’]?ai\\s+pas|ne\\s+comprends|sais\\s+pas|ne\\s+sais|suis\\s+perdu|ai\\s+fini|ai\\s+pas\\s+compris)"
  + "|j['’]\\s*(?:ai\\s+fini|ai\\s+pas\\s+compris|ai\\s+une\\s+question|arrive\\s+pas|comprends\\s+pas)"
  + '|tu\\s+(?:peux|pourrais|veux)|peux[- ]tu|pourrais[- ]tu|est[- ]ce\\s+qu'
  + "|on\\s+(?:peut|pourrait|fait|arr[eê]te)|c['’]\\s*est\\s+quoi|qu['’]\\s*est[- ]ce"
  + '|(?:re)?dis[- ]moi|raconte|r[eé]p[eè]te|attends|arr[eê]te|stop|aide[- ]moi|explique'
  + ')',
  'i',
);

/**
 * La ligne tapée pendant une dictée au clavier est-elle une phrase de
 * DISCUSSION, et non une ligne de copie ?
 *
 * @param {string} ligne      ce que l'élève vient de taper
 * @param {string} texteDicte ce qui a été dicté depuis le début de la dictée
 *                            (vide ou absent s'il est inconnu)
 */
export function estUnMessagePourLeProfesseur(ligne, texteDicte) {
  const siens = mots(ligne);

  // Trois mots au moins : un mot isolé, deux mots, c'est de la copie — même
  // « x » ou « y ». Rien de ce que l'élève tape pour sa copie ne doit partir.
  if (siens.length < 3) return false;

  const pleins = siens.filter((m) => !MOTS_OUTILS.has(m));
  const adresse = ADRESSE_AU_PROFESSEUR.test(ligne ?? '');

  const dictes = new Set(mots(texteDicte).filter((m) => !MOTS_OUTILS.has(m)));

  // SANS TEXTE DICTÉ CONNU, ON NE DEVINE PAS : seule une phrase qui s'adresse
  // sans aucun doute au professeur quitte la copie.
  if (dictes.size === 0) return adresse && pleins.length >= 2;

  if (pleins.length < 2) return false;

  const repris = pleins.filter((m) => estUnMotDicte(m, dictes)).length;

  // MOINS D'UN TIERS DES MOTS PLEINS VIENT DE LA DICTÉE : ce n'est pas elle.
  // Une copie, même très fautive, en reprend presque tous les mots.
  if (repris * 3 < pleins.length) return true;

  // CAS LIMITE : une phrase qui s'adresse au professeur et ne reprend pas la
  // moitié de la dictée (« je voudrais écouter le petit chat » pendant « Le
  // petit chat dort ») reste un message.
  return adresse && repris * 2 < pleins.length;
}

/**
 * « RENDRE MA COPIE » : ce qui part comme copie, et ce qui n'en est pas.
 *
 * Les lignes déjà validées sont la copie (Entrée a déjà fait le tri). Ce qui
 * reste dans le champ n'y est ajouté que s'il RESSEMBLE à la copie — sinon
 * c'est un message pour le professeur, qui ne doit jamais partir avec le
 * marqueur de copie rendue.
 *
 * @returns {{ copie: string[], message: string }} `message` vide s'il n'y en a pas
 */
export function partagerLeRendu(lignes, reste, texteDicte) {
  const copie = (lignes ?? []).map((l) => (l ?? '').trim()).filter(Boolean);
  const derniere = (reste ?? '').trim();

  if (!derniere) return { copie, message: '' };

  if (estUnMessagePourLeProfesseur(derniere, texteDicte)) return { copie, message: derniere };

  return { copie: [...copie, derniere], message: '' };
}
