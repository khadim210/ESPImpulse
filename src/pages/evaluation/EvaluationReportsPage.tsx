import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { usePermissions } from '../../hooks/usePermissions';
import { useProjectStore, Project } from '../../stores/projectStore';
import { useProgramStore } from '../../stores/programStore';
import { useUserManagementStore } from '../../stores/userManagementStore';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import ProjectStatusBadge from '../../components/projects/ProjectStatusBadge';
import {
  Shield,
  Search,
  Filter,
  Loader2,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  Users,
  Gauge
} from 'lucide-react';
import { ProjectEvaluationService, ProjectEvaluation } from '../../services/projectEvaluationService';
import { anonymizeEvaluator } from '../../utils/evaluatorAnonymizer';

interface ReportFilters {
  partnerId: string;
  programId: string;
  status: string;
  searchTerm: string;
}

const EvaluationReportsPage: React.FC = () => {
  const { user } = useAuthStore();
  const { checkPermission } = usePermissions();
  const { projects, fetchProjects } = useProjectStore();
  const { programs, partners, fetchPrograms, fetchPartners } = useProgramStore();

  const [filters, setFilters] = useState<ReportFilters>({
    partnerId: 'all',
    programId: 'all',
    status: 'all',
    searchTerm: ''
  });
  const [evaluations, setEvaluations] = useState<ProjectEvaluation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  if (!user || !checkPermission('evaluation.reports')) {
    return (
      <div className="text-center py-12">
        <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h2 className="text-lg font-medium text-gray-900 mb-2">Accès restreint</h2>
        <p className="text-gray-500">Seuls les administrateurs et gestionnaires peuvent consulter les rapports d'évaluation.</p>
      </div>
    );
  }

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        await Promise.all([fetchProjects(), fetchPrograms(), fetchPartners()]);
        const data = await ProjectEvaluationService.listAll();
        if (!cancelled) setEvaluations(data);
      } catch (error) {
        console.error('Erreur lors du chargement des rapports:', error);
        if (!cancelled) setLoadError('Impossible de charger les évaluations.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const evaluatorLabel = (evaluatorId: string) => anonymizeEvaluator(evaluatorId);

  const relevantPrograms = useMemo(() => {
    if (filters.partnerId === 'all') return programs;
    return programs.filter(p => p.partnerId === filters.partnerId);
  }, [programs, filters.partnerId]);

  const filteredProjects = useMemo(() => {
    let result = projects.filter(p => relevantPrograms.some(prog => prog.id === p.programId));
    if (filters.programId !== 'all') {
      result = result.filter(p => p.programId === filters.programId);
    }
    if (filters.status !== 'all') {
      result = result.filter(p => p.status === filters.status);
    }
    if (filters.searchTerm) {
      const term = filters.searchTerm.toLowerCase();
      result = result.filter(p =>
        p.title.toLowerCase().includes(term) ||
        (p.projectDescription || p.description).toLowerCase().includes(term)
      );
    }
    return result;
  }, [projects, relevantPrograms, filters.programId, filters.status, filters.searchTerm]);

  const evaluationsByProject = useMemo(() => {
    const map: Record<string, ProjectEvaluation[]> = {};
    evaluations.forEach(evaluation => {
      if (!map[evaluation.project_id]) map[evaluation.project_id] = [];
      map[evaluation.project_id].push(evaluation);
    });
    return map;
  }, [evaluations]);

  const dashboardStats = useMemo(() => {
    const total = filteredProjects.length;
    let evaluationsReceived = 0;
    let belowMin = 0;
    let scoreSum = 0;
    let scoreCount = 0;
    filteredProjects.forEach(project => {
      const program = programs.find(prog => prog.id === project.programId);
      const min = program?.minEvaluations ?? 1;
      const received = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at).length;
      evaluationsReceived += received;
      if (received < min) belowMin++;
      if (project.averageEvaluationScore !== undefined) {
        scoreSum += Number(project.averageEvaluationScore);
        scoreCount++;
      }
    });
    return {
      total,
      evaluationsReceived,
      belowMin,
      globalAverage: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null
    };
  }, [filteredProjects, programs, evaluationsByProject]);

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();

      // Feuille 1 : synthèse par dossier
      const summaryData = filteredProjects.map(project => {
        const program = programs.find(p => p.id === project.programId);
        const projectEvals = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at);
        const row: Record<string, unknown> = {
          'Titre': project.title,
          'Programme': program?.name || 'N/A',
          'Statut': project.status,
          'Nb évaluateurs affectés': (evaluationsByProject[project.id] ? projectEvals.length : projectEvals.length),
          'Nb évaluations reçues': projectEvals.length,
          'Score moyen (%)': project.averageEvaluationScore !== undefined ? Math.round(Number(project.averageEvaluationScore)) : 'N/A'
        };
        program?.evaluationCriteria?.forEach(criterion => {
          const average = project.averageEvaluationScores?.[criterion.id];
          row[`Moyenne - ${criterion.name}`] = average !== undefined ? Number(average).toFixed(1) : 'N/A';
        });
        return row;
      });

      const wsSummary = XLSX.utils.json_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Synthese par dossier');

      // Feuille 2 : détail par évaluateur et par critère
      const detailData: Record<string, unknown>[] = [];
      filteredProjects.forEach(project => {
        const program = programs.find(p => p.id === project.programId);
        const projectEvals = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at);
        projectEvals.forEach(evaluation => {
          const row: Record<string, unknown> = {
            'Projet': project.title,
            'Évaluateur': evaluatorLabel(evaluation.evaluator_id),
            'Score total': evaluation.total_score !== null ? evaluation.total_score : 'N/A',
            'Recommandation': evaluation.recommended_status || 'N/A',
            'Date': evaluation.submitted_at ? new Date(evaluation.submitted_at).toLocaleDateString('fr-FR') : 'N/A'
          };
          program?.evaluationCriteria?.forEach(criterion => {
            const score = evaluation.evaluation_scores?.[criterion.id];
            row[criterion.name] = score !== undefined ? `${score}/${criterion.maxScore}` : 'N/A';
          });
          detailData.push(row);
        });
      });

      if (detailData.length > 0) {
        const wsDetail = XLSX.utils.json_to_sheet(detailData);
        XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail par evaluateur');
      }

      XLSX.writeFile(wb, `Rapports_Evaluations_${new Date().toISOString().split('T')[0]}.xlsx`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPDF = async (projectsToExport: Project[] = filteredProjects) => {
    setIsExporting(true);
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable')
      ]);
      const doc = new jsPDF('l', 'mm', 'a3');
      const margin = 14;
      const dateLabel = new Date().toLocaleDateString('fr-FR');
      const recommendationLabels: Record<string, string> = {
        selected: 'Sélectionné',
        pre_selected: 'Présélectionné',
        rejected: 'Rejeté'
      };
      const exportEvaluationCount = projectsToExport.reduce(
        (total, project) => total + (evaluationsByProject[project.id] || []).filter(e => e.submitted_at).length,
        0
      );

      const addFooter = () => {
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const totalPages = doc.getNumberOfPages();
        for (let page = 1; page <= totalPages; page += 1) {
          doc.setPage(page);
          doc.setDrawColor(200, 200, 200);
          doc.setLineWidth(0.3);
          doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
          doc.setFontSize(8);
          doc.setTextColor(100, 100, 100);
          doc.text('Woluma — Rapports d’évaluation', margin, pageHeight - 7);
          doc.text(`Page ${page} / ${totalPages}`, pageWidth / 2, pageHeight - 7, { align: 'center' });
          doc.text(dateLabel, pageWidth - margin, pageHeight - 7, { align: 'right' });
          doc.setTextColor(0, 0, 0);
        }
      };

      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('RÉCAPITULATIF DES ÉVALUATIONS', margin, 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Généré le ${dateLabel} à ${new Date().toLocaleTimeString('fr-FR')}`, margin, 23);
      doc.text(`${projectsToExport.length} dossier(s) — ${exportEvaluationCount} évaluation(s) reçue(s)`, margin, 29);

      const summaryRows = projectsToExport.map(project => {
        const program = programs.find(p => p.id === project.programId);
        const projectEvals = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at);
        const criteriaSummary = (program?.evaluationCriteria || []).map(criterion => {
          const average = project.averageEvaluationScores?.[criterion.id];
          return average !== undefined ? `${Number(average).toFixed(1)}/${criterion.maxScore}` : 'N/A';
        }).join(' | ');
        return [
          project.title,
          program?.name || 'N/A',
          project.status,
          String(projectEvals.length),
          project.averageEvaluationScore !== undefined ? `${Math.round(Number(project.averageEvaluationScore))}%` : 'N/A',
          criteriaSummary || 'N/A'
        ];
      });

      autoTable(doc, {
        startY: 36,
        head: [['Soumission', 'Programme', 'Statut', 'Évaluations', 'Score moyen', 'Moyennes par critère']],
        body: summaryRows,
        theme: 'grid',
        headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, overflow: 'linebreak' },
        columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 48 }, 2: { cellWidth: 30 }, 3: { cellWidth: 25 }, 4: { cellWidth: 28 }, 5: { cellWidth: 92 } },
        margin: { left: margin, right: margin }
      });

      projectsToExport.forEach((project) => {
        const program = programs.find(p => p.id === project.programId);
        const criteria = program?.evaluationCriteria || [];
        const projectEvals = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at);
        doc.addPage();
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text('DÉTAIL DES ÉVALUATIONS', margin, 16);
        doc.setFontSize(13);
        doc.text(project.title, margin, 25);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Programme : ${program?.name || 'N/A'} | Statut : ${project.status}`, margin, 32);
        doc.text(`Score consolidé : ${project.averageEvaluationScore !== undefined ? `${Math.round(Number(project.averageEvaluationScore))}%` : 'N/A'} | ${projectEvals.length} évaluation(s)`, margin, 38);

        const evaluatorRows = projectEvals.map(evaluation => [
          evaluatorLabel(evaluation.evaluator_id),
          evaluation.submitted_at ? new Date(evaluation.submitted_at).toLocaleDateString('fr-FR') : 'N/A',
          evaluation.total_score !== null ? Number(evaluation.total_score).toFixed(1) : 'N/A',
          evaluation.recommended_status ? (recommendationLabels[evaluation.recommended_status] || evaluation.recommended_status) : 'N/A',
          evaluation.evaluation_notes || 'Aucune synthèse'
        ]);

        autoTable(doc, {
          startY: 45,
          head: [['Évaluateur', 'Date', 'Score de la soumission', 'Recommandation', 'Commentaire général']],
          body: evaluatorRows.length > 0 ? evaluatorRows : [['Aucune évaluation reçue', '', '', '', '']],
          theme: 'grid',
          headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 8, fontStyle: 'bold' },
          bodyStyles: { fontSize: 8, overflow: 'linebreak', valign: 'top' },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 25 }, 2: { cellWidth: 35 }, 3: { cellWidth: 35 }, 4: { cellWidth: 125 } },
          margin: { left: margin, right: margin }
        });

        let nextY = (doc as any).lastAutoTable.finalY + 10;
        criteria.forEach((criterion) => {
          const commentRows: (string | number)[][] = [];
          projectEvals.forEach(evaluation => {
            const score = evaluation.evaluation_scores?.[criterion.id];
            const comment = evaluation.evaluation_comments?.[criterion.id];
            commentRows.push([
              evaluatorLabel(evaluation.evaluator_id),
              score !== undefined ? `${score}/${criterion.maxScore}` : 'N/A',
              comment || 'Aucun commentaire'
            ]);
          });

          if (nextY > doc.internal.pageSize.getHeight() - 55) {
            doc.addPage();
            nextY = 16;
          }
          doc.setFontSize(10);
          doc.setFont('helvetica', 'bold');
          doc.text(`Critère : ${criterion.name}`, margin, nextY);
          doc.setFont('helvetica', 'normal');
          autoTable(doc, {
            startY: nextY + 4,
            head: [['Évaluateur', 'Score', 'Commentaire']],
            body: commentRows.length > 0 ? commentRows : [['N/A', 'N/A', 'Aucun commentaire']],
            theme: 'striped',
            headStyles: { fillColor: [107, 114, 128], textColor: 255, fontSize: 8 },
            bodyStyles: { fontSize: 8, overflow: 'linebreak', valign: 'top' },
            columnStyles: { 0: { cellWidth: 40 }, 1: { cellWidth: 28 }, 2: { cellWidth: 187 } },
            margin: { left: margin, right: margin }
          });
          nextY = (doc as any).lastAutoTable.finalY + 8;
        });
      });

      addFooter();
      const exportName = projectsToExport.length === 1
        ? `Rapport_Evaluations_${projectsToExport[0].title.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
        : `Rapports_Evaluations_Complets_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(exportName);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Rapports Évaluations</h1>
          <p className="text-sm text-gray-500 mt-1">
            État des évaluations et notes par critère et par évaluateur pour chaque soumission.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportExcel} disabled={isExporting || filteredProjects.length === 0} leftIcon={<FileSpreadsheet className="h-4 w-4" />}>
            Export Excel
          </Button>
          <Button variant="outline" onClick={handleExportPDF} disabled={isExporting || filteredProjects.length === 0} leftIcon={<Printer className="h-4 w-4" />}>
            Export PDF complet
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="px-4 py-3 rounded-md text-sm bg-red-50 text-red-800 border border-red-200">
          {loadError}
        </div>
      )}

      {/* Mini tableau de bord */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Dossiers</p>
                <p className="text-2xl font-bold text-gray-900">{dashboardStats.total}</p>
              </div>
              <ClipboardList className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Évaluations reçues</p>
                <p className="text-2xl font-bold text-gray-900">{dashboardStats.evaluationsReceived}</p>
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
                <p className="text-2xl font-bold text-gray-900">{dashboardStats.belowMin}</p>
              </div>
              <AlertTriangle className="h-8 w-8 text-amber-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Score moyen global</p>
                <p className="text-2xl font-bold text-gray-900">
                  {dashboardStats.globalAverage !== null ? `${dashboardStats.globalAverage}%` : 'N/A'}
                </p>
              </div>
              <Gauge className="h-8 w-8 text-blue-600" />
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
                value={filters.partnerId}
                onChange={(e) => setFilters(prev => ({ ...prev, partnerId: e.target.value, programId: 'all' }))}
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
                value={filters.programId}
                onChange={(e) => setFilters(prev => ({ ...prev, programId: e.target.value }))}
              >
                <option value="all">Tous les programmes</option>
                {relevantPrograms.map(program => (
                  <option key={program.id} value={program.id}>{program.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Statut</label>
              <select
                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={filters.status}
                onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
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
                  value={filters.searchTerm}
                  onChange={(e) => setFilters(prev => ({ ...prev, searchTerm: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tableau croisé */}
      <Card>
        <CardHeader>
          <CardTitle>Notes par critère et par évaluateur</CardTitle>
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
            <div className="space-y-6 overflow-x-auto">
              {filteredProjects.map(project => {
                const program = programs.find(p => p.id === project.programId);
                const criteria = program?.evaluationCriteria || [];
                const projectEvals = (evaluationsByProject[project.id] || []).filter(e => e.submitted_at);
                const min = program?.minEvaluations ?? 1;
                const covered = Math.max(projectEvals.length, project.evaluationCount ?? 0);

                return (
                  <div key={project.id} className="border border-gray-200 rounded-lg overflow-hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-gray-50 border-b border-gray-200">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 text-sm">{project.title}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {program?.name || 'Programme inconnu'} · {projectEvals.length} évaluation(s) reçue(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleExportPDF([project])}
                          disabled={isExporting}
                          leftIcon={<Printer className="h-4 w-4" />}
                        >
                          Exporter ce dossier
                        </Button>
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
                    </div>

                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead>
                          <tr className="bg-gray-100">
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Évaluateur</th>
                            {criteria.map(criterion => (
                              <th key={criterion.id} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                {criterion.name}
                                <span className="block font-normal normal-case text-gray-400">max {criterion.maxScore}</span>
                              </th>
                            ))}
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Total</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Recommandation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {projectEvals.length === 0 ? (
                            <tr>
                              <td colSpan={criteria.length + 3} className="px-4 py-3 text-center text-sm text-gray-500">
                                Aucune évaluation reçue pour le moment.
                              </td>
                            </tr>
                          ) : (
                            projectEvals.map(evaluation => (
                              <tr key={evaluation.id} className="border-t border-gray-100 hover:bg-gray-50">
                                <td className="px-4 py-2 text-gray-900">{evaluatorLabel(evaluation.evaluator_id)}</td>
                                {criteria.map(criterion => {
                                  const score = evaluation.evaluation_scores?.[criterion.id];
                                  const comment = evaluation.evaluation_comments?.[criterion.id];
                                  return (
                                    <td key={criterion.id} className="px-4 py-2 text-gray-700" title={comment || ''}>
                                      {score !== undefined ? `${score}/${criterion.maxScore}` : 'N/A'}
                                    </td>
                                  );
                                })}
                                <td className="px-4 py-2 font-medium text-gray-900">
                                  {evaluation.total_score !== null ? Number(evaluation.total_score).toFixed(1) : 'N/A'}
                                </td>
                                <td className="px-4 py-2 text-gray-700">
                                  {evaluation.recommended_status === 'selected' ? 'Sélectionné' :
                                   evaluation.recommended_status === 'pre_selected' ? 'Présélectionné' :
                                   evaluation.recommended_status === 'rejected' ? 'Rejeté' : 'N/A'}
                                </td>
                              </tr>
                            ))
                          )}
                          {/* Ligne des moyennes consolidées */}
                          <tr className="border-t border-gray-200 bg-blue-50">
                            <td className="px-4 py-2 font-medium text-gray-900">Moyenne consolidée</td>
                            {criteria.map(criterion => {
                              const average = project.averageEvaluationScores?.[criterion.id];
                              return (
                                <td key={criterion.id} className="px-4 py-2 font-medium text-gray-900">
                                  {average !== undefined ? Number(average).toFixed(1) : 'N/A'}
                                </td>
                              );
                            })}
                            <td className="px-4 py-2 font-bold text-gray-900">
                              {project.averageEvaluationScore !== undefined ? `${Math.round(Number(project.averageEvaluationScore))}%` : 'N/A'}
                            </td>
                            <td className="px-4 py-2 text-gray-500">—</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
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

export default EvaluationReportsPage;
