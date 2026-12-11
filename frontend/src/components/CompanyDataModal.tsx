import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_ENDPOINTS, getAppBasename } from '../config';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import { useToast } from './Toast';

export interface CompanyConfig {
  companyName: string;
  companyLogo: string;
  reportLogo: string;
  reportTitle: string;
  primaryColor: string;
  secondaryColor: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyDocument: string;
}

interface CompanyDataModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSaved?: () => void;
  /** Quando true, renderiza o formulário diretamente na página (sem modal). */
  embedded?: boolean;
}

const themePalettes = [
  { key: 'indigo-teal', name: 'Indigo + Teal', primary: '#6366f1', secondary: '#64748b' },
  { key: 'emerald-cyan', name: 'Emerald + Cyan', primary: '#10b981', secondary: '#6b7280' },
  { key: 'violet-pink', name: 'Violet + Pink', primary: '#8b5cf6', secondary: '#6b7280' },
  { key: 'blue-indigo', name: 'Blue + Indigo', primary: '#3b82f6', secondary: '#64748b' },
  { key: 'claro', name: 'Claro (padrão)', primary: '#6879E3', secondary: '#505aC9' },
] as const;

const applyCssThemeVars = (primary: string, secondary: string) => {
  const root = document.documentElement;
  root.style.setProperty('--theme-color', primary);
  root.style.setProperty('--dark-theme-color', primary);
  root.style.setProperty('--theme-gradient-start', primary);
  root.style.setProperty('--theme-gradient-end', secondary);
  root.style.setProperty('--secondary-color', secondary);
  root.style.setProperty('--secondary-dark-color', secondary);
};

