/*
# Fonction sécurisée de réinitialisation des données de démonstration

1. Objet
- Remplace le « Vider la base de données » du profil admin, qui supprimait les lignes
  depuis le navigateur avec la clé admin (service_role) embarquée dans le code client.
  La clé admin ne doit JAMAIS être exposée au navigateur : elle donne un accès total
  à la base en ignorant toutes les règles de sécurité.

2. Nouvelle fonction
- `admin_clear_demo_data()` (SECURITY DEFINER) : vérifie que l'appelant est admin
  (`is_admin()`), puis supprime les lignes de `projects`, `programs`, `partners`,
  `form_templates` (et tables liées en cascade). Idempotente, sans argument.
- Retourne le nombre total de lignes supprimées.

3. Sécurité
- EXECUTE retiré de PUBLIC/anon, accordé à authenticated uniquement.
- Le contrôle admin est fait DANS la fonction, jamais côté interface.

4. Notes
- Les comptes utilisateurs ne sont pas touchés (comportement conservé).
- Les tables liées (historiques, évaluations, affectations, décaissements, documents,
  secteurs) sont vidées également pour laisser une base de démonstration propre.
*/

CREATE OR REPLACE FUNCTION public.admin_clear_demo_data()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer := 0;
  v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can clear demo data';
  END IF;

  -- Tables enfants d'abord (pas de clé étrangère bloquante)
  DELETE FROM public.project_evaluations;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.project_evaluator_assignments;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.program_evaluators;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.project_status_history;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.document_submissions;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.document_requests;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.disbursement_tranches;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.disbursement_plan;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.technical_support;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.project_archives;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.projects;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.programs;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.form_templates;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  DELETE FROM public.partners;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted + v_count;

  RETURN v_deleted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_clear_demo_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_clear_demo_data() TO authenticated;
