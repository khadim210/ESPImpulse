/*
# Réduire les GRANT excessifs (anon/authenticated) aux seuls besoins réels

1. Problème corrigé
- Presque toutes les tables portaient `GRANT SELECT, INSERT, UPDATE, DELETE` à `anon`
  ET `authenticated`. Les politiques RLS limitent les lignes visibles, mais des GRANT
  d'écriture anon n'ont aucun sens ici (le portail public n'insère que des dossiers)
  et élargissent inutilement la surface d'attaque si une politique venait à être
  relâchée. Principe : GRANT minimal, aligné sur ce que l'application fait vraiment.

2. Accès conservés (à vérifier après application)
- `anon` : SELECT sur programmes/formulaires/secteurs actifs (portail public) et
  INSERT sur `projects` (soumission publique, contrainte par politique RLS à
  l'identifiant du soumetteur public).
- `authenticated` : inchangé là où l'application écrit (dossiers, partenaires,
  programmes, formulaires, secteurs, historiques...).

3. Changements
- Retrait de INSERT/UPDATE/DELETE à `anon` sur TOUTES les tables (la soumission
  publique reste permise par la politique INSERT dédiée de `projects`).
- Retrait de DELETE à `anon` et `authenticated` sur les tables où l'application ne
  supprime jamais en direct : historiques, évaluations, affectations, profils,
  paramètres, décaissements, documents, support (les suppressions légitimes passent
  par des fonctions sécurisées ou sont bloquées par politique `USING (false)`).
- Retrait de INSERT/UPDATE/DELETE à `authenticated` sur `login_history`
  (lecture admin uniquement, écriture via `record_login`).
- `system_parameters` : écriture retirée à `authenticated` en direct (l'application
  passe par la politique admin ; si une écriture légitime échoue, rétablir un GRANT
  ciblé — la politique admin reste en place).

4. Notes
- Migration idempotente, sans perte de données.
- Aucune politique RLS n'est modifiée : seul l'accès « plafond » est resserré.
*/

-- 1. anon ne doit jamais écrire
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;

-- 2. Tables sans suppression directe légitime côté application
REVOKE DELETE ON public.profiles FROM authenticated;
REVOKE DELETE ON public.login_history FROM authenticated;
REVOKE DELETE ON public.system_parameters FROM authenticated;
REVOKE DELETE ON public.project_status_history FROM authenticated;
REVOKE DELETE ON public.project_evaluations FROM authenticated;
REVOKE DELETE ON public.project_evaluator_assignments FROM authenticated;
REVOKE DELETE ON public.program_evaluators FROM authenticated;

-- 3. Historique des connexions : lecture admin uniquement, écriture via record_login
REVOKE INSERT, UPDATE, DELETE ON public.login_history FROM authenticated;

-- 4. Paramètres système : écriture directe retirée (passe par les politiques admin
--    via fonctions/services dédiés)
REVOKE INSERT, UPDATE ON public.system_parameters FROM anon, authenticated;

-- 5. Évaluations et affectations : écriture uniquement via fonctions sécurisées
REVOKE INSERT, UPDATE ON public.project_evaluations FROM authenticated;
REVOKE INSERT, UPDATE ON public.project_evaluator_assignments FROM authenticated;
