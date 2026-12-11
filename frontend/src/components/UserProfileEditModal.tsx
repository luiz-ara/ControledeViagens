import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import { useToast } from './Toast';
import FormModal from './FormModal';
import './UserProfileEditModal.css';

interface LinkedEmployee {
  id?: number;
  name: string;
  document: string;
  bankName: string;
  bankAgency: string;
  bankAccount: string;
  bankPixKey?: string;
  userId?: number;
  isActive?: boolean;
}

interface ProfileUser {
  id: number;
  username: string;
  email: string;
  password: string;
}

interface UserProfileEditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const UserProfileEditModal: React.FC<UserProfileEditModalProps> = ({ isOpen, onClose }) => {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [employee, setEmployee] = useState<LinkedEmployee | null>(null);
  const [hasEmployee, setHasEmployee] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await api.get('/auth/profile');
      const u = res.data as Record<string, unknown>;
      const uid = (u.id ?? u.Id) as number;
      setUser({
        id: uid,
        username: String(u.username ?? u.Username ?? ''),
        email: String(u.email ?? u.Email ?? ''),
        password: '',
      });

      try {
        const empRes = await api.get(`${API_ENDPOINTS.employees}/by-user/${uid}`);
        const e = empRes.data as Record<string, unknown>;
        setEmployee({
          id: (e.id ?? e.Id) as number,
          name: String(e.name ?? e.Name ?? ''),
          document: String(e.document ?? e.Document ?? ''),
          bankName: String(e.bankName ?? e.BankName ?? ''),
          bankAgency: String(e.bankAgency ?? e.BankAgency ?? ''),
          bankAccount: String(e.bankAccount ?? e.BankAccount ?? ''),
          bankPixKey: String(e.bankPixKey ?? e.BankPixKey ?? ''),
          userId: uid,
          isActive: (e.isActive ?? e.IsActive ?? true) as boolean,
        });
        setHasEmployee(true);
      } catch {
        setEmployee(null);
        setHasEmployee(false);
      }
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao carregar perfil'), 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadProfile();
  }, [isOpen]);

  const handleUserChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user) return;
    setUser({ ...user, [e.target.name]: e.target.value });
  };

  const handleEmployeeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!employee) return;
    const { name, value } = e.target;
    let next = { ...employee };
    if (name === 'document') {
      const numericValue = value.replace(/\D/g, '');
      let maskedValue = '';
      if (numericValue.length <= 3) maskedValue = numericValue;
      else if (numericValue.length <= 6) maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3)}`;
      else if (numericValue.length <= 9) maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3, 6)}.${numericValue.slice(6)}`;
      else maskedValue = `${numericValue.slice(0, 3)}.${numericValue.slice(3, 6)}.${numericValue.slice(6, 9)}-${numericValue.slice(9, 11)}`;
      next.document = maskedValue;
    } else if (name === 'bankAgency') {
      const numericValue = value.replace(/\D/g, '');
      next.bankAgency = numericValue.length <= 4 ? numericValue : `${numericValue.slice(0, 4)}-${numericValue.slice(4, 5)}`;
    } else if (name === 'bankAccount') {
      const numericValue = value.replace(/\D/g, '');
      next.bankAccount = numericValue.length <= 5 ? numericValue : `${numericValue.slice(0, 5)}-${numericValue.slice(5, 6)}`;
    } else if (name === 'name') {
      next.name = value;
    } else if (name === 'bankName') {
      next.bankName = value;
    } else if (name === 'bankPixKey') {
      next.bankPixKey = value;
    }
    setEmployee(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await api.put('/auth/profile', {
        username: user.username.trim(),
        email: user.email.trim(),
        password: user.password || undefined,
      });

      if (employee?.id) {
        await api.put(`${API_ENDPOINTS.employees}/${employee.id}`, {
          ...employee,
          id: employee.id,
          userId: user.id,
          isActive: employee.isActive !== false,
        });
      }

      localStorage.setItem('displayUsername', user.username.trim());
      toast.show('Perfil atualizado com sucesso!', 'success');
      onClose();
    } catch (err: unknown) {
      toast.show(getErrorMessage(err, 'Erro ao salvar perfil'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setUser(null);
    setEmployee(null);
    setHasEmployee(false);
    onClose();
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Meu perfil"
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Cancelar
          </button>
          <button
            type="submit"
            form="profile-edit-form"
            className="btn btn-primary"
            disabled={saving || loading || !user}
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </>
      }
    >
      {loading ? (
        <p className="profile-edit-loading">Carregando...</p>
      ) : user ? (
        <form id="profile-edit-form" className="modal-form profile-edit-form" onSubmit={handleSubmit}>
          <fieldset className="profile-section">
            <legend>Dados do usuário</legend>
            <div className="form-group">
              <label htmlFor="profile-username">Nome de usuário</label>
              <input
                id="profile-username"
                name="username"
                value={user.username}
                onChange={handleUserChange}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="profile-email">E-mail</label>
              <input
                id="profile-email"
                name="email"
                type="email"
                value={user.email}
                onChange={handleUserChange}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="profile-password">Nova senha (opcional)</label>
              <input
                id="profile-password"
                name="password"
                type="password"
                value={user.password}
                onChange={handleUserChange}
                placeholder="Deixe em branco para manter a atual"
                autoComplete="new-password"
              />
            </div>
          </fieldset>

          {hasEmployee && employee ? (
            <fieldset className="profile-section profile-employee-fieldset">
              <legend>Dados de funcionário</legend>
              <div className="form-group">
                <label htmlFor="profile-emp-name">Nome</label>
                <input id="profile-emp-name" name="name" value={employee.name} onChange={handleEmployeeChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="profile-emp-bank">Banco</label>
                <input id="profile-emp-bank" name="bankName" value={employee.bankName} onChange={handleEmployeeChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="profile-emp-agency">Agência</label>
                <input id="profile-emp-agency" name="bankAgency" value={employee.bankAgency} onChange={handleEmployeeChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="profile-emp-cpf">CPF</label>
                <input id="profile-emp-cpf" name="document" value={employee.document} onChange={handleEmployeeChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="profile-emp-account">Conta corrente</label>
                <input id="profile-emp-account" name="bankAccount" value={employee.bankAccount} onChange={handleEmployeeChange} required />
              </div>
              <div className="form-group">
                <label htmlFor="profile-emp-pix">Chave PIX</label>
                <input id="profile-emp-pix" name="bankPixKey" value={employee.bankPixKey || ''} onChange={handleEmployeeChange} />
              </div>
            </fieldset>
          ) : (
            <p className="profile-edit-hint">Nenhum cadastro de funcionário vinculado à sua conta.</p>
          )}
        </form>
      ) : null}
    </FormModal>
  );
};

export default UserProfileEditModal;
