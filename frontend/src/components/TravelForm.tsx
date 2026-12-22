import { getAuthToken } from '../utils/authSession';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLocation } from 'react-router-dom';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import './TravelForm.css';
import { useToast } from './Toast';
import { openPdfInNewTab, downloadFile } from '../utils/fileExport';
import FormModal from './FormModal';
import {
  LuCircleDollarSign,
  LuHandCoins,
  LuPlane,
  LuScale,
  LuWallet,
} from 'react-icons/lu';
import AppPageLayout from './layout/AppPageLayout';
import './layout/KpiGrid.css';
import CityMultiSelect from './CityMultiSelect';
// import { parseCities } from '../data/brazilianCities';

const hasPermission = (perm: string) => {
  try {
    const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
    return Array.isArray(permissions) && permissions.includes(perm);
  } catch {
    return false;
  }
};

const AGGREGATE_REPORT_FILES = {
  'expenses-by-destination': 'gastos_por_destino',
  'expenses-by-vehicle': 'gastos_por_veiculo',
  'expenses-by-employee': 'gastos_por_funcionario',
  'expenses-by-type': 'gastos_por_tipo_documento',
  'expenses-by-month': 'gastos_por_mes',
  'expenses-detailed': 'gastos_detalhados',
} as const;

interface Expense {
  date: string;
  description: string;
  amount: number | string;
  documentType?: string;
  attachmentFile?: File | null;
  attachmentName?: string;
  attachmentPath?: string;
}

interface Travel {
  id?: number;
  employeeId: number;
  destination: string;
  observations?: string;
  startDate: string;
  endDate: string;
  advanceAmount: number | string;
  expenses: Expense[];
  totalExpenses?: number;
  balance?: number;
  reimbursementsTotal?: number;
  Employee?: { Name?: string; name?: string };
  vehicleId?: number;
  Vehicle?: { id: number; model: string; brand: string; year: number; color?: string; plate: string };
  status?: string;
}

interface EmployeeReimbursement {
  id: number;
  employeeId: number;
  employeeName?: string;
  travelId?: number | null;
  travelDestination?: string | null;
  date: string;
  amount: number;
  description: string;
  status: 'pending' | 'paid';
}

interface Employee {
  id: number;
  name: string;
  userId?: number;
  isActive?: boolean;
  IsActive?: boolean;
  isSupervisor?: boolean;
  IsSupervisor?: boolean;
}

