import React, { useEffect, useState } from 'react';
import { usePermissions } from '../../hooks/usePermissions';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { LogIn, Download, FileText, Search, Calendar, X } from 'lucide-react';
import { LoginHistoryService, LoginHistoryEntry } from '../../services/loginHistoryService';

const LoginHistoryPage: React.FC = () => {
  const { checkPermission } = usePermissions();
  const [history, setHistory] = useState<LoginHistoryEntry[]>([]);
  const [filteredHistory, setFilteredHistory] = useState<LoginHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    if (!checkPermission('login_history.view')) {
      return;
    }
    loadHistory();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [searchTerm, startDate, endDate, history]);

  const loadHistory = async () => {
    setIsLoading(true);
    try {
      const data = await LoginHistoryService.getLoginHistory(200);
      setHistory(data);
    } catch (error) {
      console.error('Error loading login history:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...history];

    if (searchTerm) {
      filtered = filtered.filter(
        (entry) =>
          entry.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          entry.userName?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      filtered = filtered.filter((entry) => new Date(entry.createdAt) >= start);
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter((entry) => new Date(entry.createdAt) <= end);
    }

    setFilteredHistory(filtered);
  };

  const exportToExcel = async () => {
    const XLSX = await import('xlsx');
    const data = filteredHistory.map((entry) => ({
      Utilisateur: entry.userName || 'N/A',
      Email: entry.email,
      Date: new Date(entry.createdAt).toLocaleString('fr-FR'),
      Navigateur: entry.userAgent || 'N/A',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Connexions');
    XLSX.writeFile(wb, `historique-connexions-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToPDF = async () => {
    setIsExportingPdf(true);
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable')
      ]);

      const doc = new jsPDF();
      const margin = 14;

      doc.setFontSize(16);
      doc.text('Historique des connexions', margin, 15);

      doc.setFontSize(10);
      doc.text(`Genere le ${new Date().toLocaleDateString('fr-FR')}`, margin, 22);

      const tableData = filteredHistory.map((entry) => [
        entry.userName || 'N/A',
        entry.email,
        new Date(entry.createdAt).toLocaleString('fr-FR'),
        entry.userAgent ? entry.userAgent.substring(0, 60) : 'N/A',
      ]);

      autoTable(doc, {
        startY: 30,
        head: [['Utilisateur', 'Email', 'Date', 'Navigateur']],
        body: tableData,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [41, 128, 185] },
      });

      doc.save(`historique-connexions-${new Date().toISOString().split('T')[0]}.pdf`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (!checkPermission('login_history.view')) {
    return (
      <div className="p-8">
        <Card>
          <CardContent>
            <p className="text-center text-gray-600">
              Vous n'avez pas la permission d'accéder à cette page.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const today = new Date().toDateString();
  const todayCount = history.filter((e) => new Date(e.createdAt).toDateString() === today).length;
  const last24hCount = history.filter(
    (e) => Date.now() - new Date(e.createdAt).getTime() < 24 * 60 * 60 * 1000
  ).length;
  const uniqueUsers = new Set(history.map((e) => e.email)).size;

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
          <LogIn className="w-8 h-8" />
          Historique des connexions
        </h1>
        <p className="text-gray-600 mt-2">
          Consultez l'historique des connexions à la plateforme.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-blue-600">{last24hCount}</div>
            <div className="text-sm text-gray-600">Connexions (24 dernières heures)</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-green-600">{todayCount}</div>
            <div className="text-sm text-gray-600">Connexions aujourd'hui</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-purple-600">{uniqueUsers}</div>
            <div className="text-sm text-gray-600">Utilisateurs distincts</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recherche</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Search className="inline w-4 h-4 mr-1" />
                Rechercher
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Nom ou email de l'utilisateur..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-end gap-2">
              <Button onClick={exportToExcel} variant="outline" size="sm">
                <Download className="w-4 h-4 mr-2" />
                Excel
              </Button>
              <Button onClick={exportToPDF} variant="outline" size="sm" isLoading={isExportingPdf}>
                <FileText className="w-4 h-4 mr-2" />
                PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Calendar className="inline w-4 h-4 mr-1" />
                Date de début
              </label>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Calendar className="inline w-4 h-4 mr-1" />
                Date de fin
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-end">
              {(startDate || endDate || searchTerm) && (
                <Button
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    setSearchTerm('');
                  }}
                  variant="outline"
                  size="sm"
                >
                  <X className="w-4 h-4 mr-2" />
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>
            Connexions ({filteredHistory.length} {filteredHistory.length > 1 ? 'entrées' : 'entrée'})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
              <p className="text-gray-600 mt-2">Chargement...</p>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-center py-8 text-gray-600">
              Aucune connexion enregistrée pour le moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">
                      Utilisateur
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">
                      Email
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">
                      Date
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">
                      Navigateur
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredHistory.map((entry) => (
                    <tr key={entry.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {entry.userName || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{entry.email}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {new Date(entry.createdAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {entry.userAgent || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default LoginHistoryPage;
