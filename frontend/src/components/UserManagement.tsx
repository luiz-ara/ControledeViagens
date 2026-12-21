import { getAuthToken } from '../utils/authSession';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import './UserManagement.css';
import { useToast } from './Toast';
import { LuPlus, LuShield } from 'react-icons/lu';
import AppPageLayout from './layout/AppPageLayout';

const hasPermission = (perm: string) => {
  try {
    const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
    return Array.isArray(permissions) && permissions.includes(perm);
  } catch {
    return false;
  }
};

interface Permission {
  id: number;
  name: string;
  description?: string;
}

interface Role {
  id: number;
  name: string;
  description?: string;
  Permissions?: Permission[];
}

interface User {
  id?: number;
  username: string;
  email?: string;
  password?: string;
  roleId: number;
  Role?: { id: number; name: string; Permissions?: Permission[] };
}

const roleDisplayName = (name?: string) => {
  if (name === 'admin') return 'Administrador';
  if (name === 'manager') return 'Gerente';
  if (name === 'employee') return 'Funcionário';
  return name || 'Sem papel';
};

const roleLevelLabel = (name?: string) => {
  if (name === 'admin') return 'Master (Acesso Total)';
  if (name === 'manager') return 'Gerente';
  if (name === 'employee') return 'Funcionário';
  return roleDisplayName(name);
};

