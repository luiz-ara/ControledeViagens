import FormModal from './FormModal';
import CompanyLicensePanel from './CompanyLicensePanel';

interface LicenseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LicenseConfigModal({ isOpen, onClose }: LicenseConfigModalProps) {
  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      title="Licença da empresa"
      size="xl"
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <CompanyLicensePanel embedded />
    </FormModal>
  );
}
