import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
  LuCircleAlert,
  LuCircleCheck,
  LuCircleDollarSign,
  LuClock,
  LuFileWarning,
  LuHourglass,
  LuPlane,
  LuTrendingUp,
} from 'react-icons/lu';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Title, Tooltip, Legend, Filler } from 'chart.js';
import type { Plugin } from 'chart.js';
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

interface AttentionData {
  missingReceiptsCount: number;
  missingReceiptsTravels: { id: number; destination: string; employee: string; startDate: string; missing: number }[];
  oldReimbursementsCount: number;
  oldReimbursementsTotal: number;
  pendingApprovalsCount: number;
  oldestPendingDays: number;
  approvalEnabled?: boolean;
}

interface DashboardData {
  totalTravels: number;
  totalExpenses: number;
  monthlyExpenses: { month: string; total: number }[];
  monthlyTravels: { month: string; count: number }[];
  expensesByDocumentType: { type: string; total: number }[];
  expensesByDestination: { destination: string; total: number }[];
  travelsStatusDistribution: { status: string; count: number }[];
  previous: { totalTravels: number; totalExpenses: number } | null;
  attention: AttentionData;
}

type PeriodPreset = 'month' | '3m' | '12m' | 'year' | 'all' | 'custom';

const PERIOD_OPTIONS: { id: PeriodPreset; label: string }[] = [
  { id: 'month', label: 'Este mês' },
  { id: '3m', label: '3 meses' },
  { id: '12m', label: '12 meses' },
  { id: 'year', label: 'Este ano' },
  { id: 'all', label: 'Tudo' },
  { id: 'custom', label: 'Personalizado' },
];

const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const PERIOD_KEY = 'dashboardPeriod';

