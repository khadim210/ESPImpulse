/*
# Restaurer l'ajout public de projets (portail de soumission)

1. Contexte
- La migration précédente de resserrement des droits (tighten_table_grants) a retiré
  par précaution TOUT droit d'écriture anonyme sur toutes les tables, y compris
  `projects`. Or le portail public de soumission a besoin qu'un visiteur puisse
  créer une ligne de projet.
- La règle de sécurité (RLS) « Public can insert projects » existe toujours : elle
  limite strictement toute création anonyme au seul soumetteur public dédié
  (00000000-0000-0000-0000-000000000001). Restaurer le droit ne rouvre donc rien
  d'autre : c'est le « plafond » qui était manquant, pas la garde-fou.

2. Changements
- Aucune table, colonne ou policy modifiée.
- Un seul droit restauré : INSERT sur `public.projects` pour le rôle `anon`.

3. Sécurité
- Le droit d'écriture reste plafonné par la policy RLS existante, qui rejette
  toute insertion anonyme ne provenant pas du soumetteur public dédié.
- Aucun autre droit (UPDATE, DELETE) n'est accordé à `anon`.
*/

GRANT INSERT ON public.projects TO anon;
