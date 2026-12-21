# Plateforme R&D Impulse ! — Présentation technique et fonctionnelle

> Document de contexte destiné à une IA (ou un développeur) pour analyser la plateforme et proposer des améliorations. Il décrit l'état réel du produit : périmètre fonctionnel, architecture, technologies, modèle de données et règles de sécurité.

---

## 1. Vue d'ensemble

**R&D Impulse !** est la plateforme de gestion des appels à projets de recherche et développement de l'**École Supérieure Polytechnique de Dakar (ESP — Université Cheikh Anta Diop, UCAD)**, opérée avec ses partenaires (dont Woluma). Elle couvre le cycle de vie complet d'un dossier :

**Soumission → Éligibilité → Évaluation (multi-évaluateurs) → Formalisation → Suivi / Décaissement → Statistiques**

L'application est un back-office type dashboard, en **français**, avec un portail public de soumission. Publics : administrateurs, responsables de programmes (managers), partenaires, porteurs de projets (soumetteurs) et évaluateurs.

---

## 2. Fonctionnalités

### 2.1 Authentification et comptes
- Connexion email / mot de passe (Supabase Auth), inscription publique.
- Chaque utilisateur possède : un **profil** (table `profiles`) et un **compte d'authentification** (`auth.users`), reliés par `profiles.auth_user_id`.
- Rôles : `admin`, `manager`, `partner`, `submitter`, `evaluator`.
- Rôle dérivé côté client depuis `profiles.role` (pas depuis le JWT).
- Journalisation de chaque connexion réussie (utilisateur, email, navigateur, horodatage).

### 2.2 Gestion fine des permissions
- Matrice rôles × permissions éditable dans l'application (store persistant, ~35 permissions comme `projects.view`, `evaluation.prepare`, `status_history.view`, `login_history.view`…).
- Permissions par défaut : admin = tout ; manager = gestion opérationnelle (programmes, évaluation, préparation, rapports) ; partner/submitter/evaluator = vues restreintes.
- La navigation (desktop et mobile) masque dynamiquement les entrées de menu selon les permissions, et chaque page revérifie la permission à l'affichage.

