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
      const XLSX = await import('xlsx-js-style');
      const wb = XLSX.utils.book_new();
      const reportDate = new Date().toLocaleDateString('fr-FR');
      const green = '006633';
      const darkGreen = '004D26';
      const lightGreen = 'E2F0D9';
      const borderColor = 'B7C9BC';
      const white = 'FFFFFF';
      const gray = 'F3F6F4';

      const baseStyle = {
        font: { name: 'Calibri', sz: 11, color: { rgb: '1F2937' } },
        alignment: { vertical: 'center', wrapText: true },
        border: {
          top: { style: 'thin', color: { rgb: borderColor } },
          bottom: { style: 'thin', color: { rgb: borderColor } },
          left: { style: 'thin', color: { rgb: borderColor } },
          right: { style: 'thin', color: { rgb: borderColor } }
        }
      };
      const headerStyle = {
        ...baseStyle,
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: white } },
        fill: { patternType: 'solid', fgColor: { rgb: darkGreen } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
      };
      const titleStyle = {
        font: { name: 'Calibri', sz: 16, bold: true, color: { rgb: white } },
        fill: { patternType: 'solid', fgColor: { rgb: green } },
        alignment: { horizontal: 'left', vertical: 'center' }
      };
      const subtitleStyle = {
        font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: white } },
        fill: { patternType: 'solid', fgColor: { rgb: green } },
        alignment: { horizontal: 'left', vertical: 'center' }
      };

      const styledCell = (value: unknown, style = baseStyle) => ({
        v: value ?? 'N/A',
        t: typeof value === 'number' ? 'n' : 's',
        s: style
      });

      const rankedProjects = [...filteredProjects].sort((a, b) =>
        Number(b.averageEvaluationScore ?? -1) - Number(a.averageEvaluationScore ?? -1)
      );
      const criteria = programs
        .filter(program => rankedProjects.some(project => project.programId === program.id))
        .flatMap(program => program.evaluationCriteria || [])
        .filter((criterion, index, all) => all.findIndex(item => item.id === criterion.id) === index);
      const summaryHeader = [
        'Rang',
        'Titre',
        'Programme',
        'Statut',
        'Nb évaluateurs affectés',
        'Nb évaluations reçues',
        'Score moyen (%)',
        ...criteria.map(criterion => `Moyenne - ${criterion.name} (/${criterion.maxScore})`)
      ];
      const summaryRows = [
        [
          styledCell('Classement des projets évalués', titleStyle),
          ...Array(summaryHeader.length - 1).fill(styledCell('', titleStyle))
        ],
        [
          styledCell(`Fonds Compétitif d’Impulsion à la Recherche (FIRE) — Session ${new Date().getFullYear()}`, subtitleStyle),
          ...Array(summaryHeader.length - 2).fill(styledCell('', subtitleStyle)),
          styledCell(`Rapport du ${reportDate}`, subtitleStyle)
        ],
        Array(summaryHeader.length).fill(styledCell('', { fill: { patternType: 'solid', fgColor: { rgb: white } } })),
        summaryHeader.map(header => styledCell(header, headerStyle)),
        ...rankedProjects.map((project, index) => {
          const program = programs.find(item => item.id === project.programId);
          const projectEvals = (evaluationsByProject[project.id] || []).filter(evaluation => evaluation.submitted_at);
          const score = project.averageEvaluationScore !== undefined ? Number(project.averageEvaluationScore) : null;
          const rowStyle = { ...baseStyle, fill: { patternType: 'solid', fgColor: { rgb: index % 2 === 0 ? lightGreen : white } } };
          const scoreStyle = {
            ...rowStyle,
            font: { ...rowStyle.font, bold: true },
            fill: {
              patternType: 'solid',
              fgColor: { rgb: score === null ? gray : score >= 80 ? 'C6E0B4' : score >= 60 ? 'FFE699' : 'F4B084' }
            },
            alignment: { horizontal: 'center', vertical: 'center' }
          };
          return [
            styledCell(index + 1, { ...rowStyle, alignment: { horizontal: 'center', vertical: 'center' } }),
            styledCell(project.title, rowStyle),
            styledCell(program?.name || 'N/A', rowStyle),
            styledCell(project.status, { ...rowStyle, font: { ...rowStyle.font, bold: true, color: { rgb: '006100' } } }),
            styledCell(project.evaluationCount ?? projectEvals.length, { ...rowStyle, alignment: { horizontal: 'center', vertical: 'center' } }),
            styledCell(projectEvals.length, { ...rowStyle, alignment: { horizontal: 'center', vertical: 'center' } }),
            styledCell(score !== null ? Number(score.toFixed(1)) : 'N/A', scoreStyle),
            ...criteria.map(criterion => {
              const average = project.averageEvaluationScores?.[criterion.id];
              return styledCell(average !== undefined ? Number(Number(average).toFixed(1)) : 'N/A', { ...rowStyle, alignment: { horizontal: 'center', vertical: 'center' } });
            })
          ];
        })
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
      const lastSummaryColumn = XLSX.utils.encode_col(summaryHeader.length - 1);
      wsSummary['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: summaryHeader.length - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, summaryHeader.length - 3) } }
      ];
      wsSummary['!cols'] = [
        { wch: 8 }, { wch: 42 }, { wch: 34 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 15 },
        ...criteria.map(() => ({ wch: 20 }))
      ];
      wsSummary['!rows'] = [{ hpt: 30 }, { hpt: 22 }, { hpt: 8 }, { hpt: 46 }];
      wsSummary['!autofilter'] = { ref: `A4:${lastSummaryColumn}${summaryRows.length}` };
      wsSummary['!freeze'] = { xSplit: 0, ySplit: 4 };
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Synthese par dossier');

      const detailHeader = [
        'Projet',
        'Programme',
        'Évaluateur anonymisé',
        'Date',
        'Score total',
        'Recommandation',
        ...criteria.map(criterion => `Score - ${criterion.name}`),
        'Commentaire général',
        ...criteria.map(criterion => `Commentaire - ${criterion.name}`)
      ];
      const detailRows = [
        [styledCell('Détail par évaluateur', titleStyle), ...Array(detailHeader.length - 1).fill(styledCell('', titleStyle))],
        [styledCell(`Rapport du ${reportDate}`, subtitleStyle), ...Array(detailHeader.length - 1).fill(styledCell('', subtitleStyle))],
        detailHeader.map(header => styledCell(header, headerStyle))
      ];
      rankedProjects.forEach(project => {
        const program = programs.find(item => item.id === project.programId);
        const projectEvals = (evaluationsByProject[project.id] || []).filter(evaluation => evaluation.submitted_at);
        projectEvals.forEach((evaluation, index) => {
          const rowStyle = { ...baseStyle, fill: { patternType: 'solid', fgColor: { rgb: index % 2 === 0 ? lightGreen : white } } };
          detailRows.push([
            styledCell(project.title, rowStyle),
            styledCell(program?.name || 'N/A', rowStyle),
            styledCell(evaluatorLabel(evaluation.evaluator_id), rowStyle),
            styledCell(evaluation.submitted_at ? new Date(evaluation.submitted_at).toLocaleDateString('fr-FR') : 'N/A', rowStyle),
            styledCell(evaluation.total_score !== null ? Number(Number(evaluation.total_score).toFixed(1)) : 'N/A', rowStyle),
            styledCell(evaluation.recommended_status || 'N/A', rowStyle),
            ...criteria.map(criterion => {
              const score = evaluation.evaluation_scores?.[criterion.id];
              return styledCell(score !== undefined ? `${score}/${criterion.maxScore}` : 'N/A', rowStyle);
            }),
            styledCell(evaluation.evaluation_notes || 'Aucun commentaire', rowStyle),
            ...criteria.map(criterion => styledCell(evaluation.evaluation_comments?.[criterion.id] || 'Aucun commentaire', rowStyle))
          ]);
        });
      });
      const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
      wsDetail['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: detailHeader.length - 1 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: detailHeader.length - 1 } }];
      wsDetail['!cols'] = [{ wch: 38 }, { wch: 30 }, { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, ...criteria.map(() => ({ wch: 18 })), { wch: 42 }, ...criteria.map(() => ({ wch: 42 }))];
      wsDetail['!rows'] = [{ hpt: 28 }, { hpt: 20 }, { hpt: 42 }];
      wsDetail['!autofilter'] = { ref: `A3:${XLSX.utils.encode_col(detailHeader.length - 1)}${detailRows.length}` };
      wsDetail['!freeze'] = { xSplit: 0, ySplit: 3 };
      XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail par evaluateur');

      wb.Props = {
        Title: 'Classement des projets évalués',
        Subject: 'Rapport des évaluations',
        Author: 'Plateforme ESP Impulse',
        Company: 'ESP — UCAD'
      };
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
          doc.text('ESP Impulse — Rapports d’évaluation', margin, pageHeight - 7);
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
