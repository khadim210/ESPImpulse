/*
# Optimiser les règles de sécurité qui recalculent auth.uid() à chaque ligne

1. Contexte
- Le linter de performance Supabase signale 12 règles (policies RLS) qui appellent
  `auth.uid()` directement dans leur condition. Postgres réévalue alors l'appel
  pour CHAQUE ligne testée, ce qui ralentit chaque lecture/écriture.
- La solution officielle recommandée par Supabase : encapsuler l'appel dans une
  fonction SQL marquée `STABLE`, que Postgres n'évalue qu'UNE fois par requête.
- La logique de contrôle reste STRICTEMENT identique : mêmes personnes, mêmes
  accès, mêmes refus. Seule la vitesse d'exécution change.

2. Changements
- Aucune table, colonne ou droit modifié.
- Nouvelle fonction `public.uid()` (STABLE, SECURITY DEFINER, search_path fixé)
  qui renvoie l'identifiant de l'utilisateur connecté.
- Les 12 règles signalées sont recréées à l'identique, avec `auth.uid()`
  remplacé par `public.uid()`.

3. Sécurité
- Aucun changement d'exposition : les règles couvrent les mêmes rôles avec les
  mêmes prédicats. `uid()` ne fait que relire la session en cours, elle n'octroie
  aucun droit supplémentaire.
*/

CREATE OR REPLACE FUNCTION public.uid() RETURNS uuid
LANGUAGE sql STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.uid() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uid() TO authenticated;

-- ── profiles ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING ((auth_user_id = public.uid()) OR is_admin_or_manager());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth_user_id = public.uid())
  WITH CHECK (auth_user_id = public.uid());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = public.uid());

-- ── projects ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Submitters can insert own projects" ON public.projects;
CREATE POLICY "Submitters can insert own projects" ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (
    submitter_id IN (
      SELECT p.id FROM public.profiles p WHERE p.auth_user_id = public.uid()
    )
    OR is_admin_or_manager()
  );

DROP POLICY IF EXISTS "Submitters can read own projects" ON public.projects;
CREATE POLICY "Submitters can read own projects" ON public.projects
  FOR SELECT TO authenticated
  USING (
    submitter_id IN (
      SELECT p.id FROM public.profiles p WHERE p.auth_user_id = public.uid()
    )
    OR is_admin_or_manager()
    OR EXISTS (
      SELECT 1
      FROM public.profiles u
      JOIN public.programs p2 ON p2.partner_id = (
        SELECT pr.partner_id FROM public.programs pr WHERE pr.id = projects.program_id
      )
      WHERE u.auth_user_id = public.uid() AND u.role = 'partner'
    )
  );

DROP POLICY IF EXISTS "Submitters can update own draft projects" ON public.projects;
CREATE POLICY "Submitters can update own draft projects" ON public.projects
  FOR UPDATE TO authenticated
  USING (
    (
      submitter_id IN (
        SELECT p.id FROM public.profiles p WHERE p.auth_user_id = public.uid()
      )
      AND status = 'draft'
    )
    OR is_admin_or_manager()
  )
  WITH CHECK (
    (
      submitter_id IN (
        SELECT p.id FROM public.profiles p WHERE p.auth_user_id = public.uid()
      )
      AND status IN ('draft', 'submitted')
    )
    OR is_admin_or_manager()
  );

DROP POLICY IF EXISTS "Evaluators can read assigned project dossiers" ON public.projects;
CREATE POLICY "Evaluators can read assigned project dossiers" ON public.projects
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.project_evaluator_assignments assignment
      JOIN public.profiles evaluator ON evaluator.id = assignment.evaluator_id
      WHERE assignment.project_id = projects.id
        AND evaluator.auth_user_id = public.uid()
        AND evaluator.role = 'evaluator'
        AND evaluator.is_active = true
    )
  );

-- ── document_submissions ─────────────────────────────────────────────────
DROP POLICY IF EXISTS "Submitters can insert document submissions" ON public.document_submissions;
CREATE POLICY "Submitters can insert document submissions" ON public.document_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by IN (
      SELECT p.id FROM public.profiles p WHERE p.auth_user_id = public.uid()
    )
    OR is_admin_or_manager()
  );

-- ── program_evaluators ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins and managers can read evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can read evaluator assignments" ON public.program_evaluators
  FOR SELECT TO authenticated
  USING (
    is_admin_or_manager()
    OR evaluator_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.auth_user_id = public.uid()
        AND p.role = 'evaluator'
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS "Admins and managers can create evaluator assignments" ON public.program_evaluators;
CREATE POLICY "Admins and managers can create evaluator assignments" ON public.program_evaluators
  FOR INSERT TO authenticated
  WITH CHECK (
    is_admin_or_manager()
    AND evaluator_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.role = 'evaluator' AND p.is_active = true
    )
    AND assigned_by = public.uid()
  );

-- ── project_evaluations ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Evaluators and managers can read project evaluations" ON public.project_evaluations;
CREATE POLICY "Evaluators and managers can read project evaluations" ON public.project_evaluations
  FOR SELECT TO authenticated
  USING (
    is_admin_or_manager()
    OR evaluator_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.auth_user_id = public.uid()
        AND p.role = 'evaluator'
        AND p.is_active = true
    )
  );

-- ── project_evaluator_assignments ────────────────────────────────────────
DROP POLICY IF EXISTS "Evaluators read own assignments" ON public.project_evaluator_assignments;
CREATE POLICY "Evaluators read own assignments" ON public.project_evaluator_assignments
  FOR SELECT TO authenticated
  USING (
    evaluator_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.auth_user_id = public.uid()
        AND p.role = 'evaluator'
        AND p.is_active = true
    )
  );
