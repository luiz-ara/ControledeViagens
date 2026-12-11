import { useEffect, useState, useCallback } from 'react';
import { useQuery } from '../hooks/useQuery';
import { API_ENDPOINTS } from '../config';
import api from '../api';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import AppPageLayout from './layout/AppPageLayout';
import { openPdfInNewTab, downloadFile } from '../utils/fileExport';
import './AuditLogs.css';

interface AuditItem {
  id: number;
  tenantId: string;
  userId?: number;
  username?: string;
  action: string;
  tableName: string;
  recordId?: string;
  createdAt: string;
  ipAddress?: string;
  userAgent?: string;
  changesJson?: string;
  ChangesJson?: string;
}

interface ChangeRow {
  field: string;
  fieldKey: string;
  before: string;
  after: string;
  beforeRaw?: unknown;
  afterRaw?: unknown;
}

interface ParsedExpense {
  date: string;
  description: string;
  amount: number;
  documentType: string;
}

type ExpenseLineStatus = 'unchanged' | 'added' | 'removed';

const FIELD_LABELS: Record<string, string> = {
  Name: 'Nome',
  name: 'Nome',
  Document: 'CPF',
  document: 'CPF',
  BankName: 'Banco',
  bankName: 'Banco',
  BankAgency: 'Agência',
  bankAgency: 'Agência',
  BankAccount: 'Conta corrente',
  bankAccount: 'Conta corrente',
  BankPixKey: 'Chave PIX',
  bankPixKey: 'Chave PIX',
  IsActive: 'Status',
  isActive: 'Status',
  Email: 'E-mail',
  email: 'E-mail',
  Username: 'Usuário',
  username: 'Usuário',
  Password: 'Senha',
  password: 'Senha',
  RoleId: 'Grupo de permissão',
  roleId: 'Grupo de permissão',
  UserId: 'Usuário vinculado',
  userId: 'Usuário vinculado',
  Model: 'Modelo',
  model: 'Modelo',
  Brand: 'Marca',
  brand: 'Marca',
  Plate: 'Placa',
  plate: 'Placa',
  Color: 'Cor',
  color: 'Cor',
  Year: 'Ano',
  year: 'Ano',
  CompanyName: 'Nome da empresa',
  companyName: 'Nome da empresa',
  TimeoutMinutes: 'Timeout de logout (min)',
  timeoutMinutes: 'Timeout de logout (min)',
  CreatedAt: 'Criado em',
  createdAt: 'Criado em',
  UpdatedAt: 'Atualizado em',
  updatedAt: 'Atualizado em',
  // Viagens
  Destination: 'Destino',
  destination: 'Destino',
  observations: 'Observações',
  Observations: 'Observações',
  StartDate: 'Data de início',
  startDate: 'Data de início',
  EndDate: 'Data de término',
  endDate: 'Data de término',
  AdvanceAmount: 'Adiantamento',
  advanceAmount: 'Adiantamento',
  Expenses: 'Despesas',
  expenses: 'Despesas',
  TotalExpenses: 'Total de despesas',
  totalExpenses: 'Total de despesas',
  Balance: 'Saldo',
  balance: 'Saldo',
  Status: 'Situação',
  status: 'Situação',
  EmployeeId: 'Funcionário',
  employeeId: 'Funcionário',
  VehicleId: 'Veículo',
  vehicleId: 'Veículo',
  TenantId: 'Empresa',
  tenantId: 'Empresa',
  GuidId: 'Identificador',
  guidId: 'Identificador',
  Id: 'Código',
  id: 'Código',
  // Campos internos de despesas (JSON)
  date: 'Data',
  description: 'Descrição',
  amount: 'Valor',
  documentType: 'Tipo de documento',
  attachment: 'Anexo',
  attachmentName: 'Nome do anexo',
  value: 'Valor',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  completed: 'Concluída',
  cancelled: 'Cancelada',
  canceled: 'Cancelada',
};

const MONEY_FIELDS = new Set([
  'AdvanceAmount', 'advanceAmount', 'TotalExpenses', 'totalExpenses',
  'Balance', 'balance', 'amount', 'Amount',
]);

