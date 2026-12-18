import { getAuthToken } from '../utils/authSession';
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import './SmtpConfigModal.css';

export interface SmtpConfigValues {
  smtpEnabled?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  smtpFrom?: string;
  smtpFromName?: string;
  smtpSecurityMode?: 'none' | 'ssl' | 'tls';
}

interface SmtpConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  initial: SmtpConfigValues;
  onSaved: (values: SmtpConfigValues) => void;
}

const SmtpConfigModal: React.FC<SmtpConfigModalProps> = ({ isOpen, onClose, initial, onSaved }) => {
  const [values, setValues] = useState<SmtpConfigValues>(initial);
  const [smtpTestEmail, setSmtpTestEmail] = useState('');
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const token = getAuthToken();

  useEffect(() => {
    if (isOpen) {
      setValues(initial);
      setMessage('');
      setError('');
    }
  }, [isOpen, initial]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setValues((prev) => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
      return;
    }
    if (name === 'smtpPort') {
      const n = parseInt(value, 10);
      setValues((prev) => ({ ...prev, smtpPort: isNaN(n) ? 587 : n }));
    } else if (name === 'smtpSecurityMode') {
      setValues((prev) => ({ ...prev, smtpSecurityMode: value as 'none' | 'ssl' | 'tls' }));
    } else {
      setValues((prev) => ({ ...prev, [name]: value }));
    }
  };

  const buildPayload = () => ({
    SmtpEnabled: values.smtpEnabled ?? false,
    SmtpHost: values.smtpHost ?? '',
    SmtpPort: values.smtpPort ?? 587,
    SmtpUser: values.smtpUser ?? '',
    SmtpPassword: values.smtpPassword ?? '',
    SmtpFrom: values.smtpFrom ?? '',
    SmtpFromName: values.smtpFromName ?? 'Controle de Viagens',
    SmtpSecurityMode: values.smtpSecurityMode ?? 'tls',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const current = await axios.get(API_ENDPOINTS.config, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = current.data || {};
      const payload = {
        CompanyName: data.companyName ?? data.CompanyName ?? '',
        CompanyLogo: data.companyLogo ?? data.CompanyLogo ?? '',
        ReportLogo: data.reportLogo ?? data.ReportLogo ?? '',
        PrimaryColor: data.primaryColor ?? data.PrimaryColor ?? '#6879E3',
        SecondaryColor: data.secondaryColor ?? data.SecondaryColor ?? '#6c757d',
        CompanyAddress: data.companyAddress ?? data.CompanyAddress ?? '',
        CompanyPhone: data.companyPhone ?? data.CompanyPhone ?? '',
        CompanyEmail: data.companyEmail ?? data.CompanyEmail ?? '',
        CompanyDocument: data.companyDocument ?? data.CompanyDocument ?? '',
        TimeoutMinutes: data.timeoutMinutes ?? data.TimeoutMinutes ?? 1,
        ...buildPayload(),
      };
      const res = await axios.post(API_ENDPOINTS.config, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const saved: SmtpConfigValues = {
        smtpEnabled: res.data.smtpEnabled ?? res.data.SmtpEnabled,
        smtpHost: res.data.smtpHost ?? res.data.SmtpHost,
        smtpPort: res.data.smtpPort ?? res.data.SmtpPort,
        smtpUser: res.data.smtpUser ?? res.data.SmtpUser,
        smtpFrom: res.data.smtpFrom ?? res.data.SmtpFrom,
        smtpFromName: res.data.smtpFromName ?? res.data.SmtpFromName,
        smtpSecurityMode: (res.data.smtpSecurityMode ?? res.data.SmtpSecurityMode ?? 'tls') as 'none' | 'ssl' | 'tls',
        smtpPassword: '',
      };
      onSaved(saved);
      setMessage('Configurações de e-mail salvas.');
      window.dispatchEvent(new Event('config-updated'));
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao salvar SMTP'));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!token) return;
    const to = smtpTestEmail.trim();
    if (!to) {
      setError('Informe o e-mail de destino para o teste.');
      return;
    }
    setSmtpTesting(true);
    setError('');
    setMessage('');
    try {
      await axios.post(
        `${API_ENDPOINTS.config}/test-smtp`,
        { toEmail: to },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setMessage('E-mail de teste enviado com sucesso!');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Falha no teste SMTP. Salve antes se alterou a senha.'));
    } finally {
      setSmtpTesting(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar e-mail (SMTP)"
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Fechar
          </button>
          <button type="submit" form="smtp-config-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </>
      }
    >
      <form id="smtp-config-form" className="modal-form smtp-config-form smtp-config-grid" onSubmit={handleSave}>
        <label className="smtp-inline-check smtp-grid-full" htmlFor="smtpEnabledModal">
          <input
            type="checkbox"
            id="smtpEnabledModal"
            name="smtpEnabled"
            checked={!!values.smtpEnabled}
            onChange={handleChange}
          />
          <span>Habilitar envio de e-mails pelo sistema</span>
        </label>

        <div className="form-group smtp-grid-host">
          <label htmlFor="smtpHostModal">Servidor SMTP</label>
          <input type="text" id="smtpHostModal" name="smtpHost" value={values.smtpHost || ''} onChange={handleChange} />
        </div>
        <div className="form-group smtp-grid-port">
          <label htmlFor="smtpPortModal">Porta</label>
          <input
            type="text"
            inputMode="numeric"
            id="smtpPortModal"
            name="smtpPort"
            maxLength={4}
            value={String(values.smtpPort ?? 587).slice(0, 4)}
            onChange={handleChange}
          />
        </div>
        <div className="form-group smtp-grid-security">
          <label htmlFor="smtpSecurityModeModal">Segurança</label>
          <select id="smtpSecurityModeModal" name="smtpSecurityMode" value={values.smtpSecurityMode || 'tls'} onChange={handleChange}>
            <option value="none">Nenhuma</option>
            <option value="ssl">SSL</option>
            <option value="tls">TLS</option>
          </select>
        </div>
        <div className="form-group smtp-grid-user">
          <label htmlFor="smtpUserModal">Usuário</label>
          <input type="text" id="smtpUserModal" name="smtpUser" value={values.smtpUser || ''} onChange={handleChange} autoComplete="off" />
        </div>
        <div className="form-group smtp-grid-pass">
          <label htmlFor="smtpPasswordModal">Senha</label>
          <input
            type="password"
            id="smtpPasswordModal"
            name="smtpPassword"
            value={values.smtpPassword || ''}
            onChange={handleChange}
            placeholder="Deixe em branco para manter"
            autoComplete="new-password"
          />
        </div>
        <div className="form-group smtp-grid-from">
          <label htmlFor="smtpFromModal">E-mail remetente (De)</label>
          <input type="email" id="smtpFromModal" name="smtpFrom" value={values.smtpFrom || ''} onChange={handleChange} />
        </div>
        <div className="form-group smtp-grid-from-name">
          <label htmlFor="smtpFromNameModal">Nome do remetente</label>
          <input type="text" id="smtpFromNameModal" name="smtpFromName" value={values.smtpFromName || ''} onChange={handleChange} />
        </div>
        <div className="form-group config-smtp-test">
          <label htmlFor="smtpTestEmailModal">Testar envio para</label>
          <div className="config-smtp-test-row">
            <input
              type="email"
              id="smtpTestEmailModal"
              value={smtpTestEmail}
              onChange={(e) => setSmtpTestEmail(e.target.value)}
              placeholder="seu@email.com"
            />
            <button type="button" className="btn btn-secondary" onClick={handleTest} disabled={smtpTesting}>
              {smtpTesting ? 'Enviando...' : 'Enviar teste'}
            </button>
          </div>
        </div>
        {message && <p className="success-message">{message}</p>}
        {error && <p className="error-message">{error}</p>}
      </form>
    </FormModal>
  );
};

export default SmtpConfigModal;
