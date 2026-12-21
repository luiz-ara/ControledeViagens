import { getAuthToken } from '../utils/authSession';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import AppPageLayout from './layout/AppPageLayout';
import './RolePermissionManagement.css';

interface Permission {
  id: number;
  name: string;
  description?: string;
}

interface Role {
  id: number;
  name: string;
  description?: string;
  permissions?: Permission[]; // Permissões associadas a este role
}

interface ToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}

const Toast: React.FC<ToastProps> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 3000);

    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`toast toast-${type}`}>
      {message}
      <button onClick={onClose} className="toast-close">&times;</button>
    </div>
  );
};

const RolePermissionManagement: React.FC = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]); // Todas as permissões disponíveis
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [creatingRole, setCreatingRole] = useState<boolean>(false); // Novo estado para criação
  const [roleName, setRoleName] = useState<string>('');
  const [roleDescription, setRoleDescription] = useState<string>('');
  const [selectedPermissions, setSelectedPermissions] = useState<number[]>([]);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [viewFormat, setViewFormat] = useState<'table' | 'cards'>(() => {
    try {
      return (localStorage.getItem('roles_view_format') as 'table' | 'cards') || (window.innerWidth <= 640 ? 'cards' : 'table');
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('roles_view_format', viewFormat);
    } catch {}
  }, [viewFormat]);

  const token = getAuthToken();

  useEffect(() => {
    if (token) {
      fetchRoles();
      fetchPermissions();
    }
  }, [token]);

  const fetchRoles = async () => {
    try {
      const response = await axios.get<Role[]>(API_ENDPOINTS.roles, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRoles(response.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching roles'));
    }
  };

  const fetchPermissions = async () => {
    try {
      const response = await axios.get<Permission[]>(`${API_ENDPOINTS.roles}/permissions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPermissions(response.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error fetching permissions'));
    }
  };

  const handleEdit = (role: Role) => {
    setEditingRole(role);
    setCreatingRole(false);
    setRoleName(role.name);
    setRoleDescription(role.description || '');
    setSelectedPermissions(role.permissions?.map(p => p.id) || []);
    setMessage('');
    setError('');
  };

  const handleCreate = () => {
    setCreatingRole(true);
    setEditingRole(null);
    setRoleName('');
    setRoleDescription('');
    setSelectedPermissions([]);
    setMessage('');
    setError('');
  };

  const handlePermissionChange = (permissionId: number) => {
    setSelectedPermissions(prev =>
      prev.includes(permissionId)
        ? prev.filter(id => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const handleSelectAllPermissions = () => {
    setSelectedPermissions(permissions.map(p => p.id));
  };

  const handleDeselectAllPermissions = () => {
    setSelectedPermissions([]);
  };

  const PERMISSION_GROUPS: { id: string; title: string; match: (name: string) => boolean }[] = [
    { id: 'users', title: 'Usuários', match: (n) => n.startsWith('user') },
    { id: 'employees', title: 'Funcionários', match: (n) => n.startsWith('employee') },
    { id: 'travels', title: 'Viagens', match: (n) => n.startsWith('travel') },
    { id: 'vehicles', title: 'Veículos', match: (n) => n.startsWith('vehicle') },
    { id: 'reports', title: 'Relatórios', match: (n) => n.startsWith('report') },
    { id: 'audit', title: 'Auditoria', match: (n) => n.startsWith('audit') },
    { id: 'config', title: 'Configurações', match: (n) => n.startsWith('config') },
    { id: 'dashboard', title: 'Dashboard', match: (n) => n.startsWith('dashboard') },
    { id: 'roles', title: 'Grupos e papéis', match: (n) => n.startsWith('role') },
    { id: 'root', title: 'Acesso avançado', match: (n) => n.startsWith('root') },
  ];

  const groupedPermissions = () => {
    const buckets = PERMISSION_GROUPS.map((g) => ({
      ...g,
      items: permissions.filter((p) => g.match(p.name)),
    })).filter((g) => g.items.length > 0);

    const matchedIds = new Set(buckets.flatMap((b) => b.items.map((p) => p.id)));
    const others = permissions.filter((p) => !matchedIds.has(p.id));
    if (others.length > 0) {
      buckets.push({ id: 'other', title: 'Outras', match: () => true, items: others });
    }
    return buckets;
  };

  const toggleGroupPermissions = (groupItems: Permission[], selectAll: boolean) => {
    const ids = groupItems.map((p) => p.id);
    setSelectedPermissions((prev) => {
      if (selectAll) {
        const merged = new Set([...prev, ...ids]);
        return Array.from(merged);
      }
      return prev.filter((id) => !ids.includes(id));
    });
  };

  const isGroupFullySelected = (groupItems: Permission[]) =>
    groupItems.length > 0 && groupItems.every((p) => selectedPermissions.includes(p.id));

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    
    setMessage('');
    setError('');

    if (!roleName.trim()) {
      setError('Nome do grupo é obrigatório');
      return;
    }

    try {
      if (creatingRole) {
        // Criar novo role
        const newRole = {
          name: roleName.trim(),
          description: roleDescription.trim(),
          permissions: []
        };
        
        const response = await axios.post(API_ENDPOINTS.roles, newRole, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        setToast({ message: 'Novo grupo criado com sucesso!', type: 'success' });
        await fetchRoles(); // Atualiza a lista de roles
        
        // Automaticamente abrir a edição do novo role para configurar permissões
        const createdRole = response.data;
        if (createdRole && createdRole.id) {
          setEditingRole(createdRole);
          setCreatingRole(false);
        } else {
          // Fallback: voltar para a lista
          setCreatingRole(false);
          setEditingRole(null);
        }
      } else if (editingRole) {
        // Atualizar role existente
        await axios.put(`${API_ENDPOINTS.roles}/${editingRole.id}`, { 
          name: roleName.trim(), 
          description: roleDescription.trim() 
        }, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        setToast({ message: 'Grupo atualizado com sucesso!', type: 'success' });
        await fetchRoles(); // Atualiza a lista de roles
        setEditingRole(null); // Voltar para a lista
        setCreatingRole(false);
      }
      
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err, creatingRole ? 'Erro ao criar grupo' : 'Erro ao atualizar grupo');
      setError(errorMessage);
    }
  };

  const handleSavePermissions = async () => {
    if (!editingRole) return;

    setMessage('');
    setError('');

    try {
      await axios.put(`${API_ENDPOINTS.roles}/${editingRole.id}/permissions`, { PermissionIds: selectedPermissions }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setToast({ message: 'Permissões do grupo atualizadas com sucesso!', type: 'success' });
      fetchRoles(); // Atualiza a lista de roles
      setEditingRole(null); // Voltar para a lista
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Error updating permissions'));
    }
  };

  const handleCancelEdit = () => {
    setEditingRole(null);
    setCreatingRole(false);
    setRoleName('');
    setRoleDescription('');
    setSelectedPermissions([]);
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteRole = async (role: Role) => {
    // Verificar se é um role padrão do sistema
    if (['admin', 'manager', 'employee'].includes(role.name)) {
      setError('Não é possível excluir grupos padrão do sistema (Admin, Gerente, Funcionário)');
      return;
    }

    const displayName = role.name === 'manager' ? 'Gerente' : 
                       role.name === 'admin' ? 'Administrador' : 
                       role.name === 'employee' ? 'Funcionário' : role.name;

    if (!confirm(`Tem certeza que deseja excluir o grupo "${displayName}"?\n\nEsta ação não pode ser desfeita e todos os usuários com este grupo ficarão sem permissões até serem reassociados a outro grupo.`)) {
      return;
    }

    const currentToken = getAuthToken();
    if (!currentToken) {
      setError('Usuário não autenticado');
      return;
    }

    try {
      await axios.delete(`${API_ENDPOINTS.roles}/${role.id}`, {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      setToast({ message: `Grupo "${displayName}" excluído com sucesso!`, type: 'success' });
      await fetchRoles(); // Recarregar lista
    } catch (err: any) {
      let errorMessage = 'Erro ao excluir grupo';
      
      if (err.response?.status === 400) {
        errorMessage = err.response?.data?.message || 'Não é possível excluir um grupo que está sendo usado por usuários';
      } else if (err.response?.status === 403) {
        errorMessage = 'Você não tem permissão para excluir grupos';
      } else if (err.response?.status === 404) {
        errorMessage = 'Grupo não encontrado';
      } else {
        errorMessage = getErrorMessage(err, 'Erro ao excluir grupo');
      }
      
      setError(errorMessage);
    }
  };

  return (
    <AppPageLayout
      title="Grupos de Permissão"
      primaryAction={{
        label: 'Novo Grupo',
        onClick: handleCreate,
        visible: true,
      }}
    >
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      <div className="role-list-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
            <h3 className="app-page-section-title" style={{ margin: 0 }}>Grupos de Permissão Cadastrados</h3>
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
          {roles.length === 0 ? (
            <p>Nenhum grupo de permissão cadastrado.</p>
          ) : (
            <>
            {viewFormat === 'table' ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Descrição</th>
                    <th>Permissões</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map(role => (
                    <tr key={role.id}>
                      <td>{role.name === 'manager' ? 'Gerente' : role.name === 'admin' ? 'Administrador' : role.name === 'employee' ? 'Funcionário' : role.name}</td>
                      <td>{role.description}</td>
                      <td>
                        {role.permissions && role.permissions.length > 0
                          ? role.permissions.map((p: Permission) => p.description).join(', ')
                          : 'Nenhuma'}
                      </td>
                      <td>
                        <button onClick={() => handleEdit(role)} className="btn-edit" title="Editar">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>
                        {!['admin', 'manager', 'employee'].includes(role.name) && (
                          <button onClick={() => handleDeleteRole(role)} className="btn-delete action-button-margin" title="Excluir">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
            ) : (
              /* Versao Cards */
              <div className="cards-grid-layout">
                {roles.map(role => (
                  <div key={role.id} className="table-card">
                    <div className="table-card-header">{role.name === 'manager' ? 'Gerente' : role.name === 'admin' ? 'Administrador' : role.name === 'employee' ? 'Funcionário' : role.name}</div>
                    <div className="table-card-row">
                      <span className="table-card-label">Descrição:</span>
                      <span className="table-card-value">{role.description || '-'}</span>
                    </div>
                    <div className="table-card-row">
                      <span className="table-card-label">Permissões:</span>
                      <span className="table-card-value">
                        {role.permissions && role.permissions.length > 0
                          ? role.permissions.map((p: Permission) => p.description).join(', ')
                          : 'Nenhuma'}
                      </span>
                    </div>
                    <div className="table-card-actions">
                      <button onClick={() => handleEdit(role)} className="btn-edit" title="Editar">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                          <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                      </button>
                      {!['admin', 'manager', 'employee'].includes(role.name) && (
                        <button onClick={() => handleDeleteRole(role)} className="btn-delete action-button-margin" title="Excluir">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M3 6h18"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            </>
          )}
        </div>

      <FormModal
        isOpen={creatingRole || !!editingRole}
        onClose={handleCancelEdit}
        title={
          creatingRole
            ? 'Criar novo grupo de permissão'
            : `Editar grupo: ${editingRole?.name === 'manager' ? 'Gerente' : editingRole?.name === 'admin' ? 'Administrador' : editingRole?.name === 'employee' ? 'Funcionário' : editingRole?.name}`
        }
        size="lg"
        footer={
          !creatingRole && editingRole ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={handleCancelEdit}>
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSavePermissions}>
                Salvar permissões
              </button>
            </>
          ) : undefined
        }
      >
          <form className="modal-form" onSubmit={handleSaveRole}>
            <div className="form-group">
              <label htmlFor="roleName">Nome do Grupo:</label>
              <input
                type="text"
                id="roleName"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="roleDescription">Descrição:</label>
              <input
                type="text"
                id="roleDescription"
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              {creatingRole ? 'Criar Grupo' : 'Salvar Nome/Descrição'}
            </button>
            <button type="button" onClick={handleCancelEdit} className="btn btn-secondary">Cancelar</button>
          </form>

          {!creatingRole && editingRole && (
            <>
              <h4>Permissões:</h4>
          <div className="permissions-controls" style={{ marginBottom: '15px' }}>
            <button 
              type="button" 
              onClick={handleSelectAllPermissions} 
              className="btn btn-secondary"
              style={{ marginRight: '10px' }}
            >
              Selecionar Todas
            </button>
            <button 
              type="button" 
              onClick={handleDeselectAllPermissions} 
              className="btn btn-secondary"
            >
              Desmarcar Todas
            </button>
          </div>
          <div className="permissions-panel-scroll">
            {groupedPermissions().map((group) => (
              <section key={group.id} className="permission-group-card">
                <div className="permission-group-header">
                  <h5>{group.title}</h5>
                  <label className="permission-group-select-all">
                    <input
                      type="checkbox"
                      checked={isGroupFullySelected(group.items)}
                      onChange={(e) => toggleGroupPermissions(group.items, e.target.checked)}
                    />
                    <span>Marcar todos</span>
                  </label>
                </div>
                <div className="permissions-grid">
                  {group.items.map((permission) => (
                    <div key={permission.id} className="permission-item">
                      <input
                        type="checkbox"
                        id={`perm-${permission.id}`}
                        checked={selectedPermissions.includes(permission.id)}
                        onChange={() => handlePermissionChange(permission.id)}
                      />
                      <label htmlFor={`perm-${permission.id}`}>{permission.description || permission.name}</label>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
            </>
          )}
      </FormModal>
    </AppPageLayout>
  );
};

export default RolePermissionManagement;