### 2.3 Programmes et partenaires
- CRUD des programmes d'appels à projets : dates, budget, critères d'éligibilité, formulaire de soumission associé, verrouillage (lock) du programme.
- Paramétrage par programme : **désignation des évaluateurs** (affectation d'évaluateurs au programme, dans un onglet dédié du modal d'édition), **prompt IA** (consignes d'évaluation automatique), **nombre minimal d'évaluations par dossier** (`min_evaluations`).
- Gestion des partenaires (partenaires institutionnels / financeurs), avec affectation d'un manager responsable.
- Éditeur de **formulaires de soumission** dynamiques (constructeur glisser-déposer, champs personnalisés par programme).

### 2.4 Soumission des projets
- **Portail public** (`/submit/:programId`) : soumission sans compte, upload de pièces jointes (bucket privé de stockage), formulaire dynamique défini par le programme.
- Espace soumetteur connecté : création, brouillon, édition, soumission, suivi du statut.
- Champs métier : porteurs, sector d'activité, budget, durée, partenaires, documents.

### 2.5 Éligibilité
- Vérification d'éligibilité par dossier (critères définis au niveau du programme).
- Statuts d'éligibilité, commentaire de décision, vérifications effectuées par admin/manager.

### 2.6 Évaluation multi-évaluateurs
- **Affectation par dossier** : table dédiée projet ↔ évaluateur (écriture via fonction PostgreSQL sécurisée, réservée admin/manager).
- Un évaluateur ne voit **que les dossiers qui lui sont affectés** (garanti par les règles de sécurité de la base, pas seulement par l'interface).
- Notation **par critère** (scores individuels), commentaires, note globale, recommandation, date.
- Une évaluation par couple (projet, évaluateur) ; consolidation : nombre d'évaluations reçues + moyenne par projet.
- **Indicateur de complétude** : « X affectés / minimum requis » par rapport au `min_evaluations` du programme.
- Écrans dédiés (sous-menus admin/manager) :
  - **Préparation - Évaluation** : filtres (partenaire, programme, statut), affectation/désaffectation des évaluateurs par dossier avec bascule, notification email automatique à l'affectation.
  - **Évaluation** (vue évaluateur) : grille de notation par critère, enregistrement/soumission.
  - **Rapports Évaluations** : tableau croisé consolidé (notes par critère × évaluateur), ligne de moyennes, exports Excel et PDF.

### 2.7 Rapports d'évaluation individuels et anonymisation
- Rapport individuel par évaluateur, **anonymisé** : chaque évaluateur est représenté par un pseudonyme déterministe **« Evaluateur Num-xxx »** (hash stable de son identifiant — même code partout : rapports, tableau croisé, exports, PDF).
- L'évaluateur peut **télécharger son propre rapport en PDF** une fois son évaluation enregistrée (« Télécharger mon rapport (PDF) »).
- Liste PDF des évaluateurs désignés d'un programme (avec leurs codes d'anonymat) imprimable depuis l'onglet de désignation.
- Aucune table de correspondance pseudonyme ↔ identité n'est exposée à l'application.

### 2.8 Formalisation et suivi financier
- Après évaluation favorable : demande de **pièces complémentaires** (demandes/soumissions de documents), support technique.
- **Plans de décaissement** avec tranches (montants, échéances, suivi des versements).

### 2.9 Suivi, statistiques et tableau de bord
- Suivi des projets retenus (monitoring), statistiques agrégées (graphiques), tableau de bord selon le rôle.
- Tableau de bord de préparation d'évaluation : mini-indicateurs (dossiers, affectations, complétude).

### 2.10 Administration et traçabilité
- **Gestion des utilisateurs** : CRUD, activation/désactivation, rôles, rattachement partenaire, création des comptes d'authentification.
- **Paramètres système** : configuration générale + configuration IA (voir 2.11).
- **Secteurs d'activité** : référentiel administrable.
- **Historique des statuts** : journal de tous les changements de statut des projets (qui, quand, ancien/nouveau statut, commentaire), compteurs, recherche, filtre par statut, exports Excel/PDF.
- **Historique des connexions** (admin uniquement) : journal des connexions (utilisateur, email, navigateur, date), compteurs (24 h, aujourd'hui, utilisateurs distincts), recherche, **filtre par période** (date début / date fin), exports Excel/PDF.
- **Manuel utilisateur** intégré à la plateforme.

### 2.11 IA d'évaluation
- Configuration IA par programme (prompt, paramètres) stockée en base.
- Service d'évaluation automatique (analyse du contenu des dossiers : extraction de texte depuis les fichiers soumis — PDF, DOCX, etc.) produisant une aide à la décision pour les évaluateurs.
- Envoi d'emails transactionnels (notification d'affectation de dossier aux évaluateurs) via un service d'emails côté serveur, jamais bloquant pour l'action métier.

### 2.12 Exports et documents
- Exports **Excel** (feuilles de calcul) et **PDF** (rapports paginés, avec logo) sur : soumissions, évaluations (consolidées et individuelles), évaluateurs désignés, historiques (statuts, connexions).
- Génération PDF côté navigateur, chargement dynamique des bibliothèques.

---

## 3. Architecture

### 3.1 Principes
- **Application monopage (SPA)** : rendu entièrement côté navigateur, routage côté client.
- **Backend managé (Supabase)** : base de données PostgreSQL, authentification, stockage de fichiers, services serveur (fonctions edge). Le navigateur dialogue directement avec la base, **la sécurité est appliquée côté base de données** (row level security), pas seulement dans l'interface.
- Mutations privilégiées encapsulées dans des **fonctions PostgreSQL SECURITY DEFINER** (ex. affectation d'un évaluateur à un dossier, enregistrement d'une évaluation, journalisation d'une connexion) qui vérifient elles-mêmes le rôle de l'appelant.
- Services d'intégration externes isolés dans des **fonctions edge** côté serveur (envoi d'emails avec clé API cachée, fonctions d'administration de comptes).

### 3.2 Schéma de données (principales tables)
- `profiles` — utilisateurs (nom, email, rôle, organisation, actif, rattachement partenaire, lien vers le compte d'authentification, dernière connexion).
- `partners` — partenaires (avec manager responsable).
- `programs` — programmes d'appels à projets (dates, budget, critères, verrouillage, manager, `min_evaluations`, prompt IA…).
- `form_templates` — formulaires de soumission dynamiques.
- `projects` — dossiers/soumissions (statut, éligibilité, budget, porteurs, soumetteur, fichiers…).
- `project_status_history` — historique des changements de statut.
- `program_evaluators` — évaluateurs désignés par programme.
- `project_evaluator_assignments` — affectations évaluateur ↔ dossier (uniques, audit).
- `project_evaluations` — évaluations par couple (projet, évaluateur) : scores par critère, commentaires, note, recommandation.
- `document_requests` / `document_submissions` — demandes et remises de pièces complémentaires.
- `disbursement_plan` / `disbursement_tranches` — plans et tranches de décaissement.
- `technical_support` — demandes de support.
- `activity_sectors` — référentiel secteurs.
- `system_parameters` — paramètres système et configuration IA.
- `login_history` — journal des connexions (lecture admin uniquement ; écriture exclusivement via fonction sécurisée).

### 3.3 Modèle de sécurité (résumé)
- RLS activée sur toutes les tables ; policies par opération (lecture/écriture séparées), ciblées par rôle.
- Fonctions utilitaires de rôle en base : `is_admin()`, `is_admin_or_manager()`.
- Colonnes et tables sensibles non accessibles en écriture directe aux clients (rôles, journaux) : toute écriture passe par une fonction serveur qui contrôle l'appelant.
- Stockage de fichiers privé (pièces jointes des dossiers).
- L'application ne connaît jamais la correspondance « Evaluateur Num-xxx » ↔ identité réelle.

### 3.4 Organisation du code
```
src/
  components/       composants réutilisables (UI, modales métier, workflow)
  hooks/            hooks (permissions, modales, filtrage projets)
  layouts/          coquilles (authentification, dashboard avec navigation)
  pages/
    auth/           connexion, inscription
    public/         portail de soumission publique
    dashboard/      tableau de bord
    projects/       soumissions (liste, détail, création, édition)
    eligibility/    éligibilité
    evaluation/     évaluation, préparation, rapports consolidés
    formalization/  formalisation + décaissements
    monitoring/     suivi
    statistics/     statistiques
    profile/        profil utilisateur
    manager/        constructeur de formulaires
    admin/          utilisateurs, programmes, partenaires, paramètres,
                    secteurs, historique statuts, historique connexions,
                    manuel utilisateur
  services/         accès aux données et intégrations (Supabase, email,
                    historiques, affectations, évaluations…)
  stores/           état global (authentification, projets, programmes,
                    permissions, paramètres…)
  utils/            générateurs PDF/Excel, anonymisation, statuts,
                    extraction de fichiers, utilitaires
supabase/
  migrations/       évolution du schéma (versionnées, appliquées à la base)
  functions/        fonctions edge (emails, administration de comptes)
```

---

## 4. Technologies

| Domaine | Choix |
|---|---|
| Interface | React 18 + TypeScript (syntaxe JSX), Vite (build/dev) |
| Style | Tailwind CSS, composants UI internes (cartes, boutons, badges, modales), icônes Lucide |
| État global | Zustand (stores persistants : session, permissions, entités) |
| Formulaires | Formik + Yup |
| Routage | React Router v6 |
| Backend | Supabase (PostgreSQL, Auth email/mot de passe, Row Level Security, fonctions SECURITY DEFINER, stockage de fichiers) |
| Services serveur | Fonctions edge (Deno) : envoi d'emails transactionnels, fonctions d'administration |
| Tableurs | SheetJS (xlsx) |
| PDF | jsPDF + jspdf-autotable, html2canvas |
| Graphiques | Chart.js via react-chartjs-2 |
| Divers | date-fns, clsx/tailwind-merge, extraction de contenu de fichiers (PDF/DOCX) pour l'IA |

---

## 5. Points de vigilance connus (utiles pour proposer des améliorations)

- Le **rôle est dérivé côté client** depuis le profil ; une migration vers des rôles portés par le jeton d'authentification renforcerait la défense en profondeur.
- Les **emails d'échec de connexion** ne sont pas journalisés (seules les connexions réussies le sont).
- La **matrice de permissions** vit côté client (persistance navigateur) ; sa synchronisation serveur serait un axe de fiabilisation.
- L'**anonymisation** couvre rapports et exports ; toute nouvelle fonctionnalité exposant des évaluateurs doit réutiliser le même pseudonyme déterministe.
- Le **min_evaluations** est défini par programme ; le suivi de complétude est indicatif (pas de blocage automatique du workflow à ce stade).
- La page d'accueil publique et le parcours soumetteur non connecté sont volontairement minimalistes (soumission publique par lien de programme).

---

*Document généré le 2026-12-21 à partir de l'état réel du code et de la base.*
