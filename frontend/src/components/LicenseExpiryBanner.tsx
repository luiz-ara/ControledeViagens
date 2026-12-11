import React, { useEffect, useState } from 'react';
import { FaExclamationTriangle, FaTimes, FaShieldAlt } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import './LicenseExpiryBanner.css';

interface LicenseData {
  license?: {
    id: number;
    licenseKey: string;
    expirationDate: string;
    maxUsers?: number | null;
    isActive: boolean;
  } | null;
}

export const LicenseExpiryBanner: React.FC = () => {
  const [licenseInfo, setLicenseInfo] = useState<{
    type: 'expired' | 'expiring' | 'inactive' | 'none';
    daysRemaining?: number;
    expDateFormatted?: string;
  } | null>(null);

  const [dismissed, setDismissed] = useState(false);
  const navigate = useNavigate();
  const role = (localStorage.getItem('role') || '').toLowerCase();
  const isAdmin = role === 'admin';

  useEffect(() => {
    let isMounted = true;

    const checkLicense = async () => {
      try {
        const res = await api.get('/licenses/tenant');
        if (!isMounted) return;

        const data: LicenseData = res.data;
        const lic = data?.license;

        if (!lic) {
          setLicenseInfo({ type: 'none' });
          return;
        }

        if (!lic.isActive) {
          setLicenseInfo({ type: 'inactive' });
          return;
        }

        const expTime = new Date(lic.expirationDate).getTime();
        const now = Date.now();
        const diffMs = expTime - now;
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        const expDate = new Date(lic.expirationDate);
        const expDateFormatted = expDate.toLocaleDateString('pt-BR', { timeZone: 'UTC' });

        if (diffMs <= 0) {
          setLicenseInfo({ type: 'expired', expDateFormatted });
        } else if (diffDays <= 15) {
          const sessionDismissed = sessionStorage.getItem('license_banner_dismissed') === 'true';
          if (sessionDismissed) {
            setDismissed(true);
          }
          setLicenseInfo({ type: 'expiring', daysRemaining: diffDays, expDateFormatted });
        } else {
          setLicenseInfo(null);
        }
      } catch {
        // Silencioso em caso de falha de requisição
      }
    };

    checkLicense();
    return () => {
      isMounted = false;
    };
  }, []);

  if (!licenseInfo || (dismissed && licenseInfo.type === 'expiring')) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    sessionStorage.setItem('license_banner_dismissed', 'true');
  };

  const handleManage = () => {
    navigate('/config');
  };

  const isDanger = licenseInfo.type === 'expired' || licenseInfo.type === 'inactive' || licenseInfo.type === 'none';

  return (
    <aside
      className={`license-expiry-banner ${isDanger ? 'license-expiry-banner--danger' : 'license-expiry-banner--warning'}`}
      role="alert"
      aria-live="polite"
    >
      <div className="license-expiry-banner-content">
        <FaExclamationTriangle className="license-expiry-banner-icon" aria-hidden="true" />
        <div className="license-expiry-banner-text">
          <strong>
            {licenseInfo.type === 'expired' && 'Licença da empresa expirada!'}
            {licenseInfo.type === 'inactive' && 'Licença da empresa desativada!'}
            {licenseInfo.type === 'none' && 'Nenhuma licença cadastrada para a empresa!'}
            {licenseInfo.type === 'expiring' && 'Licença da empresa próxima do vencimento!'}
          </strong>
          <span>
            {licenseInfo.type === 'expired' &&
              `A vigência expirou em ${licenseInfo.expDateFormatted}. Usuários convencionais estão temporariamente bloqueados.`}
            {licenseInfo.type === 'inactive' &&
              'O acesso de usuários não-administradores está suspenso enquanto a licença estiver inativa.'}
            {licenseInfo.type === 'none' &&
              'Cadastre uma licença corporativa para liberar o acesso dos funcionários ao sistema.'}
            {licenseInfo.type === 'expiring' &&
              `A licença expira em ${licenseInfo.daysRemaining} ${licenseInfo.daysRemaining === 1 ? 'dia' : 'dias'} (${licenseInfo.expDateFormatted}). Renove com antecedência.`}
          </span>
        </div>
      </div>

      <div className="license-expiry-banner-actions">
        {isAdmin && (
          <button
            type="button"
            className="license-expiry-banner-btn"
            onClick={handleManage}
            title="Ir para o painel de licenças em Configurações"
          >
            <FaShieldAlt aria-hidden="true" />
            <span>Renovar Licença</span>
          </button>
        )}
        {licenseInfo.type === 'expiring' && (
          <button
            type="button"
            className="license-expiry-banner-close"
            onClick={handleDismiss}
            aria-label="Dispensar aviso por enquanto"
            title="Dispensar aviso"
          >
            <FaTimes aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
};

export default LicenseExpiryBanner;
