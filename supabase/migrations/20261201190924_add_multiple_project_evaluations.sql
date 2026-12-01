/*
# Add multiple evaluator evaluations without changing historical evaluations

1. Summary
- Adds a separate evaluation record for each project and evaluator pair.
- Keeps all existing evaluation columns on `projects` unchanged for historical compatibility.
- Computes a consolidated average on `projects` whenever an evaluator submits or updates an individual evaluation.

2. New Tables
- `project_evaluations`
- `id`: unique individual evaluation identifier.
- `project_id`: evaluated project reference.
- `evaluator_id`: evaluator profile that owns the evaluation.
- `evaluation_scores`: JSON object containing one score per criterion.
- `evaluation_comments`: JSON object containing one comment per criterion.
- `total_score`: evaluator's weighted total score.
- `evaluation_notes`: evaluator's overall notes.
- `recommended_status`: evaluator's recommendation.
- `submitted_at`: set when the evaluator submits the evaluation; null for a draft.
- `created_at`, `updated_at`: audit timestamps.

3. Modified Tables
- `programs`
- Adds `min_evaluations`, the minimum number of submitted evaluations required before a project is considered ready for a final decision.
- `projects`
- Adds `evaluation_count`, `average_evaluation_scores`, `average_evaluation_score`, and `evaluation_summary_updated_at` for the consolidated result.
- Existing evaluation columns are preserved and are not rewritten by this migration.

4. Security
- Enables RLS on `project_evaluations`.
- Evaluators can read only their own evaluations for assigned projects.
- Administrators and managers can read evaluations for all projects they already manage.
- Direct evaluator table writes are denied; evaluators save through a security-definer function that derives the evaluator from the authenticated session and verifies the assignment.
- The save function is executable only by authenticated users.
- Grants are limited to the roles and operations used by the application.

5. Important Notes
- One evaluator can have at most one evaluation per project.
- Only submitted evaluations are included in consolidated averages.
- Existing single-evaluation data remains available exactly as before.
- Consolidated fields are additive and can be used by new reports without breaking old reports.
*/

CREATE TABLE IF NOT EXISTS public.project_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  evaluator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  evaluation_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluation_comments jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_score numeric(8,2),
  evaluation_notes text,
  recommended_status text,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_evaluations_project_evaluator_key UNIQUE (project_id, evaluator_id),
  CONSTRAINT project_evaluations_scores_object_check CHECK (jsonb_typeof(evaluation_scores) = 'object'),
  CONSTRAINT project_evaluations_comments_object_check CHECK (jsonb_typeof(evaluation_comments) = 'object'),
  CONSTRAINT project_evaluations_total_score_check CHECK (total_score IS NULL OR total_score >= 0),
  CONSTRAINT project_evaluations_recommended_status_check CHECK (
    recommended_status IS NULL
    OR recommended_status IN ('pre_selected', 'selected', 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS project_evaluations_project_id_idx
  ON public.project_evaluations (project_id);

CREATE INDEX IF NOT EXISTS project_evaluations_evaluator_id_idx
  ON public.project_evaluations (evaluator_id);

CREATE INDEX IF NOT EXISTS project_evaluations_submitted_at_idx
  ON public.project_evaluations (project_id, submitted_at)
  WHERE submitted_at IS NOT NULL;

ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS min_evaluations integer NOT NULL DEFAULT 1;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS evaluation_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS average_evaluation_scores jsonb,
  ADD COLUMN IF NOT EXISTS average_evaluation_score numeric(8,2),
  ADD COLUMN IF NOT EXISTS evaluation_summary_updated_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'programs_min_evaluations_check'
      AND conrelid = 'public.programs'::regclass
  ) THEN
    ALTER TABLE public.programs
      ADD CONSTRAINT programs_min_evaluations_check CHECK (min_evaluations >= 1);
  END IF;
END $$;

ALTER TABLE public.project_evaluations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.project_evaluations FROM anon;
REVOKE ALL ON public.project_evaluations FROM authenticated;
GRANT SELECT ON public.project_evaluations TO authenticated;

DROP POLICY IF EXISTS "Evaluators and managers can read project evaluations" ON public.project_evaluations;
CREATE POLICY "Evaluators and managers can read project evaluations"
ON public.project_evaluations FOR SELECT
TO authenticated
USING (
  public.is_admin_or_manager()
  OR evaluator_id IN (
    SELECT profile.id
    FROM public.profiles profile
    WHERE profile.auth_user_id = auth.uid()
      AND profile.role = 'evaluator'::user_role
      AND profile.is_active = true
  )
);

DROP POLICY IF EXISTS "Project evaluations cannot be inserted directly" ON public.project_evaluations;
CREATE POLICY "Project evaluations cannot be inserted directly"
ON public.project_evaluations FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Project evaluations cannot be updated directly" ON public.project_evaluations;
CREATE POLICY "Project evaluations cannot be updated directly"
ON public.project_evaluations FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Project evaluations cannot be deleted directly" ON public.project_evaluations;
CREATE POLICY "Project evaluations cannot be deleted directly"
ON public.project_evaluations FOR DELETE
TO authenticated
USING (false);

CREATE OR REPLACE FUNCTION public.refresh_project_evaluation_summary(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evaluation_count integer;
  v_average_scores jsonb;
  v_average_score numeric(8,2);
BEGIN
  SELECT count(*)::integer, round(avg(total_score), 2)
  INTO v_evaluation_count, v_average_score
  FROM public.project_evaluations
  WHERE project_id = p_project_id
    AND submitted_at IS NOT NULL;

  SELECT COALESCE(jsonb_object_agg(criterion_key, round(average_score, 2)), '{}'::jsonb)
  INTO v_average_scores
  FROM (
    SELECT criterion_key, avg(score) AS average_score
    FROM (
      SELECT scores.key AS criterion_key, scores.value::numeric AS score
      FROM public.project_evaluations evaluation
      CROSS JOIN LATERAL jsonb_each_text(evaluation.evaluation_scores) scores
      WHERE evaluation.project_id = p_project_id
        AND evaluation.submitted_at IS NOT NULL
    ) score_rows
    GROUP BY criterion_key
  ) criterion_averages;

  UPDATE public.projects
  SET evaluation_count = COALESCE(v_evaluation_count, 0),
      average_evaluation_scores = v_average_scores,
      average_evaluation_score = v_average_score,
      evaluation_summary_updated_at = now(),
      updated_at = now()
  WHERE id = p_project_id;
END;
$$;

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
    FROM public.projects project_row
    JOIN public.program_evaluators assignment
      ON assignment.program_id = project_row.program_id
     AND assignment.evaluator_id = v_evaluator_id
    WHERE project_row.id = p_project_id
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

REVOKE EXECUTE ON FUNCTION public.refresh_project_evaluation_summary(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.save_project_evaluation(uuid, jsonb, jsonb, numeric, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_project_evaluation(uuid, jsonb, jsonb, numeric, text, text, boolean) TO authenticated;