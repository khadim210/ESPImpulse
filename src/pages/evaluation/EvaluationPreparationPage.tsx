import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { usePermissions } from '../../hooks/usePermissions';
import { useProjectStore } from '../../stores/projectStore';
import { useProgramStore } from '../../stores/programStore';
import { useUserManagementStore } from '../../stores/userManagementStore';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import ProjectStatusBadge from '../../components/projects/ProjectStatusBadge';
import {
  Shield,
  Search,
  Users,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  UserPlus,
  UserMinus,
  Filter,
  RefreshCw
} from 'lucide-react';
import { ProgramEvaluatorService, type ProgramEvaluatorAssignment } from '../../services/programEvaluatorService';
import { ProjectEvaluatorAssignmentService, type ProjectEvaluatorAssignment } from '../../services/projectEvaluatorAssignmentService';
import { EmailService } from '../../services/emailService';

const EvaluationPreparationPage: React.FC = () => {
  const { user } = useAuthStore();
  const { checkPermission } = usePermissions();
  const { projects, fetchProjects } = useProjectStore();
  const { programs, partners, fetchPrograms, fetchPartners } = useProgramStore();
  const { users, fetchUsers } = useUserManagementStore();

  const [partnerFilter, setPartnerFilter] = useState<string>('all');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [programAssignments, setProgramAssignments] = useState<ProgramEvaluatorAssignment[]>([]);
  const [projectAssignments, setProjectAssignments] = useState<ProjectEvaluatorAssignment[]>([]);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [savingMinFor, setSavingMinFor] = useState<string | null>(null);
  const [minDraft, setMinDraft] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isEvaluatorUser = user?.role === 'evaluator';

  if (!user || !checkPermission('evaluation.prepare')) {
    return (
      <div className="text-center py-12">
        <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h2 className="text-lg font-medium text-gray-900 mb-2">Accès restreint</h2>
        <p className="text-gray-500">Seuls les administrateurs et gestionnaires peuvent préparer les évaluations.</p>
      </div>
    );
  }

  const loadAssignments = async () => {
    try {
      const [programEvals, projectAssignmentsData] = await Promise.all([
        ProgramEvaluatorService.listAll(),
        ProjectEvaluatorAssignmentService.listAll()
      ]);
      setProgramAssignments(programEvals);
      setProjectAssignments(projectAssignmentsData);
    } catch (error) {
      console.error('Erreur lors du chargement des affectations:', error);
      setMessage({ type: 'error', text: 'Impossible de charger les affectations.' });
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        await Promise.all([fetchProjects(), fetchPrograms(), fetchPartners(), fetchUsers()]);
        if (!cancelled) await loadAssignments();
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const evaluators = useMemo(
    () => users.filter(u => u.role === 'evaluator'),
    [users]
  );

  // Programmes visibles : filtrés par partenaire, puis réservés aux programmes
  // où l'utilisateur courant est désigné comme évaluateur s'il a ce rôle.
  const visiblePrograms = useMemo(() => {
    let result = programs;
    if (partnerFilter !== 'all') {
      result = result.filter(p => p.partnerId === partnerFilter);
    }
    if (isEvaluatorUser) {
      const assignedProgramIds = new Set(
        programAssignments
          .filter(a => a.evaluator_id === user.id)
          .map(a => a.program_id)
      );
      result = result.filter(p => assignedProgramIds.has(p.id));
    }
    return result;
  }, [programs, partnerFilter, isEvaluatorUser, programAssignments, user?.id]);

  const filteredPrograms = useMemo(() => {
    if (programFilter === 'all') return visiblePrograms;
    return visiblePrograms.filter(p => p.id === programFilter);
  }, [visiblePrograms, programFilter]);

  const statuses = ['submitted', 'eligible', 'pre_selected', 'selected', 'rejected'];

  const filteredProjects = useMemo(() => {
    let result = projects.filter(p => {
      const inPreparedPrograms = filteredPrograms.some(prog => prog.id === p.programId);
      const hasRelevantStatus = statuses.includes(p.status);
      const matchesSearch = searchTerm === '' ||
        p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.projectDescription || p.description).toLowerCase().includes(searchTerm.toLowerCase());
      return inPreparedPrograms && hasRelevantStatus && matchesSearch;
    });
    if (statusFilter !== 'all') {
      result = result.filter(p => p.status === statusFilter);
    }
    return result;
  }, [projects, filteredPrograms, statusFilter, searchTerm]);

  const assignmentsByProject = useMemo(() => {
    const map: Record<string, ProjectEvaluatorAssignment[]> = {};
    projectAssignments.forEach(a => {
      if (!map[a.project_id]) map[a.project_id] = [];
      map[a.project_id].push(a);
    });
    return map;
  }, [projectAssignments]);

  const programEvaluatorsByProgram = useMemo(() => {
    const map: Record<string, ProgramEvaluatorAssignment[]> = {};
    programAssignments.forEach(a => {
      if (!map[a.program_id]) map[a.program_id] = [];
      map[a.program_id].push(a);
    });
    return map;
  }, [programAssignments]);

  const globalStats = useMemo(() => {
    const total = filteredProjects.length;
    const withAssignments = filteredProjects.filter(p => (assignmentsByProject[p.id] || []).length > 0).length;
    const belowMin = filteredProjects.filter(p => {
      const program = programs.find(prog => prog.id === p.programId);
      const min = program?.minEvaluations ?? 1;
      const assignedCount = (assignmentsByProject[p.id] || []).length;
      const evaluatedCount = p.evaluationCount ?? 0;
      return Math.max(assignedCount, evaluatedCount) < min;
    }).length;
    const fullyEvaluated = filteredProjects.filter(p => {
      const program = programs.find(prog => prog.id === p.programId);
      const min = program?.minEvaluations ?? 1;
      return (p.evaluationCount ?? 0) >= min;
    }).length;
    return { total, withAssignments, belowMin, fullyEvaluated };
  }, [filteredProjects, assignmentsByProject, programs]);

  const handleToggleAssignment = async (project: { id: string }, evaluatorId: string) => {
    const existing = (assignmentsByProject[project.id] || []).find(a => a.evaluator_id === evaluatorId);
    const actionKey = `${project.id}:${evaluatorId}`;
    setActionInProgress(actionKey);
    setMessage(null);
    try {
      if (existing) {
        await ProjectEvaluatorAssignmentService.unassign(existing.id);
      } else {
        await ProjectEvaluatorAssignmentService.assign(project.id, evaluatorId);
        await notifyEvaluator(project.id, evaluatorId);
      }
      await loadAssignments();
    } catch (error: any) {
      console.error('Erreur lors de la modification de l\'affectation:', error);
      setMessage({
        type: 'error',
        text: error?.message || 'Erreur lors de la modification de l\'affectation.'
      });
    } finally {
      setActionInProgress(null);
    }
  };

  // L'envoi d'email ne doit jamais bloquer l'affectation : en cas d'échec,
  // on journalise et on signale discrètement, sans annuler l'affectation.
  const notifyEvaluator = async (projectId: string, evaluatorId: string) => {
    try {
      const evaluator = users.find(u => u.id === evaluatorId);
      if (!evaluator?.email) return;
      const project = projects.find(p => p.id === projectId);
      if (!project) return;
      const program = programs.find(p => p.id === project.programId);
      const result = await EmailService.sendEvaluatorAssignmentNotification(
        evaluator.email,
        evaluator.name,
        project.title,
        program?.name || 'Programme inconnu'
      );
      if (!result.success) {
        console.error('Échec de l\'envoi de l\'email d\'affectation:', result.error);
        setMessage({
          type: 'error',
          text: 'Dossier affecté, mais l\'envoi de l\'email de notification a échoué.'
        });
      }
    } catch (error) {
      console.error('Erreur lors de l\'envoi de l\'email d\'affectation:', error);
    }
  };

  const handleSaveMinEvaluations = async (programId: string) => {
    const value = minDraft[programId];
    if (value === undefined) return;
    const program = programs.find(p => p.id === programId);
    if (!program || value === program.minEvaluations) {
      setMinDraft(prev => {
        const next = { ...prev };
        delete next[programId];
        return next;
      });
      return;
    }
    if (!Number.isInteger(value) || value < 1) {
      setMessage({ type: 'error', text: 'Le nombre minimal d\'évaluations doit être un entier supérieur ou égal à 1.' });
      return;
    }
    setSavingMinFor(programId);
    setMessage(null);
    try {
      const { updateProgram } = useProgramStore.getState();
      await updateProgram(programId, { minEvaluations: value });
      setMinDraft(prev => {
        const next = { ...prev };
        delete next[programId];
        return next;
      });
      setMessage({ type: 'success', text: 'Nombre minimal d\'évaluations mis à jour.' });
    } catch (error: any) {
      console.error('Erreur lors de la mise à jour du minimum:', error);
      setMessage({ type: 'error', text: error?.message || 'Erreur lors de la mise à jour du minimum.' });
    } finally {
      setSavingMinFor(null);
    }
  };

  const evaluatorName = (evaluatorId: string) =>
    users.find(u => u.id === evaluatorId)?.name || 'Évaluateur inconnu';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Préparation - Évaluation</h1>
          <p className="text-sm text-gray-500 mt-1">
            Affectez les évaluateurs aux dossiers et définissez le nombre minimal d'évaluations par programme.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            setIsLoading(true);
            try {
              await Promise.all([fetchProjects(), loadAssignments()]);
            } finally {
              setIsLoading(false);
            }
          }}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Actualiser
        </Button>
      </div>

      {message && (
        <div className={`px-4 py-3 rounded-md text-sm ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      {/* Mini tableau de bord de préparation */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Dossiers</p>
                <p className="text-2xl font-bold text-gray-900">{globalStats.total}</p>
              </div>
              <ClipboardList className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Avec évaluateurs</p>
                <p className="text-2xl font-bold text-gray-900">{globalStats.withAssignments}</p>
              </div>
              <Users className="h-8 w-8 text-emerald-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Sous le minimum</p>
                <p className="text-2xl font-bold text-gray-900">{globalStats.belowMin}</p>
              </div>
              <AlertTriangle className="h-8 w-8 text-amber-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Évaluations complètes</p>
                <p className="text-2xl font-bold text-gray-900">{globalStats.fullyEvaluated}</p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filtres */}
      <Card>
        <CardHeader>
          <div className="flex items-center">
            <Filter className="h-5 w-5 text-gray-500 mr-2" />
            <CardTitle>Filtres</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Partenaire</label>
              <select
                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={partnerFilter}
                onChange={(e) => {
                  setPartnerFilter(e.target.value);
                  setProgramFilter('all');
                }}
              >
                <option value="all">Tous les partenaires</option>
                {partners.map(partner => (
                  <option key={partner.id} value={partner.id}>{partner.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Programme</label>
              <select
                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
              >
                <option value="all">Tous les programmes</option>
                {visiblePrograms.map(program => (
                  <option key={program.id} value={program.id}>{program.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Statut</label>
              <select
                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Tous les statuts</option>
                <option value="submitted">Soumis</option>
                <option value="eligible">Éligible</option>
                <option value="pre_selected">Présélectionné</option>
                <option value="selected">Sélectionné</option>
                <option value="rejected">Rejeté</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Recherche</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                  placeholder="Titre ou description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Réglage du minimum par programme */}
      <Card>
        <CardHeader>
          <CardTitle>Nombre minimal d'évaluations par dossier</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500 mb-4">
            Ce minimum s'applique à l'ensemble des dossiers du programme.
          </p>
          {filteredPrograms.length === 0 ? (
            <p className="text-sm text-gray-500">Aucun programme correspondant aux filtres.</p>
          ) : (
            <div className="space-y-3">
              {filteredPrograms.map(program => {
                const draft = minDraft[program.id];
                const hasDraft = draft !== undefined && draft !== program.minEvaluations;
                return (
                  <div key={program.id} className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between border border-gray-200 rounded-lg p-3">
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{program.name}</p>
                      <p className="text-xs text-gray-500">
                        {(programEvaluatorsByProgram[program.id] || []).length} évaluateur(s) désigné(s) sur le programme
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-gray-600">Minimum :</label>
                      <input
                        type="number"
                        min={1}
                        className="w-20 px-2 py-1 border border-gray-300 rounded-md text-sm"
                        value={draft ?? program.minEvaluations}
                        onChange={(e) => setMinDraft(prev => ({
                          ...prev,
                          [program.id]: parseInt(e.target.value, 10)
                        }))}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!hasDraft || savingMinFor === program.id}
                        onClick={() => handleSaveMinEvaluations(program.id)}
                      >
                        {savingMinFor === program.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enregistrer'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Affectation par dossier */}
      <Card>
        <CardHeader>
          <CardTitle>Affectation des évaluateurs par dossier</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
          ) : filteredProjects.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">
              Aucun dossier correspondant aux filtres.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredProjects.map(project => {
                const program = programs.find(p => p.id === project.programId);
                const min = program?.minEvaluations ?? 1;
                const assignments = assignmentsByProject[project.id] || [];
                const evaluatedCount = project.evaluationCount ?? 0;
                const covered = Math.max(assignments.length, evaluatedCount);
                const isExpanded = expandedProjectId === project.id;
                const pool = programEvaluatorsByProgram[program?.id || ''] || [];

                return (
                  <div key={project.id} className="border border-gray-200 rounded-lg">
                    <button
                      type="button"
                      className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 text-left hover:bg-gray-50 transition-colors"
                      onClick={() => setExpandedProjectId(isExpanded ? null : project.id)}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 text-sm truncate">{project.title}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {program?.name || 'Programme inconnu'} · {assignments.length} affecté(s) · {evaluatedCount} évaluation(s) reçue(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {covered >= min ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            {covered}/{min} requis
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            {covered}/{min} requis
                          </span>
                        )}
                        <ProjectStatusBadge status={project.status} />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-gray-200 p-4 bg-gray-50">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">
                          Évaluateurs disponibles sur le programme
                        </p>
                        {pool.length === 0 ? (
                          <p className="text-sm text-gray-500">
                            Aucun évaluateur désigné sur ce programme. Désignez-en d'abord dans la fiche du programme.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {pool.map(assignment => {
                              const evaluatorId = assignment.evaluator_id;
                              const isAssigned = assignments.some(a => a.evaluator_id === evaluatorId);
                              const actionKey = `${project.id}:${evaluatorId}`;
                              return (
                                <div
                                  key={evaluatorId}
                                  className="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2"
                                >
                                  <span className="text-sm text-gray-900 truncate">{evaluatorName(evaluatorId)}</span>
                                  <Button
                                    size="sm"
                                    variant={isAssigned ? 'outline' : 'primary'}
                                    disabled={actionInProgress === actionKey}
                                    onClick={() => handleToggleAssignment({ id: project.id }, evaluatorId)}
                                  >
                                    {actionInProgress === actionKey ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : isAssigned ? (
                                      <><UserMinus className="h-4 w-4 mr-1" />Retirer</>
                                    ) : (
                                      <><UserPlus className="h-4 w-4 mr-1" />Affecter</>
                                    )}
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default EvaluationPreparationPage;
