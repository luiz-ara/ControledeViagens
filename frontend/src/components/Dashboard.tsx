import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  LuCalendar,
  LuCircleDollarSign,
  LuPlane,
  LuTrendingUp,
} from 'react-icons/lu';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Title, Tooltip, Legend, Filler } from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import { hasPermission } from '../utils/permissions';
import AppPageLayout from './layout/AppPageLayout';
import { useChartColors } from '../hooks/useChartColors';
import './Dashboard.css';
import './layout/KpiGrid.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Title, Tooltip, Legend, Filler);

interface DashboardProps {
  token: string | null;
}

interface DashboardData {
  totalTravels: number;
  totalExpenses: number;
  monthlyExpenses: { month: string; total: number }[];
  expensesByDocumentType: { type: string; total: number }[];
  expensesByDestination: { destination: string; total: number }[];
  travelsStatusDistribution: { status: string; count: number }[];
}

const Dashboard: React.FC<DashboardProps> = ({ token }) => {
  const chart = useChartColors();
  const canNewTravel = useMemo(() => hasPermission('travels:create'), []);

  const [dashboardData, setDashboardData] = useState<DashboardData>({
    totalTravels: 0,
    totalExpenses: 0,
    monthlyExpenses: [],
    expensesByDocumentType: [],
    expensesByDestination: [],
    travelsStatusDistribution: [],
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    if (!token) {
      setError('Usuário não autenticado');
      setLoading(false);
      return;
    }

    try {
      const dashboardResponse = await axios.get(`${API_ENDPOINTS.travels}/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = dashboardResponse.data;
      const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const monthlyExpensesMap = new Map<string, number>();
      months.forEach((month) => monthlyExpensesMap.set(month, 0));

      if (Array.isArray(data.monthlyExpenses)) {
        data.monthlyExpenses.forEach((item: { month: string; total: number }) => {
          const [, month] = item.month.split('-');
          const monthIndex = parseInt(month, 10) - 1;
          if (monthIndex >= 0 && monthIndex < 12) {
            monthlyExpensesMap.set(months[monthIndex], item.total);
          }
        });
      }

      const monthlyExpenses = months.map((month) => ({
        month,
        total: monthlyExpensesMap.get(month) || 0,
      }));

      setDashboardData({
        totalTravels: data.totalTravels || 0,
        totalExpenses: data.totalExpenses || 0,
        monthlyExpenses,
        expensesByDocumentType: data.expensesByDocumentType || [],
        expensesByDestination: data.expensesByDestination || [],
        travelsStatusDistribution: data.travelsStatusDistribution || [],
      });
      setLoading(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao carregar dados do dashboard'));
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Mês', 'Gastos (R$)'];
    const rows = dashboardData.monthlyExpenses.map(item => [
      item.month,
      item.total.toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([`\ufeff${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `gastos_mensais_${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatCurrency = (value: number): string => {
    if (isNaN(value) || !isFinite(value)) return 'R$ 0,00';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  // 1. Gráfico de Evolução Mensal
  const monthlyChartData = {
    labels: dashboardData.monthlyExpenses.map((item) => item.month),
    datasets: [
      {
        label: 'Gastos Mensais',
        data: dashboardData.monthlyExpenses.map((item) => Number(item.total) || 0),
        fill: true,
        borderColor: chart.accent,
        backgroundColor: chart.accentFill,
        borderWidth: 3,
        tension: 0.35,
        pointBackgroundColor: chart.accent,
        pointRadius: 4.5,
        pointHoverRadius: 6,
      },
    ],
  };

  const monthlyChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => `Gastos: ${formatCurrency(context.parsed.y || 0)}`
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: chart.grid },
        ticks: {
          color: chart.text,
          callback: (value: any) => formatCurrency(value)
        }
      },
      x: {
        grid: { display: false },
        ticks: { color: chart.text }
      }
    }
  };

  // 2. Gráfico de Tipos de Comprovante
  const docTypeChartData = {
    labels: dashboardData.expensesByDocumentType.length > 0
      ? dashboardData.expensesByDocumentType.map(item => item.type)
      : ['Sem despesas'],
    datasets: [
      {
        data: dashboardData.expensesByDocumentType.length > 0
          ? dashboardData.expensesByDocumentType.map(item => item.total)
          : [0],
        backgroundColor: [
          chart.accentA70,
          'rgba(255, 99, 132, 0.7)',
          'rgba(75, 192, 192, 0.7)',
          'rgba(255, 205, 86, 0.7)',
          'rgba(153, 102, 255, 0.7)'
        ],
        borderColor: [
          chart.accent,
          'rgba(255, 99, 132, 1)',
          'rgba(75, 192, 192, 1)',
          'rgba(255, 205, 86, 1)',
          'rgba(153, 102, 255, 1)'
        ],
        borderWidth: 1.5,
      }
    ]
  };

  const docTypeChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right' as const,
        labels: { color: chart.text, font: { size: 10 } }
      },
      tooltip: {
        callbacks: {
          label: (context: any) => ` Total: ${formatCurrency(context.raw || 0)}`
        }
      }
    }
  };

  // 3. Gráfico de Top Destinos
  const destinationChartData = {
    labels: dashboardData.expensesByDestination.length > 0
      ? dashboardData.expensesByDestination.map(item => item.destination)
      : ['Sem dados'],
    datasets: [
      {
        label: 'Gastos (R$)',
        data: dashboardData.expensesByDestination.length > 0
          ? dashboardData.expensesByDestination.map(item => item.total)
          : [0],
        backgroundColor: 'rgba(75, 192, 192, 0.7)',
        borderColor: 'rgba(75, 192, 192, 1)',
        borderWidth: 1.5,
      }
    ]
  };

  const destinationChartOptions = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => ` Gastos: ${formatCurrency(context.parsed.x || 0)}`
        }
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: chart.grid },
        ticks: {
          color: chart.text,
          callback: (value: any) => formatCurrency(value)
        }
      },
      y: {
        grid: { display: false },
        ticks: { color: chart.text }
      }
    }
  };

  // 4. Gráfico de Status das Viagens
  const statusChartData = {
    labels: dashboardData.travelsStatusDistribution.length > 0
      ? dashboardData.travelsStatusDistribution.map(item => {
          if (item.status === 'approved') return 'Aprovada';
          if (item.status === 'rejected') return 'Recusada';
          return 'Pendente';
        })
      : ['Sem viagens'],
    datasets: [
      {
        label: 'Viagens',
        data: dashboardData.travelsStatusDistribution.length > 0
          ? dashboardData.travelsStatusDistribution.map(item => item.count)
          : [0],
        backgroundColor: dashboardData.travelsStatusDistribution.map(item => {
          if (item.status === 'approved') return 'rgba(40, 167, 69, 0.65)';
          if (item.status === 'rejected') return 'rgba(220, 53, 69, 0.65)';
          return 'rgba(255, 193, 7, 0.65)';
        }),
        borderColor: dashboardData.travelsStatusDistribution.map(item => {
          if (item.status === 'approved') return 'rgba(40, 167, 69, 1)';
          if (item.status === 'rejected') return 'rgba(220, 53, 69, 1)';
          return 'rgba(255, 193, 7, 1)';
        }),
        borderWidth: 1.5,
      }
    ]
  };

  const statusChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => ` Quantidade: ${context.parsed.y}`
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: chart.grid },
        ticks: {
          color: chart.text,
          stepSize: 1
        }
      },
      x: {
        grid: { display: false },
        ticks: { color: chart.text }
      }
    }
  };

  const averagePerTravel =
    dashboardData.totalTravels > 0 ? dashboardData.totalExpenses / dashboardData.totalTravels : 0;
  const currentMonthExpenses =
    dashboardData.monthlyExpenses[new Date().getMonth()]?.total ?? 0;
  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  const currentMonthLabel = monthNames[new Date().getMonth()];

  if (loading) {
    return (
      <AppPageLayout title="Painel Geral">
        <div className="loading">Carregando dados...</div>
      </AppPageLayout>
    );
  }

  if (error) {
    return (
      <AppPageLayout title="Painel Geral">
        <div className="error-message">{error}</div>
      </AppPageLayout>
    );
  }

  return (
    <AppPageLayout
      title="Painel Geral"
      primaryAction={{
        label: 'Nova Viagem',
        to: '/travels',
        visible: canNewTravel,
      }}
    >
      <div className="dashboard-kpi-grid">
        <article className="dashboard-kpi-card dashboard-kpi-card--green">
          <p className="dashboard-kpi-label">Total de Viagens</p>
          <p className="dashboard-kpi-value">{dashboardData.totalTravels}</p>
          <p className="dashboard-kpi-meta dashboard-kpi-meta--up">Registradas</p>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--green" aria-hidden>
            <LuPlane />
          </span>
        </article>
        <article className="dashboard-kpi-card dashboard-kpi-card--red">
          <p className="dashboard-kpi-label">Total de Gastos</p>
          <p className="dashboard-kpi-value">{formatCurrency(dashboardData.totalExpenses)}</p>
          <p className="dashboard-kpi-meta">Acumulado</p>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--red" aria-hidden>
            <LuCircleDollarSign />
          </span>
        </article>
        <article className="dashboard-kpi-card dashboard-kpi-card--amber">
          <p className="dashboard-kpi-label">Média por Viagem</p>
          <p className="dashboard-kpi-value">{formatCurrency(averagePerTravel)}</p>
          <p className="dashboard-kpi-meta">Por viagem</p>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--amber" aria-hidden>
            <LuTrendingUp />
          </span>
        </article>
        <article className="dashboard-kpi-card dashboard-kpi-card--slate">
          <p className="dashboard-kpi-label">Gastos ({currentMonthLabel})</p>
          <p className="dashboard-kpi-value">{formatCurrency(currentMonthExpenses)}</p>
          <p className="dashboard-kpi-meta">Este mês</p>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--slate" aria-hidden>
            <LuCalendar />
          </span>
        </article>
      </div>

      <div className="dashboard-grid-layout">
        {/* Gráfico 1: Evolução Mensal (Largura Total) */}
        <section className="dashboard-chart-box dashboard-chart-box--full">
          <div className="dashboard-chart-box-header">
            <h3>Gastos Mensais com Viagens</h3>
            <button
              type="button"
              className="page-header-secondary-btn"
              onClick={handleExportCSV}
              style={{
                padding: '6px 12px',
                fontSize: '0.85rem',
                backgroundColor: 'rgba(104, 121, 227, 0.1)',
                color: 'var(--theme-color, #6879E3)',
                border: '1.5px solid var(--theme-color, #6879E3)',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 'bold',
                transition: 'background-color 0.2s'
              }}
            >
              Exportar CSV
            </button>
          </div>
          <div style={{ flex: 1, minHeight: '260px', position: 'relative' }}>
            <Line data={monthlyChartData} options={monthlyChartOptions} />
          </div>
        </section>

        {/* Gráfico 2: Comprovantes */}
        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Gastos por Tipo de Comprovante</h3>
          </div>
          <div style={{ flex: 1, minHeight: '220px', position: 'relative' }}>
            <Doughnut data={docTypeChartData} options={docTypeChartOptions} />
          </div>
        </section>

        {/* Gráfico 3: Destinos */}
        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Top 5 Destinos (Maiores Gastos)</h3>
          </div>
          <div style={{ flex: 1, minHeight: '220px', position: 'relative' }}>
            <Bar data={destinationChartData} options={destinationChartOptions} />
          </div>
        </section>

        {/* Gráfico 4: Status das Viagens */}
        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Status das Viagens</h3>
          </div>
          <div style={{ flex: 1, minHeight: '220px', position: 'relative' }}>
            <Bar data={statusChartData} options={statusChartOptions} />
          </div>
        </section>
      </div>
    </AppPageLayout>
  );
};

export default Dashboard;
