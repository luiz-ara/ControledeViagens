import React, { useEffect, useRef, useState } from 'react';
import { LuCamera, LuKeyRound, LuUserPen } from 'react-icons/lu';
import './UserProfileMenu.css';

interface UserProfileMenuProps {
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
    'Usuário'
  );
}

const UserProfileMenu: React.FC<UserProfileMenuProps> = ({ onChangePassword, onEditProfile }) => {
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
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const initials = displayName()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'U';

  const onPickPhoto = () => fileRef.current?.click();

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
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

  const onEditUser = () => {
    setOpen(false);
    onEditProfile();
  };

  return (
    <li className="sidebar-item sidebar-profile-item">
      <div className="user-profile-menu" ref={menuRef}>
        <button
          type="button"
          className="user-profile-trigger"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <span className="user-profile-avatar" title="Minha conta">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" />
            ) : (
              <span className="user-profile-initials">{initials}</span>
            )}
            <span className="user-profile-camera" aria-hidden>
              <LuCamera />
            </span>
          </span>
          <span className="user-profile-label">
            <strong>{displayName()}</strong>
            <small>Minha conta</small>
          </span>
        </button>

        {open && (
          <div className="user-profile-menu-dropdown" role="menu">
            <button type="button" role="menuitem" onClick={onPickPhoto}>
              <LuCamera aria-hidden />
              {avatarUrl ? 'Alterar foto' : 'Adicionar foto'}
            </button>
            <button type="button" role="menuitem" onClick={onEditUser}>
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
          className="user-profile-file-input"
          onChange={onFileChange}
          aria-hidden
          tabIndex={-1}
        />
      </div>
    </li>
  );
};

export default UserProfileMenu;