const formatCurrency = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const parseExpensesRaw = (raw: unknown): ParsedExpense[] => {
  if (raw === null || raw === undefined) return [];
  let items: unknown[] = [];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      items = Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === 'object') {
    items = [raw];
  }
  return items
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const exp = item as Record<string, unknown>;
      const date = String(exp.date ?? exp.Date ?? '').trim();
      const description = String(exp.description ?? exp.Description ?? '—').trim();
      const amt = exp.amount ?? exp.Amount ?? exp.value ?? 0;
      const amount = typeof amt === 'number' ? amt : parseFloat(String(amt)) || 0;
      const documentType = String(exp.documentType ?? exp.DocumentType ?? '').trim();
      return { date, description, amount, documentType };
    })
    .filter((e): e is ParsedExpense => e !== null);
};

const expenseSignature = (e: ParsedExpense): string =>
  `${e.date}|${e.description.toLowerCase()}|${e.amount}|${e.documentType.toLowerCase()}`;

const formatExpenseLine = (e: ParsedExpense): string => {
  const dateStr = e.date ? ` (${e.date})` : '';
  const docStr = e.documentType ? ` [${e.documentType}]` : '';
  return `${e.description}${dateStr}: ${formatCurrency(e.amount)}${docStr}`;
};

const formatExpensesList = (raw: unknown): string => {
  const items = parseExpensesRaw(raw);
  if (items.length === 0) return 'Nenhuma despesa';
  return items.map((e) => formatExpenseLine(e)).join('\n');
};

const diffExpenseLists = (
  oldItems: ParsedExpense[],
  newItems: ParsedExpense[],
): { beforeStatus: ExpenseLineStatus[]; afterStatus: ExpenseLineStatus[] } => {
  const matchedNew = new Set<number>();
  const beforeStatus: ExpenseLineStatus[] = [];

  for (const oldItem of oldItems) {
    const sig = expenseSignature(oldItem);
    let matchIdx = -1;
    for (let j = 0; j < newItems.length; j++) {
      if (matchedNew.has(j)) continue;
      if (expenseSignature(newItems[j]) === sig) {
        matchIdx = j;
        break;
      }
    }
    if (matchIdx >= 0) {
      matchedNew.add(matchIdx);
      beforeStatus.push('unchanged');
    } else {
      beforeStatus.push('removed');
    }
  }

  const afterStatus = newItems.map((_, j) =>
    matchedNew.has(j) ? 'unchanged' : 'added',
  );

  return { beforeStatus, afterStatus };
};

const expenseDiffSummary = (beforeStatus: ExpenseLineStatus[], afterStatus: ExpenseLineStatus[]): string | null => {
  const added = afterStatus.filter((s) => s === 'added').length;
  const removed = beforeStatus.filter((s) => s === 'removed').length;
  if (added === 0 && removed === 0) return null;
  const parts: string[] = [];
  if (added > 0) parts.push(`${added} despesa${added > 1 ? 's' : ''} adicionada${added > 1 ? 's' : ''}`);
  if (removed > 0) parts.push(`${removed} removida${removed > 1 ? 's' : ''}`);
  return parts.join(' · ');
};

const isExpensesFieldKey = (field?: string) => field != null && /^expenses$/i.test(field);

const renderExpenseList = (
  items: ParsedExpense[],
  statuses: ExpenseLineStatus[],
  side: 'before' | 'after',
) => {
  if (items.length === 0) return <span>—</span>;
  return (
    <ol className="audit-expense-list">
      {items.map((item, i) => {
        const status = statuses[i] ?? 'unchanged';
        const highlight =
          side === 'after' && status === 'added'
            ? 'audit-expense--added'
            : side === 'before' && status === 'removed'
              ? 'audit-expense--removed'
              : status === 'unchanged'
                ? 'audit-expense--unchanged'
                : '';
        return (
          <li key={`${side}-${i}-${expenseSignature(item)}`} className={highlight}>
            {formatExpenseLine(item)}
          </li>
        );
      })}
    </ol>
  );
};

