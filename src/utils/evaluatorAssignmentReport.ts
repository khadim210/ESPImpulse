import type { User } from '../stores/userManagementStore';
import { anonymizeEvaluator } from './evaluatorAnonymizer';
import logoUrl from '../assets/Logo_senegal-ucad.png';

const loadLogoAsBase64 = async (): Promise<string | null> => {
  try {
    const response = await fetch(logoUrl);
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

export const generateEvaluatorAssignmentReport = async (
  programName: string,
  selectedEvaluators: User[]
): Promise<void> => {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);

  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.width;
  const pageHeight = pdf.internal.pageSize.height;
  const margin = 18;
  const logoBase64 = await loadLogoAsBase64();

  if (logoBase64) {
    pdf.addImage(logoBase64, 'PNG', margin, 12, 20, 20);
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text('LISTE DES ÉVALUATEURS DÉSIGNÉS', pageWidth / 2, 20, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(`Programme : ${programName}`, pageWidth / 2, 29, { align: 'center' });
  pdf.text(`Généré le : ${new Date().toLocaleDateString('fr-FR')}`, pageWidth / 2, 35, { align: 'center' });

  autoTable(pdf, {
    startY: 48,
    head: [['N°', 'Évaluateur', 'Email', 'Code d’anonymat']],
    body: selectedEvaluators.map((evaluator, index) => [
      String(index + 1),
      evaluator.name,
      evaluator.email,
      anonymizeEvaluator(evaluator.id)
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: 255,
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: { fontSize: 9, cellPadding: 4 },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      1: { cellWidth: 55 },
      2: { cellWidth: 65 },
      3: { cellWidth: 45, halign: 'center', fontStyle: 'bold' }
    },
    margin: { left: margin, right: margin }
  });

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(200, 200, 200);
    pdf.setLineWidth(0.3);
    pdf.line(margin, pageHeight - 18, pageWidth - margin, pageHeight - 18);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 100, 100);
    pdf.text(`Page ${page} / ${totalPages}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
    pdf.text('Woluma Platform - Désignation des évaluateurs', margin, pageHeight - 10);
    pdf.setTextColor(0, 0, 0);
  }

  const safeProgramName = programName.replace(/[^a-zA-Z0-9]/g, '_');
  pdf.save(`Evaluateurs_${safeProgramName}_${new Date().toISOString().split('T')[0]}.pdf`);
};
