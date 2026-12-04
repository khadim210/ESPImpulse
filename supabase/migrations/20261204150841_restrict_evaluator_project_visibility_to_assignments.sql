/*
# Restreindre la visibilité des dossiers aux évaluateurs affectés

1. Résumé
- Un évaluateur ne voit plus automatiquement tous les dossiers de ses programmes : il ne voit désormais que les dossiers qui lui sont explicitement affectés via `project_evaluator_assignments`.
- Les administrateurs, gestionnaires, partenaires et porteurs de projet ne sont pas concernés : leurs politiques de lecture restent inchangées.

2. Politique modifiée
- `projects` : remplacement de la politique de lecture « Evaluators can read assigned projects » (basée sur `program_evaluators`) par « Evaluators can read assigned project dossiers » basée sur l'affectation au dossier.

3. Impact applicatif
- L'interface évaluateur (page Évaluation) n'affichera que les dossiers affectés, conformément à la règle produit validée.
- Les dossiers non affectés resteront visibles aux administrateurs et gestionnaires comme avant.

4. Notes importantes
- Migration additive : aucune donnée n'est modifiée.
- Réversible : recréer l'ancienne politique au besoin.
*/

DROP POLICY IF EXISTS "Evaluators can read assigned projects" ON public.projects;

CREATE POLICY "Evaluators can read assigned project dossiers"
ON public.projects FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.project_evaluator_assignments assignment
    JOIN public.profiles evaluator
      ON evaluator.id = assignment.evaluator_id
    WHERE assignment.project_id = projects.id
      AND evaluator.auth_user_id = auth.uid()
      AND evaluator.role = 'evaluator'::user_role
      AND evaluator.is_active = true
  )
);