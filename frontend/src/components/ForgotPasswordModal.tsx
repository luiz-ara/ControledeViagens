import React, { useState } from 'react';
import { api } from '../api';
import { getErrorMessage } from '../types/axios-error';
import FormModal from './FormModal';
import './ForgotPasswordModal.css';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setMessage((res.data as { message?: string })?.message || 'Se o e-mail estiver cadastrado, você receberá as instruções.');
      setEmail('');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Não foi possível enviar o e-mail de recuperação.'));
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setEmail('');
    setMessage('');
    setError('');
    onClose();
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Esqueci minha senha"
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Fechar
          </button>
          <button type="submit" form="forgot-password-form" className="btn btn-primary" disabled={loading || !email.trim()}>
            {loading ? 'Enviando...' : 'Enviar link'}
          </button>
        </>
      }
    >
      <form id="forgot-password-form" className="modal-form forgot-password-form" onSubmit={handleSubmit}>
        <p className="forgot-password-lead">
          Informe o e-mail cadastrado no sistema. Enviaremos um link para redefinir sua senha (válido por 2 horas).
        </p>
        <div className="form-group">
          <label htmlFor="forgot-email">E-mail</label>
          <input
            id="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            required
            autoComplete="email"
          />
        </div>
        {message && <p className="success-message">{message}</p>}
        {error && <p className="error-message">{error}</p>}
      </form>
    </FormModal>
  );
};

export default ForgotPasswordModal;
