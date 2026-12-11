import React, { useEffect, useRef, useState } from 'react';
import { LuCamera, LuKeyRound, LuLogOut, LuUserPen } from 'react-icons/lu';
import './SidebarProfileFooter.css';

interface SidebarProfileFooterProps {
  companyName?: string;
  onLogout: () => void;
  onChangePassword: () => void;
  onEditProfile: () => void;
}

function avatarStorageKey(): string {
  const userId = localStorage.getItem('userId') || 'default';
  return `userAvatar_${userId}`;
}

function displayName(): string {
  return (
    localStorage.getItem('displayUsername') ||
    localStorage.getItem('username') ||
    'admin'
  );
}

const SidebarProfileFooter: React.FC<SidebarProfileFooterProps> = ({
  companyName,
  onLogout,
  onChangePassword,
  onEditProfile,
}) => {
  const [open, setOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      setAvatarUrl(localStorage.getItem(avatarStorageKey()));
    } catch {
      setAvatarUrl(null);
    }
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const initials =
    displayName()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'U';

  const subtitle = companyName?.trim() || 'Controle de Viagens';

  const onPickPhoto = () => {
    setOpen(false);
    fileRef.current?.click();
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file?.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      try {
        localStorage.setItem(avatarStorageKey(), dataUrl);
        setAvatarUrl(dataUrl);
      } catch {
        window.alert('Não foi possível salvar a foto. Tente uma imagem menor.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="sidebar-profile-footer" ref={menuRef}>
      <button
        type="button"
        className="sidebar-profile-footer-main"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="sidebar-profile-avatar">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" />
          ) : (
            <span className="sidebar-profile-initials">{initials}</span>
          )}
        </span>
        <span className="sidebar-profile-info">
          <strong>{displayName()}</strong>
          <small>{subtitle}</small>
        </span>
      </button>
      <button
        type="button"
        className="sidebar-profile-logout"
        onClick={onLogout}
        title="Sair"
        aria-label="Sair"
      >
        <LuLogOut aria-hidden />
      </button>

      {open && (
        <div className="sidebar-profile-dropdown" role="menu">
          <button type="button" role="menuitem" onClick={onPickPhoto}>
            <LuCamera aria-hidden />
            {avatarUrl ? 'Alterar foto' : 'Adicionar foto'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEditProfile();
            }}
          >
            <LuUserPen aria-hidden />
            Editar usuário
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onChangePassword();
            }}
          >
            <LuKeyRound aria-hidden />
            Trocar senha
          </button>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sidebar-profile-file-input"
        onChange={onFileChange}
        aria-hidden
        tabIndex={-1}
      />
    </div>
  );
};

export default SidebarProfileFooter;
