/** Bouton retour d'Android (et glisser du bord gauche sur iOS) : ce qu'il fait selon l'écran (logique pure, testée). */
export type ActionRetour = 'quitter' | 'echap' | 'precedent' | 'titre';

export interface EtatRetour {
  /** Écran affiché : 'jeu' (une bataille), 'titre', ou un écran de menu (campagne, briefing, résultats…). */
  ecran: 'jeu' | 'titre' | 'menu';
  /** L'écran de menu a un écran précédent (son bouton Retour, comme Échap). */
  precedent: boolean;
}

/**
 * En bataille, comme Échap : annule le mode en cours, puis la sélection, puis ouvre ou ferme la
 * pause (la bataille n'est jamais quittée par mégarde). Sur un menu, l'écran précédent, sinon le
 * titre. Seul l'écran titre ferme l'appli.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  if (e.ecran === 'jeu') return 'echap';
  if (e.ecran === 'titre') return 'quitter';
  return e.precedent ? 'precedent' : 'titre';
}