const buildExpenseDiff = (beforeRaw: unknown, afterRaw: unknown) => {
  const oldItems = parseExpensesRaw(beforeRaw);
  const newItems = parseExpensesRaw(afterRaw);
  const { beforeStatus, afterStatus } = diffExpenseLists(oldItems, newItems);
  return {
    oldItems,
    newItems,
    beforeStatus,
    afterStatus,
    summary: expenseDiffSummary(beforeStatus, afterStatus),
  };
};

const TABLE_LABELS: Record<string, string> = {
  Users: 'Usuários',
  users: 'Usuários',
  Employees: 'Funcionários',
  employees: 'Funcionários',
  Vehicles: 'Veículos',
  vehicles: 'Veículos',
  Travels: 'Viagens',
  travels: 'Viagens',
  Roles: 'Permissões',
  roles: 'Permissões',
  Configurations: 'Configurações',
  configurations: 'Configurações',
  auth: 'Autenticação',
};

const normalizeAction = (action: string) => action?.trim().toLowerCase() ?? '';

const formatAction = (action: string): string => {
  const key = normalizeAction(action);
  switch (key) {
    case 'create':
      return 'Criação';
    case 'update':
      return 'Alteração';
    case 'delete':
      return 'Exclusão';
    case 'password_changed':
      return 'Senha alterada';
    case 'login':
    case 'login_success':
    case 'login_seccess':
      return 'Login — Entrou';
    case 'login_failed':
      return 'Login — Tentativa negada';
    case 'logout':
      return 'Login — Saiu';
    default:
      return action;
  }
};

const formatTable = (table: string) => TABLE_LABELS[table] ?? table;

const formatFieldLabel = (field: string) => FIELD_LABELS[field] ?? field;

const formatDateTimePt = (iso: string): { dateLine: string; timeLine: string; full: string } => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dateLine: iso, timeLine: '', full: iso };
  }
  const dateLine = d.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timeLine = d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return {
    dateLine,
    timeLine,
    full: `${dateLine} às ${timeLine}`,
  };
};

const isActiveField = (field?: string) =>
  field != null && /^(is)?active$/i.test(field.replace(/\s/g, ''));

const isExpensesField = (field?: string) => isExpensesFieldKey(field);

const isStatusField = (field?: string) =>
  field != null && /^status$/i.test(field);

const simplifyValue = (value: unknown, field?: string): string => {
  if (value === null || value === undefined) return '—';
  const activeField = isActiveField(field);

  if (isStatusField(field) && typeof value === 'string') {
    return STATUS_LABELS[value.toLowerCase()] ?? value;
  }

  if (typeof value === 'boolean') return activeField ? (value ? 'Ativo' : 'Inativo') : value ? 'Sim' : 'Não';
  if (typeof value === 'number') {
    if (activeField && (value === 0 || value === 1)) return value === 1 ? 'Ativo' : 'Inativo';
    if (field && MONEY_FIELDS.has(field)) return formatCurrency(value);
    return String(value);
  }
  if (typeof value === 'string') {
    if (value === 'true' || value === 'True') return activeField ? 'Ativo' : 'Sim';
    if (value === 'false' || value === 'False') return activeField ? 'Inativo' : 'Não';
    if (isStatusField(field)) return STATUS_LABELS[value.toLowerCase()] ?? value;
    if (isExpensesField(field)) return formatExpensesList(value as unknown);
    if (field && MONEY_FIELDS.has(field)) {
      const num = parseFloat(value);
      if (!Number.isNaN(num)) return formatCurrency(num);
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      }
    }
    if ((value.startsWith('[') || value.startsWith('{')) && isExpensesField(field)) {
      return formatExpensesList(value);
    }
    const cleaned = value.replace(/\s+/g, ' ').trim();
    return cleaned;
  }
  if (Array.isArray(value) && isExpensesField(field)) {
    return formatExpensesList(value);
  }
  if (typeof value === 'object') {
    if (isExpensesField(field)) return formatExpensesList(value);
    const json = JSON.stringify(value);
    if (json.length > 300) return `${json.slice(0, 297)}...`;
    return json;
  }
  return String(value);
};