const permissionsBadgeLabel = (roleName?: string, permissions?: Permission[]) => {
  if (roleName === 'admin') return 'Acesso Total';
  const count = permissions?.length ?? 0;
  if (count === 0) return 'Sem permissões';
  if (count >= 10) return `${count} permissões`;
  return permissions?.map((p) => p.description || p.name).slice(0, 2).join(', ') || `${count} permissões`;
};

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
  const [currentUser, setCurrentUser] = useState<User>({
    username: '',
    email: '',
    password: '',
    roleId: 0,
  });
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [filterName, setFilterName] = useState('');
  const [filterEmail, setFilterEmail] = useState('');
  const [filterRoleId, setFilterRoleId] = useState('');
  const [viewFormat, setViewFormat] = useState<'table' | 'cards'>(() => {
    try {
      return (localStorage.getItem('users_view_format') as 'table' | 'cards') || (window.innerWidth <= 640 ? 'cards' : 'table');
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('users_view_format', viewFormat);
    } catch {}
  }, [viewFormat]);

  const token = getAuthToken();
  const tenantId = localStorage.getItem('tenantId') || '';
  const toast = useToast();

  useEffect(() => {
    void fetchUsers();
    void fetchRoles();
  }, [token]);

  const fetchUsers = async () => {
    if (!token) {
      setError('User not authenticated.');
      return;
    }
    try {
      const params = new URLSearchParams();
      if (filterName.trim()) params.set('name', filterName.trim());
      if (filterEmail.trim()) params.set('email', filterEmail.trim());
      if (filterRoleId) params.set('roleId', filterRoleId);
      const qs = params.toString();
      const response = await axios.get<User[]>(`${API_ENDPOINTS.users}${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const normalized = (response.data as Array<User & { role?: User['Role'] }>).map((u) => {
        const role = u.Role ?? u.role;
        return { ...u, Role: role ?? undefined };
      });
      setUsers(normalized);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching users'));
      toast.show(getErrorMessage(err, 'Erro ao buscar usuários'), 'error');
    }
  };

  const fetchRoles = async () => {
    if (!token) return;
    try {
      const response = await axios.get<Role[]>(API_ENDPOINTS.roles, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const allRoles = response.data;
      setAvailableRoles(allRoles);
      if (allRoles.length > 0) {
        const employeeRole = allRoles.find((r) => r.name === 'employee');
        setCurrentUser((prev) => ({
          ...prev,
          roleId: employeeRole ? employeeRole.id : allRoles[0].id,
        }));
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching roles'));
      toast.show(getErrorMessage(err, 'Erro ao buscar papéis'), 'error');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setCurrentUser({ ...currentUser, [name]: name === 'roleId' ? parseInt(value, 10) : value });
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
      const userDataToSend = { ...currentUser } as User & { tenantId?: string };

      if (!editingUserId) {
        userDataToSend.tenantId = tenantId;
      }

      if (editingUserId && !currentUser.password) {
        delete userDataToSend.password;
      }

      if (editingUserId) {
        userDataToSend.id = editingUserId;
        await axios.put(`${API_ENDPOINTS.users}/${editingUserId}`, userDataToSend, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage('Usuário atualizado com sucesso!');
        toast.show('Usuário atualizado com sucesso!', 'success');
      } else {
        await axios.post(API_ENDPOINTS.users, userDataToSend, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage('Usuário criado com sucesso!');
        toast.show('Usuário criado com sucesso!', 'success');
      }
      closeUserModal();
      await fetchUsers();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error saving user'));
      toast.show(getErrorMessage(err, 'Erro ao salvar usuário'), 'error');
    }
  };

  const openNewUserModal = () => {
    const employeeRole = availableRoles.find((r) => r.name === 'employee');
    setEditingUserId(null);
    setCurrentUser({
      username: '',
      email: '',
      password: '',
      roleId: employeeRole?.id || availableRoles[0]?.id || 0,
    });
    setMessage('');
    setError('');
    setUserModalOpen(true);
  };

  const editUser = (user: User) => {
    setEditingUserId(user.id || null);
    setCurrentUser({
      ...user,
      password: '',
      roleId: user.Role?.id || availableRoles.find((r) => r.name === 'employee')?.id || 0,
    });
    setMessage('');
    setError('');
    setUserModalOpen(true);
  };

  const closeUserModal = () => {
    setUserModalOpen(false);
    setEditingUserId(null);
    setError('');
  };

  const deleteUser = async (id: number) => {
    if (!token) return;
    if (window.confirm('Deseja realmente excluir este usuário?')) {
      try {
        await axios.delete(`${API_ENDPOINTS.users}/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setMessage('Usuário excluído com sucesso!');
        toast.show('Usuário excluído.', 'success');
        await fetchUsers();
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Error deleting user'));
        toast.show(getErrorMessage(err, 'Erro ao excluir usuário'), 'error');
      }
    }
  };

  if (!hasPermission('user:manage')) {
    return (
      <div className="container">
        <p className="error-message">Acesso negado: Permissão user:manage necessária.</p>
      </div>
    );
  }

  const currentUserId = Number(localStorage.getItem('userId') || 0);

  return (
    <AppPageLayout title="Controle de Acessos & Usuários" className="user-management-page">
      <section className="user-page-hero app-page-panel">
        <div className="user-page-hero-left">
          <span className="user-page-hero-icon" aria-hidden>
            <LuShield />
          </span>
          <div>
            <h2 className="user-page-hero-title">Gerenciamento de Usuários &amp; Níveis de Acesso</h2>
            <p className="user-page-hero-desc">
              Cadastre operadores do sistema e atribua permissões de leitura/gravação individuais.
            </p>
          </div>
        </div>
        <button type="button" className="page-header-primary-btn user-page-hero-cta" onClick={openNewUserModal}>
          <LuPlus aria-hidden />
          Novo Usuário
        </button>
      </section>

      <form
        className="filters-row travel-filters-bar user-filters-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void fetchUsers();
        }}
      >
        <p className="travel-filters-title">Filtros de busca</p>
        <div className="form-group filter-field">
          <label htmlFor="filter-user-name">Nome</label>
          <input
            id="filter-user-name"
            type="text"
            value={filterName}
            onChange={(e) => setFilterName(e.target.value)}
            placeholder="Usuário"
          />
        </div>
        <div className="form-group filter-field">
          <label htmlFor="filter-user-email">E-mail</label>
          <input
            id="filter-user-email"
            type="text"
            value={filterEmail}
            onChange={(e) => setFilterEmail(e.target.value)}
            placeholder="E-mail"
          />
        </div>
        <div className="form-group filter-field">
          <label htmlFor="filter-user-role">Grupo / perfil</label>
          <select id="filter-user-role" value={filterRoleId} onChange={(e) => setFilterRoleId(e.target.value)}>
            <option value="">Todos</option>
            {availableRoles.map((role) => (
              <option key={role.id} value={role.id}>
                {roleDisplayName(role.name)}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group filter-actions">
          <label className="filter-action-label" aria-hidden="true">
            Ações
          </label>
          <div className="filter-action-buttons">
            <button type="submit" className="btn btn-primary">
              Pesquisar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setFilterName('');
                setFilterEmail('');
                setFilterRoleId('');
                setTimeout(() => void fetchUsers(), 0);
              }}
            >
              Limpar
            </button>
          </div>
        </div>
        <div className="pending-format-selector" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginLeft: 'auto', alignSelf: 'flex-end' }}>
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
      </form>

      {message && <p className="success-message">{message}</p>}
      {error && !userModalOpen && <p className="error-message">{error}</p>}

      <div className="user-table-panel app-page-panel">
        {users.length === 0 ? (
          <p className="user-table-empty">Nenhum usuário cadastrado.</p>
        ) : viewFormat === 'table' ? (
          <div className="table-responsive">
            <table className="data-table user-access-table">
              <thead>
                <tr>
                  <th>Nome de Usuário</th>
                  <th>Nível de Função</th>
                  <th>Permissões Ativas</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const roleName = user.Role?.name;
                  const isSelf = user.id === currentUserId;
                  return (
                    <tr key={user.id}>
                      <td className="user-cell-name">{user.username}</td>
                      <td>
                        <span className={`user-badge user-badge--role${roleName === 'admin' ? ' user-badge--master' : ''}`}>
                          {roleLevelLabel(roleName)}
                        </span>
                      </td>
                      <td>
                        <span className="user-badge user-badge--perm">
                          {permissionsBadgeLabel(roleName, user.Role?.Permissions)}
                        </span>
                      </td>
                      <td className="user-cell-actions">
                        <button onClick={() => editUser(user)} className="btn-edit" title="Editar" type="button">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </button>
                        {isSelf && <span className="user-self-hint">(Você mesmo)</span>}
                        {!isSelf && (
                          <button
                            onClick={() => deleteUser(user.id!)}
                            className="btn-delete action-button-margin"
                            title="Excluir"
                            type="button"
                          >
                            <svg width="15" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M3 6h18" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Versão Cards */
          <div className="cards-grid-layout">
            {users.map((user) => {
              const roleName = user.Role?.name;
              const isSelf = user.id === currentUserId;
              return (
                <div key={user.id} className="table-card">
                  <div className="table-card-header">{user.username}</div>
                  <div className="table-card-row">
                    <span className="table-card-label">Nível de Função:</span>
                    <span className="table-card-value">
                      <span className={`user-badge user-badge--role${roleName === 'admin' ? ' user-badge--master' : ''}`}>
                        {roleLevelLabel(roleName)}
                      </span>
                    </span>
                  </div>
                  <div className="table-card-row">
                    <span className="table-card-label">Permissões Ativas:</span>
                    <span className="table-card-value">
                      <span className="user-badge user-badge--perm">
                        {permissionsBadgeLabel(roleName, user.Role?.Permissions)}
                      </span>
                    </span>
                  </div>
                  <div className="table-card-actions">
                    <button onClick={() => editUser(user)} className="btn-edit" title="Editar" type="button">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                        <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                      </svg>
                    </button>
                    {isSelf && <span className="user-self-hint">(Você mesmo)</span>}
                    {!isSelf && (
                      <button
                        onClick={() => deleteUser(user.id!)}
                        className="btn-delete action-button-margin"
                        title="Excluir"
                        type="button"
                      >
                        <svg width="15" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <FormModal
        isOpen={userModalOpen}
        onClose={closeUserModal}
        title={editingUserId ? 'Editar usuário' : 'Novo usuário'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeUserModal}>
              Cancelar
            </button>
            <button type="submit" form="user-form-modal" className="btn btn-primary">
              Salvar
            </button>
          </>
        }
      >
        <form id="user-form-modal" className="modal-form" onSubmit={handleSubmit}>
          {error && <p className="error-message">{error}</p>}
          <div className="form-group">
            <label htmlFor="username">Nome de usuário</label>
            <input
              type="text"
              id="username"
              name="username"
              value={currentUser.username}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="email">E-mail</label>
            <input type="email" id="email" name="email" value={currentUser.email || ''} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="password">Senha {editingUserId ? '(deixe em branco para manter)' : ''}</label>
            <input
              type="password"
              id="password"
              name="password"
              value={currentUser.password}
              onChange={handleChange}
              required={!editingUserId}
            />
          </div>
          <div className="form-group">
            <label htmlFor="roleId">Grupo de permissão</label>
            <select id="roleId" name="roleId" value={currentUser.roleId} onChange={handleChange} required>
              <option value={0} disabled>
                Selecione um grupo
              </option>
              {availableRoles.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleDisplayName(role.name)}
                </option>
              ))}
            </select>
          </div>
        </form>
      </FormModal>
    </AppPageLayout>
  );
};

export default UserManagement;
