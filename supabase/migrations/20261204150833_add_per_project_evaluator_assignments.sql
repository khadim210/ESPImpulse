/*
# Préparation - Évaluation : affectation des dossiers aux évaluateurs

1. Résumé
- Permet à l'administrateur et au gestionnaire d'affecter, soumission par soumission, des évaluateurs choisis parmi les évaluateurs du programme.
- Renforce la confidentialité : un évaluateur ne voit et ne peut évaluer que les dossiers qui lui sont affectés.
- Le nombre minimal d'évaluations reste défini au niveau du programme (colonne existante `programs.min_evaluations`) et s'applique à tous les dossiers du programme.

2. Nouvelle table
- `project_evaluator_assignments`
- `id` : identifiant unique de l'affectation.
- `project_id` : dossier (soumission) concerné, suppression en cascade avec le projet.
- `evaluator_id` : profil de l'évaluateur affecté, suppression en cascade avec le profil.
- `assigned_by` : identifiant de session de l'administrateur/gestionnaire ayant affecté (rempli par la base, non modifiable par le client).
- `created_at` : date d'affectation.
- Contrainte d'unicité (projet, évaluateur) : impossible d'affecter deux fois le même évaluateur au même dossier.
- Index sur `project_id` et `evaluator_id` pour des lectures rapides.

3. Fonctions sécurisées (exécutées côté base, dérivent l'acteur de la session)
- `assign_project_evaluator(p_project_id, p_evaluator_id)` : affecte un évaluateur actif de rôle « évaluateur » au dossier ; vérifie que l'appelant est admin/gestionnaire, que le dossier existe, et que l'évaluateur est déjà désigné sur le programme du dossier.
- `unassign_project_evaluator(p_assignment_id)` : retire une affectation ; vérifie que l'appelant est admin/gestionnaire.
- Les deux fonctions sont réservées aux utilisateurs authentifiés (exécution retirée à public/anon).

4. Évolution de `save_project_evaluation`
- La vérification d'affectation passe du niveau programme au niveau dossier : la fonction n'accepte désormais l'évaluation que si l'évaluateur figure dans `project_evaluator_assignments` pour ce dossier. Les évaluateurs non affectés ne peuvent plus enregistrer d'évaluation sur un dossier.

5. Sécurité (RLS et grants)
- RLS activée sur `project_evaluator_assignments`.
- SELECT : administrateurs/gestionnaires voient tout ; un évaluateur ne voit que ses propres affectations.
- INSERT/UPDATE/DELETE directs refusés (WITH CHECK/USING false) : toute écriture passe par les fonctions sécurisées ci-dessus.
- GRANT SELECT à `authenticated` uniquement ; fonctions réservées à `authenticated`.

6. Notes importantes
- Aucune donnée existante n'est modifiée ou supprimée ; la table est vide à la création.
- Les affectations au niveau programme (`program_evaluators`) restent la réserve d'évaluateurs parmi laquelle choisir ; elles ne donnent plus seules le droit d'évaluer un dossier.
- Le cumul et les moyennes consolidées par projet ne changent pas.
*/

CREATE TABLE IF NOT EXISTS public.project_evaluator_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  evaluator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_evaluator_assignments_project_evaluator_key UNIQUE (project_id, evaluator_id)
);

CREATE INDEX IF NOT EXISTS project_evaluator_assignments_project_id_idx
  ON public.project_evaluator_assignments (project_id);

CREATE INDEX IF NOT EXISTS project_evaluator_assignments_evaluator_id_idx
  ON public.project_evaluator_assignments (evaluator_id);

ALTER TABLE public.project_evaluator_assignments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.project_evaluator_assignments FROM anon;
REVOKE ALL ON public.project_evaluator_assignments FROM authenticated;
GRANT SELECT ON public.project_evaluator_assignments TO authenticated;

DROP POLICY IF EXISTS "Admins and managers read all assignments" ON public.project_evaluator_assignments;
CREATE POLICY "Admins and managers read all assignments"
ON public.project_evaluator_assignments FOR SELECT
TO authenticated
USING (public.is_admin_or_manager());

DROP POLICY IF EXISTS "Evaluators read own assignments" ON public.project_evaluator_assignments;
CREATE POLICY "Evaluators read own assignments"
ON public.project_evaluator_assignments FOR SELECT
TO authenticated
USING (
  evaluator_id IN (
    SELECT profile.id
    FROM public.profiles profile
    WHERE profile.auth_user_id = auth.uid()
      AND profile.role = 'evaluator'::user_role
      AND profile.is_active = true
  )
);

DROP POLICY IF EXISTS "Assignments cannot be inserted directly" ON public.project_evaluator_assignments;
CREATE POLICY "Assignments cannot be inserted directly"
ON public.project_evaluator_assignments FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Assignments cannot be updated directly" ON public.project_evaluator_assignments;
CREATE POLICY "Assignments cannot be updated directly"
ON public.project_evaluator_assignments FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Assignments cannot be deleted directly" ON public.project_evaluator_assignments;
CREATE POLICY "Assignments cannot be deleted directly"
ON public.project_evaluator_assignments FOR DELETE
TO authenticated
USING (false);