const isAuthEvent = (action: string) => {
  const key = normalizeAction(action);
  return (
    key.startsWith('login') ||
    key === 'logout' ||
    key === 'password_changed'
  );
};

const parseChanges = (item: AuditItem): ChangeRow[] => {
  const raw = item.changesJson ?? item.ChangesJson;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rows: ChangeRow[] = [];
    for (const [field, val] of Object.entries(parsed)) {
      if (val && typeof val === 'object') {
        const diff = val as Record<string, unknown>;
        const oldVal = diff.Old ?? diff.old;
        const newVal = diff.New ?? diff.new;
        if (oldVal !== undefined || newVal !== undefined) {
          rows.push({
            field: formatFieldLabel(field),
            fieldKey: field,
            before: simplifyValue(oldVal, field),
            after: simplifyValue(newVal, field),
            beforeRaw: oldVal,
            afterRaw: newVal,
          });
          continue;
        }
      }
      rows.push({
        field: formatFieldLabel(field),
        fieldKey: field,
        before: item.action === 'delete' ? simplifyValue(val, field) : '—',
        after: item.action === 'delete' ? '—' : simplifyValue(val, field),
        beforeRaw: item.action === 'delete' ? val : undefined,
        afterRaw: item.action === 'delete' ? undefined : val,
      });
    }
    return rows;
  } catch {
    return [{ field: 'Informações', fieldKey: 'info', before: '—', after: raw }];
  }
};

const authEventSummary = (item: AuditItem): string => {
  const key = normalizeAction(item.action);
  if (key === 'login_success' || key === 'login_seccess' || key === 'login') {
    return 'O usuário entrou no sistema com sucesso.';
  }
  if (key === 'login_failed') {
    return 'Tentativa de entrada no sistema não concluída (credenciais inválidas ou acesso negado).';
  }
  if (key === 'logout') {
    return 'O usuário saiu do sistema.';
  }
  if (key === 'password_changed') {
    return 'A senha da conta foi alterada.';
  }
  return '';
};

