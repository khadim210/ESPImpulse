import { Project } from '../stores/projectStore';
import { Program, Partner } from '../stores/programStore';
import { ProjectEvaluation } from '../services/projectEvaluationService';
import { anonymizeEvaluator } from './evaluatorAnonymizer';
import logoUrl from '../assets/Logo_senegal-ucad.png';

const loadLogoAsBase64 = async (): Promise<string | null> => {
  try {
    const response = await fetch(logoUrl);
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

// Rapport individuel d'évaluation : détaille l'évaluation d'un évaluateur
// sur un dossier. Les autres évaluateurs du dossier sont anonymisés.
export const generateIndividualEvaluationReport = async (
  project: Project,
  program: Program,
  partner: Partner | null,
  evaluation: ProjectEvaluation,
  ownEvaluation: boolean
): Promise<void> => {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);

  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.width;
  const pageHeight = pdf.internal.pageSize.height;
  const margin = 20;
  const maxWidth = pageWidth - 2 * margin;
  let yPosition = margin;

  const checkPageBreak = (requiredSpace: number) => {
    if (yPosition + requiredSpace > pageHeight - margin - 20) {
      pdf.addPage();
      yPosition = margin;
      return true;
    }
    return false;
  };

  const addSection = (title: string) => {
    checkPageBreak(20);
    pdf.setFontSize(13);
    pdf.setFont('helvetica', 'bold');
    pdf.text(title, margin, yPosition);
    yPosition += 10;
  };

  const logoBase64 = await loadLogoAsBase64();

  if (logoBase64) {
    pdf.addImage(logoBase64, 'PNG', margin, yPosition - 10, 22, 22);
  }

  pdf.setFontSize(18);
  pdf.setFont('helvetica', 'bold');
  pdf.text('RAPPORT D\'EVALUATION INDIVIDUEL', pageWidth / 2 + 12, yPosition, { align: 'center' });
  yPosition += 12;

  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'bolditalic');
  pdf.text('Plateforme ESP Impulse', pageWidth / 2 + 12, yPosition, { align: 'center' });
  yPosition += 8;

  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(9);
  pdf.text('Solution d\'evaluation et de financement intelligent des PME africaines', pageWidth / 2 + 12, yPosition, { align: 'center' });
  yPosition += 20;

  // 1. Informations générales
  addSection('1. Informations Générales');
  autoTable(pdf, {
    startY: yPosition,
    head: [],
    body: [
      ['Titre du projet', project.title],
      ['Programme', program.name],
      ['Partenaire', partner?.name || 'N/A'],
      ['Évaluateur', ownEvaluation ? 'Vous (évaluateur)' : anonymizeEvaluator(evaluation.evaluator_id)],
      ['Date d\'évaluation', evaluation.submitted_at
        ? new Date(evaluation.submitted_at).toLocaleDateString('fr-FR')
        : 'Brouillon'],
      ['Statut', evaluation.submitted_at ? 'Soumise' : 'Non soumise']
    ],
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 3, overflow: 'linebreak', cellWidth: 'wrap' },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55, halign: 'left' },
      1: { cellWidth: maxWidth - 55, halign: 'left' }
    },
    margin: { left: margin, right: margin }
  });
  yPosition = (pdf as any).lastAutoTable.finalY + 15;

  // 2. Scores par critère
  addSection('2. Scores par Critère');
  const criteria = program.evaluationCriteria || [];
  const scoresData = criteria.map(criterion => {
    const score = evaluation.evaluation_scores?.[criterion.id];
    const comment = evaluation.evaluation_comments?.[criterion.id] || '';
    return [
      criterion.name,
      `${criterion.weight}%`,
      score !== undefined ? `${score}/${criterion.maxScore}` : 'N/A',
      comment || 'Aucun commentaire'
    ];
  });

  if (scoresData.length > 0) {
    autoTable(pdf, {
      startY: yPosition,
      head: [['Critère', 'Pondération', 'Score', 'Observation']],
      body: scoresData,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 9, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 8, cellPadding: 3, overflow: 'linebreak', cellWidth: 'wrap', valign: 'middle' },
      columnStyles: {
        0: { cellWidth: 45, halign: 'left' },
        1: { cellWidth: 22, halign: 'center' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: maxWidth - 89, halign: 'left' }
      },
      margin: { left: margin, right: margin }
    });
    yPosition = (pdf as any).lastAutoTable.finalY + 15;
  } else {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text('Aucun critère défini pour ce programme.', margin, yPosition);
    yPosition += 15;
  }

  // 3. Score total et recommandation
  addSection('3. Score Total et Recommandation');
  const recommendationLabels: Record<string, string> = {
    'selected': 'Sélectionné',
    'pre_selected': 'Présélectionné',
    'rejected': 'Rejeté'
  };
  autoTable(pdf, {
    startY: yPosition,
    head: [],
    body: [
      ['Score total pondéré', evaluation.total_score !== null ? `${Number(evaluation.total_score).toFixed(1)}` : 'N/A'],
      ['Recommandation', evaluation.recommended_status
        ? (recommendationLabels[evaluation.recommended_status] || evaluation.recommended_status)
        : 'N/A']
    ],
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55 },
      1: { cellWidth: maxWidth - 55 }
    },
    margin: { left: margin, right: margin }
  });
  yPosition = (pdf as any).lastAutoTable.finalY + 15;

  // 4. Synthèse
  if (evaluation.evaluation_notes) {
    addSection('4. Synthèse de l\'Évaluateur');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(evaluation.evaluation_notes, maxWidth);
    lines.forEach((line: string) => {
      checkPageBreak(6);
      pdf.text(line, margin, yPosition);
      yPosition += 5;
    });
    yPosition += 10;
  }

  // Footer sur toutes les pages
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(200, 200, 200);
    pdf.setLineWidth(0.3);
    pdf.line(margin, pageHeight - 18, pageWidth - margin, pageHeight - 18);

    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 100, 100);
    pdf.text(`Page ${i} / ${totalPages}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
    pdf.text('ESP Impulse — Rapport individuel', margin, pageHeight - 10);
    pdf.text(new Date().toLocaleDateString('fr-FR'), pageWidth - margin - 25, pageHeight - 10);
    pdf.setTextColor(0, 0, 0);
  }

  const authorLabel = ownEvaluation ? 'Ma' : anonymizeEvaluator(evaluation.evaluator_id).replace(/ /g, '_');
  const fileName = `Rapport_Evaluation_Individuel_${project.title.replace(/[^a-zA-Z0-9]/g, '_')}_${authorLabel}_${new Date().toISOString().split('T')[0]}.pdf`;
  pdf.save(fileName);
};