CREATE OR REPLACE FUNCTION public.assign_project_evaluator(
  p_project_id uuid,
  p_evaluator_id uuid
)
RETURNS public.project_evaluator_assignments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assignment public.project_evaluator_assignments;
BEGIN
  IF NOT public.is_admin_or_manager() THEN
    RAISE EXCEPTION 'Only administrators and managers can assign evaluators to projects';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.projects WHERE id = p_project_id
  ) THEN
    RAISE EXCEPTION 'Project not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles evaluator
    JOIN public.program_evaluators program_assignment
      ON program_assignment.evaluator_id = evaluator.id
    JOIN public.projects project_row
      ON project_row.program_id = program_assignment.program_id
    WHERE project_row.id = p_project_id
      AND evaluator.id = p_evaluator_id
      AND evaluator.role = 'evaluator'::user_role
      AND evaluator.is_active = true
  ) THEN
    RAISE EXCEPTION 'Evaluator must be an active evaluator designated on the project program';
  END IF;

  INSERT INTO public.project_evaluator_assignments (project_id, evaluator_id)
  VALUES (p_project_id, p_evaluator_id)
  ON CONFLICT (project_id, evaluator_id) DO NOTHING
  RETURNING * INTO v_assignment;

  IF v_assignment IS NULL THEN
    SELECT * INTO v_assignment
    FROM public.project_evaluator_assignments
    WHERE project_id = p_project_id AND evaluator_id = p_evaluator_id;
  END IF;

  RETURN v_assignment;
END;
$$;

CREATE OR REPLACE FUNCTION public.unassign_project_evaluator(
  p_assignment_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_or_manager() THEN
    RAISE EXCEPTION 'Only administrators and managers can remove evaluator assignments';
  END IF;

  DELETE FROM public.project_evaluator_assignments
  WHERE id = p_assignment_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assign_project_evaluator(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.unassign_project_evaluator(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_project_evaluator(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unassign_project_evaluator(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_project_evaluation(
  p_project_id uuid,
  p_evaluation_scores jsonb,
  p_evaluation_comments jsonb,
  p_total_score numeric,
  p_evaluation_notes text,
  p_recommended_status text,
  p_submit boolean
)
RETURNS public.project_evaluations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evaluator_id uuid;
  v_evaluation public.project_evaluations;
BEGIN
  SELECT profile.id
  INTO v_evaluator_id
  FROM public.profiles profile
  WHERE profile.auth_user_id = auth.uid()
    AND profile.role = 'evaluator'::user_role
    AND profile.is_active = true;

  IF v_evaluator_id IS NULL THEN
    RAISE EXCEPTION 'Only active evaluators can save individual evaluations';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.project_evaluator_assignments assignment
    WHERE assignment.project_id = p_project_id
      AND assignment.evaluator_id = v_evaluator_id
  ) THEN
    RAISE EXCEPTION 'Evaluator is not assigned to this project';
  END IF;

  IF jsonb_typeof(p_evaluation_scores) <> 'object'
     OR jsonb_typeof(p_evaluation_comments) <> 'object' THEN
    RAISE EXCEPTION 'Evaluation scores and comments must be JSON objects';
  END IF;

  IF p_total_score IS NOT NULL AND p_total_score < 0 THEN
    RAISE EXCEPTION 'Evaluation score must be positive';
  END IF;

  IF p_recommended_status IS NOT NULL
     AND p_recommended_status NOT IN ('pre_selected', 'selected', 'rejected') THEN
    RAISE EXCEPTION 'Invalid evaluation recommendation';
  END IF;

  IF p_submit AND p_total_score IS NULL THEN
    RAISE EXCEPTION 'A submitted evaluation must have a total score';
  END IF;

  INSERT INTO public.project_evaluations (
    project_id,
    evaluator_id,
    evaluation_scores,
    evaluation_comments,
    total_score,
    evaluation_notes,
    recommended_status,
    submitted_at,
    updated_at
  )
  VALUES (
    p_project_id,
    v_evaluator_id,
    p_evaluation_scores,
    p_evaluation_comments,
    p_total_score,
    p_evaluation_notes,
    p_recommended_status,
    CASE WHEN p_submit THEN now() ELSE NULL END,
    now()
  )
  ON CONFLICT (project_id, evaluator_id)
  DO UPDATE SET
    evaluation_scores = EXCLUDED.evaluation_scores,
    evaluation_comments = EXCLUDED.evaluation_comments,
    total_score = EXCLUDED.total_score,
    evaluation_notes = EXCLUDED.evaluation_notes,
    recommended_status = EXCLUDED.recommended_status,
    submitted_at = EXCLUDED.submitted_at,
    updated_at = now()
  RETURNING * INTO v_evaluation;

  PERFORM public.refresh_project_evaluation_summary(p_project_id);
  RETURN v_evaluation;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_project_evaluation(uuid, jsonb, jsonb, numeric, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_project_evaluation(uuid, jsonb, jsonb, numeric, text, text, boolean) TO authenticated;