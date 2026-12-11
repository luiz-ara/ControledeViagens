import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuBookOpen, LuChevronDown, LuLifeBuoy, LuSparkles } from 'react-icons/lu';
import SidebarIcon from './SidebarIcon';
import './SidebarSupportMenu.css';

interface SidebarSupportMenuProps {
  onNavigate?: () => void;
}

const SidebarSupportMenu: React.FC<SidebarSupportMenuProps> = ({ onNavigate }) => {
  const [open, setOpen] = useState(false);

  return (
    <li className="sidebar-item sidebar-item--submenu">
      <button
        type="button"
        className="sidebar-button sidebar-link-with-icon sidebar-submenu-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <SidebarIcon variant="amber">
          <LuLifeBuoy />
        </SidebarIcon>
        <span>Suporte</span>
        <LuChevronDown className={`sidebar-submenu-chevron${open ? ' is-open' : ''}`} aria-hidden />
      </button>
      {open && (
        <ul className="sidebar-submenu">
          <li>
            <Link to="/manual" onClick={onNavigate} className="sidebar-submenu-link">
              <LuBookOpen aria-hidden />
              <span>Manual</span>
            </Link>
          </li>
          <li>
            <Link to="/novidades" onClick={onNavigate} className="sidebar-submenu-link">
              <LuSparkles aria-hidden />
              <span>Novidades</span>
            </Link>
          </li>
        </ul>
      )}
    </li>
  );
};

export default SidebarSupportMenu;
