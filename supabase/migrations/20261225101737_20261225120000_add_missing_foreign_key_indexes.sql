/*
# Ajouter les index manquants sur les clés étrangères

1. Contexte
- Le linter de performance Supabase signale 16 clés étrangères (liens entre tables)
  sans index associé. Sans index, la base doit parcourir toute la table liée à chaque
  jointure ou suppression en cascade — un coût invisible aujourd'hui (peu de données)
  mais qui se dégradera avec le volume.

2. Changements
- Aucune table, colonne ou règle de sécurité modifiée.
- 16 index créés, un par clé étrangère signalée, tous en `IF NOT EXISTS` (idempotent) :
  * disbursement_plan(created_by)
  * document_requests(requested_by)
  * document_submissions(submitted_by), document_submissions(validated_by)
  * login_history(user_id)
  * partners(assigned_manager_id)
  * program_evaluators(assigned_by)
  * programs(form_template_id), programs(locked_by), programs(manager_id)
  * project_archives(archived_by)
  * project_evaluator_assignments(assigned_by)
  * project_status_history(changed_by)
  * projects(eligibility_checked_by), projects(evaluated_by)
  * technical_support(created_by)

3. Sécurité
- Aucun changement de sécurité : les index n'exposent ni ne restreignent rien.
*/

CREATE INDEX IF NOT EXISTS idx_disbursement_plan_created_by ON public.disbursement_plan(created_by);
CREATE INDEX IF NOT EXISTS idx_document_requests_requested_by ON public.document_requests(requested_by);
CREATE INDEX IF NOT EXISTS idx_document_submissions_submitted_by ON public.document_submissions(submitted_by);
CREATE INDEX IF NOT EXISTS idx_document_submissions_validated_by ON public.document_submissions(validated_by);
CREATE INDEX IF NOT EXISTS idx_login_history_user_id ON public.login_history(user_id);
CREATE INDEX IF NOT EXISTS idx_partners_assigned_manager_id ON public.partners(assigned_manager_id);
CREATE INDEX IF NOT EXISTS idx_program_evaluators_assigned_by ON public.program_evaluators(assigned_by);
CREATE INDEX IF NOT EXISTS idx_programs_form_template_id ON public.programs(form_template_id);
CREATE INDEX IF NOT EXISTS idx_programs_locked_by ON public.programs(locked_by);
CREATE INDEX IF NOT EXISTS idx_programs_manager_id ON public.programs(manager_id);
CREATE INDEX IF NOT EXISTS idx_project_archives_archived_by ON public.project_archives(archived_by);
CREATE INDEX IF NOT EXISTS idx_project_evaluator_assignments_assigned_by ON public.project_evaluator_assignments(assigned_by);
CREATE INDEX IF NOT EXISTS idx_project_status_history_changed_by ON public.project_status_history(changed_by);
CREATE INDEX IF NOT EXISTS idx_projects_eligibility_checked_by ON public.projects(eligibility_checked_by);
CREATE INDEX IF NOT EXISTS idx_projects_evaluated_by ON public.projects(evaluated_by);
CREATE INDEX IF NOT EXISTS idx_technical_support_created_by ON public.technical_support(created_by);
