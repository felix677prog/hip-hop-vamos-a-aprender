import React from 'react';
import {
  Home,
  BookOpenCheck,
  ScanLine,
  Users,
  Bell,
  RefreshCw,
  LogOut,
  Palette,
  Moon,
  Sun,
  ArrowLeftRight,
} from 'lucide-react';
import type { NavTab } from '../types';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  userName: string;
  userPhoto: string;
  alertCount: number;
  pendingCount: number;
  isSyncing: boolean;
  isSwitchingAccount: boolean;
  onSync: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'tareas', label: 'Tareas', icon: BookOpenCheck },
  { id: 'escaner', label: 'Escáner', icon: ScanLine },
  { id: 'equipos', label: 'Equipos', icon: Users },
  { id: 'alertas', label: 'Alertas', icon: Bell },
  { id: 'personalizar', label: 'Estilo', icon: Palette },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onSelectTab,
  userName,
  userPhoto,
  alertCount,
  pendingCount,
  isSyncing,
  isSwitchingAccount,
  onSync,
  onSwitchAccount,
  onLogout,
}) => {
  const { appearance, toggleTheme } = usePersonalization();

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-hairline bg-surface/92 backdrop-blur-md h-screen sticky top-0 z-20">
        <div className="px-5 h-16 flex items-center gap-3 border-b border-hairline">
          <MascotAvatar mood="wave" size="sm" />
          <div className="min-w-0">
            <span className="font-display text-sm font-bold tracking-tight text-ink block leading-tight truncate">
              Hip-hop vamos
            </span>
            <span className="text-[11px] text-muted block leading-tight">
              a aprender · Beta
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'tareas' && pendingCount > 0
                ? pendingCount
                : item.id === 'alertas' && alertCount > 0
                ? alertCount
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-brand-soft text-brand font-semibold'
                    : 'text-muted hover:text-ink hover:bg-canvas'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.id === 'personalizar' ? 'Personalizar' : item.label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      item.id === 'alertas' ? 'text-alert font-semibold' : 'text-muted'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-hairline space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink bg-canvas border border-hairline rounded-lg hover:bg-surface transition-colors whitespace-nowrap"
            >
              {appearance.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-alert" />
                  Claro
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-brand" />
                  Oscuro
                </>
              )}
            </button>
            <PWAInstallButton compact className="flex-1" />
          </div>

          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-ink bg-canvas border border-hairline rounded-lg hover:bg-surface transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Sincronizando...' : 'Sincronizar Classroom'}
          </button>

          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={isSwitchingAccount}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-muted bg-canvas/60 border border-hairline rounded-lg hover:text-ink hover:bg-surface transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {isSwitchingAccount ? 'Cambiando cuenta...' : 'Cambiar de cuenta'}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {userPhoto ? (
                <img
                  src={userPhoto}
                  alt={userName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-hairline shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-brand-soft text-brand text-xs font-bold flex items-center justify-center shrink-0">
                  {userName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="text-sm font-medium text-ink truncate">{userName}</span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="p-2 text-muted hover:text-danger rounded-lg hover:bg-danger-soft transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile bottom tab bar (keeps <= 15% viewport height) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-hairline flex items-center justify-around px-1 h-16"
        aria-label="Navegación móvil"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 min-w-[52px] rounded-lg transition-colors whitespace-nowrap ${
                active ? 'text-brand font-semibold' : 'text-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px]">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
