import { getAuthToken } from '../utils/authSession';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import './HeaderConfigForm.css';
import AppPageLayout from './layout/AppPageLayout';
import SmtpConfigModal, { type SmtpConfigValues } from './SmtpConfigModal';
import CompanyDataModal from './CompanyDataModal';
import CompanyLicensePanel from './CompanyLicensePanel';

interface Configuration {
  companyName: string;
  companyLogo?: string; // logo do título (site)
  reportLogo?: string;  // logo do relatório (PDF)
  logoUrl: string;      // compatibilidade antiga
  reportTitle: string;
  themeColor: string; // cor do tema (mantido para compatibilidade)
  primaryColor?: string;
  secondaryColor?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyDocument?: string;
  timeoutMinutes?: number; // timeout de logout em minutos
  expenseDocTypes: string[];
  smtpEnabled?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  smtpFrom?: string;
  smtpFromName?: string;
  smtpSecurityMode?: 'none' | 'ssl' | 'tls';
  travelApprovalEnabled?: boolean;
}

const HeaderConfigForm: React.FC = () => {
  const hasPermission = (perm: string) => {
    try {
      const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
      return Array.isArray(permissions) && permissions.includes(perm);
    } catch {
      return false;
    }
  };

  const [config, setConfig] = useState<Configuration>({
    companyName: '',
    companyLogo: '',
    reportLogo: '',
    logoUrl: '',
    reportTitle: 'Controle de gastos de viagens',
    themeColor: '#6879E3', // Nova cor padrão
    primaryColor: '#6879E3',
    secondaryColor: '#6c757d',
    companyAddress: '',
    companyPhone: '',
    companyEmail: '',
    companyDocument: '',
    timeoutMinutes: 1, // Padrão: 1 minuto
    expenseDocTypes: ['Cupom Fiscal', 'Nota Fiscal', 'Recibo', 'Nenhum'],
    smtpEnabled: false,
    smtpHost: '',
    smtpPort: 587,
    smtpUser: '',
    smtpPassword: '',
    smtpFrom: '',
    smtpFromName: 'Controle de Viagens',
    smtpSecurityMode: 'tls',
    travelApprovalEnabled: true,
  });
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [smtpModalOpen, setSmtpModalOpen] = useState(false);
  const [configTab, setConfigTab] = useState<'general' | 'company' | 'license'>('general');
  const [addingDocType, setAddingDocType] = useState<boolean>(false);
  const [newDocTypeName, setNewDocTypeName] = useState<string>('');
  const token = getAuthToken();
  const userRole = localStorage.getItem('role');

  useEffect(() => {
    // Exigir pelo menos uma permissão de configuração para acessar a tela
    if (!hasPermission('config:read') && !hasPermission('config:update')) {
      setError('Acesso negado: permissão de configuração requerida.');
      return;
    }
    fetchConfiguration();
  }, [userRole]);

  const fetchConfiguration = async () => {
    if (!token) {
      setError('User not authenticated.');
      return;
    }
    try {
      const response = await axios.get<any>(API_ENDPOINTS.config, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = response.data || {};
      const normalized: Configuration = {
        companyName: data.companyName ?? data.CompanyName ?? '',
        companyLogo: data.companyLogo ?? data.CompanyLogo ?? '',
        reportLogo: data.reportLogo ?? data.ReportLogo ?? '',
        logoUrl: data.logoUrl ?? data.companyLogo ?? data.CompanyLogo ?? '',
        reportTitle: data.reportTitle ?? data.ReportTitle ?? 'Controle de gastos de viagens',
        themeColor: data.themeColor ?? data.primaryColor ?? data.PrimaryColor ?? '#6879E3',
        primaryColor: data.primaryColor ?? data.PrimaryColor ?? '#6879E3',
        secondaryColor: data.secondaryColor ?? data.SecondaryColor ?? '#6c757d',
        companyAddress: data.companyAddress ?? data.CompanyAddress ?? '',
        companyPhone: data.companyPhone ?? data.CompanyPhone ?? '',
        companyEmail: data.companyEmail ?? data.CompanyEmail ?? '',
        companyDocument: data.companyDocument ?? data.CompanyDocument ?? '',
        timeoutMinutes: data.timeoutMinutes ?? data.TimeoutMinutes ?? 1,
        expenseDocTypes: ['Cupom Fiscal', 'Nota Fiscal', 'Recibo', 'Nenhum'],
        smtpEnabled: data.smtpEnabled ?? data.SmtpEnabled ?? false,
        smtpHost: data.smtpHost ?? data.SmtpHost ?? '',
        smtpPort: data.smtpPort ?? data.SmtpPort ?? 587,
        smtpUser: data.smtpUser ?? data.SmtpUser ?? '',
        smtpPassword: '',
        smtpFrom: data.smtpFrom ?? data.SmtpFrom ?? '',
        smtpFromName: data.smtpFromName ?? data.SmtpFromName ?? 'Controle de Viagens',
        smtpSecurityMode: (data.smtpSecurityMode ?? data.SmtpSecurityMode ?? 'tls') as 'none' | 'ssl' | 'tls',
        travelApprovalEnabled: data.travelApprovalEnabled ?? data.TravelApprovalEnabled ?? true,
      };
      setConfig(normalized);

      // Aplicar tema salvo (se existir)
      try {
        const themeVarsStr = localStorage.getItem('themeVars');
        if (themeVarsStr) {
          const themeVars = JSON.parse(themeVarsStr);
          applyCssThemeVars(themeVars);
        }
      } catch {}

      // Buscar tipos de documento
      try {
        const docs = await axios.get<string[]>(`${API_ENDPOINTS.config}/expense-document-types`);
        setConfig(prev => ({ ...prev, expenseDocTypes: Array.isArray(docs.data) && docs.data.length ? docs.data : prev.expenseDocTypes }));
      } catch {}
    } catch (err: unknown) {
      console.error('Error fetching config:', err);
      setError(getErrorMessage(err, 'Error fetching configuration'));
    }
  };

  const applyCssThemeVars = (vars: { themeColor: string; darkThemeColor: string; gradientStart: string; gradientEnd: string; secondary: string; secondaryDark: string; }) => {
    const root = document.documentElement;
    root.style.setProperty('--theme-color', vars.themeColor);
    root.style.setProperty('--dark-theme-color', vars.darkThemeColor);
    root.style.setProperty('--theme-gradient-start', vars.gradientStart);
    root.style.setProperty('--theme-gradient-end', vars.gradientEnd);
    root.style.setProperty('--secondary-color', vars.secondary);
    root.style.setProperty('--secondary-dark-color', vars.secondaryDark);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;

    if (type === 'checkbox') {
      setConfig({ ...config, [name]: (e.target as HTMLInputElement).checked });
      return;
    }
    if (name === 'timeoutMinutes') {
      const numValue = parseInt(value, 10);
      setConfig({ ...config, [name]: isNaN(numValue) ? 1 : Math.max(1, numValue) });
    } else if (name === 'smtpPort') {
      const numValue = parseInt(value, 10);
      setConfig({ ...config, smtpPort: isNaN(numValue) ? 587 : numValue });
    } else if (name === 'smtpSecurityMode') {
      setConfig({ ...config, smtpSecurityMode: value as 'none' | 'ssl' | 'tls' });
    } else {
      setConfig({ ...config, [name]: value });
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

    if (!hasPermission('config:update')) {
      setError('Acesso negado: é necessária a permissão de atualizar configurações.');
      return;
    }

    try {
      const timeoutValue = config.timeoutMinutes ?? 1;
      console.log(`💾 [HeaderConfigForm] Salvando configuração - timeoutMinutes no form: ${config.timeoutMinutes}, valor a enviar: ${timeoutValue}`);
      
      const payload = {
        CompanyName: config.companyName,
        CompanyLogo: config.companyLogo || config.logoUrl || '',
        ReportLogo: config.reportLogo || '',
        PrimaryColor: config.primaryColor || config.themeColor,
        SecondaryColor: config.secondaryColor || '#6c757d',
        CompanyAddress: config.companyAddress || '',
        CompanyPhone: config.companyPhone || '',
        CompanyEmail: config.companyEmail || '',
        CompanyDocument: config.companyDocument || '',
        ReportTitle: config.reportTitle || 'Controle de gastos de viagens',
        TimeoutMinutes: timeoutValue,
        SmtpEnabled: config.smtpEnabled ?? false,
        SmtpHost: config.smtpHost ?? '',
        SmtpPort: config.smtpPort ?? 587,
        SmtpUser: config.smtpUser ?? '',
        SmtpPassword: config.smtpPassword ?? '',
        SmtpFrom: config.smtpFrom ?? '',
        SmtpFromName: config.smtpFromName ?? 'Controle de Viagens',
        SmtpSecurityMode: config.smtpSecurityMode ?? 'tls',
        TravelApprovalEnabled: config.travelApprovalEnabled ?? true,
      };
      console.log(`📤 [HeaderConfigForm] Payload enviado:`, payload);
      const response = await axios.post(API_ENDPOINTS.config, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      console.log(`📥 [HeaderConfigForm] Resposta recebida:`, response.data);
      setMessage('Configuração salva com sucesso!');
      setConfig((prev) => ({
        ...prev,
        companyLogo: response.data.companyLogo ?? response.data.CompanyLogo ?? prev.companyLogo,
        reportLogo: response.data.reportLogo ?? response.data.ReportLogo ?? prev.reportLogo,
        primaryColor: response.data.primaryColor ?? response.data.PrimaryColor ?? prev.primaryColor,
        secondaryColor: response.data.secondaryColor ?? response.data.SecondaryColor ?? prev.secondaryColor,
        companyAddress: response.data.companyAddress ?? response.data.CompanyAddress ?? prev.companyAddress,
        companyPhone: response.data.companyPhone ?? response.data.CompanyPhone ?? prev.companyPhone,
        companyEmail: response.data.companyEmail ?? response.data.CompanyEmail ?? prev.companyEmail,
        companyDocument: response.data.companyDocument ?? response.data.CompanyDocument ?? prev.companyDocument,
        timeoutMinutes: response.data.timeoutMinutes ?? response.data.TimeoutMinutes ?? prev.timeoutMinutes ?? 1,
        smtpEnabled: response.data.smtpEnabled ?? response.data.SmtpEnabled ?? prev.smtpEnabled,
        smtpHost: response.data.smtpHost ?? response.data.SmtpHost ?? prev.smtpHost,
        smtpPort: response.data.smtpPort ?? response.data.SmtpPort ?? prev.smtpPort,
        smtpUser: response.data.smtpUser ?? response.data.SmtpUser ?? prev.smtpUser,
        smtpFrom: response.data.smtpFrom ?? response.data.SmtpFrom ?? prev.smtpFrom,
        smtpFromName: response.data.smtpFromName ?? response.data.SmtpFromName ?? prev.smtpFromName,
        smtpSecurityMode: (response.data.smtpSecurityMode ?? response.data.SmtpSecurityMode ?? prev.smtpSecurityMode) as 'none' | 'ssl' | 'tls',
        smtpPassword: '',
        travelApprovalEnabled: response.data.travelApprovalEnabled ?? response.data.TravelApprovalEnabled ?? prev.travelApprovalEnabled,
      }));
      await fetchConfiguration();
      window.dispatchEvent(new Event('config-updated'));
    } catch (err: unknown) {
      console.error('Error saving config:', err);
      setError(getErrorMessage(err, 'Error saving configuration'));
    }
  };

  // removidos manipuladores antigos não usados

  const startAddDocType = () => { setAddingDocType(true); setNewDocTypeName(''); };
  const cancelAddDocType = () => { setAddingDocType(false); setNewDocTypeName(''); };
  const confirmAddDocType = async () => {
    const name = newDocTypeName.trim();
    if (!name) return;
    const next = [...config.expenseDocTypes, name];
    setConfig(prev => ({ ...prev, expenseDocTypes: next }));
    setAddingDocType(false); setNewDocTypeName('');
    try {
      await axios.put(`${API_ENDPOINTS.config}/expense-document-types`, next, { headers: { Authorization: `Bearer ${token}` } });
      setMessage('Tipo de documento incluído!');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao incluir tipo de documento'));
    }
  };

  const deleteDocType = async (index: number) => {
    if (!window.confirm(`Remover o tipo de documento "${config.expenseDocTypes[index]}"?`)) return;
    const next = config.expenseDocTypes.filter((_, i) => i !== index);
    setConfig(prev => ({ ...prev, expenseDocTypes: next }));
    try {
      await axios.put(`${API_ENDPOINTS.config}/expense-document-types`, next, { headers: { Authorization: `Bearer ${token}` } });
      setMessage('Tipo de documento removido!');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao remover tipo de documento'));
    }
  };

  // Se não tiver permissão mínima, exibir erro
  if (!hasPermission('config:read') && !hasPermission('config:update')) {
    return <div className="container"><p className="error-message">{error || 'Acesso negado.'}</p></div>;
  }

  return (
    <AppPageLayout title="Configuração do Sistema" className="config-page">
      <div className="config-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`config-tab${configTab === 'general' ? ' config-tab--active' : ''}`}
          onClick={() => setConfigTab('general')}
        >
          Geral
        </button>
        <button
          type="button"
          role="tab"
          className={`config-tab${configTab === 'company' ? ' config-tab--active' : ''}`}
          onClick={() => setConfigTab('company')}
        >
          Dados da empresa
        </button>
        <button
          type="button"
          role="tab"
          className={`config-tab${configTab === 'license' ? ' config-tab--active' : ''}`}
          onClick={() => setConfigTab('license')}
        >
          Licença da empresa
        </button>
      </div>

      {configTab === 'company' && (
        <CompanyDataModal embedded onSaved={() => void fetchConfiguration()} />
      )}

      {configTab === 'license' && (
        <div className="config-tab-panel config-tab-panel--license">
          <CompanyLicensePanel embedded />
        </div>
      )}

      {configTab === 'general' && (
      <form onSubmit={handleSubmit}>
        <div className="form-group config-timeout-field">
          <label htmlFor="timeoutMinutes">Timeout de logout (min)</label>
          <input
            type="number"
            id="timeoutMinutes"
            name="timeoutMinutes"
            value={config.timeoutMinutes || 1}
            onChange={handleChange}
            min="1"
            className="config-timeout-input"
            title="Tempo em minutos de inatividade antes do logout automático"
          />
          <small className="config-field-hint">
            Tempo de inatividade antes do logout automático (mínimo: 1 minuto). Salve no botão ao final da página.
          </small>
        </div>

        <div className="form-group config-approval-field" style={{ marginBottom: '24px' }}>
          <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
            <input
              type="checkbox"
              name="travelApprovalEnabled"
              checked={config.travelApprovalEnabled ?? true}
              onChange={handleChange}
              style={{ width: '18px', height: '18px', cursor: 'pointer' }}
            />
            <span>Habilitar Fluxo de Aprovação de Viagens</span>
          </label>
          <small className="config-field-hint" style={{ display: 'block', marginTop: '6px', color: '#6c757d' }}>
            Quando ativo, as viagens iniciam com o status <strong>Pendente</strong> e precisam ser avaliadas por um gestor antes de receberem lançamentos de despesa. Se desativado, as viagens são aprovadas automaticamente na criação.
          </small>
        </div>

        <div className="form-group config-smtp-open-row">
          <label>E-mail do sistema</label>
          <div>
            <button type="button" className="btn btn-secondary config-smtp-btn" onClick={() => setSmtpModalOpen(true)}>
              Configurar e-mail (SMTP)
            </button>
            {config.smtpEnabled && (
              <small className="config-field-hint config-smtp-status">Envio de e-mails habilitado</small>
            )}
          </div>
        </div>

{/*         <div className="form-group">
          <label htmlFor="secondaryColor">Cor Secundária:</label>
          <input type="color" id="secondaryColor" name="secondaryColor" value={config.secondaryColor} onChange={handleChange} />
        </div> */}
        {/* Tipos de Documento de Gasto */}
        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label>Tipos de Documento de Gasto:</label>
          </div>
          <div>
            <button type="button" className="btn btn-primary" onClick={startAddDocType}>Incluir</button>
          </div>

          {addingDocType && (
             <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
            {/* // <div style={{ display: 'flex', gap: '8px', margin: '8px 0', alignItems: 'stretch' }}> */}
              <input type="text" placeholder="Nome do tipo" value={newDocTypeName} onChange={(e) => setNewDocTypeName(e.target.value)} />
              <button type="button" className="btn btn-primary" onClick={confirmAddDocType}>Adicionar</button>
              <button type="button" className="btn btn-secondary" onClick={cancelAddDocType}>Cancelar</button>
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Tipo</th>
                  <th style={{ width: 120 }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {config.expenseDocTypes.map((t, idx) => (
                  <tr key={idx}>
                    <td>{t}</td>
                    <td>
                      <button type="button" className="btn btn-danger" onClick={() => deleteDocType(idx)}>Excluir</button>
                    </td>
                  </tr>
                ))}
                {config.expenseDocTypes.length === 0 && (
                  <tr><td colSpan={2}><em>Nenhum tipo cadastrado</em></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <button type="submit" className="btn btn-primary">Salvar Configuração</button>
      </form>
      )}
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      <SmtpConfigModal
        isOpen={smtpModalOpen}
        onClose={() => setSmtpModalOpen(false)}
        initial={{
          smtpEnabled: config.smtpEnabled,
          smtpHost: config.smtpHost,
          smtpPort: config.smtpPort,
          smtpUser: config.smtpUser,
          smtpPassword: config.smtpPassword,
          smtpFrom: config.smtpFrom,
          smtpFromName: config.smtpFromName,
          smtpSecurityMode: config.smtpSecurityMode,
        }}
        onSaved={(saved: SmtpConfigValues) => {
          setConfig((prev) => ({ ...prev, ...saved }));
          setMessage('Configurações de e-mail salvas.');
        }}
      />
    </AppPageLayout>
  );
};

export default HeaderConfigForm;