const resolvePublicAssetUrl = (path: string) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const basePath = getAppBasename();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}${basePath}${normalized}`;
};

const CompanyDataModal: React.FC<CompanyDataModalProps> = ({
  isOpen = false,
  onClose,
  onSaved,
  embedded = false,
}) => {
  const toast = useToast();
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  const [config, setConfig] = useState<CompanyConfig>({
    companyName: '',
    companyLogo: '',
    reportLogo: '',
    reportTitle: 'Controle de gastos de viagens',
    primaryColor: '#6879E3',
    secondaryColor: '#505aC9',
    companyAddress: '',
    companyPhone: '',
    companyEmail: '',
    companyDocument: '',
  });
  const [selectedThemeKey, setSelectedThemeKey] = useState('claro');
  const [saving, setSaving] = useState(false);

  const shouldLoad = embedded || isOpen;

  useEffect(() => {
    if (!shouldLoad || !token) return;
    void loadConfig();
  }, [shouldLoad, token]);

  const loadConfig = async () => {
    try {
      const res = await axios.get(API_ENDPOINTS.config, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = res.data || {};
      const primary = d.primaryColor ?? d.PrimaryColor ?? '#6879E3';
      const secondary = d.secondaryColor ?? d.SecondaryColor ?? '#505aC9';
      setConfig({
        companyName: d.companyName ?? d.CompanyName ?? '',
        companyLogo: d.companyLogo ?? d.CompanyLogo ?? '',
        reportLogo: d.reportLogo ?? d.ReportLogo ?? '',
        reportTitle: d.reportTitle ?? d.ReportTitle ?? 'Controle de gastos de viagens',
        primaryColor: primary,
        secondaryColor: secondary,
        companyAddress: d.companyAddress ?? d.CompanyAddress ?? '',
        companyPhone: d.companyPhone ?? d.CompanyPhone ?? '',
        companyEmail: d.companyEmail ?? d.CompanyEmail ?? '',
        companyDocument: d.companyDocument ?? d.CompanyDocument ?? '',
      });
      const match = themePalettes.find(
        (p) => p.primary.toLowerCase() === String(primary).toLowerCase(),
      );
      if (match) setSelectedThemeKey(match.key);
    } catch (err) {
      toast.show(getErrorMessage(err, 'Erro ao carregar dados da empresa'), 'error');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setConfig((prev) => ({ ...prev, [name]: value }));
  };

  const handleThemeSelect = (key: string) => {
    setSelectedThemeKey(key);
    const palette = themePalettes.find((p) => p.key === key) ?? themePalettes[4];
    setConfig((prev) => ({
      ...prev,
      primaryColor: palette.primary,
      secondaryColor: palette.secondary,
    }));
    applyCssThemeVars(palette.primary, palette.secondary);
    localStorage.setItem('themeKey', key);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'title' | 'report') => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(`${API_ENDPOINTS.config}/upload-logo?type=${type}`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const path = res.data?.path || '';
      if (type === 'title') {
        setConfig((prev) => ({ ...prev, companyLogo: path }));
        localStorage.setItem('logoVersion', String(Date.now()));
      } else {
        setConfig((prev) => ({ ...prev, reportLogo: path }));
        localStorage.setItem('reportLogoVersion', String(Date.now()));
      }
      toast.show('Logo enviado com sucesso!', 'success');
    } catch (err) {
      toast.show(getErrorMessage(err, 'Erro ao enviar logo'), 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await axios.post(
        API_ENDPOINTS.config,
        {
          CompanyName: config.companyName,
          CompanyLogo: config.companyLogo,
          ReportLogo: config.reportLogo,
          ReportTitle: config.reportTitle,
          PrimaryColor: config.primaryColor,
          SecondaryColor: config.secondaryColor,
          CompanyAddress: config.companyAddress,
          CompanyPhone: config.companyPhone,
          CompanyEmail: config.companyEmail,
          CompanyDocument: config.companyDocument,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      applyCssThemeVars(config.primaryColor, config.secondaryColor);
      localStorage.setItem(
        'themeVars',
        JSON.stringify({
          themeColor: config.primaryColor,
          darkThemeColor: config.primaryColor,
          gradientStart: config.primaryColor,
          gradientEnd: config.secondaryColor,
          secondary: config.secondaryColor,
          secondaryDark: config.secondaryColor,
        }),
      );
      window.dispatchEvent(new Event('config-updated'));
      toast.show('Dados da empresa salvos com sucesso!', 'success');
      onSaved?.();
      if (!embedded) onClose?.();
    } catch (err) {
      toast.show(getErrorMessage(err, 'Erro ao salvar dados da empresa'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const formBody = (
    <form
      className={embedded ? 'company-data-embedded-form' : 'modal-form'}
      onSubmit={(e) => {
        e.preventDefault();
        void handleSave();
      }}
    >
      <div className="form-group">
        <label htmlFor="cd-theme">Tema de cores</label>
        <select id="cd-theme" value={selectedThemeKey} onChange={(e) => handleThemeSelect(e.target.value)}>
          {themePalettes.map((p) => (
            <option key={p.key} value={p.key}>{p.name}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="cd-companyName">Nome da empresa</label>
        <input id="cd-companyName" name="companyName" value={config.companyName} onChange={handleChange} />
      </div>
      <div className="form-group">
        <label htmlFor="cd-companyAddress">Endereço da empresa</label>
        <input id="cd-companyAddress" name="companyAddress" value={config.companyAddress} onChange={handleChange} />
      </div>
      <div className="form-group">
        <label htmlFor="cd-companyPhone">Telefone da empresa</label>
        <input id="cd-companyPhone" name="companyPhone" value={config.companyPhone} onChange={handleChange} />
      </div>
      <div className="form-group">
        <label htmlFor="cd-companyEmail">E-mail da empresa</label>
        <input id="cd-companyEmail" name="companyEmail" type="email" value={config.companyEmail} onChange={handleChange} />
      </div>
      <div className="form-group">
        <label htmlFor="cd-companyDocument">Documento da empresa (CNPJ/CPF)</label>
        <input id="cd-companyDocument" name="companyDocument" value={config.companyDocument} onChange={handleChange} />
      </div>
      <div className="form-group">
        <label htmlFor="cd-reportTitle">Título do relatório</label>
        <input id="cd-reportTitle" name="reportTitle" value={config.reportTitle} onChange={handleChange} />
      </div>
      <div className="config-colors-row">
        <div className="form-group">
          <label htmlFor="cd-primaryColor">Cor primária</label>
          <input id="cd-primaryColor" name="primaryColor" type="color" value={config.primaryColor} onChange={handleChange} />
        </div>
        <div className="form-group">
          <label htmlFor="cd-secondaryColor">Cor secundária</label>
          <input id="cd-secondaryColor" name="secondaryColor" type="color" value={config.secondaryColor} onChange={handleChange} />
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="cd-titleLogo">Logo do título (site)</label>
        <input id="cd-titleLogo" type="file" accept="image/*" onChange={(ev) => void handleUpload(ev, 'title')} />
        <small className="config-field-hint">
          O cabeçalho exibe o logo sobre fundo claro para destacar cores escuras ou verdes.
        </small>
        {config.companyLogo && (
          <div className="config-logo-preview">
            <span className="config-logo-preview-label">Pré-visualização no cabeçalho</span>
            <img src={resolvePublicAssetUrl(config.companyLogo)} alt="Logo do site" />
          </div>
        )}
      </div>
      <div className="form-group">
        <label htmlFor="cd-reportLogo">Logo do relatório (PDF)</label>
        <input id="cd-reportLogo" type="file" accept="image/*" onChange={(ev) => void handleUpload(ev, 'report')} />
        {config.reportLogo && (
          <div className="config-logo-preview">
            <span className="config-logo-preview-label">Pré-visualização do relatório</span>
            <img src={resolvePublicAssetUrl(config.reportLogo)} alt="Logo do relatório" />
          </div>
        )}
      </div>
      {embedded && (
        <div className="company-data-embedded-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar dados da empresa'}
          </button>
        </div>
      )}
    </form>
  );

  if (embedded) {
    return <div className="config-tab-panel company-data-embedded">{formBody}</div>;
  }

  if (!isOpen) return null;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose ?? (() => {})}
      title="Dados da empresa"
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </>
      }
    >
      {formBody}
    </FormModal>
  );
};

export default CompanyDataModal;