const TravelForm: React.FC = () => {
  const token = getAuthToken();
  const location = useLocation();
  const userRole = localStorage.getItem('role');
  const loggedInUserId = parseInt(localStorage.getItem('userId') || '0', 10);
  const [travels, setTravels] = useState<Travel[]>([]);
  const [viewMode, setViewMode] = useState<'all' | 'pending'>('all');
  const [pendingCount, setPendingCount] = useState(0);
  const [viewFormat, setViewFormat] = useState<'cards' | 'table'>(() => (window.innerWidth <= 640 ? 'cards' : 'table'));
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<number>>(new Set());
  const [approvalFlowEnabled, setApprovalFlowEnabled] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);

  // Checagem se o funcionário correspondente ao usuário está ativo
  const [loggedInEmployee, setLoggedInEmployee] = useState<Employee | null>(null);
  const isEmployeeActive = userRole === 'admin' || !loggedInEmployee || (loggedInEmployee.isActive ?? (loggedInEmployee as any).IsActive ?? true);

  // Checagem se é supervisor de viagens ativo
  const isSupervisorActive = userRole === 'admin' || hasPermission('travels:approve') || (loggedInEmployee && (loggedInEmployee.isActive ?? (loggedInEmployee as any).IsActive ?? true) && (loggedInEmployee.isSupervisor ?? (loggedInEmployee as any).IsSupervisor ?? false));

  useEffect(() => {
    const fetchApprovalSetting = async () => {
      if (!token) return;
      try {
        const res = await axios.get(API_ENDPOINTS.config, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const enabled = res.data.travelApprovalEnabled ?? res.data.TravelApprovalEnabled ?? true;
        setApprovalFlowEnabled(enabled);
        if (!enabled) {
          setViewMode('all');
        }
      } catch (err) {
        console.error("Erro ao carregar configuracoes em TravelForm:", err);
      }
    };
    fetchApprovalSetting();
  }, [token]);

  const handleToggleSelectBatch = (id: number) => {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAllBatch = () => {
    if (selectedBatchIds.size === travels.length) {
      setSelectedBatchIds(new Set());
    } else {
      setSelectedBatchIds(new Set(travels.filter(t => t.id).map(t => t.id!)));
    }
  };

  const handleBatchApprove = async () => {
    if (selectedBatchIds.size === 0) return;
    const ids = Array.from(selectedBatchIds);
    const currentViewMode = viewMode;
    try {
      await Promise.all(ids.map(id => 
        axios.post(`${API_ENDPOINTS.travels}/${id}/approve`, {}, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ));
      toast.show(`${ids.length} viagens aprovadas com sucesso!`);
      setSelectedBatchIds(new Set());
      fetchTravels(filters, page, currentViewMode);
      window.dispatchEvent(new Event('travel-status-changed'));
    } catch (err) {
      toast.show(getErrorMessage(err, 'Erro ao aprovar viagens em lote'), 'error');
    }
  };

  const handleBatchReject = async () => {
    if (selectedBatchIds.size === 0) return;
    if (!window.confirm(`Tem certeza que deseja recusar as ${selectedBatchIds.size} viagens selecionadas?`)) return;
    const ids = Array.from(selectedBatchIds);
    const currentViewMode = viewMode;
    try {
      await Promise.all(ids.map(id => 
        axios.post(`${API_ENDPOINTS.travels}/${id}/reject`, {}, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ));
      toast.show(`${ids.length} viagens recusadas com sucesso!`);
      setSelectedBatchIds(new Set());
      fetchTravels(filters, page, currentViewMode);
      window.dispatchEvent(new Event('travel-status-changed'));
    } catch (err) {
      toast.show(getErrorMessage(err, 'Erro ao recusar viagens em lote'), 'error');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('pending') === 'true') {
      if (isSupervisorActive) {
        setViewMode('pending');
      } else {
        setViewMode('all');
      }
    }
  }, [location.search, isSupervisorActive]);

  const fetchPendingCount = async () => {
    if (!token || !isSupervisorActive) return;
    try {
      const res = await axios.get(`${API_ENDPOINTS.travels}/pending-count`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPendingCount(res.data.count || 0);
    } catch {}
  };

  useEffect(() => {
    if (token && hasPermission('travels:update')) {
      fetchPendingCount();
    }
  }, [token, travels]);

  useEffect(() => {
    fetchTravels(filters, 1);
  }, [viewMode]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalExpensesSum, setTotalExpensesSum] = useState<number>(0);
  const [totalAdvanceSum, setTotalAdvanceSum] = useState<number>(0);
  const [totalReimbursementsSum, setTotalReimbursementsSum] = useState<number>(0);
  const [page, setPage] = useState<number>(() => {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('status') || qs.get('start') || qs.get('end')) return 1;
    const saved = localStorage.getItem('travels_page');
    const num = saved ? parseInt(saved, 10) : 1;
    return Number.isFinite(num) && num > 0 ? num : 1;
  });
  const pageSize = 10;
  const [filters, setFilters] = useState<{ vehicleId: string; destination: string; start: string; end: string; status: string; employeeId: string }>(() => {
    // Filtros iniciais vindos da URL (ex.: cards clicáveis do Painel Geral)
    const qs = new URLSearchParams(window.location.search);
    const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
    const status = qs.get('status') ?? '';
    return {
      vehicleId: '',
      destination: '',
      start: isoDate(qs.get('start')),
      end: isoDate(qs.get('end')),
      status: ['approved', 'rejected', 'pending'].includes(status) ? status : '',
      employeeId: ''
    };
  });
  const [vehicles, setVehicles] = useState<{ id: number; model: string; brand: string; year: number; color?: string; plate: string }[]>([]);
  const [selectedTravel, setSelectedTravel] = useState<Travel | null>(null);
  const [newExpense, setNewExpense] = useState<Expense>({
    date: '',
    description: '',
    amount: '',
    documentType: '',
    attachmentFile: null,
    attachmentName: '',
  });
  const [expenseDocumentTypes, setExpenseDocumentTypes] = useState<string[]>([]);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isAddingTravel, setIsAddingTravel] = useState<boolean>(false);
  const [includeAttachments, setIncludeAttachments] = useState<boolean>(false);
  const [selectedForReport, setSelectedForReport] = useState<Set<number>>(new Set());
  const [reportsModalOpen, setReportsModalOpen] = useState(false);
  // Filtros próprios do modal de relatórios (iniciam com os filtros da tela)
  const [reportFilters, setReportFilters] = useState(filters);
  const [reimbursementsModalOpen, setReimbursementsModalOpen] = useState(false);
  const [reimbursements, setReimbursements] = useState<EmployeeReimbursement[]>([]);
  const [reimbursementsLoading, setReimbursementsLoading] = useState(false);
  const [reimbursementFilterStatus, setReimbursementFilterStatus] = useState<'all' | 'pending' | 'paid'>('all');
  const [reimbursementForm, setReimbursementForm] = useState({
    employeeId: '',
    travelId: '',
    date: new Date().toISOString().slice(0, 10),
    amount: '',
    description: '',
  });
  const [travelReimbursements, setTravelReimbursements] = useState<EmployeeReimbursement[]>([]);
  const [inlineReimbursementForm, setInlineReimbursementForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: '',
    description: '',
  });
  const [editingExpenseIndex, setEditingExpenseIndex] = useState<number | null>(null);
  const [expenseDateSort, setExpenseDateSort] = useState<'asc' | 'desc'>('asc');
  const [activeAttachment, setActiveAttachment] = useState<{ url: string; name: string; type: string } | null>(null);
  const toast = useToast();



  // Só considera que pode ver todos se tiver explicitamente a permissão *_read_all
  const canViewAllEmployees = hasPermission('employee:read_all') || hasPermission('employees:read_all');
  const canViewAllTravels = hasPermission('travels:read_all') || hasPermission('root:access');

  // Função auxiliar para obter o nome do funcionário
  const getEmployeeName = (travel: Travel): string => {
    
    // Se o objeto Employee vier nulo, tentar resolver via employees[] pelo employeeId
    if (!travel.Employee) {
      const fallback = travel.employeeId ? employees.find(e => e.id === travel.employeeId) : undefined;
      if (fallback?.name) {
        return fallback.name;
      }
      
      // Se não encontrou no array local, fazer busca no backend
      if (travel.employeeId) {
        fetchEmployeeById(travel.employeeId);
        return `Carregando... (ID: ${travel.employeeId})`;
      }
      return 'N/A';
    }
    
    // Tentar diferentes propriedades de nome
    const name = travel.Employee.name || 
                 (travel.Employee as any)?.Name || 
                 (travel.Employee as any)?.name ||
                 'N/A';
    
    return name;
  };

  // Função para buscar funcionário específico no backend
  const fetchEmployeeById = async (employeeId: number) => {
    try {
      const response = await axios.get(`${API_ENDPOINTS.employees}/${employeeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const employee = response.data;
      
      // Atualizar o array de funcionários com o novo funcionário
      setEmployees(prev => {
        const exists = prev.find(e => e.id === employeeId);
        if (!exists) {
          return [...prev, {
            id: employee.id,
            name: employee.name || employee.Name,
            document: employee.document || employee.Document,
            bankName: employee.bankName || employee.BankName,
            bankAgency: employee.bankAgency || employee.BankAgency,
            bankAccount: employee.bankAccount || employee.BankAccount,
            bankPixKey: employee.bankPixKey || employee.BankPixKey,
            userId: employee.userId || employee.UserId
          }];
        }
        return prev;
      });
    } catch (error) {
      console.error('❌ Erro ao buscar funcionário:', error);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchTravels();
    fetchVehicles();
    fetchExpenseDocumentTypes();
    if (location.pathname === '/travels') {
      setSelectedTravel(null);
      setIsAddingTravel(false);
    }
  }, [location.pathname, userRole, token]);

  // Recarregar quando a página mudar (paginação)
  useEffect(() => {
    if (location.pathname === '/travels') {
      fetchTravels();
    }
  }, [page]);

  // Salvar página no localStorage quando mudar
  useEffect(() => {
    try { localStorage.setItem('travels_page', String(page)); } catch {}
  }, [page]);

  useEffect(() => {
    // Verificar se o usuário tem um perfil de funcionário associado, independente do papel
    const employeeProfile = employees.find(emp => emp.userId === loggedInUserId);
    setLoggedInEmployee(employeeProfile || null);
  }, [employees, loggedInUserId]);

  const fetchEmployees = async () => {
    if (!token) {
      setError('User not authenticated.');
      setEmployees([]);
      return;
    }
    try {
      const response = await axios.get<Employee[]>(API_ENDPOINTS.employees, {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Backend já aplica a restrição: se o usuário não tem employees:read, retorna apenas o próprio funcionário
      const list = Array.isArray(response.data) ? response.data : [];
      setEmployees(
        list.filter((e: Employee & { IsActive?: boolean }) => e.isActive ?? e.IsActive ?? true),
      );
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching employees'));
      setEmployees([]);
    }
  };

  // Fallback: se não temos permissão para buscar funcionários, tentar derivar o próprio funcionário a partir das viagens
  useEffect(() => {
    if (employees.length === 0 && travels.length > 0) {
      try {
        const mine = (travels as any[])
          .map(t => t.Employee)
          .find((emp: any) => emp && emp.User && (emp.User.Id === loggedInUserId || emp.User.id === loggedInUserId));
        if (mine) {
          const derived: Employee = {
            id: mine.Id || mine.id,
            name: mine.Name || mine.name,
            userId: mine.User?.Id || mine.User?.id
          };
          setEmployees([derived]);
          setLoggedInEmployee(derived);
        }
      } catch {
        // ignora
      }
    }
  }, [employees.length, travels, loggedInUserId]);

  const fetchTravels = async (
    nextFilters = filters,
    nextPage = page,
    nextViewMode = viewMode
  ) => {
    if (!token) {
      setError('User not authenticated.');
      setTravels([]);
      return;
    }
    // Montar params de filtros e paginação
    const params: any = {};
    if (nextFilters.vehicleId) params.vehicleId = parseInt(nextFilters.vehicleId, 10);
    if (nextFilters.destination) params.destination = nextFilters.destination;
    if (nextFilters.start) params.start = nextFilters.start;
    if (nextFilters.end) params.end = nextFilters.end;
    if (nextViewMode === 'pending') {
      params.status = 'pending';
    } else if (nextFilters.status) {
      params.status = nextFilters.status;
    }
    if (nextFilters.employeeId) params.employeeId = parseInt(nextFilters.employeeId, 10);
    params.page = nextPage;
    params.pageSize = pageSize;
    try {
      // Usar endpoint com filtros/paginação
      const response = await axios.get(`${API_ENDPOINTS.travels}`, {
        headers: { Authorization: `Bearer ${token}` },
        params
      });
      // Debug: Log dos dados brutos do backend
      
      // Aceitar tanto array quanto envelope { items, totalCount, page, pageSize }
      const travelsArray = Array.isArray(response.data) ? response.data : (response.data?.items || []);
      const newTotalCount = Array.isArray(response.data) ? (response.data?.length || 0) : (response.data?.totalCount || 0);
      const newTotalExpensesSum = Array.isArray(response.data)
        ? 0
        : Number(response.data?.totalExpensesSum ?? response.data?.TotalExpensesSum ?? 0);
      const newTotalAdvanceSum = Array.isArray(response.data)
        ? 0
        : Number(response.data?.totalAdvanceSum ?? response.data?.TotalAdvanceSum ?? 0);
      const newTotalReimbursementsSum = Array.isArray(response.data)
        ? 0
        : Number(response.data?.totalReimbursementsSum ?? response.data?.TotalReimbursementsSum ?? 0);
      setTotalExpensesSum(newTotalExpensesSum);
      setTotalAdvanceSum(newTotalAdvanceSum);
      setTotalReimbursementsSum(newTotalReimbursementsSum);
      const normalized = (travelsArray as any[]).map((t: any) => {
        // Debug: Log de cada viagem
        
        // Normalizar Employee baseado no formato do endpoint normal
        const normalizedEmployee = t.Employee
          ? {
              id: t.Employee.id ?? t.Employee.Id ?? 0,
              name: t.Employee.name ?? t.Employee.Name ?? 'N/A',
              document: t.Employee.document ?? t.Employee.Document ?? '',
              bankName: t.Employee.bankName ?? t.Employee.BankName ?? '',
              bankAgency: t.Employee.bankAgency ?? t.Employee.BankAgency ?? '',
              bankAccount: t.Employee.bankAccount ?? t.Employee.BankAccount ?? '',
              bankPixKey: t.Employee.bankPixKey ?? t.Employee.BankPixKey ?? '',
              userId: t.Employee.userId ?? t.Employee.UserId ?? 0,
              User: t.Employee.User ? {
                id: t.Employee.User.id ?? t.Employee.User.Id ?? 0,
                username: t.Employee.User.username ?? t.Employee.User.Username ?? '',
                email: t.Employee.User.email ?? t.Employee.User.Email ?? ''
              } : undefined
            }
          : undefined;
        

        const normalizedTravel = {
          id: t.id ?? t.Id ?? 0,
          destination: t.destination ?? t.Destination ?? '',
          observations: t.observations ?? t.Observations ?? '',
          startDate: t.startDate ?? t.StartDate ?? '',
          endDate: t.endDate ?? t.EndDate ?? '',
          employeeId: t.employeeId ?? t.EmployeeId ?? 0,
          advanceAmount: t.advanceAmount ?? t.AdvanceAmount ?? 0,
          totalExpenses: t.totalExpenses ?? t.TotalExpenses ?? 0,
          balance: t.balance ?? t.Balance ?? 0,
          reimbursementsTotal: Number(t.reimbursementsTotal ?? t.ReimbursementsTotal ?? 0),
          status: t.status ?? t.Status ?? '',
          vehicleId: t.vehicleId ?? t.VehicleId ?? undefined,
          // Normalizar o objeto Employee para ter id/name padronizados
          Employee: normalizedEmployee as any,
          Vehicle: t.Vehicle ? {
            id: t.Vehicle.id ?? t.Vehicle.Id ?? 0,
            model: t.Vehicle.model ?? t.Vehicle.Model ?? '',
            brand: t.Vehicle.brand ?? t.Vehicle.Brand ?? '',
            year: t.Vehicle.year ?? t.Vehicle.Year ?? 0,
            color: t.Vehicle.color ?? t.Vehicle.Color ?? '',
            plate: t.Vehicle.plate ?? t.Vehicle.Plate ?? ''
          } : undefined,
          expenses: (t.expenses || t.Expenses || []).map((e: any) => ({
            date: e.date || '',
            description: e.description || '',
            amount: typeof e.amount === 'number' ? e.amount : parseFloat(e.amount || e.value || 0) || 0,
            documentType: e.documentType || '',
            attachmentName: e.attachmentName || '',
            attachmentPath: e.attachmentPath || '',
            attachmentFile: null // arquivo não pode ser restaurado do backend
          })),
          createdAt: t.createdAt ?? t.CreatedAt ?? '',
          updatedAt: t.updatedAt ?? t.UpdatedAt ?? ''
        };
        
        
        return normalizedTravel;
      });

        setTravels(normalized);
        setTotalCount(newTotalCount);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching travels'));
      setTravels([]);
      setTotalCount(0);
    }
  };

  const applyFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPage(1);
    fetchTravels(filters, 1);
  };

  const clearFilters = () => {
    const emptyFilters = { vehicleId: '', destination: '', start: '', end: '', status: '', employeeId: '' };
    setFilters(emptyFilters);
    setPage(1);
    fetchTravels(emptyFilters, 1);
  };

  const fetchVehicles = async () => {
    if (!token) return;
    try {
      const res = await axios.get(API_ENDPOINTS.vehicles, { headers: { Authorization: `Bearer ${token}` } });
      const list = Array.isArray(res.data) ? res.data : [];
      setVehicles(
        list.filter((v: { isActive?: boolean; IsActive?: boolean }) => v.isActive ?? v.IsActive ?? true),
      );
    } catch {
      setVehicles([]);
    }
  };

  const fetchExpenseDocumentTypes = async () => {
    try {
      const res = await axios.get<string[]>(`${API_ENDPOINTS.config}/expense-document-types`);
      if (Array.isArray(res.data)) {
        setExpenseDocumentTypes(res.data);
      } else {
        setExpenseDocumentTypes([]);
      }
    } catch {
      // Se falhar, não exibir tipos extras; usuário define nas configurações
      setExpenseDocumentTypes([]);
    }
  };

  const fetchReimbursements = async (
    empId?: string,
    start?: string,
    end?: string,
    statusFilter: 'all' | 'pending' | 'paid' = reimbursementFilterStatus
  ) => {
    if (!token) return;
    setReimbursementsLoading(true);
    try {
      const params: Record<string, string | number> = {};
      if (empId) params.employeeId = parseInt(empId, 10);
      if (start) params.start = start;
      if (end) params.end = end;
      if (statusFilter !== 'all') params.status = statusFilter;

      const res = await axios.get(API_ENDPOINTS.reimbursements, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      const list = Array.isArray(res.data?.items) ? res.data.items : [];
      setReimbursements(list);
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao carregar reembolsos'), 'error');
      setReimbursements([]);
    } finally {
      setReimbursementsLoading(false);
    }
  };

  const fetchTravelReimbursements = async (travelId: number) => {
    if (!token) return;
    try {
      const res = await axios.get(API_ENDPOINTS.reimbursements, {
        headers: { Authorization: `Bearer ${token}` },
        params: { travelId },
      });
      const list = Array.isArray(res.data?.items) ? res.data.items : [];
      setTravelReimbursements(list);
    } catch {
      setTravelReimbursements([]);
    }
  };

  const openReimbursementsModal = () => {
    const defaultEmpId =
      filters.employeeId ||
      (!canViewAllEmployees && loggedInEmployee ? String(loggedInEmployee.id) : '') ||
      (employees.length === 1 ? String(employees[0].id) : '');
    setReimbursementForm({
      employeeId: defaultEmpId,
      travelId: '',
      date: new Date().toISOString().slice(0, 10),
      amount: '',
      description: '',
    });
    setReimbursementFilterStatus('all');
    setReimbursementsModalOpen(true);
    void fetchReimbursements(filters.employeeId, filters.start, filters.end, 'all');
  };

  const handleCreateReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    const amountValue = convertAmountToNumber(reimbursementForm.amount);
    if (amountValue <= 0) {
      toast.show('Informe um valor de reembolso maior que zero.', 'warning');
      return;
    }
    if (!reimbursementForm.description.trim()) {
      toast.show('Informe a descrição do reembolso.', 'warning');
      return;
    }

    const resolvedEmpId =
      reimbursementForm.employeeId
        ? parseInt(reimbursementForm.employeeId, 10)
        : (loggedInEmployee?.id ?? (employees.length === 1 ? employees[0].id : 0));

    if ((canViewAllEmployees || canViewAllTravels) && !resolvedEmpId) {
      toast.show('Selecione um funcionário para o reembolso.', 'warning');
      return;
    }

    try {
      await axios.post(
        API_ENDPOINTS.reimbursements,
        {
          employeeId: resolvedEmpId || undefined,
          travelId: reimbursementForm.travelId ? parseInt(reimbursementForm.travelId, 10) : null,
          date: reimbursementForm.date || new Date().toISOString().slice(0, 10),
          amount: amountValue,
          description: reimbursementForm.description.trim(),
          status: 'pending',
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.show('Reembolso lançado com sucesso!', 'success');
      setReimbursementForm((prev) => ({
        ...prev,
        travelId: '',
        amount: '',
        description: '',
      }));
      await fetchReimbursements(filters.employeeId, filters.start, filters.end, reimbursementFilterStatus);
      await fetchTravels();
      if (selectedTravel?.id) {
        await fetchTravelReimbursements(selectedTravel.id);
      }
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao lançar reembolso'), 'error');
    }
  };

  const handleCreateInlineReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedTravel?.id) return;

    const amountValue = convertAmountToNumber(inlineReimbursementForm.amount);
    if (amountValue <= 0) {
      toast.show('Informe um valor de reembolso maior que zero.', 'warning');
      return;
    }
    if (!inlineReimbursementForm.description.trim()) {
      toast.show('Informe a descrição do reembolso.', 'warning');
      return;
    }

    try {
      await axios.post(
        API_ENDPOINTS.reimbursements,
        {
          employeeId: selectedTravel.employeeId,
          travelId: selectedTravel.id,
          date: inlineReimbursementForm.date || toDateOnly(selectedTravel.startDate) || new Date().toISOString().slice(0, 10),
          amount: amountValue,
          description: inlineReimbursementForm.description.trim(),
          status: 'pending',
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.show('Reembolso extra lançado na viagem!', 'success');
      setInlineReimbursementForm({
        date: toDateOnly(selectedTravel.startDate) || new Date().toISOString().slice(0, 10),
        amount: '',
        description: '',
      });
      await fetchTravelReimbursements(selectedTravel.id);
      await fetchTravels();
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao lançar reembolso'), 'error');
    }
  };

  const handleToggleReimbursementStatus = async (item: EmployeeReimbursement) => {
    if (!token) return;
    const nextStatus = item.status === 'paid' ? 'pending' : 'paid';
    try {
      await axios.patch(
        `${API_ENDPOINTS.reimbursements}/${item.id}/status`,
        { status: nextStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.show(nextStatus === 'paid' ? 'Reembolso marcado como pago.' : 'Reembolso reaberto como pendente.', 'success');
      if (reimbursementsModalOpen) {
        await fetchReimbursements(filters.employeeId, filters.start, filters.end, reimbursementFilterStatus);
      }
      if (selectedTravel?.id) {
        await fetchTravelReimbursements(selectedTravel.id);
      }
      await fetchTravels();
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao atualizar status do reembolso'), 'error');
    }
  };

  const handleDeleteReimbursement = async (id: number) => {
    if (!token) return;
    if (!window.confirm('Deseja excluir este lançamento de reembolso?')) return;
    try {
      await axios.delete(`${API_ENDPOINTS.reimbursements}/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.show('Lançamento de reembolso excluído.', 'success');
      if (reimbursementsModalOpen) {
        await fetchReimbursements(filters.employeeId, filters.start, filters.end, reimbursementFilterStatus);
      }
      if (selectedTravel?.id) {
        await fetchTravelReimbursements(selectedTravel.id);
      }
      await fetchTravels();
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao excluir reembolso'), 'error');
    }
  };

  const handleTravelSelect = (travel: Travel) => {
    setSelectedTravel({ ...travel, advanceAmount: travel.advanceAmount ?? 0, expenses: travel.expenses || [] });
    setExpenseDateSort('asc');
    resetNewExpenseForm();
    setInlineReimbursementForm({
      date: toDateOnly(travel.startDate) || new Date().toISOString().slice(0, 10),
      amount: '',
      description: '',
    });
    if (travel.id) {
      void fetchTravelReimbursements(travel.id);
    } else {
      setTravelReimbursements([]);
    }
    setMessage('');
    setError('');
    setIsAddingTravel(false);
  };

  const handleEditTravel = (travel: Travel) => {
    // SEMPRE preservar o employeeId original da viagem para evitar erro 500
    // Mesmo admin não pode alterar funcionário de viagem existente
    setSelectedTravel({ 
      ...travel, 
      advanceAmount: travel.advanceAmount ?? 0,
      employeeId: travel.employeeId, // Manter o employeeId original
      expenses: travel.expenses || [] 
    });
    setExpenseDateSort('asc');
    resetNewExpenseForm();
    setInlineReimbursementForm({
      date: toDateOnly(travel.startDate) || new Date().toISOString().slice(0, 10),
      amount: '',
      description: '',
    });
    if (travel.id) {
      void fetchTravelReimbursements(travel.id);
    } else {
      setTravelReimbursements([]);
    }
    setMessage('');
    setError('');
    setIsAddingTravel(false);
  };

  const handleTravelChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    
    // Validação de datas: impedir que data de fim seja anterior à data de início
    if (name === 'startDate' || name === 'endDate') {
      const currentTravel = selectedTravel || initialTravelState;
      const startDate = name === 'startDate' ? value : currentTravel.startDate;
      const endDate = name === 'endDate' ? value : currentTravel.endDate;
      
      if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
        setError('A data de fim não pode ser anterior à data de início.');
        toast.show('A data de fim não pode ser anterior à data de início.', 'warning');
        return;
      }
    }
    
    if (selectedTravel) {
      setSelectedTravel({ ...selectedTravel, [name]: (name === 'employeeId' || name === 'vehicleId') ? parseInt(value, 10) : value });
    } else if (isAddingTravel) {
      setSelectedTravel(prev => ({
        ...(prev || initialTravelState),
        [name]: (name === 'employeeId' || name === 'vehicleId') ? parseInt(value, 10) : value
      }));
    }
  };

  const handleExpenseChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    if (name === 'amount') {
      // Para o campo de valor, vamos permitir digitação livre e formatar apenas na exibição
      setNewExpense({ ...newExpense, [name]: value });
    } else if (name === 'attachmentFile') {
      const file = (e.target as HTMLInputElement).files?.[0] || null;
      // Validar: aceitar somente imagens
      if (file && !file.type.startsWith('image/')) {
        setError('Apenas imagens são permitidas (PDF não é permitido).');
        // Limpar seleção inválida
        (e.target as HTMLInputElement).value = '';
        return;
      }
      setNewExpense({ 
        ...newExpense, 
        attachmentFile: file,
        attachmentName: file ? file.name : ''
      });
    } else {
      setNewExpense({ ...newExpense, [name]: value });
    }
  };

  const resetNewExpenseForm = () => {
    setNewExpense({
      date: '',
      description: '',
      amount: '',
      documentType: '',
      attachmentFile: null,
      attachmentName: '',
    });
    setEditingExpenseIndex(null);
  };

  const startEditExpense = (index: number) => {
    if (!selectedTravel) return;
    const exp = selectedTravel.expenses[index];
    const amountRaw = exp.amount;
    const amountDigits =
      typeof amountRaw === 'number'
        ? String(Math.round(amountRaw * 100))
        : String(amountRaw).replace(/\D/g, '');
    setNewExpense({
      date: toDateOnly(exp.date) || exp.date,
      description: exp.description,
      amount: amountDigits,
      documentType: exp.documentType || '',
      attachmentFile: null,
      attachmentName: exp.attachmentName || '',
    });
    setEditingExpenseIndex(index);
    document.getElementById('expense-form-block')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const addExpense = async () => {
    if (!selectedTravel || !selectedTravel.id) {
      setError('Selecione ou adicione uma viagem primeiro.');
      return;
    }
    
    // Converter o valor para número
    const amountValue = convertAmountToNumber(newExpense.amount);
    
    // Validar data do gasto dentro do período da viagem
    const startUTC = toUtcDateValue(selectedTravel.startDate);
    const endUTC = toUtcDateValue(selectedTravel.endDate);
    const expUTC = toUtcDateValue(newExpense.date);
    if (!isNaN(expUTC) && !isNaN(startUTC) && !isNaN(endUTC) && (expUTC < startUTC || expUTC > endUTC)) {
      const msg = 'A data do gasto deve estar dentro do período da viagem.';
      setError(msg);
      toast.show(msg, 'warning');
      return;
    }

    if (newExpense.date && newExpense.description && amountValue > 0) {
      let attachmentPath = '';
      
      // Se há arquivo, fazer upload primeiro
      if (newExpense.attachmentFile) {
        try {
          const formData = new FormData();
          formData.append('file', newExpense.attachmentFile);
          formData.append(
            'expenseIndex',
            String(editingExpenseIndex ?? selectedTravel.expenses.length),
          );
          
          const uploadResponse = await axios.post(
            `${API_ENDPOINTS.travels}/${selectedTravel.id}/expenses/upload`, 
            formData,
            {
              headers: { 
                Authorization: `Bearer ${token}`,
                'Content-Type': 'multipart/form-data'
              },
            }
          );
          
          attachmentPath = uploadResponse.data.filePath;
        } catch (err: unknown) {
          console.error('Erro no upload:', err);
          setError(getErrorMessage(err, 'Erro ao fazer upload do arquivo'));
          toast.show(getErrorMessage(err, 'Erro ao fazer upload do arquivo'), 'error');
          return;
        }
      }

      const isEditing = editingExpenseIndex !== null;
      const existingExpense = isEditing ? selectedTravel.expenses[editingExpenseIndex] : null;

      const expenseToAdd = {
        date: newExpense.date,
        description: newExpense.description,
        amount: amountValue,
        documentType: newExpense.documentType || '',
        attachmentName: newExpense.attachmentName || existingExpense?.attachmentName || '',
        attachmentPath: attachmentPath || existingExpense?.attachmentPath || '',
        attachmentFile: newExpense.attachmentFile,
      };

      const updatedExpenses = isEditing
        ? selectedTravel.expenses.map((e, i) => (i === editingExpenseIndex ? expenseToAdd : e))
        : [...selectedTravel.expenses, expenseToAdd];
      const updatedTravel = { ...selectedTravel, expenses: updatedExpenses };

      try {
        // Preparar dados para o backend (incluindo o caminho do arquivo)
        const expensesForBackend = updatedExpenses.map(exp => ({
          date: exp.date,
          description: exp.description,
          amount: exp.amount,
          documentType: exp.documentType || '',
          attachmentName: exp.attachmentName || '',
          attachmentPath: exp.attachmentPath || ''
        }));

        const payload: any = {
          id: selectedTravel.id,
          destination: updatedTravel.destination,
          observations: updatedTravel.observations ?? '',
          startDate: updatedTravel.startDate,
          endDate: updatedTravel.endDate,
          advanceAmount: convertAmountToNumber(updatedTravel.advanceAmount),
          expenses: JSON.stringify(expensesForBackend),
          status: (updatedTravel as any).status || 'pending',
          employeeId: updatedTravel.employeeId,
          vehicleId: updatedTravel.vehicleId || null,
        };
        await axios.put(`${API_ENDPOINTS.travels}/${selectedTravel.id}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSelectedTravel(updatedTravel);
        const successMsg = isEditing ? 'Gasto atualizado com sucesso!' : 'Gasto adicionado com sucesso!';
        setMessage(successMsg);
        toast.show(successMsg, 'success');
        resetNewExpenseForm();
        fetchTravels();
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Error adding expense'));
        toast.show(getErrorMessage(err, 'Erro ao adicionar gasto'), 'error');
      }
    } else {
      setError('Preencha todos os campos do gasto e certifique-se de que o valor é maior que 0.');
      toast.show('Preencha todos os campos e valor > 0.', 'warning');
    }
  };

  const removeExpense = async (index: number) => {
    if (!selectedTravel || !selectedTravel.id) return;
    if (!window.confirm('Tem certeza que deseja excluir este gasto?')) return;

    const updatedExpenses = selectedTravel.expenses.filter((_, i) => i !== index);
    const updatedTravel = { ...selectedTravel, expenses: updatedExpenses };

    try {
      const payload: any = {
        id: selectedTravel.id,
        destination: updatedTravel.destination,
        observations: updatedTravel.observations ?? '',
        startDate: updatedTravel.startDate,
        endDate: updatedTravel.endDate,
        advanceAmount: convertAmountToNumber(updatedTravel.advanceAmount),
        expenses: JSON.stringify(updatedExpenses),
        status: (updatedTravel as any).status || 'pending',
        employeeId: updatedTravel.employeeId,
        vehicleId: updatedTravel.vehicleId || null,
      };
      await axios.put(`${API_ENDPOINTS.travels}/${selectedTravel.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSelectedTravel(updatedTravel);
      setMessage('Gasto removido com sucesso!');
      toast.show('Gasto removido com sucesso!', 'success');
      fetchTravels();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error removing expense'));
      toast.show(getErrorMessage(err, 'Erro ao remover gasto'), 'error');
    }
  };

  // Substituir/Adicionar imagem de um gasto já existente
  const changeExpenseAttachment = async (index: number, file: File) => {
    if (!selectedTravel || !selectedTravel.id) return;
    if (!file.type.startsWith('image/')) {
      setError('Apenas imagens são permitidas.');
      return;
    }
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('expenseIndex', index.toString());

      const uploadResponse = await axios.post(
        `${API_ENDPOINTS.travels}/${selectedTravel.id}/expenses/upload`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      const filePath = uploadResponse.data.filePath as string;

      // Atualiza somente o gasto impactado
      const updatedExpenses = selectedTravel.expenses.map((e, i) => i === index ? {
        ...e,
        attachmentName: file.name,
        attachmentPath: filePath,
        attachmentFile: file,
      } : e);

      const updatedTravel = { ...selectedTravel, expenses: updatedExpenses };

      const payload: any = {
        id: updatedTravel.id,
        destination: updatedTravel.destination,
        observations: updatedTravel.observations ?? '',
        startDate: updatedTravel.startDate,
        endDate: updatedTravel.endDate,
        advanceAmount: convertAmountToNumber(updatedTravel.advanceAmount),
        expenses: JSON.stringify(updatedExpenses.map(exp => ({
          date: exp.date,
          description: exp.description,
          amount: exp.amount,
          documentType: exp.documentType || '',
          attachmentName: exp.attachmentName || '',
          attachmentPath: exp.attachmentPath || '',
        }))),
        status: (updatedTravel as any).status || 'pending',
        employeeId: updatedTravel.employeeId,
        vehicleId: updatedTravel.vehicleId || null,
      };

      await axios.put(`${API_ENDPOINTS.travels}/${updatedTravel.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setSelectedTravel(updatedTravel);
      setMessage('Imagem atualizada com sucesso!');
      toast.show('Imagem atualizada com sucesso!', 'success');
      fetchTravels();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao atualizar imagem do gasto'));
      toast.show(getErrorMessage(err, 'Erro ao atualizar imagem'), 'error');
    }
  };

  // Remover apenas a imagem de um gasto (mantém o gasto)
  const removeExpenseAttachment = async (index: number) => {
    if (!selectedTravel || !selectedTravel.id) return;
    if (!window.confirm('Remover o comprovante anexado a este gasto?')) return;

    const updatedExpenses = selectedTravel.expenses.map((e, i) => i === index ? {
      ...e,
      attachmentName: '',
      attachmentPath: '',
      attachmentFile: null,
    } : e);

    const updatedTravel = { ...selectedTravel, expenses: updatedExpenses };

    try {
      const payload: any = {
        id: updatedTravel.id,
        destination: updatedTravel.destination,
        observations: updatedTravel.observations ?? '',
        startDate: updatedTravel.startDate,
        endDate: updatedTravel.endDate,
        advanceAmount: convertAmountToNumber(updatedTravel.advanceAmount),
        expenses: JSON.stringify(updatedExpenses.map(exp => ({
          date: exp.date,
          description: exp.description,
          amount: exp.amount,
          documentType: exp.documentType || '',
          attachmentName: exp.attachmentName || '',
          attachmentPath: exp.attachmentPath || '',
        }))),
        status: (updatedTravel as any).status || 'pending',
        employeeId: updatedTravel.employeeId,
        vehicleId: updatedTravel.vehicleId || null,
      };

      await axios.put(`${API_ENDPOINTS.travels}/${updatedTravel.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setSelectedTravel(updatedTravel);
      setMessage('Imagem removida do gasto com sucesso!');
      toast.show('Imagem removida com sucesso!', 'success');
      fetchTravels();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao remover imagem do gasto'));
      toast.show(getErrorMessage(err, 'Erro ao remover imagem'), 'error');
    }
  };

  const [busyAction, setBusyAction] = useState<string | null>(null);
  /** Executa uma ação bloqueando cliques repetidos e sinalizando carregamento no botão. */
  const runBusy = async (key: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTravel = (e: React.FormEvent) => {
    e.preventDefault();
    void runBusy('save-travel', () => handleSaveTravelInner(e));
  };

  const handleSaveTravelInner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!token) {
      setError('User not authenticated. Please log in.');
      return;
    }

    let travelToSave = selectedTravel; // Usar uma variável para possíveis modificações

/* // Se o employeeId ainda está vazio, tenta forçar com o funcionário associado
    if (travelToSave && travelToSave.employeeId === 0 && loggedInEmployee) {
      travelToSave = { ...selectedTravel!, employeeId: loggedInEmployee.id };
    } else if (!canViewAllEmployees && !loggedInEmployee && employees.length === 1) {
      // fallback: se não temos loggedInEmployee mas recebemos exatamente 1 funcionário do backend, usa ele
      travelToSave = { ...selectedTravel!, employeeId: employees[0].id } as Travel;
    }

    // Exigir employeeId somente quando pode ver/selecionar funcionários
    const missingEmployee = canViewAllEmployees && (!travelToSave || travelToSave.employeeId === 0);
    if (!travelToSave || !travelToSave.destination || !travelToSave.startDate || !travelToSave.endDate || missingEmployee) {
      const msg = 'Preencha todos os campos obrigatórios da viagem (Destino, Período, Funcionário).';
      setError(msg);
      alert(msg);
      return;
    } */

    // Garante que sempre exista um employeeId válido
if (travelToSave) {
  const needsEmployee = travelToSave.employeeId === 0;

  if (needsEmployee) {
    if (loggedInEmployee) {
      // Usa o funcionário associado ao usuário logado
      travelToSave = { ...selectedTravel!, employeeId: loggedInEmployee.id };
    } else if (!canViewAllEmployees && employees.length === 1) {
      // Fallback: se não pode ver todos e só existe 1 funcionário no backend
      travelToSave = { ...selectedTravel!, employeeId: employees[0].id } as Travel;
    }
  }
}

// Determinar employeeId efetivo no momento do submit
// Se é edição (tem ID), preservar o employeeId original
// Se é criação nova, usar lógica de permissões
const effectiveEmployeeId = travelToSave?.id 
  ? travelToSave.employeeId // Edição: preservar employeeId original
  : (canViewAllEmployees
      ? (travelToSave?.employeeId ?? 0)
      : (loggedInEmployee?.id ?? (employees[0]?.id ?? (travelToSave?.employeeId ?? 0))));

// Validação obrigatória
const showEmployeeSelect = canViewAllEmployees && employees.length > 1;
const missingEmployee = showEmployeeSelect && (!effectiveEmployeeId || effectiveEmployeeId === 0);

// Validação de datas
const invalidDates = travelToSave && travelToSave.startDate && travelToSave.endDate && 
  new Date(travelToSave.endDate) < new Date(travelToSave.startDate);

const hasMissingFields =
  !travelToSave ||
  !travelToSave.destination ||
  !travelToSave.startDate ||
  !travelToSave.endDate ||
  missingEmployee ||
  invalidDates;

if (hasMissingFields) {
  let msg = "Preencha todos os campos obrigatórios da viagem (Destino, Período, Funcionário).";
  if (invalidDates) {
    msg = "A data de fim não pode ser anterior à data de início.";
  }
  setError(msg);
  alert(msg);
  return;
}

    try {
      // Converter advanceAmount de string para number
      const safeTravel = travelToSave as Travel;
      const advanceAmountValue = convertAmountToNumber(safeTravel.advanceAmount);

      const payload: any = {
        id: safeTravel.id,
        destination: safeTravel.destination,
        observations: safeTravel.observations ?? '',
        startDate: safeTravel.startDate,
        endDate: safeTravel.endDate,
        advanceAmount: advanceAmountValue,
        expenses: JSON.stringify(safeTravel.expenses || []),
        status: (safeTravel as any).status || 'pending',
        employeeId: effectiveEmployeeId,
        vehicleId: safeTravel.vehicleId || null,
      };
      // Logs de diagnóstico
      if (safeTravel.id) {
        await axios.put(`${API_ENDPOINTS.travels}/${safeTravel.id}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage(`Viagem atualizada com sucesso!`);
      } else {
        const response = await axios.post(API_ENDPOINTS.travels, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const created = response.data ?? {};
        const newId = Number(created.id ?? created.Id ?? 0);
        if (newId > 0) {
          fetchTravels();
          // Abre direto o "Editar Viagem" da viagem recém-criada para lançar os gastos
          handleEditTravel({
            ...safeTravel,
            id: newId,
            employeeId: created.employeeId ?? created.EmployeeId ?? safeTravel.employeeId,
            status: created.status ?? created.Status ?? safeTravel.status,
            advanceAmount: advanceAmountValue,
            expenses: [],
          } as Travel);
          setMessage('Viagem cadastrada! Agora lance os gastos abaixo.');
          return;
        }
        setMessage(`Viagem para ${created.destination ?? created.Destination ?? ''} cadastrada com sucesso!`);
      }
      resetForm();
      fetchTravels();
    } catch (err: unknown) {
      try { 
        // Tentativa de log detalhado do erro
        // @ts-ignore
        const res = err?.response;
        console.error('Erro salvar viagem - status:', res?.status, 'data:', res?.data, 'err:', err);
      } catch {}
      const msg = getErrorMessage(err, 'Erro ao salvar viagem');
      setError(msg);
      alert(msg);
    }
  };

  const handleDeleteTravel = async (id: number) => {
    if (!token) {
      setError('User not authenticated.');
      return;
    }
    // A verificação de permissão para deletar é feita no backend

    if (window.confirm('Tem certeza que deseja excluir esta viagem?')) {
      try {
        await axios.delete(`${API_ENDPOINTS.travels}/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage('Viagem excluída com sucesso!');
        fetchTravels();
        setSelectedTravel(null);
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Erro ao excluir viagem'));
      }
    }
  };

  const handleApproveTravel = async (id: number) => {
    if (!token) return;
    const currentViewMode = viewMode;
    try {
      await axios.post(`${API_ENDPOINTS.travels}/${id}/approve`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.show('Viagem aprovada com sucesso!', 'success');
      fetchTravels(filters, page, currentViewMode);
      window.dispatchEvent(new Event('travel-status-changed'));
      if (selectedTravel && selectedTravel.id === id) {
        setSelectedTravel({ ...selectedTravel, status: 'approved' });
      }
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao aprovar viagem'), 'error');
    }
  };

  const handleRejectTravel = async (id: number) => {
    if (!token) return;
    if (window.confirm('Tem certeza que deseja recusar esta viagem?')) {
      const currentViewMode = viewMode;
      try {
        await axios.post(`${API_ENDPOINTS.travels}/${id}/reject`, {}, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.show('Viagem recusada com sucesso!', 'success');
        fetchTravels(filters, page, currentViewMode);
        window.dispatchEvent(new Event('travel-status-changed'));
        if (selectedTravel && selectedTravel.id === id) {
          setSelectedTravel({ ...selectedTravel, status: 'rejected' });
        }
      } catch (err: unknown) {
        toast.show(getErrorMessage(err, 'Erro ao recusar viagem'), 'error');
      }
    }
  };

  const resetForm = () => {
    setSelectedTravel(null);
    setNewExpense({ 
      date: '', 
      description: '', 
      amount: '', 
      documentType: '', 
      attachmentFile: null, 
      attachmentName: '' 
    });
    setEditingExpenseIndex(null);
    setExpenseDateSort('asc');
    setTravelReimbursements([]);
    setMessage('');
    setError('');
    setIsAddingTravel(false);
  };

  const handleAddTravelClick = () => {
    setIsAddingTravel(true);
    setMessage('');
    setError('');
    if (!canViewAllEmployees) {
      // Vincular automaticamente quando não pode ver todos
      if (loggedInEmployee) {
        setSelectedTravel({ ...initialTravelState, employeeId: loggedInEmployee.id });
        return;
      }
      if (employees.length === 1) {
        setSelectedTravel({ ...initialTravelState, employeeId: employees[0].id });
        return;
      }
    }
    setSelectedTravel(initialTravelState);
  };

  // Garantir que, ao carregar/editar uma viagem, se o usuário não pode ver a lista,
  // o employeeId fique sempre associado automaticamente ao seu funcionário
  useEffect(() => {
    if (!selectedTravel) return;
    if (canViewAllEmployees) return;
    // Forçar associação automática quando não pode ver todos
    if ((!selectedTravel.employeeId || selectedTravel.employeeId === 0)) {
      if (loggedInEmployee) {
        setSelectedTravel({ ...selectedTravel, employeeId: loggedInEmployee.id });
      } else if (employees.length === 1) {
        setSelectedTravel({ ...selectedTravel, employeeId: employees[0].id });
      }
    }
  }, [canViewAllEmployees, loggedInEmployee, employees, selectedTravel]);

  const initialTravelState: Travel = {
    employeeId: 0,
    destination: '',
    observations: '',
    startDate: '',
    endDate: '',
    advanceAmount: 0,
    expenses: [],
  };

  const handleDestinationChange = (destination: string) => {
    if (selectedTravel) {
      setSelectedTravel({ ...selectedTravel, destination });
    } else if (isAddingTravel) {
      setSelectedTravel((prev) => ({
        ...(prev || initialTravelState),
        destination,
      }));
    }
  };

  const calculateTotal = (expenses: Expense[]) => {
    return expenses.reduce((sum, expense) => {
      const amount = convertAmountToNumber(expense.amount);
      return sum + amount;
    }, 0);
  };

  const formatCurrency = (value: number | string) => {
    const numValue = convertAmountToNumber(value);
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(numValue);
  };

  /** Valores da tabela sem símbolo R$ (moeda no cabeçalho). */
  const formatAmount = (value: number | string) => {
    const numValue = convertAmountToNumber(value);
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numValue);
  };

  const formatPeriodRange = (startDate: string, endDate: string) => {
    const start = new Date(startDate).toLocaleDateString('pt-BR');
    const end = new Date(endDate).toLocaleDateString('pt-BR');
    return `${start} até ${end}`;
  };

  const convertAmountToNumber = (amount: string | number): number => {
    if (typeof amount === 'number') return amount;
    
    // Se é uma string que contém apenas números (novo formato), converter de centavos para reais
    const numbers = amount.toString().replace(/\D/g, '');
    if (numbers && /^\d+$/.test(numbers)) {
      return parseInt(numbers) / 100;
    }
    
    // Fallback para formato antigo (com vírgula/ponto decimal)
    const cleaned = amount
      .toString()
      .replace(/\./g, '')
      .replace(/\s/g, '')
      .replace(/,/g, '.')
      .replace(/[^0-9.\-]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Utilitários seguros para comparar datas apenas pelo dia (YYYY-MM-DD)
  const toDateOnly = (value?: string): string => {
    if (!value) return '';
    return value.toString().split('T')[0];
  };

  const toUtcDateValue = (value?: string): number => {
    const dateOnly = toDateOnly(value);
    if (!dateOnly) return NaN;
    const parts = dateOnly.split('-');
    if (parts.length !== 3) return NaN;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (!year || !month || !day) return NaN;
    return Date.UTC(year, month - 1, day);
  };

  // Função para formatar valor monetário em tempo real (para digitação)
  const formatCurrencyInput = (value: string): string => {
    // Remove tudo que não é dígito
    const numbers = value.replace(/\D/g, '');
    
    if (!numbers) return '';
    
    // Tratar como centavos: "11" = 11 centavos = R$ 0,11
    // Para R$ 110,00, o usuário deve digitar "11000"
    const amount = parseInt(numbers) / 100;
    
    // Formata como moeda brasileira
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  // Função para lidar com mudanças no campo monetário (simplificada)
  const handleCurrencyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    
    // Converter valor formatado para centavos
    // "R$ 150,00" → "15000"
    const numbers = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const normalizedValue: string | number = numbers === '' || numbers === '0' ? 0 : numbers;
    
    if (selectedTravel) {
      setSelectedTravel({ ...selectedTravel, [name]: normalizedValue });
    } else if (isAddingTravel) {
      setSelectedTravel(prev => ({
        ...(prev || initialTravelState),
        [name]: normalizedValue
      }));
    }
  };

  // Máscara monetária para o campo de gasto (newExpense.amount)
  const handleExpenseCurrencyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    const numbers = value.replace(/\D/g, '');
    setNewExpense({ ...newExpense, amount: numbers });
  };

  const viewAttachment = async (file: File | null | undefined, fileName: string | undefined, attachmentPath?: string) => {
    if (!fileName) {
      setError('Nome do arquivo não encontrado.');
      return;
    }
    
    const fileExtension = fileName.split('.').pop()?.toLowerCase() || '';
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(fileExtension);
    const isPdf = fileExtension === 'pdf';

    const showPreview = (blobUrl: string) => {
      setActiveAttachment({
        url: blobUrl,
        name: fileName,
        type: isImage ? 'image' : isPdf ? 'pdf' : 'download'
      });
    };

    // Se há um arquivo local (recém anexado), usar URL local para visualização
    if (file) {
      const fileURL = URL.createObjectURL(file);
      if (isImage || isPdf) {
        showPreview(fileURL);
      } else {
        const link = document.createElement('a');
        link.href = fileURL;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } 
    // Se há um caminho do servidor, baixar/visualizar do servidor
    else if (attachmentPath) {
      const fileNameFromPath = attachmentPath.split('/').pop() || fileName;
      
      try {
        const response = await axios.get(
          `${API_ENDPOINTS.travels}/expenses/download/${fileNameFromPath}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            responseType: 'blob'
          }
        );
        
        const blob = new Blob([response.data], { type: isPdf ? 'application/pdf' : response.data.type });
        const url = URL.createObjectURL(blob);
        
        if (isImage || isPdf) {
          showPreview(url);
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Erro ao baixar arquivo'));
      }
    } 
    else {
      setError('Arquivo não está mais disponível. Apenas o nome foi salvo.');
    }
  };

  // Removido: formatCurrencyInput e parseCurrencyInput não utilizados

  const toggleReportSelection = (travelId?: number) => {
    if (!travelId) return;
    setSelectedForReport((prev) => {
      const next = new Set(prev);
      if (next.has(travelId)) next.delete(travelId);
      else next.add(travelId);
      return next;
    });
  };

  const toggleSelectAllForReport = () => {
    const ids = travels.filter((t) => t.id).map((t) => t.id!);
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => selectedForReport.has(id));
    setSelectedForReport(allSelected ? new Set() : new Set(ids));
  };

  const buildReportFilterParams = () => {
    const params = new URLSearchParams();
    if (selectedForReport.size > 0) {
      params.set('travelIds', Array.from(selectedForReport).join(','));
    }
    if (reportFilters.start) params.set('startDate', reportFilters.start);
    if (reportFilters.end) params.set('endDate', reportFilters.end);
    if (reportFilters.vehicleId) params.set('vehicleId', reportFilters.vehicleId);
    if (reportFilters.destination.trim()) params.set('destination', reportFilters.destination.trim());
    if (reportFilters.employeeId) params.set('employeeId', reportFilters.employeeId);
    if (reportFilters.status) params.set('status', reportFilters.status);
    return params;
  };

  const generateBulkPrestacao = async () => {
    const ids = Array.from(selectedForReport);
    if (ids.length === 0) {
      toast.show('Selecione ao menos uma viagem na tabela.', 'warning');
      return;
    }
    if (!token) return;
    try {
      const response = await axios.post(
        `${API_ENDPOINTS.reports}/pdf/bulk${includeAttachments ? '?includeAttachments=true' : ''}`,
        { ids },
        { headers: { Authorization: `Bearer ${token}` }, responseType: 'blob' },
      );
      openPdfInNewTab(new Blob([response.data], { type: 'application/pdf' }));
      toast.show('Prestação de contas aberta em nova guia.', 'success');
      setReportsModalOpen(false);
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao gerar prestação de contas'), 'error');
    }
  };

  const generateAggregateReport = async (type: keyof typeof AGGREGATE_REPORT_FILES) => {
    if (!token) return;
    const params = buildReportFilterParams();
    try {
      const response = await axios.get(`${API_ENDPOINTS.reports}/${type}?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const name = AGGREGATE_REPORT_FILES[type];
      downloadFile(
        new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `${name}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      toast.show('Relatório gerado.', 'success');
      setReportsModalOpen(false);
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao gerar relatório'), 'error');
    }
  };

  const generateTotalReport = async (format: 'pdf' | 'xlsx') => {
    if (!token) return;
    const params = buildReportFilterParams();
    const qs = params.toString();
    try {
      const path = format === 'pdf' ? 'pdf/travels' : 'excel/travels';
      const response = await axios.get(`${API_ENDPOINTS.reports}/${path}${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const date = new Date().toISOString().slice(0, 10);
      if (format === 'pdf') {
        openPdfInNewTab(new Blob([response.data], { type: 'application/pdf' }));
        toast.show('Relatório total aberto em nova guia.', 'success');
      } else {
        downloadFile(
          new Blob([response.data], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          `relatorio_total_viagens_${date}.xlsx`,
        );
        toast.show('Relatório total (Excel) baixado.', 'success');
      }
      setReportsModalOpen(false);
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao gerar relatório total'), 'error');
    }
  };

  const generateReport = async (travelId: number, type: 'pdf' | 'excel') => {
    if (!token) {
      setError('User not authenticated.');
      return;
    }
    try {
      const params = new URLSearchParams();
      if (type === 'pdf' && includeAttachments) {
        params.set('includeAttachments', 'true');
      }
      params.set('expenseSort', expenseDateSort);
      const qs = params.toString();
      const apiUrl = `${API_ENDPOINTS.reports}/${type}/${travelId}${qs ? `?${qs}` : ''}`;
        
      const response = await axios.get(apiUrl, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });

      if (type === 'pdf') {
        openPdfInNewTab(new Blob([response.data], { type: 'application/pdf' }));
        setMessage('Relatório PDF aberto em nova guia.');
      } else {
        downloadFile(
          new Blob([response.data], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          `relatorio_viagem_${travelId}.xlsx`,
        );
        setMessage('Relatório Excel baixado com sucesso!');
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, `Erro ao gerar relatório ${type.toUpperCase()}`));
    }
  };

  const getBalanceClass = (balance: number | string | undefined) => {
    const n = Number(balance ?? 0);
    if (n < 0) return 'travel-balance--negative';
    if (n > 0) return 'travel-balance--positive';
    return '';
  };

  const isRowSelected = (travelId?: number) =>
    !isAddingTravel && !!travelId && selectedTravel?.id === travelId;

  const totalBalance = totalAdvanceSum - totalExpensesSum;
  const totalToReimburse = totalReimbursementsSum;
  const filteredEmployeeName = filters.employeeId
    ? employees.find((e) => String(e.id) === filters.employeeId)?.name
    : undefined;
  const selectedTravelPendingReimb = travelReimbursements
    .filter((r) => r.status === 'pending')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const sortedExpensesWithIndex = (selectedTravel?.expenses || [])
    .map((expense, originalIndex) => ({ expense, originalIndex }))
    .sort((a, b) => {
      const dateA = toUtcDateValue(a.expense.date);
      const dateB = toUtcDateValue(b.expense.date);
      const safeA = Number.isNaN(dateA) ? 0 : dateA;
      const safeB = Number.isNaN(dateB) ? 0 : dateB;
      if (safeA !== safeB) {
        return expenseDateSort === 'asc' ? safeA - safeB : safeB - safeA;
      }
      return a.originalIndex - b.originalIndex;
    });

  const toggleExpenseDateSort = () => {
    setExpenseDateSort((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  };

  const headerExtra = (
    <>
      {(hasPermission('travels:create') || hasPermission('travels:update') || hasPermission('travels:read_all') || hasPermission('travels:read_own')) && (
        <button
          type="button"
          className="page-header-secondary-btn"
          onClick={openReimbursementsModal}
        >
          Reembolsos
        </button>
      )}
      {hasPermission('reports:read') && (
        <button
          type="button"
          className="page-header-secondary-btn"
          onClick={() => {
            setReportFilters({ ...filters, status: viewMode === 'pending' ? 'pending' : filters.status });
            setReportsModalOpen(true);
          }}
        >
          Relatórios
        </button>
      )}
    </>
  );

  return (
    <AppPageLayout
      className="travel-page"
      title="Gerenciar Viagens e Gastos"
      extraActions={headerExtra}
      primaryAction={{
        label: 'Nova Viagem',
        onClick: handleAddTravelClick,
        visible: hasPermission('travels:create') && isEmployeeActive,
      }}
    >
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      <div className="travels-list-section">
          {approvalFlowEnabled && isSupervisorActive && (
            <div className="travel-view-tabs" style={{ display: 'flex', gap: '16px', marginBottom: '24px', borderBottom: '1.5px solid #dee2e6', paddingBottom: '12px' }}>
              <button
                type="button"
                className={`btn ${viewMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('all')}
                style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', minWidth: '150px', justifyContent: 'center' }}
              >
                Todas as Viagens
              </button>
              <button
                type="button"
                className={`btn ${viewMode === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('pending')}
                style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', minWidth: '185px', justifyContent: 'center' }}
              >
                Aprovações Pendentes
                {pendingCount > 0 && (
                  <span style={{ backgroundColor: '#ea4335', color: '#ffffff', borderRadius: '12px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                    {pendingCount}
                  </span>
                )}
              </button>
            </div>
          )}
          <div className="travel-page-top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
            <div>
              <h3 className="app-page-section-title" style={{ margin: 0 }}>
                {viewMode === 'pending' && isSupervisorActive ? 'Aprovações Pendentes' : (canViewAllTravels ? 'Todas as Viagens' : 'Minhas Viagens')}
              </h3>
              <p className="app-page-section-subtitle" style={{ margin: '4px 0 0 0' }}>
                {viewMode === 'pending' 
                  ? 'Avalie solicitações pendentes de forma individual ou em lote.' 
                  : 'Consulte, filtre e acompanhe gastos, adiantamentos e saldo de cada viagem.'}
              </p>
            </div>

            <div className="pending-format-selector" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted, #6c757d)', fontWeight: 'bold' }}>Visualizar como:</span>
              <button
                type="button"
                onClick={() => setViewFormat('cards')}
                className={`btn ${viewFormat === 'cards' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewFormat('table')}
                className={`btn ${viewFormat === 'table' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
              >
                Tabela
              </button>
            </div>

            <div className="app-kpi-grid" aria-live="polite">
              <article className="app-kpi-card app-kpi-card--green">
                <p className="app-kpi-label">Viagens</p>
                <p className="app-kpi-value">{totalCount}</p>
                <p className="app-kpi-meta app-kpi-meta--up">
                  {totalCount === 1 ? 'registro no filtro' : 'registros no filtro'}
                </p>
                <span className="app-kpi-badge app-kpi-badge--green" aria-hidden>
                  <LuPlane />
                </span>
              </article>
              <article className="app-kpi-card app-kpi-card--amber">
                <p className="app-kpi-label">Total de Gastos</p>
                <p className="app-kpi-value">{formatCurrency(totalExpensesSum)}</p>
                <p className="app-kpi-meta">soma das despesas</p>
                <span className="app-kpi-badge app-kpi-badge--amber" aria-hidden>
                  <LuCircleDollarSign />
                </span>
              </article>
              <article className="app-kpi-card app-kpi-card--blue">
                <p className="app-kpi-label">Adiantamentos</p>
                <p className="app-kpi-value">{formatCurrency(totalAdvanceSum)}</p>
                <p className="app-kpi-meta">valores antecipados</p>
                <span className="app-kpi-badge app-kpi-badge--blue" aria-hidden>
                  <LuWallet />
                </span>
              </article>
              <article className="app-kpi-card app-kpi-card--slate">
                <p className="app-kpi-label">Saldo (filtro)</p>
                <p className="app-kpi-value">{formatCurrency(totalBalance)}</p>
                <p className="app-kpi-meta">adiant. − gastos</p>
                <span className="app-kpi-badge app-kpi-badge--slate" aria-hidden>
                  <LuScale />
                </span>
              </article>
              <article
                className={`app-kpi-card ${totalToReimburse > 0 ? 'app-kpi-card--red' : 'app-kpi-card--green'} app-kpi-card--clickable`}
                role="button"
                tabIndex={0}
                onClick={openReimbursementsModal}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openReimbursementsModal();
                  }
                }}
                title="Clique para lançar ou gerenciar reembolsos do funcionário"
              >
                <p className="app-kpi-label">
                  {filteredEmployeeName ? `A Reembolsar — ${filteredEmployeeName.split(' ')[0]}` : 'A Reembolsar'}
                </p>
                <p className="app-kpi-value">{formatCurrency(totalToReimburse)}</p>
                <p className="app-kpi-meta">
                  {totalToReimburse > 0 ? 'em aberto • Gerenciar' : 'nenhum pendente • Lançar'}
                </p>
                <span
                  className={`app-kpi-badge ${totalToReimburse > 0 ? 'app-kpi-badge--red' : 'app-kpi-badge--green'}`}
                  aria-hidden
                >
                  <LuHandCoins />
                </span>
              </article>
            </div>
          </div>

          <form className="filters-row travel-filters-bar travel-filters-card" onSubmit={applyFilters}>
            <p className="travel-filters-title">Filtros de busca</p>
            <div className="form-group filter-field filter-field-vehicle">
              <label htmlFor="filter-vehicle">Veículo</label>
              <select
                id="filter-vehicle"
                value={filters.vehicleId}
                onChange={(e) => setFilters(prev => ({ ...prev, vehicleId: e.target.value }))}
              >
                <option value="">Todos</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.brand} {v.model}{v.color ? ` - ${v.color}` : ''} ({v.plate})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group filter-field">
              <label htmlFor="filter-destination">Destino ou cidade</label>
              <input
                id="filter-destination"
                type="text"
                value={filters.destination}
                onChange={(e) => setFilters(prev => ({ ...prev, destination: e.target.value }))}
                placeholder="Ex: São Paulo"
              />
            </div>
            <div className="form-group filter-field filter-field-date">
              <label htmlFor="filter-start">Data início</label>
              <input
                id="filter-start"
                type="date"
                className="travel-date-input"
                value={filters.start}
                onChange={(e) => setFilters(prev => ({ ...prev, start: e.target.value }))}
              />
            </div>
            <div className="form-group filter-field filter-field-date">
              <label htmlFor="filter-end">Data fim</label>
              <input
                id="filter-end"
                type="date"
                className="travel-date-input"
                value={filters.end}
                onChange={(e) => setFilters(prev => ({ ...prev, end: e.target.value }))}
              />
            </div>
            {viewMode !== 'pending' && (
              <div className="form-group filter-field filter-field-vehicle">
                <label htmlFor="filter-status">Status</label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
                >
                  <option value="">Todos</option>
                  <option value="approved">Aprovadas</option>
                  <option value="rejected">Reprovadas</option>
                  <option value="pending">Pendentes</option>
                </select>
              </div>
            )}
            {(canViewAllEmployees || canViewAllTravels) && (
              <div className="form-group filter-field filter-field-vehicle">
                <label htmlFor="filter-employee">Funcionário</label>
                <select
                  id="filter-employee"
                  value={filters.employeeId}
                  onChange={(e) => setFilters(prev => ({ ...prev, employeeId: e.target.value }))}
                >
                  <option value="">Todos</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group filter-actions">
              <label className="filter-action-label" aria-hidden="true">Ações</label>
              <div className="filter-action-buttons">
                <button type="submit" className="btn btn-primary">Pesquisar</button>
                <button type="button" onClick={clearFilters} className="btn btn-secondary">Limpar</button>
              </div>
            </div>
          </form>
          {viewMode === 'pending' ? (
            viewFormat === 'cards' ? (
              <div className="pending-approvals-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px', marginTop: '24px' }}>
                <div className="pending-select-all-row" style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <input
                    type="checkbox"
                    id="select-all-cards"
                    checked={travels.length > 0 && selectedBatchIds.size === travels.length}
                    onChange={handleToggleSelectAllBatch}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="select-all-cards" style={{ fontSize: '0.9rem', fontWeight: 'bold', cursor: 'pointer', color: 'var(--text-strong, #ffffff)' }}>
                    Selecionar Todos ({travels.length})
                  </label>
                </div>
                {travels.length === 0 ? (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px', backgroundColor: 'var(--surface, #ffffff)', borderRadius: '8px', border: '1px dashed var(--border-color, #dee2e6)' }}>
                    <p style={{ fontSize: '1.1rem', color: 'var(--text-muted, #6c757d)', marginBottom: '0' }}>Nenhuma solicitação de viagem pendente de aprovação no momento.</p>
                  </div>
                ) : (
                  travels.map((travel) => (
                    <div key={travel.id} className="pending-approval-card" style={{ backgroundColor: 'var(--surface, #ffffff)', borderRadius: '12px', border: '1.5px solid var(--border-color, #e2e8f0)', padding: '20px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)', display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative' }}>
                      <div style={{ position: 'absolute', top: '20px', left: '20px' }}>
                        <input
                          type="checkbox"
                          checked={selectedBatchIds.has(travel.id!)}
                          onChange={() => handleToggleSelectBatch(travel.id!)}
                          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingLeft: '28px' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--theme-color, #6879E3)', backgroundColor: 'rgba(104, 121, 227, 0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                          Solicitação #{travel.id}
                        </span>
                        <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#ea4335', backgroundColor: '#fef2f2', padding: '2px 8px', borderRadius: '10px' }}>
                          Aprovação Pendente
                        </span>
                      </div>
                      <div style={{ paddingLeft: '28px' }}>
                        <h4 style={{ fontSize: '1.1rem', margin: '0 0 4px 0', fontWeight: 'bold', color: 'var(--text-strong, #2d3748)' }}>{travel.destination}</h4>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted, #6c757d)', margin: 0 }}>
                          {new Date(travel.startDate).toLocaleDateString()} a {travel.endDate ? new Date(travel.endDate).toLocaleDateString() : 'N/A'}
                        </p>
                      </div>
                      <div style={{ borderTop: '1px solid var(--border-color, #f1f5f9)', borderBottom: '1px solid var(--border-color, #f1f5f9)', padding: '10px 0', display: 'flex', flexDirection: 'column', gap: '6px', marginLeft: '28px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                          <span style={{ color: 'var(--text-muted, #6c757d)' }}>Colaborador:</span>
                          <span style={{ fontWeight: 'bold', color: 'var(--text-strong)' }}>{getEmployeeName(travel)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                          <span style={{ color: 'var(--text-muted, #6c757d)' }}>Adiantamento:</span>
                          <span style={{ fontWeight: 'bold', color: '#2e7d32' }}>{formatCurrency(travel.advanceAmount)}</span>
                        </div>
                        {travel.observations && (
                          <div style={{ fontSize: '0.8rem', marginTop: '6px', backgroundColor: 'var(--surface-muted, #f8fafc)', padding: '8px', borderRadius: '4px', fontStyle: 'italic', color: 'var(--text-muted, #475569)' }}>
                            "{travel.observations}"
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '10px', marginTop: 'auto', paddingTop: '8px', marginLeft: '28px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => handleRejectTravel(travel.id!)}
                          style={{ flex: 1, backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', padding: '10px 8px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                          Recusar
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => handleApproveTravel(travel.id!)}
                          style={{ flex: 1, backgroundColor: '#f0fdf4', color: '#166534', border: '1px solid #86efac', padding: '10px 8px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                          Aprovar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="data-table-container" style={{ marginTop: '24px' }}>
                {travels.length === 0 ? (
                  <p className="empty-travels">Nenhuma solicitação de viagem pendente de aprovação no momento.</p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="travel-col-select" style={{ width: '40px' }}>
                          <input
                            type="checkbox"
                            checked={travels.length > 0 && selectedBatchIds.size === travels.length}
                            onChange={handleToggleSelectAllBatch}
                            title="Selecionar todos"
                          />
                        </th>
                        <th>Destino</th>
                        <th className="travel-col-period">Período</th>
                        <th>Funcionário</th>
                        <th className="travel-col-money">Adiantamento (R$)</th>
                        <th>Observações</th>
                        <th style={{ width: '100px', textAlign: 'center' }}>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {travels.map((travel) => (
                        <tr key={travel.id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedBatchIds.has(travel.id!)}
                              onChange={() => handleToggleSelectBatch(travel.id!)}
                            />
                          </td>
                          <td style={{ fontWeight: 'bold' }}>{travel.destination}</td>
                          <td>{new Date(travel.startDate).toLocaleDateString()} a {travel.endDate ? new Date(travel.endDate).toLocaleDateString() : 'N/A'}</td>
                          <td>{getEmployeeName(travel)}</td>
                          <td className="travel-col-money">{formatCurrency(travel.advanceAmount)}</td>
                          <td style={{ fontStyle: 'italic', color: '#6c757d' }}>{travel.observations || '-'}</td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleApproveTravel(travel.id!)}
                                style={{ color: '#28a745', background: 'none', border: 'none', cursor: 'pointer' }}
                                title="Aprovar"
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                  <polyline points="20 6 9 17 4 12"/>
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectTravel(travel.id!)}
                                style={{ color: '#dc3545', background: 'none', border: 'none', cursor: 'pointer' }}
                                title="Recusar"
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                  <line x1="18" y1="6" x2="6" y2="18"/>
                                  <line x1="6" y1="6" x2="18" y2="18"/>
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )
          ) : travels.length === 0 ? (
            <p className="empty-travels">Nenhuma viagem cadastrada.</p>
          ) : viewFormat === 'cards' ? (
            <>
            <div className="all-travels-cards-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px', marginTop: '24px' }}>
              {travels.map((travel) => (
                <div key={travel.id} className="travel-card-item" onClick={() => handleTravelSelect(travel)} style={{ backgroundColor: 'var(--surface, #ffffff)', borderRadius: '12px', border: '1.5px solid var(--border-color, #e2e8f0)', padding: '20px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', display: 'flex', flexDirection: 'column', gap: '12px', cursor: 'pointer' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--theme-color, #6879E3)', backgroundColor: 'rgba(104, 121, 227, 0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                      Viagem #{travel.id}
                    </span>
                    {approvalFlowEnabled && (
                      <span className={`entity-status-badge entity-status-badge--${travel.status === 'approved' ? 'active' : travel.status === 'rejected' ? 'inactive' : 'pending'}`} style={{
                        padding: '4px 8px',
                        borderRadius: '12px',
                        fontSize: '0.8rem',
                        fontWeight: 'bold',
                        display: 'inline-block',
                        backgroundColor: travel.status === 'approved' ? '#d4edda' : travel.status === 'rejected' ? '#f8d7da' : '#fff3cd',
                        color: travel.status === 'approved' ? '#155724' : travel.status === 'rejected' ? '#721c24' : '#856404'
                      }}>
                        {travel.status === 'approved' ? 'Aprovada' : travel.status === 'rejected' ? 'Recusada' : 'Pendente'}
                      </span>
                    )}
                  </div>
                  <div>
                    <h4 style={{ fontSize: '1.1rem', margin: '0 0 4px 0', fontWeight: 'bold', color: 'var(--text-strong, #2d3748)' }}>{travel.destination}</h4>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted, #6c757d)', margin: 0 }}>
                      {new Date(travel.startDate).toLocaleDateString()} a {travel.endDate ? new Date(travel.endDate).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div style={{ borderTop: '1px solid var(--border-color, #f1f5f9)', borderBottom: '1px solid var(--border-color, #f1f5f9)', padding: '10px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-muted, #6c757d)' }}>Colaborador:</span>
                      <span style={{ fontWeight: 'bold', color: 'var(--text-strong)' }}>{getEmployeeName(travel)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-muted, #6c757d)' }}>Adiantamento:</span>
                      <span style={{ fontWeight: 'bold', color: '#2e7d32' }}>{formatCurrency(travel.advanceAmount)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-muted, #6c757d)' }}>Saldo:</span>
                      <span style={{ fontWeight: 'bold', color: getBalanceClass(travel.balance) === 'travel-balance--negative' ? '#c62828' : '#2e7d32' }}>{formatCurrency(travel.balance ?? 0)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: '8px' }}>
                    {hasPermission('travels:update') && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleEditTravel(travel); }} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.8rem' }}>
                        Editar
                      </button>
                    )}
                    {hasPermission('travels:delete') && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteTravel(travel.id!); }} className="btn btn-danger" style={{ padding: '4px 10px', fontSize: '0.8rem', backgroundColor: '#dc3545', color: '#ffffff', border: 'none', borderRadius: '4px' }}>
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {/* Paginação para Cards */}
            {(() => {
              const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
              if (totalPages <= 1) return null;
              return (
                <div className="pagination-controls pagination-controls--compact">
                  <button
                    type="button"
                    className="btn-pagination-arrow"
                    disabled={page <= 1}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    aria-label="Página anterior"
                    title="Anterior"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                  </button>
                  <span className="pagination-label">Página {page} de {totalPages}</span>
                  <button
                    type="button"
                    className="btn-pagination-arrow"
                    disabled={page >= totalPages}
                    onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                    aria-label="Próxima página"
                    title="Próxima"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </div>
              );
            })()}
            </>
          ) : (
            <>
            <div className="data-table-container has-mobile-cards">
              <table className="data-table">
                <thead>
                  <tr>
                    {hasPermission('reports:read') && (
                      <th className="travel-col-select">
                        <input
                          type="checkbox"
                          title="Selecionar todas"
                          checked={travels.length > 0 && travels.every((t) => t.id && selectedForReport.has(t.id))}
                          onChange={toggleSelectAllForReport}
                        />
                      </th>
                    )}
                    <th>Destino</th>
                    <th className="travel-col-period">Período</th>
                    <th>Funcionário</th>
                    <th className="travel-col-money">Adiantamento (R$)</th>
                    <th className="travel-col-money">Total Gastos (R$)</th>
                    <th className="travel-col-balance">Saldo (R$)</th>
                    {approvalFlowEnabled && <th>Status</th>}
                    {(hasPermission('travels:update') || hasPermission('travels:delete')) && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {travels.map((travel) => {
                    return (
                      <tr
                        key={travel.id}
                        className={isRowSelected(travel.id) ? 'travel-row--selected' : undefined}
                        onClick={() => handleTravelSelect(travel)}
                      >
                        {hasPermission('reports:read') && (
                          <td className="travel-col-select" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedForReport.has(travel.id!)}
                              onChange={() => toggleReportSelection(travel.id!)}
                            />
                          </td>
                        )}
                        <td
                          className="travel-destination-cell"
                          style={{
                            fontWeight: '600',
                            color: 'var(--theme-color)',
                          }}
                        >
                          {travel.destination}
                        </td>
                        <td className="travel-col-period">
                          <span className="travel-period-text">{formatPeriodRange(travel.startDate, travel.endDate)}</span>
                        </td>
                        <td>{getEmployeeName(travel)}</td>
                        <td className="travel-col-money">{formatAmount(travel.advanceAmount)}</td>
                        <td className="travel-col-money">{formatAmount(travel.totalExpenses || 0)}</td>
                        <td className={`travel-col-balance travel-cell-balance ${getBalanceClass(travel.balance)}`}>{formatAmount(travel.balance || 0)}</td>
                        {approvalFlowEnabled && (
                          <td>
                            <span className={`entity-status-badge entity-status-badge--${travel.status === 'approved' ? 'active' : travel.status === 'rejected' ? 'inactive' : 'pending'}`} style={{
                              padding: '4px 8px',
                              borderRadius: '12px',
                              fontSize: '0.8rem',
                              fontWeight: 'bold',
                              display: 'inline-block',
                              backgroundColor: travel.status === 'approved' ? '#d4edda' : travel.status === 'rejected' ? '#f8d7da' : '#fff3cd',
                              color: travel.status === 'approved' ? '#155724' : travel.status === 'rejected' ? '#721c24' : '#856404'
                            }}>
                              {travel.status === 'approved' ? 'Aprovada' : travel.status === 'rejected' ? 'Recusada' : 'Pendente'}
                            </span>
                          </td>
                        )}
                        <td className="table-actions-cell" onClick={(e) => e.stopPropagation()}>
                          {(hasPermission('travels:update') || hasPermission('travels:delete')) && (
                            <div className="table-row-actions">
                              {travel.status === 'pending' && isSupervisorActive && (
                                <>
                                  <button type="button" onClick={() => handleApproveTravel(travel.id!)} className="btn-edit" title="Aprovar Viagem" style={{ color: '#28a745', marginRight: '4px' }}>
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                      <polyline points="20 6 9 17 4 12"/>
                                    </svg>
                                  </button>
                                  <button type="button" onClick={() => handleRejectTravel(travel.id!)} className="btn-delete" title="Recusar Viagem" style={{ color: '#dc3545', marginRight: '4px' }}>
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                      <line x1="18" y1="6" x2="6" y2="18"/>
                                      <line x1="6" y1="6" x2="18" y2="18"/>
                                    </svg>
                                  </button>
                                </>
                              )}
                              {hasPermission('travels:update') && (
                                <button type="button" onClick={() => handleEditTravel(travel)} className="btn-edit" title="Editar">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                    <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                                  </svg>
                                </button>
                              )}
                              {hasPermission('travels:delete') && (
                                <button type="button" onClick={() => handleDeleteTravel(travel.id!)} className="btn-delete action-button-margin" title="Excluir">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M3 6h18"/>
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                  </svg>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Paginação */}
            {(() => {
              const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
              if (totalPages <= 1) return null;
              return (
                <div className="pagination-controls pagination-controls--compact">
                  <button
                    type="button"
                    className="btn-pagination-arrow"
                    disabled={page <= 1}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    aria-label="Página anterior"
                    title="Anterior"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                  </button>
                  <span className="pagination-label">Página {page} de {totalPages}</span>
                  <button
                    type="button"
                    className="btn-pagination-arrow"
                    disabled={page >= totalPages}
                    onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                    aria-label="Próxima página"
                    title="Próxima"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </div>
              );
            })()}
            {/* Versão Mobile - Cards */}
            <div className="data-table-mobile">
              {travels.map((travel) => (
                <div key={travel.id} className="table-card" onClick={() => handleTravelSelect(travel)}>
                  <div className="table-card-header">{travel.destination}</div>
                  <div className="table-card-row">
                    <span className="table-card-label">Período:</span>
                    <span className="table-card-value">
                      {new Date(travel.startDate).toLocaleDateString()} - {new Date(travel.endDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Funcionário:</span>
                    <span className="table-card-value">{getEmployeeName(travel)}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Adiantamento:</span>
                    <span className="table-card-value">{formatCurrency(travel.advanceAmount)}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Total Gastos:</span>
                    <span className="table-card-value">{formatCurrency(travel.totalExpenses || 0)}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Saldo:</span>
                    <span className="table-card-value">{formatCurrency(travel.balance || 0)}</span>
                  </div>
                  {(hasPermission('travels:update') || hasPermission('travels:delete')) && (
                    <div className="table-card-actions">
                      {hasPermission('travels:update') && (
                        <button onClick={(e) => { e.stopPropagation(); handleEditTravel(travel); }} className="btn-edit" title="Editar">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>
                      )}
                      {hasPermission('travels:delete') && (
                        <button onClick={(e) => { e.stopPropagation(); handleDeleteTravel(travel.id!); }} className="btn-delete" title="Excluir">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M3 6h18"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                          </svg>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            </>
          )}

          {selectedBatchIds.size > 0 && (
            <div className="batch-actions-bar" style={{
              position: 'fixed',
              bottom: '24px',
              left: '50%',
              transform: 'translateX(-50%)',
              backgroundColor: '#1e293b',
              color: '#ffffff',
              padding: '16px 24px',
              borderRadius: '12px',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(0, 0, 0, 0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '24px',
              zIndex: 1000,
              border: '1.5px solid #334155'
            }}>
              <span style={{ fontWeight: 'bold', fontSize: '0.95rem' }}>
                {selectedBatchIds.size} {selectedBatchIds.size === 1 ? 'viagem selecionada' : 'viagens selecionadas'}
              </span>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={handleBatchReject}
                  style={{ backgroundColor: '#ef4444', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  Recusar em Lote
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={handleBatchApprove}
                  style={{ backgroundColor: '#22c55e', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  Aprovar em Lote
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSelectedBatchIds(new Set())}
                  style={{ backgroundColor: '#475569', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
      </div>

      {isAddingTravel && (
        <FormModal
          isOpen={isAddingTravel}
          onClose={resetForm}
          title="Cadastrar nova viagem"
          size="2xl"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={resetForm}>Cancelar</button>
              <button type="submit" form="travel-form-new" className="btn btn-primary" disabled={!!busyAction} aria-busy={busyAction === 'save-travel'}>Cadastrar viagem</button>
            </>
          }
        >
          <form id="travel-form-new" onSubmit={handleSaveTravel} className="modal-form travel-edit-modal">
            <p className="travel-new-expenses-hint" role="note">
              Após cadastrar, a tela de lançamento de gastos abre automaticamente.
            </p>
            <div className="travel-edit-grid">
              <div className="form-group">
                <label htmlFor="startDate-new">Período (Início):</label>
                <input id="startDate-new" name="startDate" type="date" value={selectedTravel?.startDate.toString().split('T')[0] || ''} onChange={handleTravelChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="endDate-new">Período (Fim):</label>
                <input id="endDate-new" name="endDate" type="date" value={selectedTravel?.endDate.toString().split('T')[0] || ''} onChange={handleTravelChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="vehicleId-new">Veículo:</label>
                <select id="vehicleId-new" name="vehicleId" value={selectedTravel?.vehicleId || ''} onChange={handleTravelChange}>
                  <option value="">Selecione um veículo (opcional)</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.brand} {v.model}{v.color ? ` - ${v.color}` : ''} ({v.plate})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="advanceAmount-new">Adiantamento:</label>
                <input id="advanceAmount-new" name="advanceAmount" type="text" value={formatCurrency(selectedTravel?.advanceAmount ?? 0)} onChange={handleCurrencyChange} placeholder="R$ 0,00" />
              </div>
              <div className="form-group form-group--full">
                <label htmlFor="destination-new">Destinos (cidades):</label>
                <CityMultiSelect
                  id="destination-new"
                  value={selectedTravel?.destination || ''}
                  onChange={handleDestinationChange}
                  required
                />
              </div>
              <div className="form-group form-group--full">
                <label htmlFor="observations-new">Observações:</label>
                <textarea
                  id="observations-new"
                  name="observations"
                  rows={3}
                  value={selectedTravel?.observations || ''}
                  onChange={handleTravelChange}
                  placeholder="Detalhes da viagem (entregas, retiradas, veículos, etc.)"
                />
              </div>
            </div>
          </form>
        </FormModal>
      )}

      {selectedTravel?.id && !isAddingTravel && (
        <FormModal
          isOpen
          onClose={resetForm}
          title={`Editar viagem — ${selectedTravel.destination}`}
          size="2xl"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={resetForm}>Cancelar</button>
              <button type="submit" form="travel-form-edit" className="btn btn-primary" disabled={!!busyAction} aria-busy={busyAction === 'save-travel'}>Atualizar viagem</button>
            </>
          }
        >
          <div className="modal-form travel-edit-modal">
          <div className="travel-details-section travel-details-section--modal">
            <form id="travel-form-edit" onSubmit={handleSaveTravel}>
            <div className="travel-edit-grid">
            {/* SELECT DE FUNCIONÁRIO TEMPORARIAMENTE COMENTADO PARA DEBUG */}
            {false && (
              <div className="form-group">
                <label htmlFor="employeeId">Funcionário:</label>
                <select
                  id="employeeId"
                  name="employeeId"
                  value={selectedTravel?.employeeId || ''}
                  onChange={handleTravelChange}
                  required
                >
                  <option value="">Selecione um funcionário</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="startDate">Período (Início):</label>
              <input
                type="date"
                id="startDate"
                name="startDate"
                value={selectedTravel?.startDate.toString().split('T')[0] || ''}
                onChange={handleTravelChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="endDate">Período (Fim):</label>
              <input
                type="date"
                id="endDate"
                name="endDate"
                value={selectedTravel?.endDate.toString().split('T')[0] || ''}
                onChange={handleTravelChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="vehicleId">Veículo:</label>
              <select
                id="vehicleId"
                name="vehicleId"
                value={selectedTravel?.vehicleId || ''}
                onChange={handleTravelChange}
              >
                <option value="">Selecione um veículo (opcional)</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model}{v.color ? ` - ${v.color}` : ''} ({v.plate})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="advanceAmount">Adiantamento:</label>
              <input
                type="text"
                id="advanceAmount"
                name="advanceAmount"
                value={formatCurrency(selectedTravel?.advanceAmount ?? 0)}
                onChange={handleCurrencyChange}
                placeholder="R$ 0,00"
              />
            </div>

            <div className="form-group form-group--full">
              <label htmlFor="destination">Destinos (cidades):</label>
              <CityMultiSelect
                id="destination"
                value={selectedTravel?.destination || ''}
                onChange={handleDestinationChange}
                required
              />
            </div>

            <div className="form-group form-group--full">
              <label htmlFor="observations">Observações:</label>
              <textarea
                id="observations"
                name="observations"
                rows={3}
                value={selectedTravel?.observations || ''}
                onChange={handleTravelChange}
                placeholder="Detalhes da viagem (entregas, retiradas, veículos, etc.)"
              />
            </div>

            </div>
            </form>

            {selectedTravel?.id && (
              <>
                <h3>Gastos</h3>
                {selectedTravel.status !== 'approved' && approvalFlowEnabled ? (
                  <div className="alert-box alert-box--warning" style={{
                    padding: '12px',
                    marginBottom: '16px',
                    borderRadius: '6px',
                    backgroundColor: '#fff3cd',
                    color: '#856404',
                    border: '1px solid #ffeeba',
                    fontSize: '0.9rem'
                  }}>
                    ⚠️ <strong>Aviso:</strong> Apenas viagens no status <strong>Aprovada</strong> podem receber lançamentos ou alterações de despesas.
                  </div>
                ) : (
                  <form
                    id="expense-add-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void addExpense();
                    }}
                  >
                  <div id="expense-form-block" className="expense-add-container">
                  <div className="expense-form-row expense-form-row--single">
                    <div className="form-group expense-form-group--date">
                      <label htmlFor="expense-date">Data</label>
                      <input
                        type="date"
                        id="expense-date"
                        name="date"
                        value={toDateOnly(newExpense.date)}
                        min={toDateOnly(selectedTravel?.startDate)}
                        max={toDateOnly(selectedTravel?.endDate)}
                        onChange={handleExpenseChange}
                        required
                      />
                    </div>
                    <div className="form-group expense-form-group--description">
                      <label htmlFor="expense-description">Descrição</label>
                      <input
                        type="text"
                        id="expense-description"
                        name="description"
                        value={newExpense.description}
                        onChange={handleExpenseChange}
                        placeholder="Descrição do gasto"
                        required
                      />
                    </div>
                    <div className="form-group expense-form-group--amount">
                      <label htmlFor="expense-amount">Valor</label>
                      <input
                        type="text"
                        id="expense-amount"
                        name="amount"
                        value={newExpense.amount ? formatCurrencyInput(newExpense.amount.toString()) : ''}
                        onChange={handleExpenseCurrencyChange}
                        placeholder="Ex: 11000"
                        required
                      />
                    </div>
                    <div className="form-group expense-form-group--doc-type">
                      <label htmlFor="expense-document-type">Tipo de Documento</label>
                      <select
                        id="expense-document-type"
                        name="documentType"
                        value={newExpense.documentType || ''}
                        onChange={handleExpenseChange}
                      >
                        <option value="">Selecione o tipo</option>
                        {expenseDocumentTypes.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group expense-form-group--attachment">
                      <span className="expense-field-label" id="expense-attachment-label">
                        Anexo
                      </span>
                      <div className="expense-attachment-field">
                        <input
                          type="file"
                          id="expense-attachment"
                          name="attachmentFile"
                          onChange={handleExpenseChange}
                          accept="image/*"
                          className="file-input"
                          aria-labelledby="expense-attachment-label"
                        />
                        <label
                          htmlFor="expense-attachment"
                          className={`expense-attach-btn ${newExpense.attachmentName ? 'expense-attach-btn--active' : ''}`}
                          title={newExpense.attachmentName || 'Nenhum arquivo selecionado'}
                        ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66L9.64 16.2a2 2 0 0 1-2.83-2.83l8.49-8.49" /></svg><span className="expense-attach-btn-text">{newExpense.attachmentName || 'Nenhum arquivo selecionado'}</span></label>
                        {newExpense.attachmentName ? (
                          <button
                            type="button"
                            className="expense-attach-clear"
                            title="Remover anexo"
                            aria-label="Remover anexo"
                            onClick={() => {
                              setNewExpense({ ...newExpense, attachmentFile: null, attachmentName: '' });
                              const fileInput = document.getElementById('expense-attachment') as HTMLInputElement;
                              if (fileInput) fileInput.value = '';
                            }}
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="expense-form-actions expense-form-actions--inline">
                      {editingExpenseIndex !== null && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={resetNewExpenseForm}>
                          Cancelar edição
                        </button>
                      )}
                      <button type="submit" className="btn btn-primary btn-sm add-expense-btn">
                        {editingExpenseIndex !== null ? 'Salvar alteração' : 'Adicionar Gasto'}
                      </button>
                    </div>
                  </div>
                </div>
                </form>
              )}
                {selectedTravel.expenses.length > 0 && (
                  <div className="expenses-list">
                    <div className="expenses-list-header">
                      <h4>Gastos Adicionados:</h4>
                      <button
                        type="button"
                        className="expenses-sort-mobile-btn"
                        onClick={toggleExpenseDateSort}
                        title={
                          expenseDateSort === 'asc'
                            ? 'Ordenado por data crescente (clique para inverter)'
                            : 'Ordenado por data decrescente (clique para inverter)'
                        }
                      >
                        Data {expenseDateSort === 'asc' ? '▲' : '▼'}
                      </button>
                    </div>
                    <div className="expenses-table-container has-mobile-cards">
                      <table className="expenses-table">
                      <thead>
                        <tr>
                          <th aria-sort={expenseDateSort === 'asc' ? 'ascending' : 'descending'}>
                            <button
                              type="button"
                              className="expenses-sort-btn"
                              onClick={toggleExpenseDateSort}
                              title={
                                expenseDateSort === 'asc'
                                  ? 'Ordenado da data mais antiga para a mais recente (clique para inverter)'
                                  : 'Ordenado da data mais recente para a mais antiga (clique para inverter)'
                              }
                            >
                              <span>Data</span>
                              <span className="expenses-sort-icon" aria-hidden="true">
                                {expenseDateSort === 'asc' ? '▲' : '▼'}
                              </span>
                            </button>
                          </th>
                          <th>Descrição</th>
                          <th>Valor</th>
                          <th>Tipo de Documento</th>
                          <th>Arquivo</th>
                          <th>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedExpensesWithIndex.map(({ expense: exp, originalIndex: index }) => (
                          <tr key={index}>
                            <td>{exp.date}</td>
                            <td>{exp.description}</td>
                            <td>{formatCurrency(convertAmountToNumber(exp.amount))}</td>
                            <td>{exp.documentType || 'N/A'}</td>
                            <td>
                              {exp.attachmentName ? (
                                <div className="attachment-container">
                                  <span className="attachment-info">📎 {exp.attachmentName}</span>
                                  {exp.attachmentFile || exp.attachmentPath ? (
                                    <button 
                                      type="button" 
                                      onClick={() => viewAttachment(exp.attachmentFile, exp.attachmentName, exp.attachmentPath)} 
                                      className="btn-icon btn-view" 
                                      title="Visualizar arquivo"
                                    >
                                      <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                        <circle cx="12" cy="12" r="3"/>
                                      </svg>
                                    </button>
                                  ) : (
                                    <span className="attachment-unavailable" title="Arquivo não disponível (apenas nome salvo)">📄</span>
                                  )}
                                  {/* input oculto para trocar/adicionar imagem */}
                                  <input
                                    id={`replace-attachment-${index}`}
                                    type="file"
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    aria-label={exp.attachmentName ? 'Trocar imagem do gasto' : 'Adicionar imagem ao gasto'}
                                    title={exp.attachmentName ? 'Trocar imagem do gasto' : 'Adicionar imagem ao gasto'}
                                    placeholder="Selecione uma imagem"
                                    onChange={(e) => {
                                      const file = (e.target as HTMLInputElement).files?.[0];
                                      if (file) changeExpenseAttachment(index, file);
                                      (e.target as HTMLInputElement).value = '';
                                    }}
                                  />
                                  {(selectedTravel.status === 'approved' || !approvalFlowEnabled) && (
                                    <>
                                      <button
                                        type="button"
                                        className="btn-icon btn-image-change action-button-margin"
                                        title={exp.attachmentName ? 'Trocar imagem' : 'Adicionar imagem'}
                                        onClick={() => {
                                          const input = document.getElementById(`replace-attachment-${index}`) as HTMLInputElement | null;
                                          input?.click();
                                        }}
                                      >
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                          <path d="M12 20h9"/>
                                          <path d="M16.5 3.5l4 4L7 21 3 22l1-4 12.5-14.5z"/>
                                        </svg>
                                      </button>
                                      {(exp.attachmentName || exp.attachmentPath) && (
                                        <button
                                          type="button"
                                          className="btn-icon btn-image-remove action-button-margin"
                                          title="Remover imagem"
                                          onClick={() => removeExpenseAttachment(index)}
                                        >
                                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M3 6h18"/>
                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                          </svg>
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              ) : (
                                <div className="attachment-container">
                                  <span className="no-attachment">Sem arquivo</span>
                                  {/* input oculto para adicionar imagem quando ainda não existe */}
                                  <input
                                    id={`replace-attachment-${index}`}
                                    type="file"
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    aria-label="Adicionar imagem ao gasto"
                                    title="Adicionar imagem ao gasto"
                                    placeholder="Selecione uma imagem"
                                    onChange={(e) => {
                                      const file = (e.target as HTMLInputElement).files?.[0];
                                      if (file) changeExpenseAttachment(index, file);
                                      (e.target as HTMLInputElement).value = '';
                                    }}
                                  />
                                  {(selectedTravel.status === 'approved' || !approvalFlowEnabled) && (
                                    <button
                                      type="button"
                                      className="btn-icon btn-image-change action-button-margin"
                                      title="Adicionar imagem"
                                      onClick={() => {
                                        const input = document.getElementById(`replace-attachment-${index}`) as HTMLInputElement | null;
                                        input?.click();
                                      }}
                                    >
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M12 5v14"/>
                                        <path d="M5 12h14"/>
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                            <td>
                              {(selectedTravel.status === 'approved' || !approvalFlowEnabled) ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditExpense(index)}
                                    className="btn-edit action-button-margin"
                                    title="Editar gasto"
                                    disabled={editingExpenseIndex === index}
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                      <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                                    </svg>
                                  </button>
                                  <button type="button" onClick={() => removeExpense(index)} className="btn-delete-gastos action-button-margin" title="Remover gasto">
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <path d="M3 6h18"/>
                                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                    </svg>
                                  </button>
                                </>
                              ) : (
                                <span style={{ fontSize: '0.85rem', color: '#6c757d' }}>Nenhuma ação</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      </table>
                    </div>
                    
                    {/* Versão Mobile - Cards */}
                    <div className="expenses-table-mobile">
                      {sortedExpensesWithIndex.map(({ expense: exp, originalIndex: index }, displayIdx) => (
                        <div key={index} className="table-card">
                          <div className="table-card-header">Gasto #{displayIdx + 1}</div>
                          <div className="table-card-row">
                            <span className="table-card-label">Data:</span>
                            <span className="table-card-value">{exp.date}</span>
                          </div>
                          <div className="table-card-row">
                            <span className="table-card-label">Descrição:</span>
                            <span className="table-card-value">{exp.description}</span>
                          </div>
                          <div className="table-card-row">
                            <span className="table-card-label">Valor:</span>
                            <span className="table-card-value">{formatCurrency(convertAmountToNumber(exp.amount))}</span>
                          </div>
                          <div className="table-card-row">
                            <span className="table-card-label">Tipo de Documento:</span>
                            <span className="table-card-value">{exp.documentType || 'N/A'}</span>
                          </div>
                          <div className="table-card-row">
                            <span className="table-card-label">Arquivo:</span>
                            <span className="table-card-value">
                              {exp.attachmentName ? (
                                <div className="attachment-container">
                                  <span className="attachment-info">📎 {exp.attachmentName}</span>
                                  {exp.attachmentFile || exp.attachmentPath ? (
                                    <button 
                                      type="button" 
                                      onClick={() => viewAttachment(exp.attachmentFile, exp.attachmentName, exp.attachmentPath)} 
                                      className="btn-icon btn-view" 
                                      title="Visualizar arquivo"
                                    >
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                        <circle cx="12" cy="12" r="3"/>
                                      </svg>
                                    </button>
                                  ) : (
                                    <span className="attachment-unavailable" title="Arquivo não disponível (apenas nome salvo)">📄</span>
                                  )}
                                  {/* Trocar / Remover dentro do bloco de arquivo (mobile) */}
                                  <input
                                    id={`replace-attachment-mobile-${index}`}
                                    type="file"
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    aria-label="Selecionar imagem do comprovante"
                                    title="Selecionar imagem do comprovante"
                                    placeholder="Selecionar imagem do comprovante"
                                    onChange={(e) => {
                                      const file = (e.target as HTMLInputElement).files?.[0];
                                      if (file) changeExpenseAttachment(index, file);
                                      (e.target as HTMLInputElement).value = '';
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="btn-icon btn-image-change action-button-margin"
                                    title={exp.attachmentName ? 'Trocar imagem' : 'Adicionar imagem'}
                                    onClick={() => {
                                      const input = document.getElementById(`replace-attachment-mobile-${index}`) as HTMLInputElement | null;
                                      input?.click();
                                    }}
                                  >
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <path d="M12 20h9"/>
                                      <path d="M16.5 3.5l4 4L7 21 3 22l1-4 12.5-14.5z"/>
                                    </svg>
                                  </button>
                                  {(exp.attachmentName || exp.attachmentPath) && (
                                    <button
                                      type="button"
                                      className="btn-icon btn-image-remove action-button-margin"
                                      title="Remover imagem"
                                      onClick={() => removeExpenseAttachment(index)}
                                    >
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M3 6h18"/>
                                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="attachment-container">
                                  <span className="no-attachment">Sem arquivo</span>
                                  <input
                                    id={`replace-attachment-mobile-${index}`}
                                    type="file"
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    aria-label="Selecionar imagem do comprovante"
                                    title="Selecionar imagem do comprovante"
                                    placeholder="Selecionar imagem do comprovante"
                                    onChange={(e) => {
                                      const file = (e.target as HTMLInputElement).files?.[0];
                                      if (file) changeExpenseAttachment(index, file);
                                      (e.target as HTMLInputElement).value = '';
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="btn-icon btn-image-change action-button-margin"
                                    title="Adicionar imagem"
                                    onClick={() => {
                                      const input = document.getElementById(`replace-attachment-mobile-${index}`) as HTMLInputElement | null;
                                      input?.click();
                                    }}
                                  >
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <path d="M12 5v14"/>
                                      <path d="M5 12h14"/>
                                    </svg>
                                  </button>
                                </div>
                              )}
                            </span>
                          </div>
                          {(selectedTravel.status === 'approved' || !approvalFlowEnabled) && (
                            <div className="table-card-actions">
                              <button
                                type="button"
                                onClick={() => startEditExpense(index)}
                              className="btn-edit"
                              title="Editar gasto"
                              disabled={editingExpenseIndex === index}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                              </svg>
                            </button>
                            <button type="button" onClick={() => removeExpense(index)} className="btn-delete" title="Remover gasto">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M3 6h18"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                              </svg>
                            </button>
                          </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="gastos">
                    <p><strong>Total de Gastos:</strong> {formatCurrency(calculateTotal(selectedTravel.expenses))}</p>
                    <p><strong>Adiantamento:</strong> {formatCurrency(selectedTravel.advanceAmount)}</p>
                    <p>
                      <strong>Devolvido/Recebido:</strong> {formatCurrency(calculateTotal(selectedTravel.expenses) - convertAmountToNumber(selectedTravel.advanceAmount))}
                    </p>
                    {selectedTravelPendingReimb > 0 && (
                      <p style={{ color: '#ef4444' }}>
                        <strong>A Reembolsar (lançado em aberto):</strong> {formatCurrency(selectedTravelPendingReimb)}
                      </p>
                    )}
                    </div>
                    {(selectedTravel.expenses.length > 0 || travelReimbursements.length > 0) && (
                      <div className="report-section">
                        <div className="report-options">
                          <label className="checkbox-label">
                            <input
                              type="checkbox"
                              checked={includeAttachments}
                              onChange={(e) => setIncludeAttachments(e.target.checked)}
                            />
                            <span>Incluir anexos dos gastos no PDF</span>
                          </label>
                        </div>
                        <div className="report-buttons">
                          <button type="button" onClick={() => void runBusy('pdf-one', () => generateReport(selectedTravel.id!, 'pdf'))} className="btn btn-info action-button-margin" disabled={!!busyAction} aria-busy={busyAction === 'pdf-one'}>Gerar PDF</button>
                          <button type="button" onClick={() => void runBusy('xlsx-one', () => generateReport(selectedTravel.id!, 'excel'))} className="btn btn-success" disabled={!!busyAction} aria-busy={busyAction === 'xlsx-one'}>Gerar Excel</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="reimbursements-inline-block">
                  <div className="reimbursements-inline-header">
                    <h4>Reembolsos Extras Vinculados (A Reembolsar)</h4>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={openReimbursementsModal}
                    >
                      Ver conta-corrente completa
                    </button>
                  </div>
                  {(hasPermission('travels:create') || hasPermission('travels:update')) && (
                    <form onSubmit={handleCreateInlineReimbursement} className="reimbursement-inline-form">
                      <div className="form-group reimbursement-field--date">
                        <label htmlFor="inline-reimb-date">Data</label>
                        <input
                          id="inline-reimb-date"
                          type="date"
                          value={inlineReimbursementForm.date}
                          onChange={(e) => setInlineReimbursementForm((p) => ({ ...p, date: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="form-group reimbursement-field--desc">
                        <label htmlFor="inline-reimb-desc">Descrição</label>
                        <input
                          id="inline-reimb-desc"
                          type="text"
                          value={inlineReimbursementForm.description}
                          onChange={(e) => setInlineReimbursementForm((p) => ({ ...p, description: e.target.value }))}
                          placeholder="Motivo do reembolso extra"
                          required
                        />
                      </div>
                      <div className="form-group reimbursement-field--amount">
                        <label htmlFor="inline-reimb-amount">Valor</label>
                        <input
                          id="inline-reimb-amount"
                          type="text"
                          value={inlineReimbursementForm.amount ? formatCurrencyInput(inlineReimbursementForm.amount) : ''}
                          onChange={(e) => setInlineReimbursementForm((p) => ({ ...p, amount: e.target.value.replace(/\D/g, '') }))}
                          placeholder="R$ 0,00"
                          required
                        />
                      </div>
                      <div className="reimbursement-field--action">
                        <button type="submit" className="btn btn-primary btn-sm">
                          + Lançar Reembolso
                        </button>
                      </div>
                    </form>
                  )}

                  {travelReimbursements.length > 0 && (
                    <div className="expenses-table-container" style={{ marginTop: '10px' }}>
                      <table className="expenses-table">
                        <thead>
                          <tr>
                            <th>Data</th>
                            <th>Descrição</th>
                            <th>Valor</th>
                            <th>Status</th>
                            <th>Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {travelReimbursements.map((reimb) => (
                            <tr key={reimb.id}>
                              <td>{reimb.date}</td>
                              <td>{reimb.description}</td>
                              <td>{formatCurrency(reimb.amount)}</td>
                              <td>
                                <span className={`reimbursement-status-badge reimbursement-status-badge--${reimb.status}`}>
                                  {reimb.status === 'paid' ? 'Pago' : 'Pendente'}
                                </span>
                              </td>
                              <td>
                                {hasPermission('reimbursements:pay') && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm action-button-margin"
                                    onClick={() => void handleToggleReimbursementStatus(reimb)}
                                    title={reimb.status === 'paid' ? 'Reabrir como pendente' : 'Marcar como pago'}
                                  >
                                    {reimb.status === 'paid' ? 'Reabrir' : 'Quitar'}
                                  </button>
                                )}
                                {(hasPermission('travels:delete') || hasPermission('travels:update')) && (
                                  <button
                                    type="button"
                                    className="btn-delete-gastos"
                                    onClick={() => void handleDeleteReimbursement(reimb.id)}
                                    title="Excluir reembolso"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <path d="M3 6h18"/>
                                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                    </svg>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

          </div>
          </div>
        </FormModal>
      )}

      <FormModal
        isOpen={reimbursementsModalOpen}
        onClose={() => setReimbursementsModalOpen(false)}
        title={
          filteredEmployeeName
            ? `Reembolsos do Funcionário — ${filteredEmployeeName}`
            : 'Reembolsos Extras (Conta-Corrente)'
        }
        size="xl"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setReimbursementsModalOpen(false)}>
            Fechar
          </button>
        }
      >
        <div className="reimbursements-modal">
          <div className="reimbursements-modal-summary">
            <div className="reimb-summary-pill reimb-summary-pill--pending">
              <span>Pendentes (A Reembolsar):</span>
              <strong>
                {formatCurrency(
                  reimbursements
                    .filter((r) => r.status === 'pending')
                    .reduce((s, r) => s + Number(r.amount || 0), 0)
                )}
              </strong>
            </div>
            <div className="reimb-summary-pill reimb-summary-pill--paid">
              <span>Quitados (Pagos):</span>
              <strong>
                {formatCurrency(
                  reimbursements
                    .filter((r) => r.status === 'paid')
                    .reduce((s, r) => s + Number(r.amount || 0), 0)
                )}
              </strong>
            </div>
            <div className="reimb-summary-filter">
              <label htmlFor="reimb-status-filter">Status:</label>
              <select
                id="reimb-status-filter"
                value={reimbursementFilterStatus}
                onChange={(e) => {
                  const next = e.target.value as 'all' | 'pending' | 'paid';
                  setReimbursementFilterStatus(next);
                  void fetchReimbursements(filters.employeeId, filters.start, filters.end, next);
                }}
              >
                <option value="all">Todos</option>
                <option value="pending">Pendentes</option>
                <option value="paid">Pagos</option>
              </select>
            </div>
          </div>

          {(hasPermission('travels:create') || hasPermission('travels:update')) && (
            <form onSubmit={handleCreateReimbursement} className="reimbursement-modal-form">
              {(canViewAllEmployees || canViewAllTravels) && (
                <div className="form-group">
                  <label htmlFor="reimb-employee">Funcionário:</label>
                  <select
                    id="reimb-employee"
                    value={reimbursementForm.employeeId}
                    onChange={(e) => setReimbursementForm((p) => ({ ...p, employeeId: e.target.value, travelId: '' }))}
                    required
                  >
                    <option value="">Selecione o funcionário</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="form-group">
                <label htmlFor="reimb-date">Data:</label>
                <input
                  id="reimb-date"
                  type="date"
                  value={reimbursementForm.date}
                  onChange={(e) => setReimbursementForm((p) => ({ ...p, date: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="reimb-amount">Valor a Reembolsar:</label>
                <input
                  id="reimb-amount"
                  type="text"
                  value={reimbursementForm.amount ? formatCurrencyInput(reimbursementForm.amount) : ''}
                  onChange={(e) => setReimbursementForm((p) => ({ ...p, amount: e.target.value.replace(/\D/g, '') }))}
                  placeholder="R$ 0,00"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="reimb-travel">Viagem (opcional):</label>
                <select
                  id="reimb-travel"
                  value={reimbursementForm.travelId}
                  onChange={(e) => setReimbursementForm((p) => ({ ...p, travelId: e.target.value }))}
                >
                  <option value="">Avulso (sem vínculo a viagem)</option>
                  {travels
                    .filter((t) => !reimbursementForm.employeeId || String(t.employeeId) === reimbursementForm.employeeId)
                    .map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        #{t.id} — {t.destination} ({toDateOnly(t.startDate)})
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-group reimbursement-modal-form--desc">
                <label htmlFor="reimb-description">Descrição / Motivo:</label>
                <input
                  id="reimb-description"
                  type="text"
                  value={reimbursementForm.description}
                  onChange={(e) => setReimbursementForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Ex: Reembolso pendente de despesa extra"
                  required
                />
              </div>
              <div className="reimbursement-modal-form--submit">
                <button type="submit" className="btn btn-primary">
                  + Lançar Reembolso
                </button>
              </div>
            </form>
          )}

          <div className="expenses-table-container">
            {reimbursementsLoading ? (
              <p className="empty-travels">Carregando lançamentos...</p>
            ) : reimbursements.length === 0 ? (
              <p className="empty-travels">Nenhum lançamento de reembolso extra encontrado para o filtro atual.</p>
            ) : (
              <table className="expenses-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Funcionário</th>
                    <th>Viagem</th>
                    <th>Descrição</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {reimbursements.map((item) => (
                    <tr key={item.id}>
                      <td>{item.date}</td>
                      <td>{item.employeeName || 'N/A'}</td>
                      <td>{item.travelId ? `#${item.travelId} — ${item.travelDestination || ''}` : 'Avulso'}</td>
                      <td>{item.description}</td>
                      <td><strong>{formatCurrency(item.amount)}</strong></td>
                      <td>
                        <span className={`reimbursement-status-badge reimbursement-status-badge--${item.status}`}>
                          {item.status === 'paid' ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td>
                        {hasPermission('reimbursements:pay') && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm action-button-margin"
                            onClick={() => void handleToggleReimbursementStatus(item)}
                          >
                            {item.status === 'paid' ? 'Reabrir' : 'Quitar'}
                          </button>
                        )}
                        {(hasPermission('travels:delete') || hasPermission('travels:update')) && (
                          <button
                            type="button"
                            className="btn-delete-gastos"
                            onClick={() => void handleDeleteReimbursement(item.id)}
                            title="Excluir lançamento"
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M3 6h18"/>
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </FormModal>

      <FormModal
        isOpen={reportsModalOpen}
        onClose={() => setReportsModalOpen(false)}
        title="Relatórios de viagens"
        size="lg"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setReportsModalOpen(false)}>
            Fechar
          </button>
        }
      >
        <div className="travel-reports-modal travel-reports-modal--rich">
          {selectedForReport.size > 0 ? (
            <div className="travel-reports-hint travel-reports-selected">
              <span>
                {selectedForReport.size} viagem(ns) marcada(s) na tabela — os relatórios serão gerados somente para a(s) viagem(ns) selecionada(s).
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedForReport(new Set())}>
                Desmarcar e usar filtros
              </button>
            </div>
          ) : (
            <section className="travel-reports-section report-section">
              <h4>Filtros do relatório</h4>
              <p className="travel-reports-section-desc">
                Já vêm com os filtros da tela; alterar aqui não muda a lista de viagens.
              </p>
              <div className="travel-reports-filters">
                {(canViewAllEmployees || canViewAllTravels) && (
                  <div className="form-group">
                    <label htmlFor="report-employee">Funcionário</label>
                    <select id="report-employee" value={reportFilters.employeeId} onChange={(e) => setReportFilters((prev) => ({ ...prev, employeeId: e.target.value }))}>
                      <option value="">Todos</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="report-vehicle">Veículo</label>
                  <select id="report-vehicle" value={reportFilters.vehicleId} onChange={(e) => setReportFilters((prev) => ({ ...prev, vehicleId: e.target.value }))}>
                    <option value="">Todos</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={String(v.id)}>{v.brand} {v.model} ({v.plate})</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="report-status">Status</label>
                  <select id="report-status" value={reportFilters.status} onChange={(e) => setReportFilters((prev) => ({ ...prev, status: e.target.value }))}>
                    <option value="">Todos</option>
                    <option value="approved">Aprovadas</option>
                    <option value="rejected">Reprovadas</option>
                    <option value="pending">Pendentes</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="report-destination">Destino ou cidade</label>
                  <input id="report-destination" type="text" value={reportFilters.destination} placeholder="Ex: São Paulo" onChange={(e) => setReportFilters((prev) => ({ ...prev, destination: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label htmlFor="report-start">Data início</label>
                  <input id="report-start" type="date" value={reportFilters.start} onChange={(e) => setReportFilters((prev) => ({ ...prev, start: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label htmlFor="report-end">Data fim</label>
                  <input id="report-end" type="date" value={reportFilters.end} onChange={(e) => setReportFilters((prev) => ({ ...prev, end: e.target.value }))} />
                </div>
              </div>
            </section>
          )}

          <section className="travel-reports-section report-section">
            <h4>Relatório total</h4>
            <p className="travel-reports-section-desc">
              {selectedForReport.size > 0
                ? `Somente a(s) ${selectedForReport.size} viagem(ns) marcada(s) na tabela.`
                : 'Todas as viagens dos filtros acima — visão consolidada.'}
            </p>
            <div className="report-buttons">
              <button type="button" className="btn btn-info" onClick={() => void runBusy('pdf-total', () => generateTotalReport('pdf'))} disabled={!!busyAction} aria-busy={busyAction === 'pdf-total'}>
                Relatório total (PDF)
              </button>
              <button type="button" className="btn btn-success" onClick={() => void runBusy('xlsx-total', () => generateTotalReport('xlsx'))} disabled={!!busyAction} aria-busy={busyAction === 'xlsx-total'}>
                Relatório total (Excel)
              </button>
            </div>
          </section>

          <section className="travel-reports-section report-section">
            <h4>Prestação de contas</h4>
            <p className="travel-reports-section-desc">
              {selectedForReport.size > 0
                ? `${selectedForReport.size} viagem(ns) selecionada(s) na tabela.`
                : 'Marque viagens na tabela para gerar a prestação em lote.'}
            </p>
            <div className="report-options">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={includeAttachments}
                  onChange={(e) => setIncludeAttachments(e.target.checked)}
                />
                <span>Incluir anexos no PDF da prestação</span>
              </label>
            </div>
            <div className="report-buttons">
              <button type="button" className="btn btn-primary" onClick={() => void runBusy('pdf-bulk', generateBulkPrestacao)} disabled={!!busyAction} aria-busy={busyAction === 'pdf-bulk'}>
                Prestação de contas (PDF)
              </button>
            </div>
          </section>

          <section className="travel-reports-section report-section">
            <h4>Relatórios agregados</h4>
            <p className="travel-reports-section-desc">Somas de gastos agrupadas, ou a lista detalhada de cada lançamento.</p>
            <div className="report-buttons">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-dest', () => generateAggregateReport('expenses-by-destination'))}
                      disabled={!!busyAction}
                      aria-busy={busyAction === 'agg-dest'}
              >
                Gastos por cidade/destino (Excel)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-vehicle', () => generateAggregateReport('expenses-by-vehicle'))}
                      disabled={!!busyAction}
                      aria-busy={busyAction === 'agg-vehicle'}
              >
                Gastos por veículo (Excel)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-employee', () => generateAggregateReport('expenses-by-employee'))}
                disabled={!!busyAction}
                aria-busy={busyAction === 'agg-employee'}
              >
                Gastos por funcionário (Excel)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-type', () => generateAggregateReport('expenses-by-type'))}
                disabled={!!busyAction}
                aria-busy={busyAction === 'agg-type'}
              >
                Gastos por tipo de documento (Excel)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-month', () => generateAggregateReport('expenses-by-month'))}
                disabled={!!busyAction}
                aria-busy={busyAction === 'agg-month'}
              >
                Gastos por mês (Excel)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runBusy('agg-detailed', () => generateAggregateReport('expenses-detailed'))}
                disabled={!!busyAction}
                aria-busy={busyAction === 'agg-detailed'}
              >
                Gastos detalhados (Excel)
              </button>
            </div>
          </section>
        </div>
      </FormModal>

      {activeAttachment && (
        <FormModal
          isOpen={!!activeAttachment}
          onClose={() => {
            if (activeAttachment.url.startsWith('blob:')) {
              URL.revokeObjectURL(activeAttachment.url);
            }
            setActiveAttachment(null);
          }}
          title={`Visualizar Comprovante — ${activeAttachment.name}`}
          size="2xl"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => {
                const link = document.createElement('a');
                link.href = activeAttachment.url;
                link.download = activeAttachment.name;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}>
                Baixar Arquivo
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setActiveAttachment(null)}>Fechar</button>
            </>
          }
        >
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px', backgroundColor: '#f8f9fa', borderRadius: '8px', padding: '16px' }}>
            {activeAttachment.type === 'image' ? (
              <img src={activeAttachment.url} alt={activeAttachment.name} style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '4px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
            ) : activeAttachment.type === 'pdf' ? (
              <iframe src={activeAttachment.url} title={activeAttachment.name} style={{ width: '100%', height: '70vh', border: 'none', borderRadius: '4px' }} />
            ) : (
              <div style={{ textAlign: 'center' }}>
                <p style={{ marginBottom: '16px', color: '#6c757d' }}>Este tipo de arquivo não suporta pré-visualização direta.</p>
              </div>
            )}
          </div>
        </FormModal>
      )}
    </AppPageLayout>
  );
};

export default TravelForm;