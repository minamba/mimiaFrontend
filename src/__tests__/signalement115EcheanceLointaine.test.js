/**
 * SIGNALEMENT #115 (30/11/2026) — UN ÉLÈVE BLOQUÉ « TOUTES TES HEURES DU MOIS » APRÈS 5 SÉANCES.
 *
 * Compte « offert à vie » : l'échéance envoyée par le serveur ≈ 990 870 min, soit ≈ 5,9e10 ms. setTimeout
 * déborde au-delà de 2^31-1 ms et se déclenche AUSSITÔT : Chat coupait la séance dès le 1er tour et appelait
 * `fin-forfait`, qui décomptait tout le reste du forfait à l'enfant.
 */

import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '..', 'components', 'Chat.js'), 'utf8');

describe('#115 — échéance lointaine', () => {
  it('cause : setTimeout au-delà de 2^31-1 ms se déclenche aussitôt (comportement des navigateurs et de node)', async () => {
    const avertir = process.emitWarning;
    process.emitWarning = () => {};
    try {
      const declenche = await new Promise((resolve) => {
        const t = setTimeout(() => resolve(true), 990870 * 60 * 1000);
        setTimeout(() => { clearTimeout(t); resolve(false); }, 200);
      });
      expect(declenche).toBe(true);
    } finally {
      process.emitWarning = avertir;
    }
  });

  it('Chat n\'arme aucun minuteur de coupure au-delà du délai maximal de setTimeout', () => {
    expect(source).toMatch(/const DELAI_MAX_MINUTEUR = 2147483647;/);
    const bloc = source.slice(source.indexOf('const delai = echeance.le'), source.indexOf('const minuteur = setTimeout(couper, delai)'));
    expect(bloc).toMatch(/if \(delai > DELAI_MAX_MINUTEUR\) return undefined;/);
    // La garde est AVANT le minuteur, et après la coupure immédiate d'une échéance déjà passée.
    expect(bloc.indexOf('couper();')).toBeLessThan(bloc.indexOf('DELAI_MAX_MINUTEUR'));
  });
});
