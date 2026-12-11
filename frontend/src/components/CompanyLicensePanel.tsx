import { useEffect, useState } from 'react';
import { api } from '../api';
import { getErrorMessage } from '../types/axios-error';
import { useToast } from './Toast';
import './CompanyLicensePanel.css';

interface TenantLicense {
  id: number;
  tenantId: string;
  licenseKey: string;
  isActive: boolean;
  maxUsers: number | null;
  expirationDate: string;
  createdAt: string;
}

interface TenantLicenseUsage {
  license: TenantLicense | null;
  activeUsers: number;
  availableSlots: number | null;
}

interface CompanyLicensePanelProps {
  embedded?: boolean;
}

const DURATION_PRESETS = [
  { id: '30', label: '30 dias', days: 30 },
  { id: '90', label: '3 meses', days: 90 },
  { id: '180', label: '6 meses', days: 180 },
  { id: '365', label: '1 ano', days: 365 },
  { id: '730', label: '2 anos', days: 730 },
] as const;

export default function CompanyLicensePanel({ embedded = false }: CompanyLicensePanelProps) {
  const toast = useToast();
  const [usage, setUsage] = useState<TenantLicenseUsage | null>(null);
  const [licenseKey, setLicenseKey] = useState('');
  const [maxUsers, setMaxUsers] = useState(10);
  const [durationPreset, setDurationPreset] = useState<string>('365');
  const [renewType, setRenewType] = useState<'preset' | 'date'>('preset');
  const [expirationDate, setExpirationDate] = useState('');
  const [copyDone, setCopyDone] = useState(false);

  const selectedPreset = DURATION_PRESETS.find((p) => p.id === durationPreset) ?? DURATION_PRESETS[3];
  const days = selectedPreset.days;

  const load = async () => {
    try {
      const res = await api.get('/licenses/tenant');
      setUsage(res.data as TenantLicenseUsage);
    } catch {
      setUsage(null);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const buildRenewPayload = (): Record<string, unknown> => {
    const payload: Record<string, unknown> = { maxUsers };
    if (renewType === 'date' && expirationDate) {
      payload.expirationDate = new Date(expirationDate).toISOString();
    } else {
      payload.days = days;
    }
    return payload;
  };

  const handleCreate = async () => {
    try {
      const payload = buildRenewPayload();
      if (licenseKey.trim()) payload.licenseKey = licenseKey.trim();
      await api.post('/licenses', payload);
      setLicenseKey('');
      setExpirationDate('');
      await load();
      toast.show('Licença da empresa criada com sucesso!', 'success');
    } catch (err) {
      toast.show(getErrorMessage(err as Error, 'Erro ao criar licença da empresa'), 'error');
    }
  };

  const handleRenew = async (id: number) => {
    try {
      await api.put(`/licenses/${id}/renew`, buildRenewPayload());
      await load();
      toast.show('Licença renovada com sucesso!', 'success');
    } catch (err) {
      toast.show(getErrorMessage(err as Error, 'Erro ao renovar licença'), 'error');
    }
  };

  const handleToggle = async (id: number, active: boolean) => {
    if (!active && !window.confirm('Deseja realmente desativar a licença desta empresa?')) return;
    try {
      await api.put(`/licenses/${id}/toggle`, { isActive: active });
      await load();
      toast.show(active ? 'Licença ativada.' : 'Licença desativada.', 'success');
    } catch (err) {
      toast.show(getErrorMessage(err as Error, 'Erro ao alterar status da licença'), 'error');
    }
  };

  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopyDone(true);
      toast.show('Chave copiada!', 'success');
      setTimeout(() => setCopyDone(false), 2000);
    } catch {
      toast.show('Não foi possível copiar a chave.', 'error');
    }
  };

  const lic = usage?.license;

  const renewForm = (
    <div className="license-form-card">
      <h4>{lic ? 'Renovar licença' : 'Criar nova licença'}</h4>
      <div className="license-form-grid">
        {!lic && (
          <div className="license-form-field">
            <label htmlFor="license-key-custom">Chave personalizada (opcional)</label>
            <input
              id="license-key-custom"
              type="text"
              placeholder="Deixe em branco para gerar automaticamente"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
            />
            <small>Se vazio, o sistema gera uma chave única para a empresa.</small>
          </div>
        )}

        <div className="license-form-field">
          <label htmlFor="license-max-users">Quantidade máxima de usuários</label>
          <input
            id="license-max-users"
            type="number"
            min={1}
            max={10000}
            value={maxUsers}
            onChange={(e) => setMaxUsers(Math.max(1, parseInt(e.target.value || '1', 10)))}
          />
          <small>Número de contas que podem acessar o sistema simultaneamente.</small>
        </div>

        <div className="license-form-field">
          <label>Período de validade</label>
          <div className="license-renew-mode">
            <button
              type="button"
              className={renewType === 'preset' ? 'license-renew-mode--active' : ''}
              onClick={() => setRenewType('preset')}
            >
              Por duração
            </button>
            <button
              type="button"
              className={renewType === 'date' ? 'license-renew-mode--active' : ''}
              onClick={() => setRenewType('date')}
            >
              Data específica
            </button>
          </div>
          {renewType === 'preset' ? (
            <>
              <select
                id="license-duration"
                className="license-duration-select"
                value={durationPreset}
                onChange={(e) => setDurationPreset(e.target.value)}
                aria-label="Duração da licença"
              >
                {DURATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.days} dias){p.id === '365' ? ' — sugerido' : ''}
                  </option>
                ))}
              </select>
              <small>
                Validade: <strong>{selectedPreset.days} dias</strong>
                {lic ? ' a partir de hoje.' : ' após a criação.'}
              </small>
            </>
          ) : (
            <>
              <input
                type="date"
                className="travel-date-input"
                value={expirationDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setExpirationDate(e.target.value)}
                aria-label="Data de expiração"
              />
              <small>Escolha até quando a licença permanece válida.</small>
            </>
          )}
        </div>
      </div>

      <div className="license-actions">
        <div className="license-actions-primary">
          {!lic ? (
            <button type="button" className="btn btn-primary" onClick={() => void handleCreate()}>
              Criar licença
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => void handleRenew(lic.id)}>
              Renovar licença
            </button>
          )}
        </div>
        {lic && (
          <div className="license-actions-secondary license-actions-danger">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleToggle(lic.id, !lic.isActive)}
            >
              {lic.isActive ? 'Desativar licença' : 'Ativar licença'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void load()}>
              Atualizar dados
            </button>
          </div>
        )}
        {!lic && (
          <div className="license-actions-secondary">
            <button type="button" className="btn btn-secondary" onClick={() => void load()}>
              Atualizar dados
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const content = (
    <div className="license-panel">
      {!embedded && (
        <p className="license-panel-intro">
          Gerencie a licença da empresa: limite de usuários e período de uso do sistema.
        </p>
      )}

      {lic ? (
        <div className={`license-status-card ${lic.isActive ? 'license-status-card--active' : 'license-status-card--inactive'}`}>
          <div className="license-status-header">
            <span className="license-panel-intro" style={{ margin: 0, fontWeight: 600, color: 'var(--text-strong)' }}>
              Licença atual
            </span>
            <span className={`license-status-badge ${lic.isActive ? 'license-status-badge--active' : 'license-status-badge--inactive'}`}>
              {lic.isActive ? 'Ativa' : 'Inativa'}
            </span>
          </div>

          <div className="license-key-block">
            <span className="license-key-label">Chave da licença</span>
            <div className="license-key-row">
              <div className="license-key-value" title={lic.licenseKey}>
                <code className="license-key-text">{lic.licenseKey}</code>
              </div>
              <button
                type="button"
                className="license-btn-copy"
                onClick={() => void handleCopyKey(lic.licenseKey)}
                title="Copiar chave completa"
              >
                {copyDone ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="license-metrics">
            <div className="license-metric">
              <span className="license-metric-label">Usuários em uso</span>
              <span className="license-metric-value">
                {usage?.activeUsers ?? 0}
                {lic.maxUsers != null ? ` / ${lic.maxUsers}` : ''}
              </span>
            </div>
            <div className="license-metric">
              <span className="license-metric-label">Vagas disponíveis</span>
              <span className="license-metric-value">
                {usage?.availableSlots != null
                  ? usage.availableSlots > 0
                    ? usage.availableSlots
                    : 'Limite atingido'
                  : '—'}
              </span>
            </div>
            <div className="license-metric">
              <span className="license-metric-label">Válida até</span>
              <span className="license-metric-value">
                {new Date(lic.expirationDate).toLocaleDateString('pt-BR')}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <p className="license-empty-alert">
          Nenhuma licença cadastrada. Crie uma licença abaixo para liberar o uso do sistema.
        </p>
      )}

      {renewForm}
    </div>
  );

  if (embedded) {
    return <div className="licenses-section licenses-section--embedded">{content}</div>;
  }

  return (
    <fieldset className="licenses-section">
      <legend>Licença da empresa</legend>
      {content}
    </fieldset>
  );
}