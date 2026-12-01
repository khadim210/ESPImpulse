/*
# Create program evaluator assignments

1. Summary
- Adds a durable assignment table connecting evaluation programs to evaluator profiles.
- Allows administrators and managers to designate active evaluator profiles for a program.
- Allows an evaluator to read only the assignments that belong to them.
- Allows an evaluator to read projects from programs assigned to them.
- Adds a protected database operation for saving evaluation results without granting evaluators unrestricted project updates.

2. New Tables
- `program_evaluators`
- `id`: unique assignment identifier.
- `program_id`: assigned program reference.
- `evaluator_id`: evaluator profile reference.
- `assigned_by`: authenticated account that created the assignment.
- `created_at`: assignment creation timestamp.

3. Modified Tables
- `projects`: adds a SELECT policy for evaluators assigned to the project's program.

4. Security
- Enables RLS on `program_evaluators`.
- Administrators and managers can create, update, and delete assignments.
- Evaluators can read only their own assignments.
- Evaluators can read only projects belonging to programs assigned to them.
- Evaluators save results through `submit_project_evaluation`, which checks the current session and assignment before changing evaluation fields.
- The evaluator assignment table is not exposed to anonymous users.

5. Important Notes
- Assignments are unique per program and evaluator.
- The assignment creator is filled from the authenticated session and cannot be supplied through the insert grant.
- Existing administrator and manager project access remains unchanged.
*/

CREATE TABLE IF NOT EXISTS public.program_evaluators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  evaluator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_evaluators_program_evaluator_key UNIQUE (program_id, evaluator_id)
);

CREATE INDEX IF NOT EXISTS program_evaluators_evaluator_id_idx
  ON public.program_evaluators (evaluator_id);

CREATE INDEX IF NOT EXISTS program_evaluators_program_id_idx
  ON public.program_evaluators (program_id);

ALTER TABLE public.program_evaluators ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.program_evaluators FROM anon;
REVOKE ALL ON public.program_evaluators FROM authenticated;
GRANT SELECT, DELETE ON public.program_evaluators TO authenticated;
GRANT INSERT (program_id, evaluator_id) ON public.program_evaluators TO authenticated;

DROP POLICY IF EXISTS "Admins and managers can read evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can read evaluator assignments"
ON public.program_evaluators FOR SELECT
TO authenticated
USING (
  public.is_admin_or_manager()
  OR evaluator_id IN (
    SELECT p.id
    FROM public.profiles p
    WHERE p.auth_user_id = auth.uid()
      AND p.role = 'evaluator'::user_role
      AND p.is_active = true
  )
);

DROP POLICY IF EXISTS "Admins and managers can create evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can create evaluator assignments"
ON public.program_evaluators FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin_or_manager()
  AND evaluator_id IN (
    SELECT p.id
    FROM public.profiles p
    WHERE p.role = 'evaluator'::user_role
      AND p.is_active = true
  )
  AND assigned_by = auth.uid()
);

DROP POLICY IF EXISTS "Admins and managers can update evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can update evaluator assignments"
ON public.program_evaluators FOR UPDATE
TO authenticated
USING (public.is_admin_or_manager())
WITH CHECK (public.is_admin_or_manager());

DROP POLICY IF EXISTS "Admins and managers can delete evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can delete evaluator assignments"
ON public.program_evaluators FOR DELETE
TO authenticated
USING (public.is_admin_or_manager());

DROP POLICY IF EXISTS "Evaluators can read assigned projects" ON public.projects;
CREATE POLICY "Evaluators can read assigned projects"
ON public.projects FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.program_evaluators pe
    JOIN public.profiles evaluator ON evaluator.id = pe.evaluator_id
    WHERE pe.program_id = projects.program_id
      AND evaluator.auth_user_id = auth.uid()
      AND evaluator.role = 'evaluator'::user_role
      AND evaluator.is_active = true
  )
);

CREATE OR REPLACE FUNCTION public.submit_project_evaluation(
  p_project_id uuid,
  p_evaluation_scores jsonb,
  p_evaluation_comments jsonb,
  p_total_evaluation_score integer,
  p_evaluation_notes text,
  p_recommended_status project_status
)
RETURNS public.projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evaluator_id uuid;
  v_project public.projects;
BEGIN
  SELECT id
  INTO v_evaluator_id
  FROM public.profiles
  WHERE auth_user_id = auth.uid();

  IF v_evaluator_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated profile not found';
  END IF;

  IF p_recommended_status NOT IN (
    'pre_selected'::project_status,
    'selected'::project_status,
    'rejected'::project_status
  ) THEN
    RAISE EXCEPTION 'Invalid evaluation recommendation';
  END IF;

  IF p_total_evaluation_score IS NULL OR p_total_evaluation_score < 0 THEN
    RAISE EXCEPTION 'Invalid evaluation score';
  END IF;

  IF NOT public.is_admin_or_manager() AND NOT EXISTS (
    SELECT 1
    FROM public.projects project_row
    JOIN public.program_evaluators pe ON pe.program_id = project_row.program_id
    WHERE project_row.id = p_project_id
      AND pe.evaluator_id = v_evaluator_id
  ) THEN
    RAISE EXCEPTION 'Not authorized to evaluate this project';
  END IF;

  UPDATE public.projects
  SET evaluation_scores = p_evaluation_scores,
      evaluation_comments = p_evaluation_comments,
      total_evaluation_score = p_total_evaluation_score,
      evaluation_notes = p_evaluation_notes,
      evaluated_by = v_evaluator_id,
      evaluation_date = now(),
      recommended_status = p_recommended_status,
      updated_at = now()
  WHERE id = p_project_id
  RETURNING * INTO v_project;

  IF v_project.id IS NULL THEN
    RAISE EXCEPTION 'Project not found';
  END IF;

  RETURN v_project;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.submit_project_evaluation(uuid, jsonb, jsonb, integer, text, project_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_project_evaluation(uuid, jsonb, jsonb, integer, text, project_status) TO authenticated;
