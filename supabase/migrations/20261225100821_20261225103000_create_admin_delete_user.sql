/*
# Fonction sécurisée de suppression d'un utilisateur (profil + compte d'authentification)

1. Objet
- Remplace la suppression d'utilisateur qui, côté navigateur, appelait l'API
  d'administration des comptes avec la clé admin (service_role) exposée dans le bundle.
  La clé admin ne doit jamais être envoyée au navigateur.

2. Nouvelle fonction
- `admin_delete_user(p_profile_id uuid)` (SECURITY DEFINER) :
  * vérifie que l'appelant est admin (`is_admin()`) ;
  * refuse la suppression si l'utilisateur a soumis des projets ;
  * détache les références (manager de partenaire/programme, évaluateur d'un dossier) ;
  * supprime le profil puis le compte d'authentification correspondant ;
  * retourne true en cas de succès.

3. Sécurité
- EXECUTE retiré de PUBLIC/anon, accordé à authenticated.
- Le contrôle admin se fait dans la fonction, jamais dans l'interface.

4. Notes
- Idempotente et sans effet si le profil n'existe pas (retourne false).
- Nécessite l'extension `pg_session_jwt`/`supabase_auth_admin` : la suppression du
  compte passe par le schéma `auth`, accessible aux fonctions SECURITY DEFINER.
*/

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_user_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can delete users';
  END IF;

  SELECT auth_user_id INTO v_auth_user_id
  FROM public.profiles
  WHERE id = p_profile_id;

  IF v_auth_user_id IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (SELECT 1 FROM public.projects WHERE submitter_id = p_profile_id) THEN
    RAISE EXCEPTION 'Impossible de supprimer cet utilisateur car il a soumis des projets.';
  END IF;

  UPDATE public.partners SET assigned_manager_id = NULL WHERE assigned_manager_id = p_profile_id;
  UPDATE public.programs SET manager_id = NULL WHERE manager_id = p_profile_id;
  UPDATE public.projects SET evaluated_by = NULL WHERE evaluated_by = p_profile_id;

  DELETE FROM public.profiles WHERE id = p_profile_id;

  DELETE FROM auth.users WHERE id = v_auth_user_id;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
