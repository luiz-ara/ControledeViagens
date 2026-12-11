import React from 'react';

export type SidebarIconVariant =
  | 'indigo'
  | 'emerald'
  | 'violet'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'slate';

interface SidebarIconProps {
  children: React.ReactNode;
  variant?: SidebarIconVariant;
}

const SidebarIcon: React.FC<SidebarIconProps> = ({ children, variant = 'indigo' }) => (
  <span className={`sidebar-icon-badge sidebar-icon-badge--${variant}`} aria-hidden>
    {children}
  </span>
);

export default SidebarIcon;
