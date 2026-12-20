/*
# Historique des connexions (login_history)

1. Objectif
- Conserver une trace de chaque connexion réussie à la plateforme (qui, quand, depuis quel navigateur)
- Permettre aux administrateurs de consulter cet historique depuis le menu Utilisateurs.

2. Nouvelle table `login_history`
- `id` (uuid, clé primaire, généré automatiquement)
- `user_id` (uuid, référence profiles.id, NULL si inconnu) : utilisateur connecté
- `email` (text, non null) : email utilisé à la connexion
- `user_agent` (text, nullable) : navigateur / appareil déclaré par le client
- `created_at` (timestamptz, défaut now()) : horodatage de la connexion

3. Sécurité
- RLS activée sur `login_history`.
- Lecture (SELECT) réservée aux administrateurs (fonction is_admin()).
- Aucune écriture directe possible via l'API de données : l'insertion passe
  exclusivement par la fonction SECURITY DEFINER `record_login()`, qui :
  * déduit l'utilisateur depuis la session (auth.uid()), jamais d'un paramètre ;
  * est limitée au rôle `authenticated` (EXECUTE retiré à anon et PUBLIC) ;
  * ne peut donc journaliser que la connexion de l'utilisateur lui-même.
- Grants : SELECT pour `authenticated` (nécessaire au retour de l'RPC),
  INSERT sur la colonne id uniquement (défaut auth.uid() côté fonction).

4. Notes
- Aucune donnée existante n'est modifiée ; la table démarre vide.
- Échecs de connexion non journalisés : l'API d'authentification Supabase
  ne fournit pas de hook côté client fiable, et journaliser les échecs
  depuis le navigateur exposerait une surface d'abus (spam de fausses traces).
*/

CREATE TABLE IF NOT EXISTS public.login_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  email text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.login_history TO authenticated;
GRANT INSERT (id, user_id, email, user_agent) ON public.login_history TO authenticated;

DROP POLICY IF EXISTS "login_history_select_admin" ON public.login_history;
CREATE POLICY "login_history_select_admin"
ON public.login_history FOR SELECT
TO authenticated
USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.record_login()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  SELECT auth.email() INTO v_email;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.login_history (user_id, email, user_agent)
  VALUES (
    (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1),
    v_email,
    NULLIF(current_setting('request.headers', true)::json->>'user-agent', '')
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_login() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_login() TO authenticated;