export default function AuditLogs() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv' | 'pdf'>('xlsx');
  const [exportIncludeDetails, setExportIncludeDetails] = useState(true);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    username: '',
    action: '',
    table: '',
  });
  const [detailItem, setDetailItem] = useState<AuditItem | null>(null);

  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');

  const buildParams = (withPagination: boolean) => {
    const params = new URLSearchParams();
    if (withPagination) {
      params.append('page', String(page));
      params.append('pageSize', String(pageSize));
    }
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    if (filters.username) params.append('username', filters.username);
    if (filters.action) params.append('action', filters.action);
    if (filters.table) params.append('table', filters.table);
    return params;
  };

  const [error, setError] = useState('');

  const fetchAuditLogs = useCallback(async (): Promise<{ items: AuditItem[]; total: number; page: number }> => {
    if (!token) return { items: [], total: 0, page: 1 };
    const params = buildParams(true);
    const res = await api.get(`${API_ENDPOINTS.auditLogs}?${params}`);
    return res.data;
  }, [page, filters, pageSize, token]);

  const { data, loading, error: queryError, refetch } = useQuery(fetchAuditLogs, [page, filters, pageSize, token]);

  useEffect(() => {
    if (queryError) {
      setError(queryError);
    } else {
      setError('');
    }
  }, [queryError]);

  const items = data?.items || [];
  const total = data?.total || 0;

  const runExport = async () => {
    if (!token) return;
    setExporting(true);
    setError('');
    try {
      const params = buildParams(false);
      params.set('includeDetails', exportIncludeDetails ? 'true' : 'false');
      const date = new Date().toISOString().slice(0, 10);

      if (exportFormat === 'pdf') {
        const res = await api.get(`${API_ENDPOINTS.auditLogs}/export/pdf?${params}`, {
          responseType: 'blob',
        });
        openPdfInNewTab(res.data);
      } else if (exportFormat === 'xlsx') {
        const res = await api.get(`${API_ENDPOINTS.auditLogs}/export/xlsx?${params}`, {
          responseType: 'blob',
        });
        downloadFile(res.data, `auditoria_${date}.xlsx`);
      } else {
        const res = await api.get(`${API_ENDPOINTS.auditLogs}/export?${params}`, {
          responseType: 'blob',
        });
        downloadFile(res.data, `auditoria_${date}.csv`);
      }
      setExportModalOpen(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao exportar'));
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setFilters({ startDate: '', endDate: '', username: '', action: '', table: '' });
    if (page === 1) {
      void refetch();
    } else {
      setPage(1);
    }
  };

  const detailRows = detailItem ? parseChanges(detailItem) : [];
  const detailDate = detailItem ? formatDateTimePt(detailItem.createdAt) : null;

  return (
    <AppPageLayout
      title="Auditoria"
      className="audit-logs-page"
      extraActions={
        <button
          type="button"
          className="page-header-secondary-btn"
          onClick={() => setExportModalOpen(true)}
        >
          Exportar
        </button>
      }
    >
      <form
        className="filters-row travel-filters-bar audit-filters-bar"
        onSubmit={(e) => {
          e.preventDefault();
          if (page === 1) {
            void refetch();
          } else {
            setPage(1);
          }
        }}
      >
        <div className="form-group filter-field filter-field-date">
          <label htmlFor="audit-start">Data inicial</label>
          <input
            id="audit-start"
            title="Data inicial"
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
          />
        </div>
        <div className="form-group filter-field filter-field-date">
          <label htmlFor="audit-end">Data final</label>
          <input
            id="audit-end"
            title="Data final"
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
          />
        </div>
        <div className="form-group filter-field">
          <label htmlFor="audit-user">Usuário</label>
          <input
            id="audit-user"
            title="Usuário"
            placeholder="Login"
            type="text"
            value={filters.username}
            onChange={(e) => setFilters({ ...filters, username: e.target.value })}
          />
        </div>
        <div className="form-group filter-field">
          <label htmlFor="audit-action">Ação</label>
          <select
            id="audit-action"
            title="Ação"
            value={filters.action}
            onChange={(e) => setFilters({ ...filters, action: e.target.value })}
          >
            <option value="">Todas</option>
            <option value="create">Criação</option>
            <option value="update">Alteração</option>
            <option value="delete">Exclusão</option>
            <option value="login_success">Login (entrou)</option>
            <option value="login_failed">Login (tentativa negada)</option>
            <option value="logout">Logout (saiu)</option>
          </select>
        </div>
        <div className="form-group filter-field">
          <label htmlFor="audit-table">Tabela</label>
          <input
            id="audit-table"
            title="Tabela"
            placeholder="Ex.: Users, Travels"
            type="text"
            value={filters.table}
            onChange={(e) => setFilters({ ...filters, table: e.target.value })}
          />
        </div>
        <div className="form-group filter-actions">
          <label className="filter-action-label" aria-hidden="true">
            Ações
          </label>
          <div className="filter-action-buttons">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              Pesquisar
            </button>
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Limpar
            </button>
          </div>
        </div>
      </form>

      {error && <p className="error-message">{error}</p>}

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Data e hora</th>
              <th>Usuário</th>
              <th>Ação</th>
              <th>Tabela</th>
              <th>IP</th>
              <th>Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6}>{loading ? 'Carregando...' : 'Nenhum registro encontrado.'}</td>
              </tr>
            ) : (
              items.map((a) => {
                const dt = formatDateTimePt(a.createdAt);
                return (
                  <tr key={a.id}>
                    <td className="audit-datetime-cell">
                      <span className="audit-date-line">{dt.dateLine}</span>
                      <span className="audit-time-line">{dt.timeLine}</span>
                    </td>
                    <td>{a.username || a.userId || '—'}</td>
                    <td>{formatAction(a.action)}</td>
                    <td>{formatTable(a.tableName)}</td>
                    <td>{a.ipAddress || '—'}</td>
                    <td>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDetailItem(a)}>
                        Ver detalhes
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination-controls audit-pagination">
        <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>
          Página {page} de {Math.max(1, Math.ceil(total / pageSize))} ({total} registros)
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={page >= Math.ceil(total / pageSize)}
          onClick={() => setPage(page + 1)}
        >
          Próxima
        </button>
      </div>

      <FormModal
        isOpen={!!detailItem}
        onClose={() => setDetailItem(null)}
        title="Detalhes da auditoria"
        size="xl"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setDetailItem(null)}>
            Fechar
          </button>
        }
      >
        {detailItem && detailDate && (
          <div className="audit-detail">
            <div className="audit-detail-meta">
              <p className="audit-detail-datetime">
                <strong>Data:</strong> {detailDate.dateLine}
                <br />
                <strong>Hora:</strong> {detailDate.timeLine}
              </p>
              <p>
                <strong>Usuário:</strong> {detailItem.username || detailItem.userId || '—'}
              </p>
              <p>
                <strong>Ação:</strong> {formatAction(detailItem.action)}
              </p>
              <p>
                <strong>Área:</strong> {formatTable(detailItem.tableName)}
              </p>
              {detailItem.ipAddress && (
                <p>
                  <strong>IP:</strong> {detailItem.ipAddress}
                </p>
              )}
            </div>

            {isAuthEvent(detailItem.action) && (
              <p className="audit-auth-summary">{authEventSummary(detailItem)}</p>
            )}

            {detailRows.length > 0 ? (
              <div className="audit-changes-scroll">
                <table className="data-table audit-changes-table">
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th>Como estava</th>
                      <th>Como ficou</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailRows.map((row) => {
                      const isExpenses = isExpensesFieldKey(row.fieldKey);
                      const expenseDiff = isExpenses
                        ? buildExpenseDiff(row.beforeRaw, row.afterRaw)
                        : null;

                      return (
                        <tr key={`${row.fieldKey}-${row.field}`} className={isExpenses ? 'audit-row--expenses' : undefined}>
                          <td className="audit-field-name">
                            {row.field}
                            {expenseDiff?.summary && (
                              <span className="audit-expense-diff-summary">{expenseDiff.summary}</span>
                            )}
                          </td>
                          <td className={`audit-value-cell${isExpenses ? ' audit-value-cell--expenses' : ''}`}>
                            {isExpenses && expenseDiff
                              ? renderExpenseList(expenseDiff.oldItems, expenseDiff.beforeStatus, 'before')
                              : row.before}
                          </td>
                          <td className={`audit-value-cell${isExpenses ? ' audit-value-cell--expenses' : ''}`}>
                            {isExpenses && expenseDiff
                              ? renderExpenseList(expenseDiff.newItems, expenseDiff.afterStatus, 'after')
                              : row.after}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              !isAuthEvent(detailItem.action) && (
                <p className="audit-detail-empty">Sem detalhes de alteração registrados para este evento.</p>
              )
            )}
          </div>
        )}
      </FormModal>

      <FormModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Exportar auditoria"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setExportModalOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void runExport()} disabled={exporting}>
              {exporting ? 'Exportando...' : 'Exportar'}
            </button>
          </>
        }
      >
        <div className="audit-export-modal">
          <p className="audit-export-hint">A exportação usa os filtros de data e usuário aplicados na tela.</p>
          <div className="form-group">
            <label htmlFor="audit-export-format">Formato</label>
            <select
              id="audit-export-format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'xlsx' | 'csv' | 'pdf')}
            >
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="csv">CSV (.csv)</option>
              <option value="pdf">PDF (.pdf) — abre em nova guia</option>
            </select>
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={exportIncludeDetails}
              onChange={(e) => setExportIncludeDetails(e.target.checked)}
            />
            <span>Incluir detalhes da alteração</span>
          </label>
        </div>
      </FormModal>
    </AppPageLayout>
  );
}
