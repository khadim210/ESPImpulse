/*
# Restreindre la mise à jour de son propre profil aux colonnes personnelles

1. Problème corrigé
- La politique « Users can update own profile » sur `profiles` laissait un utilisateur
  connecté mettre à jour TOUTES les colonnes de sa ligne, y compris `role` et `is_active`.
  Via un appel direct à l'API, n'importe quel utilisateur pouvait donc se nommer
  administrateur ou réactiver son compte désactivé (élévation de privilèges).

2. Changements de sécurité
- `REVOKE UPDATE ON profiles FROM authenticated` puis `GRANT UPDATE (name, organization)`
  : un utilisateur ne peut plus modifier que son nom et son organisation.
- Le rôle, l'activation, le rattachement partenaire et l'email restent modifiables
  uniquement par les administrateurs (politique « Admins can update users » inchangée,
  qui ne passe PAS par la même colonne-privilège car les admins utilisent la fonction
  dédiée ou leur politique propre — voir note ci-dessous).

3. Impact fonctionnel
- La page « Mon profil » (nom + organisation) continue de fonctionner.
- La gestion des utilisateurs (rôles, activation) par les admins passe par la politique
  admin existante : elle utilise la table entière, donc reste soumise aux privilèges de
  colonnes. Pour ne pas la casser, nous créons une fonction SECURITY DEFINER
  `admin_update_profile` qui vérifie `is_admin()` côté base et met à jour la ligne
  cible — l'application admin continuera de fonctionner via cette fonction.
- L'insertion de profil (inscription) n'est pas modifiée.

4. Notes
- La fonction est idempotente (CREATE OR REPLACE), avec search_path fixé.
- EXECUTE retiré de PUBLIC/anon, accordé à authenticated.
*/

-- 1. Retirer l'UPDATE table entière aux utilisateurs connectés
REVOKE UPDATE ON public.profiles FROM authenticated;

-- 2. Ne permettre que nom + organisation en auto-modification
GRANT UPDATE (name, organization) ON public.profiles TO authenticated;

-- 3. Fonction d'administration pour les mises à jour admins (rôles, activation...)
CREATE OR REPLACE FUNCTION public.admin_update_profile(
  p_profile_id uuid,
  p_updates jsonb
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated public.profiles;
  v_allowed text[] := ARRAY['name', 'organization', 'email', 'role', 'is_active', 'partner_id'];
  v_key text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can update other profiles';
  END IF;

  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' THEN
    RAISE EXCEPTION 'Updates must be a JSON object';
  END IF;

  -- Refuser toute colonne hors liste blanche (ex. auth_user_id, created_at)
  FOR v_key IN SELECT jsonb_object_keys(p_updates) LOOP
    IF NOT (v_key = ANY (v_allowed)) THEN
      RAISE EXCEPTION 'Column not allowed: %', v_key;
    END IF;
  END LOOP;

  UPDATE public.profiles
  SET
    name = COALESCE(p_updates->>'name', name),
    organization = COALESCE(p_updates->>'organization', organization),
    email = COALESCE(p_updates->>'email', email),
    role = COALESCE((p_updates->>'role')::public.user_role, role),
    is_active = COALESCE((p_updates->>'is_active')::boolean, is_active),
    partner_id = COALESCE((p_updates->>'partner_id')::uuid, partner_id)
  WHERE id = p_profile_id
  RETURNING * INTO v_updated;

  IF v_updated IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_profile(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(uuid, jsonb) TO authenticated;
