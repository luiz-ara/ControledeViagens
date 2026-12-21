import { getAuthToken } from '../utils/authSession';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import { useLocation } from 'react-router-dom';
import { useToast } from './Toast';
import FormModal from './FormModal';
import ActiveToggle from './ActiveToggle';
import AppPageLayout from './layout/AppPageLayout';
import { hasPermission } from '../utils/permissions';

interface Employee {
  id?: number;
  name: string;
  document: string;
  bankName: string;
  bankAgency: string;
  bankAccount: string;
  bankPixKey?: string;
  userId?: number;
  isActive?: boolean;
  IsActive?: boolean;
  isSupervisor?: boolean;
  IsSupervisor?: boolean;
  User?: { id: number; username?: string; email?: string };
}

const isRecordActive = (item: { isActive?: boolean; IsActive?: boolean }) =>
  item.isActive ?? item.IsActive ?? true;

interface User {
  id: number;
  username: string;
  email: string;
  roleId: number;
  Role?: { name: string };
}

const EmployeeForm: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]); // Novo estado para usuários disponíveis
  const [currentEmployee, setCurrentEmployee] = useState<Employee>({
    name: '',
    document: '',
    bankName: '',
    bankAgency: '',
    bankAccount: '',
    bankPixKey: '',
    isActive: true,
    isSupervisor: false,
  });
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(null);
  const [isAddingEmployee, setIsAddingEmployee] = useState<boolean>(false);
  const [viewFormat, setViewFormat] = useState<'table' | 'cards'>(() => {
    try {
      return (localStorage.getItem('employees_view_format') as 'table' | 'cards') || (window.innerWidth <= 640 ? 'cards' : 'table');
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('employees_view_format', viewFormat);
    } catch {}
  }, [viewFormat]);

  const token = getAuthToken();
  const userRole = localStorage.getItem('role'); // Role name do JWT
  const loggedInUserId = parseInt(localStorage.getItem('userId') || '0', 10);
  const canUpdateEmployee = hasPermission('employees:update');
  const canReadAllEmployees = hasPermission('employees:read_all');
  const location = useLocation();
  const toast = useToast();

  const [userHasEmployeeProfile, setUserHasEmployeeProfile] = useState<boolean>(false);

  useEffect(() => {
    fetchEmployees();
    fetchAvailableUsers(); // Chamar para buscar usuários não vinculados
    if (location.pathname === '/employees') {
      resetForm();
    }
  }, [location.pathname, userRole, token]);
  
  // Verificar se o usuário logado tem um perfil de funcionário
  useEffect(() => {
    const hasProfile = employees.some(emp => emp.userId === loggedInUserId);
    setUserHasEmployeeProfile(hasProfile);
    console.log('Usuário tem perfil de funcionário:', hasProfile);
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

      console.log('Funcionários recebidos:', response.data);
      // Garantir que userId esteja presente mesmo quando vier aninhado em User.id
      const mapped = (response.data as any[]).map((emp) => ({
        ...emp,
        userId: emp.userId ?? emp.User?.id ?? emp.user?.id ?? undefined,
        isActive: emp.isActive ?? emp.IsActive ?? true,
      }));
      
      // Remover duplicatas baseadas no ID
      const uniqueEmployees = Array.from(new Map(mapped.map(emp => [emp.id, emp])).values());
      setEmployees(uniqueEmployees);
      
      // Verificar se o usuário logado tem um perfil de funcionário
      const loggedInEmployee = uniqueEmployees.find(emp => emp.userId === loggedInUserId);
      console.log('Perfil do funcionário logado:', loggedInEmployee, 'ID do usuário logado:', loggedInUserId);
    } catch (err: unknown) {
      console.error('Erro ao buscar funcionários:', err);
      setError(getErrorMessage(err, 'Error fetching employees'));
      toast.show(getErrorMessage(err, 'Erro ao buscar funcionários'), 'error');
      setEmployees([]);
    }
  };

  const fetchAvailableUsers = async () => {
    if (!token) {
      setError('User not authenticated.');
      setAvailableUsers([]);
      return;
    }
    // Somente admin ou quem tem users:view pode listar usuários
    const role = localStorage.getItem('role');
    const permissionsStr = localStorage.getItem('permissions');
    const permissions: string[] = permissionsStr ? JSON.parse(permissionsStr) : [];
    const canViewUsers = role === 'admin' || permissions.includes('users:view');
    if (!canViewUsers) {
      setAvailableUsers([]);
      return;
    }
    try {
      // Buscar todos os usuários para que o usuário vinculado (se houver) possa ser exibido
      const response = await axios.get<User[]>(API_ENDPOINTS.users, { // Mudar para buscar todos os usuários
        headers: { Authorization: `Bearer ${token}` },
      });
      setAvailableUsers(response.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching all users')); // Mensagem de erro atualizada
      setAvailableUsers([]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    // Aplicar máscaras
    if (name === 'document') {
      // Remove todos os caracteres não numéricos
      const numericValue = value.replace(/\D/g, '');
      
      // Aplica a máscara de CPF: 000.000.000-00
      let maskedValue = '';
      if (numericValue.length <= 3) {
        maskedValue = numericValue;
      } else if (numericValue.length <= 6) {
        maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3)}`;
      } else if (numericValue.length <= 9) {
        maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3, 6)}.${numericValue.slice(6)}`;
      } else {
        maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3, 6)}.${numericValue.slice(6, 9)}-${numericValue.slice(9, 11)}`;
      }
      
      setCurrentEmployee({ ...currentEmployee, [name]: maskedValue });
    } else if (name === 'bankAgency') {
      // Máscara para agência: 0000-0
      const numericValue = value.replace(/\D/g, '');
      
      let maskedValue = '';
      if (numericValue.length <= 4) {
        maskedValue = numericValue;
      } else {
        maskedValue = `${numericValue.slice(0, 4)}-${numericValue.slice(4, 5)}`;
      }
      
      setCurrentEmployee({ ...currentEmployee, [name]: maskedValue });
    } else if (name === 'bankAccount') {
      // Máscara para conta corrente: 00000-0
      const numericValue = value.replace(/\D/g, '');
      
      let maskedValue = '';
      if (numericValue.length <= 5) {
        maskedValue = numericValue;
      } else {
        maskedValue = `${numericValue.slice(0, 5)}-${numericValue.slice(5, 6)}`;
      }
      
      setCurrentEmployee({ ...currentEmployee, [name]: maskedValue });
    } else if (name === 'isActive') {
      setCurrentEmployee({ ...currentEmployee, isActive: value === 'true' });
    } else {
      setCurrentEmployee({ ...currentEmployee, [name]: name === 'userId' && value ? parseInt(value, 10) : value });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!token) {
      setError('User not authenticated. Please log in.');
      return;
    }

    try {
      const employeeData = {
        ...currentEmployee,
        isActive: currentEmployee.isActive !== false,
      };
      // Se o userId for 0 (selecionado como 'Nenhum usuário vinculado'), enviar como null para o backend
      if (employeeData.userId === 0) {
        employeeData.userId = undefined;
      }

      if (editingEmployeeId) {
        await axios.put(
          `${API_ENDPOINTS.employees}/${editingEmployeeId}`,
          { ...employeeData, id: editingEmployeeId },
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setMessage(`Funcionário ${currentEmployee.name} atualizado com sucesso!`);
        toast.show('Funcionário atualizado com sucesso!', 'success');
      } else {
        await axios.post(API_ENDPOINTS.employees, employeeData, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage(`Funcionário ${currentEmployee.name} cadastrado com sucesso!`);
        toast.show('Funcionário cadastrado com sucesso!', 'success');
      }
      resetForm();
      fetchEmployees();
      fetchAvailableUsers(); // Atualizar a lista de usuários disponíveis
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err, 'Error saving employee');
      setError(errorMessage);
      toast.show(errorMessage, 'error');
    }
  };

  const editEmployee = (employee: Employee) => {
    setEditingEmployeeId(employee.id || null);
    const normalizedUserId = employee.userId ?? employee.User?.id;
    setCurrentEmployee({
      ...employee,
      userId: normalizedUserId,
      isActive: isRecordActive(employee),
      isSupervisor: employee.isSupervisor ?? employee.IsSupervisor ?? false,
    });
    setIsAddingEmployee(false);
  };

  const deleteEmployee = async (id: number) => {
    if (!token) {
      setError('User not authenticated.');
      return;
    }

    if (window.confirm('Tem certeza que deseja excluir este funcionário?')) {
      try {
        await axios.delete(`${API_ENDPOINTS.employees}/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage('Funcionário excluído com sucesso!');
        toast.show('Funcionário excluído com sucesso!', 'success');
        fetchEmployees();
        fetchAvailableUsers(); // Atualizar a lista de usuários disponíveis
        resetForm();
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Error deleting employee'));
        toast.show(getErrorMessage(err, 'Erro ao excluir funcionário'), 'error');
      }
    }
  };

  const addEmployeeForCurrentUser = () => {
    // Preencher automaticamente o formulário com o ID do usuário logado
    setCurrentEmployee({
      name: '',
      document: '',
      bankName: '',
      bankAgency: '',
      bankAccount: '',
      bankPixKey: '',
      userId: loggedInUserId,
      isActive: true,
    });
    setIsAddingEmployee(true);
    setEditingEmployeeId(null);
  };

  const toggleActive = async (emp: Employee) => {
    if (!emp.id || !token || userRole !== 'admin') return;
    const nextActive = !isRecordActive(emp);
    try {
      await axios.patch(
        `${API_ENDPOINTS.employees}/${emp.id}/toggle-active`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.show(`Funcionário ${nextActive ? 'ativado' : 'desativado'} com sucesso!`, 'success');
      fetchEmployees();
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao alterar status do funcionário'), 'error');
    }
  };

  const resetForm = () => {
    setEditingEmployeeId(null);
    setCurrentEmployee({
      name: '',
      document: '',
      bankName: '',
      bankAgency: '',
      bankAccount: '',
      bankPixKey: '',
      userId: undefined,
      isActive: true,
      isSupervisor: false,
    });
    setMessage('');
    setError('');
    setIsAddingEmployee(false);
  };

  return (
    <AppPageLayout title="Gerenciamento de Funcionários">
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}
      
      {!userHasEmployeeProfile && (
        <div className="alert alert-warning">
          <p>Você não possui um perfil de funcionário associado à sua conta.</p>
          <button 
            onClick={addEmployeeForCurrentUser} 
            className="btn btn-primary"
          >
            Criar Meu Perfil de Funcionário
          </button>
        </div>
      )}

      {!editingEmployeeId && !isAddingEmployee && (
        <div className="employee-list-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
            <h3 style={{ margin: 0 }}>Funcionários Cadastrados</h3>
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
          </div>
          {employees.length === 0 ? (
            <p>Nenhum funcionário cadastrado.</p>
          ) : viewFormat === 'table' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Banco</th>
                  <th>CPF</th>
                  <th>Conta Corrente</th>
                  <th>Supervisor</th>
                  <th>Status</th>
                  {(userRole === 'admin' || userRole === 'manager') && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.id} className="table-row">
                    <td>{emp.name}</td>
                    <td>{emp.bankName}</td>
                    <td>{emp.document}</td>
                    <td>{emp.bankAccount}</td>
                    <td>
                      {(emp.isSupervisor || emp.IsSupervisor) ? (
                        <span className="entity-status-badge entity-status-badge--active" style={{ fontSize: '0.78rem' }}>Sim</span>
                      ) : (
                        <span className="entity-status-badge entity-status-badge--inactive" style={{ fontSize: '0.78rem' }}>Não</span>
                      )}
                    </td>
                    <td>
                      <div className="status-cell-toggle">
                        {canUpdateEmployee && canReadAllEmployees ? (
                          <ActiveToggle
                            active={isRecordActive(emp)}
                            onChange={() => toggleActive(emp)}
                            compact
                            showLabel
                            ariaLabel={isRecordActive(emp) ? 'Desativar funcionário' : 'Ativar funcionário'}
                          />
                        ) : (
                          <span
                            className={`entity-status-badge ${isRecordActive(emp) ? 'entity-status-badge--active' : 'entity-status-badge--inactive'}`}
                          >
                            {isRecordActive(emp) ? 'Ativo' : 'Inativo'}
                          </span>
                        )}
                      </div>
                    </td>
                    {(userRole === 'admin' || userRole === 'manager') && (
                      <td className="table-actions-cell">
                        {userRole === 'admin' && (
                          <div className="table-row-actions">
                            <button type="button" onClick={() => editEmployee(emp)} className="btn-edit" title="Editar" aria-label="Editar funcionário">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                              </svg>
                            </button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); deleteEmployee(emp.id!); }} className="btn-delete" title="Excluir" aria-label="Excluir funcionário">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                <path d="M3 6h18"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                              </svg>
                            </button>
                          </div>
                        )}
                        {userRole === 'manager' && emp.userId === loggedInUserId && (
                          <div className="table-row-actions">
                            <button type="button" onClick={() => editEmployee(emp)} className="btn-edit" title="Editar" aria-label="Editar funcionário">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                              </svg>
                            </button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); deleteEmployee(emp.id!); }} className="btn-delete" title="Excluir" aria-label="Excluir funcionário">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                <path d="M3 6h18"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                              </svg>
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="cards-grid-layout">
              {employees.map((emp) => (
                <div key={emp.id} className="table-card">
                  <div className="table-card-header">{emp.name}</div>
                  <div className="table-card-row">
                    <span className="table-card-label">Banco:</span>
                    <span className="table-card-value">{emp.bankName}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">CPF:</span>
                    <span className="table-card-value">{emp.document}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Conta Corrente:</span>
                    <span className="table-card-value">{emp.bankAccount}</span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Status:</span>
                    <span className="table-card-value">
                      <span className={`entity-status-badge ${isRecordActive(emp) ? 'entity-status-badge--active' : 'entity-status-badge--inactive'}`}>
                        {isRecordActive(emp) ? 'Ativo' : 'Inativo'}
                      </span>
                    </span>
                  </div>
                  {(userRole === 'admin' || userRole === 'manager') && (
                    <div className="table-card-actions">
                      {userRole === 'admin' && (
                        <div className="table-row-actions">
                          <button type="button" onClick={() => editEmployee(emp)} className="btn-edit" title="Editar" aria-label="Editar funcionário">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); deleteEmployee(emp.id!); }} className="btn-delete" title="Excluir" aria-label="Excluir funcionário">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M3 6h18"/>
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                          </button>
                        </div>
                      )}
                      {userRole === 'manager' && emp.userId === loggedInUserId && (
                        <div className="table-row-actions">
                          <button type="button" onClick={() => editEmployee(emp)} className="btn-edit" title="Editar" aria-label="Editar funcionário">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); deleteEmployee(emp.id!); }} className="btn-delete" title="Excluir" aria-label="Excluir funcionário">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M3 6h18"/>
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {(userRole === 'admin' || userRole === 'manager') && (
             <button onClick={() => setIsAddingEmployee(true)} className="btn btn-primary add-employee-btn">+ Novo Funcionário</button>
          )}
        </div>
      )}

      <FormModal
        isOpen={!!(editingEmployeeId || isAddingEmployee)}
        onClose={resetForm}
        title={isAddingEmployee ? 'Adicionar novo funcionário' : `Editar funcionário: ${currentEmployee.name}`}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={resetForm}>Cancelar</button>
            <button type="submit" form="employee-form-modal" className="btn btn-primary">
              {editingEmployeeId ? 'Salvar alterações' : 'Cadastrar funcionário'}
            </button>
          </>
        }
      >
          <form id="employee-form-modal" className="modal-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="name">Nome:</label>
              <input
                type="text"
                id="name"
                name="name"
                value={currentEmployee.name}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="bank">Banco:</label>
              <input
                type="text"
                id="bank"
                name="bankName"
                value={currentEmployee.bankName}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="agency">Agência:</label>
              <input
                type="text"
                id="agency"
                name="bankAgency"
                value={currentEmployee.bankAgency}
                onChange={handleChange}
                placeholder="0000-0"
                maxLength={6}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="cpf">CPF:</label>
              <input
                type="text"
                id="cpf"
                name="document"
                value={currentEmployee.document}
                onChange={handleChange}
                placeholder="000.000.000-00"
                maxLength={14}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="accountNumber">Conta Corrente:</label>
              <input
                type="text"
                id="accountNumber"
                placeholder="00000-0"
                maxLength={7}
                name="bankAccount"
                value={currentEmployee.bankAccount}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="bankPixKey">Chave PIX:</label>
              <input
                type="text"
                id="bankPixKey"
                name="bankPixKey"
                value={currentEmployee.bankPixKey || ''}
                onChange={handleChange}
                placeholder="Chave PIX (opcional)"
              />
            </div>
            <div className="form-group">
              <label htmlFor="employee-isActive">Status</label>
              <select
                id="employee-isActive"
                name="isActive"
                value={currentEmployee.isActive === false ? 'false' : 'true'}
                onChange={handleChange}
              >
                <option value="true">Ativo</option>
                <option value="false">Inativo</option>
              </select>
            </div>
            {userRole === 'admin' && (editingEmployeeId || isAddingEmployee) && (
              <div className="form-group">
                <label htmlFor="userId">Vincular a Usuário:</label>
                <select
                  id="userId"
                  name="userId"
                  value={currentEmployee.userId || ''}
                  onChange={handleChange}
                  className="form-control"
                  required
                >
                  <option value="">Selecione um usuário</option>
                  {availableUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.username} ({user.email})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {userRole === 'admin' && (
              <div className="form-group">
                <label htmlFor="isSupervisor" style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    id="isSupervisor"
                    name="isSupervisor"
                    checked={!!currentEmployee.isSupervisor}
                    onChange={(e) => setCurrentEmployee(prev => ({ ...prev, isSupervisor: e.target.checked }))}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  Supervisor de Viagens
                </label>
                <small style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Supervisores podem aprovar ou recusar viagens no fluxo de aprovação.</small>
              </div>
            )}
          </form>
      </FormModal>
    </AppPageLayout>
  );
};

export default EmployeeForm;
