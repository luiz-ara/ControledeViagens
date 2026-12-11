import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuBell, LuBookOpen, LuCheck, LuSparkles } from 'react-icons/lu';
import { APP_VERSION } from '../../constants';
import './NotificationsDropdown.css';

import { API_ENDPOINTS } from '../../config';

const READ_IDS_KEY = `notificationsReadIds_v${APP_VERSION}`;
const ACK_PENDING_KEY = 'notificationsAckPending';

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  to: string;
  icon: React.ReactNode;
}

const DEFAULT_ITEMS: NotificationItem[] = [
  {
    id: 'novidades',
    title: 'Novidades do sistema',
    description: `Confira as melhorias da versão ${APP_VERSION}`,
    to: '/novidades',
    icon: <LuSparkles aria-hidden />,
  },
  {
    id: 'manual',
    title: 'Manual do usuário',
    description: 'Documentação e dicas de uso',
    to: '/manual',
    icon: <LuBookOpen aria-hidden />,
  },
];

function loadReadIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function loadAckPending(): number {
  try {
    const raw = localStorage.getItem(ACK_PENDING_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? num : -1;
  } catch {
    return -1;
  }
}

const NotificationsDropdown: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  const [ackPending, setAckPending] = useState<number>(loadAckPending);
  const [pendingCount, setPendingCount] = useState(0);
  const [feedback, setFeedback] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');

  const fetchPending = useCallback(async () => {
    if (!token) return;
    try {
      const configRes = await fetch(API_ENDPOINTS.config, { headers: { Authorization: `Bearer ${token}` } });
      if (configRes.ok) {
        const configData = await configRes.json();
        const enabled = configData.travelApprovalEnabled ?? configData.TravelApprovalEnabled ?? true;
        if (!enabled) {
          setPendingCount(0);
          return;
        }
      }
      const res = await fetch(`${API_ENDPOINTS.travels}/pending-count`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const nextCount = Number(data.count || 0);
        setPendingCount(nextCount);
        // Se surgirem novas aprovações além do reconhecido, volta a alertar
        setAckPending((prevAck) => {
          if (prevAck > nextCount) {
            try {
              localStorage.setItem(ACK_PENDING_KEY, String(nextCount));
            } catch {
              /* ignore */
            }
            return nextCount;
          }
          return prevAck;
        });
      }
    } catch {
      /* ignore */
    }
  }, [token]);

  useEffect(() => {
    setReadIds(loadReadIds());
    setAckPending(loadAckPending());
    fetchPending();

    window.addEventListener('travel-status-changed', fetchPending);
    window.addEventListener('config-updated', fetchPending);
    const interval = setInterval(fetchPending, 20000);

    return () => {
      window.removeEventListener('travel-status-changed', fetchPending);
      window.removeEventListener('config-updated', fetchPending);
      clearInterval(interval);
    };
  }, [fetchPending]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const isPendingUnread = pendingCount > 0 && pendingCount > ackPending;
  const unreadStaticItems = DEFAULT_ITEMS.filter((item) => !readIds.includes(item.id));
  const hasUnread = isPendingUnread || unreadStaticItems.length > 0;

  const markItemRead = (id: string) => {
    if (id === 'pending-approval') {
      try {
        localStorage.setItem(ACK_PENDING_KEY, String(pendingCount));
      } catch {
        /* ignore */
      }
      setAckPending(pendingCount);
      return;
    }
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(READ_IDS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const markAllRead = () => {
    const allIds = DEFAULT_ITEMS.map((item) => item.id);
    try {
      localStorage.setItem(READ_IDS_KEY, JSON.stringify(allIds));
      localStorage.setItem(ACK_PENDING_KEY, String(pendingCount));
    } catch {
      /* ignore */
    }
    setReadIds(allIds);
    setAckPending(pendingCount);
    setFeedback('Todas as notificações foram marcadas como lidas.');
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleOpen = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setFeedback('');
      fetchPending();
    }
  };

  return (
    <div className="notifications-dropdown" ref={rootRef}>
      <button
        type="button"
        className="page-header-icon-btn page-header-icon-btn--notify"
        onClick={handleOpen}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Notificações"
        title="Notificações"
      >
        <LuBell aria-hidden />
        {hasUnread && <span className="page-header-notify-dot" aria-hidden />}
      </button>
      {open && (
        <div className="notifications-panel" role="menu">
          <div className="notifications-panel-header">
            <strong>Notificações</strong>
            <button
              type="button"
              className="notifications-mark-read"
              onClick={markAllRead}
              disabled={!hasUnread}
            >
              {hasUnread ? (
                'Marcar lidas'
              ) : (
                <>
                  <LuCheck aria-hidden /> Tudo lido
                </>
              )}
            </button>
          </div>
          {feedback && (
            <div className="notifications-feedback" role="status">
              {feedback}
            </div>
          )}
          <ul className="notifications-list">
            {pendingCount > 0 && (
              <li>
                <Link
                  to="/travels?pending=true"
                  className={`notifications-item notification-item--pending-approval ${
                    isPendingUnread ? 'notifications-item--unread' : 'notifications-item--read'
                  }`}
                  role="menuitem"
                  onClick={() => {
                    markItemRead('pending-approval');
                    setOpen(false);
                  }}
                >
                  <span className="notifications-item-icon notifications-item-icon--danger">
                    <LuBell aria-hidden />
                  </span>
                  <span className="notifications-item-text">
                    <strong>Aprovações Pendentes</strong>
                    <small>
                      {pendingCount} {pendingCount === 1 ? 'viagem aguarda' : 'viagens aguardam'} sua aprovação.
                    </small>
                  </span>
                  {isPendingUnread && <span className="notifications-item-unread-dot" aria-label="Não lida" />}
                </Link>
              </li>
            )}
            {DEFAULT_ITEMS.map((item) => {
              const isRead = readIds.includes(item.id);
              return (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    className={`notifications-item ${isRead ? 'notifications-item--read' : 'notifications-item--unread'}`}
                    role="menuitem"
                    onClick={() => {
                      markItemRead(item.id);
                      setOpen(false);
                    }}
                  >
                    <span className="notifications-item-icon">{item.icon}</span>
                    <span className="notifications-item-text">
                      <strong>{item.title}</strong>
                      <small>{item.description}</small>
                    </span>
                    {!isRead && <span className="notifications-item-unread-dot" aria-label="Não lida" />}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="notifications-empty-hint">Mais alertas do sistema aparecerão aqui.</p>
        </div>
      )}
    </div>
  );
};

export default NotificationsDropdown;