const EMPTY_ATTENTION: AttentionData = {
  missingReceiptsCount: 0,
  missingReceiptsTravels: [],
  oldReimbursementsCount: 0,
  oldReimbursementsTotal: 0,
  pendingApprovalsCount: 0,
  oldestPendingDays: 0,
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function rangeForPreset(preset: PeriodPreset, custom: { from: string; to: string }): { from: string; to: string } | null {
  const today = new Date();
  switch (preset) {
    case 'month':
      return { from: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: toIsoDate(today) };
    case '3m':
      return { from: toIsoDate(new Date(today.getFullYear(), today.getMonth() - 2, 1)), to: toIsoDate(today) };
    case '12m':
      return { from: toIsoDate(new Date(today.getFullYear(), today.getMonth() - 11, 1)), to: toIsoDate(today) };
    case 'year':
      return { from: toIsoDate(new Date(today.getFullYear(), 0, 1)), to: toIsoDate(today) };
    case 'custom':
      return custom.from && custom.to && custom.from <= custom.to ? custom : null;
    default:
      return null;
  }
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${MONTHS_SHORT[idx] ?? m}/${(y ?? '').slice(2)}`;
}

const formatCurrency = (value: number): string => {
  if (isNaN(value) || !isFinite(value)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

/** Variação percentual contra o período anterior. */
const DeltaBadge: React.FC<{ current: number; previous?: number | null; invert?: boolean }> = ({ current, previous, invert }) => {
  if (previous === undefined || previous === null) return null;
  if (previous === 0) {
    return current === 0 ? <span className="kpi-delta kpi-delta--flat">= período anterior</span> : <span className="kpi-delta kpi-delta--flat">novo no período</span>;
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const up = pct > 0.05;
  const down = pct < -0.05;
  const good = invert ? down : up;
  const cls = !up && !down ? 'kpi-delta--flat' : good ? 'kpi-delta--good' : 'kpi-delta--bad';
  return (
    <span className={`kpi-delta ${cls}`} title="Comparado ao período anterior de mesmo tamanho">
      {up ? '▲' : down ? '▼' : '='} {Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%
    </span>
  );
};

/** Mini gráfico de linha em SVG. */
const Sparkline: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length < 2) return null;
  const w = 96;
  const h = 28;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 2 - ((v - min) / span) * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg className="kpi-sparkline" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

const DashboardSkeleton: React.FC = () => (
  <div className="dashboard-skeleton" aria-busy="true" aria-label="Carregando painel">
    <div className="dashboard-kpi-grid">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton-block skeleton-kpi" />
      ))}
    </div>
    <div className="skeleton-block skeleton-chart-full" />
    <div className="dashboard-grid-layout">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton-block skeleton-chart" />
      ))}
    </div>
  </div>
);

const Dashboard: React.FC<DashboardProps> = ({ token }) => {
  const chart = useChartColors();
  const navigate = useNavigate();
  const canNewTravel = useMemo(() => hasPermission('travels:create'), []);

  const [preset, setPreset] = useState<PeriodPreset>(() => {
    const saved = localStorage.getItem(PERIOD_KEY) as PeriodPreset | null;
    return saved && PERIOD_OPTIONS.some((o) => o.id === saved) && saved !== 'custom' ? saved : '12m';
  });
  const [customRange, setCustomRange] = useState<{ from: string; to: string }>({ from: '', to: '' });
  const range = useMemo(() => rangeForPreset(preset, customRange), [preset, customRange]);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 900px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = () => setIsNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const fetchDashboardData = useCallback(async () => {
    if (!token) {
      setError('Usuário não autenticado');
      setLoading(false);
      return;
    }
    if (preset === 'custom' && !range) return;

    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (range) {
        params.from = range.from;
        params.to = range.to;
      }
      const { data } = await axios.get(`${API_ENDPOINTS.travels}/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      setDashboardData({
        totalTravels: data.totalTravels || 0,
        totalExpenses: data.totalExpenses || 0,
        monthlyExpenses: Array.isArray(data.monthlyExpenses) ? data.monthlyExpenses : [],
        monthlyTravels: Array.isArray(data.monthlyTravels) ? data.monthlyTravels : [],
        expensesByDocumentType: data.expensesByDocumentType || [],
        expensesByDestination: data.expensesByDestination || [],
        travelsStatusDistribution: data.travelsStatusDistribution || [],
        previous: data.previous ?? null,
        attention: { ...EMPTY_ATTENTION, ...(data.attention || {}) },
      });
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao carregar dados do dashboard'));
    } finally {
      setLoading(false);
    }
  }, [token, preset, range]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const choosePreset = (id: PeriodPreset) => {
    setPreset(id);
    if (id !== 'custom') {
      try { localStorage.setItem(PERIOD_KEY, id); } catch { /* ignore */ }
    }
  };

  /** Abre a lista de viagens filtrada pelo período atual. */
  const goToTravels = (extra: Record<string, string> = {}) => {
    const qs = new URLSearchParams();
    if (range) {
      qs.set('start', range.from);
      qs.set('end', range.to);
    }
    Object.entries(extra).forEach(([k, v]) => qs.set(k, v));
    const query = qs.toString();
    navigate(`/travels${query ? `?${query}` : ''}`);
  };

  const handleExportCSV = () => {
    if (!dashboardData) return;
    const headers = ['Mês', 'Gastos (R$)'];
    const rows = dashboardData.monthlyExpenses.map((item) => [formatMonthLabel(item.month), item.total.toFixed(2)]);
    const csvContent = [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\n');
    const blob = new Blob([`﻿${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `gastos_mensais_${range ? `${range.from}_${range.to}` : 'total'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const periodBar = (
    <div className="dashboard-period-bar" role="group" aria-label="Período do painel">
      <div className="dashboard-period-chips">
        {PERIOD_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`dashboard-period-chip${preset === o.id ? ' is-active' : ''}`}
            aria-pressed={preset === o.id}
            onClick={() => choosePreset(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="dashboard-period-custom">
          <label>
            De
            <input type="date" value={customRange.from} max={customRange.to || undefined}
              onChange={(e) => setCustomRange((r) => ({ ...r, from: e.target.value }))} />
          </label>
          <label>
            Até
            <input type="date" value={customRange.to} min={customRange.from || undefined}
              onChange={(e) => setCustomRange((r) => ({ ...r, to: e.target.value }))} />
          </label>
        </div>
      )}
    </div>
  );

  const layoutProps = {
    title: 'Painel Geral',
    primaryAction: { label: 'Nova Viagem', to: '/travels', visible: canNewTravel },
  };

  if (error) {
    return (
      <AppPageLayout {...layoutProps}>
        {periodBar}
        <div className="error-message">{error}</div>
      </AppPageLayout>
    );
  }

  if (loading || !dashboardData) {
    return (
      <AppPageLayout {...layoutProps}>
        {periodBar}
        {preset === 'custom' && !range ? (
          <p className="dashboard-hint">Escolha as datas inicial e final para ver o painel.</p>
        ) : (
          <DashboardSkeleton />
        )}
      </AppPageLayout>
    );
  }

  const d = dashboardData;
  const prev = d.previous;
  const averagePerTravel = d.totalTravels > 0 ? d.totalExpenses / d.totalTravels : 0;
  const prevAverage = prev ? (prev.totalTravels > 0 ? prev.totalExpenses / prev.totalTravels : 0) : null;
  const att = d.attention;
  const hasAttention = att.missingReceiptsCount > 0 || att.oldReimbursementsCount > 0 || att.pendingApprovalsCount > 0;

  // 1. Evolução mensal
  const monthlyChartData = {
    labels: d.monthlyExpenses.map((item) => formatMonthLabel(item.month)),
    datasets: [
      {
        label: 'Gastos Mensais',
        data: d.monthlyExpenses.map((item) => Number(item.total) || 0),
        fill: true,
        borderColor: chart.accent,
        backgroundColor: chart.accentFill,
        borderWidth: 2.5,
        tension: 0.35,
        pointBackgroundColor: chart.accent,
        pointRadius: 3.5,
        pointHoverRadius: 6,
      },
    ],
  };

  const monthlyChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (ctx: any) => `Gastos: ${formatCurrency(ctx.parsed.y || 0)}` } },
    },
    scales: {
      y: { beginAtZero: true, grid: { color: chart.grid }, ticks: { color: chart.text, callback: (v: any) => formatCurrency(v) } },
      x: { grid: { display: false }, ticks: { color: chart.text } },
    },
  };

  // 2. Tipos de comprovante (rosca com total no centro)
  const docColors = [chart.accentA70, 'rgba(244, 114, 182, 0.75)', 'rgba(45, 212, 191, 0.75)', 'rgba(251, 191, 36, 0.8)', 'rgba(167, 139, 250, 0.75)', 'rgba(148, 163, 184, 0.75)'];
  const docTotal = d.expensesByDocumentType.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const docTypeChartData = {
    labels: d.expensesByDocumentType.length > 0 ? d.expensesByDocumentType.map((i) => i.type) : ['Sem despesas'],
    datasets: [
      {
        data: d.expensesByDocumentType.length > 0 ? d.expensesByDocumentType.map((i) => i.total) : [1],
        backgroundColor: d.expensesByDocumentType.length > 0 ? docColors : [chart.grid],
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };

  const centerTotalPlugin: Plugin<'doughnut'> = {
    id: 'centerTotal',
    afterDraw: (c) => {
      const meta = c.getDatasetMeta(0);
      const first = meta?.data?.[0] as unknown as { x: number; y: number } | undefined;
      if (!first) return;
      const { ctx } = c;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = chart.text;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText('Total', first.x, first.y - 11);
      ctx.fillStyle = chart.accent;
      ctx.font = '700 14px Inter, system-ui, sans-serif';
      ctx.fillText(formatCurrency(docTotal), first.x, first.y + 8);
      ctx.restore();
    },
  };

  const docTypeChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: {
        position: (isNarrow ? 'bottom' : 'right') as 'bottom' | 'right',
        labels: { color: chart.text, font: { size: 11 }, boxWidth: 10, boxHeight: 10, usePointStyle: true },
      },
      tooltip: {
        enabled: d.expensesByDocumentType.length > 0,
        callbacks: { label: (ctx: any) => ` ${ctx.label}: ${formatCurrency(ctx.raw || 0)}` },
      },
    },
  };

  // 3. Top destinos
  const destinationChartData = {
    labels: d.expensesByDestination.length > 0 ? d.expensesByDestination.map((i) => i.destination) : ['Sem dados'],
    datasets: [
      {
        label: 'Gastos (R$)',
        data: d.expensesByDestination.length > 0 ? d.expensesByDestination.map((i) => i.total) : [0],
        backgroundColor: chart.accentA70,
        borderRadius: 6,
        borderSkipped: false,
      },
    ],
  };

  const destinationChartOptions = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (ctx: any) => ` Gastos: ${formatCurrency(ctx.parsed.x || 0)}` } },
    },
    scales: {
      x: { beginAtZero: true, grid: { color: chart.grid }, ticks: { color: chart.text, callback: (v: any) => formatCurrency(v) } },
      y: { grid: { display: false }, ticks: { color: chart.text } },
    },
  };

  // 4. Status das viagens
  const statusLabel = (s: string) => (s === 'approved' ? 'Aprovada' : s === 'rejected' ? 'Recusada' : 'Pendente');
  const statusColor = (s: string) => (s === 'approved' ? 'rgba(34, 197, 94, 0.75)' : s === 'rejected' ? 'rgba(239, 68, 68, 0.75)' : 'rgba(245, 158, 11, 0.8)');
  const statusChartData = {
    labels: d.travelsStatusDistribution.length > 0 ? d.travelsStatusDistribution.map((i) => statusLabel(i.status)) : ['Sem viagens'],
    datasets: [
      {
        label: 'Viagens',
        data: d.travelsStatusDistribution.length > 0 ? d.travelsStatusDistribution.map((i) => i.count) : [0],
        backgroundColor: d.travelsStatusDistribution.map((i) => statusColor(i.status)),
        borderRadius: 6,
        borderSkipped: false,
      },
    ],
  };

  const statusChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (_e: unknown, elements: { index: number }[]) => {
      const el = elements[0];
      if (!el) return;
      const status = d.travelsStatusDistribution[el.index]?.status;
      if (status) goToTravels({ status });
    },
    onHover: (e: any, elements: unknown[]) => {
      if (e?.native?.target) e.native.target.style.cursor = elements.length ? 'pointer' : 'default';
    },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (ctx: any) => ` Quantidade: ${ctx.parsed.y}`, footer: () => 'Clique para ver as viagens' } },
    },
    scales: {
      y: { beginAtZero: true, grid: { color: chart.grid }, ticks: { color: chart.text, stepSize: 1 } },
      x: { grid: { display: false }, ticks: { color: chart.text } },
    },
  };

  const kpiKeyHandler = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  return (
    <AppPageLayout {...layoutProps}>
      {periodBar}

      <div className="dashboard-kpi-grid">
        <article
          className="dashboard-kpi-card dashboard-kpi-card--green is-clickable"
          role="link"
          tabIndex={0}
          onClick={() => goToTravels()}
          onKeyDown={kpiKeyHandler(() => goToTravels())}
          title="Ver viagens do período"
        >
          <p className="dashboard-kpi-label">Total de Viagens</p>
          <p className="dashboard-kpi-value">{d.totalTravels}</p>
          <div className="dashboard-kpi-foot">
            <DeltaBadge current={d.totalTravels} previous={prev?.totalTravels} />
            <Sparkline values={d.monthlyTravels.map((m) => m.count)} />
          </div>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--green" aria-hidden><LuPlane /></span>
        </article>

        <article
          className="dashboard-kpi-card dashboard-kpi-card--red is-clickable"
          role="link"
          tabIndex={0}
          onClick={() => goToTravels()}
          onKeyDown={kpiKeyHandler(() => goToTravels())}
          title="Ver viagens do período"
        >
          <p className="dashboard-kpi-label">Total de Gastos</p>
          <p className="dashboard-kpi-value">{formatCurrency(d.totalExpenses)}</p>
          <div className="dashboard-kpi-foot">
            <DeltaBadge current={d.totalExpenses} previous={prev?.totalExpenses} invert />
            <Sparkline values={d.monthlyExpenses.map((m) => Number(m.total) || 0)} />
          </div>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--red" aria-hidden><LuCircleDollarSign /></span>
        </article>

        <article className="dashboard-kpi-card dashboard-kpi-card--amber">
          <p className="dashboard-kpi-label">Média por Viagem</p>
          <p className="dashboard-kpi-value">{formatCurrency(averagePerTravel)}</p>
          <div className="dashboard-kpi-foot">
            <DeltaBadge current={averagePerTravel} previous={prevAverage} invert />
          </div>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--amber" aria-hidden><LuTrendingUp /></span>
        </article>

        {att.approvalEnabled !== false && (
        <article
          className="dashboard-kpi-card dashboard-kpi-card--slate is-clickable"
          role="link"
          tabIndex={0}
          onClick={() => navigate('/travels?status=pending')}
          onKeyDown={kpiKeyHandler(() => navigate('/travels?status=pending'))}
          title="Ver viagens pendentes de aprovação"
        >
          <p className="dashboard-kpi-label">Aguardando Aprovação</p>
          <p className="dashboard-kpi-value">{att.pendingApprovalsCount}</p>
          <div className="dashboard-kpi-foot">
            <span className="kpi-delta kpi-delta--flat">
              {att.pendingApprovalsCount > 0 ? `mais antiga há ${att.oldestPendingDays} dia(s)` : 'nenhuma pendente'}
            </span>
          </div>
          <span className="dashboard-kpi-badge dashboard-kpi-badge--slate" aria-hidden><LuHourglass /></span>
        </article>
        )}
      </div>

      <section className={`dashboard-attention${hasAttention ? '' : ' is-ok'}`} aria-label="Pontos de atenção">
        <header className="dashboard-attention-header">
          {hasAttention ? <LuCircleAlert aria-hidden /> : <LuCircleCheck aria-hidden />}
          <h3>{hasAttention ? 'Atenção' : 'Tudo em ordem'}</h3>
        </header>
        {hasAttention ? (
          <div className="dashboard-attention-grid">
            {att.missingReceiptsCount > 0 && (
              <button type="button" className="dashboard-attention-item" onClick={() => goToTravels()}>
                <LuFileWarning aria-hidden />
                <span>
                  <strong>{att.missingReceiptsCount} viagem(ns) com gastos sem comprovante</strong>
                  <small>
                    {att.missingReceiptsTravels.slice(0, 3).map((t) => `${t.destination}${t.employee ? ` (${t.employee})` : ''}`).join(' · ')}
                    {att.missingReceiptsCount > 3 ? ' …' : ''}
                  </small>
                </span>
              </button>
            )}
            {att.oldReimbursementsCount > 0 && (
              <button type="button" className="dashboard-attention-item" onClick={() => navigate('/travels')}>
                <LuClock aria-hidden />
                <span>
                  <strong>{att.oldReimbursementsCount} reembolso(s) extra(s) pendente(s) há mais de 30 dias</strong>
                  <small>Total em aberto: {formatCurrency(att.oldReimbursementsTotal)}</small>
                </span>
              </button>
            )}
            {att.pendingApprovalsCount > 0 && (
              <button type="button" className="dashboard-attention-item" onClick={() => navigate('/travels?status=pending')}>
                <LuHourglass aria-hidden />
                <span>
                  <strong>{att.pendingApprovalsCount} viagem(ns) aguardando aprovação</strong>
                  <small>A mais antiga está parada há {att.oldestPendingDays} dia(s)</small>
                </span>
              </button>
            )}
          </div>
        ) : (
          <p className="dashboard-attention-ok">{att.approvalEnabled !== false ? 'Sem comprovantes faltando, reembolsos atrasados ou aprovações paradas.' : 'Sem comprovantes faltando ou reembolsos atrasados.'}</p>
        )}
      </section>

      <section className="dashboard-chart-box dashboard-chart-box--full dashboard-chart-box--hero">
        <div className="dashboard-chart-box-header">
          <h3>Gastos Mensais com Viagens</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            Exportar CSV
          </button>
        </div>
        <div className="dashboard-chart-canvas dashboard-chart-canvas--hero">
          {d.monthlyExpenses.length > 0 ? (
            <Line data={monthlyChartData} options={monthlyChartOptions} />
          ) : (
            <p className="dashboard-empty">Sem gastos no período.</p>
          )}
        </div>
      </section>

      <div className="dashboard-grid-layout">
        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Gastos por Tipo de Comprovante</h3>
          </div>
          <div className="dashboard-chart-canvas">
            <Doughnut key={`doc-${isNarrow}`} data={docTypeChartData} options={docTypeChartOptions} plugins={[centerTotalPlugin]} />
          </div>
        </section>

        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Top 5 Destinos (Maiores Gastos)</h3>
          </div>
          <div className="dashboard-chart-canvas">
            <Bar data={destinationChartData} options={destinationChartOptions} />
          </div>
        </section>

        <section className="dashboard-chart-box">
          <div className="dashboard-chart-box-header">
            <h3>Status das Viagens</h3>
          </div>
          <div className="dashboard-chart-canvas">
            <Bar data={statusChartData} options={statusChartOptions as any} />
          </div>
        </section>
      </div>
    </AppPageLayout>
  );
};

export default Dashboard;
