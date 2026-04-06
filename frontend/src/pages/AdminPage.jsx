import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import UserManagement from '../components/Admin/UserManagement';
import RolePermissions from '../components/Admin/RolePermissions';
import SystemSettings from '../components/Admin/SystemSettings';
import AdminStats from '../components/Admin/AdminStats';
import ApiKeysPanel from '../components/Admin/ApiKeysPanel';
import AuditLogs from '../components/Admin/AuditLogs';
import Avatar from '../components/common/Avatar';
import {
  FiUsers, FiShield, FiSettings, FiHome, FiArrowLeft,
  FiActivity, FiKey, FiFileText, FiMenu, FiX
} from 'react-icons/fi';
import clsx from 'clsx';

const MENU = [
  { id: 'stats', label: 'Dashboard', icon: FiHome, perm: 'view_admin_panel' },
  { id: 'users', label: 'Usuarios', icon: FiUsers, perm: 'manage_users' },
  { id: 'roles', label: 'Roles & Permisos', icon: FiShield, perm: 'manage_permissions' },
  { id: 'settings', label: 'Configuración', icon: FiSettings, perm: 'manage_settings' },
  { id: 'api', label: 'API Externa', icon: FiKey, perm: 'use_api' },
  { id: 'audit', label: 'Auditoría', icon: FiFileText, perm: 'view_audit_logs' },
];

export default function AdminPage() {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [active, setActive] = useState('stats');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth >= 768);

  const availableMenu = MENU.filter(item => hasPermission(item.perm));

  const renderContent = () => {
    switch (active) {
      case 'stats': return <AdminStats />;
      case 'users': return <UserManagement />;
      case 'roles': return <RolePermissions />;
      case 'settings': return <SystemSettings />;
      case 'api': return <ApiKeysPanel />;
      case 'audit': return <AuditLogs />;
      default: return <AdminStats />;
    }
  };

  const activeItem = availableMenu.find(m => m.id === active);

  const handleNavClick = (id) => {
    setActive(id);
    // En móvil cerrar sidebar al seleccionar sección
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  return (
    <div className="flex h-screen-safe bg-gray-100 overflow-hidden">
      {/* Backdrop móvil */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={clsx(
        'bg-primary-900 flex flex-col transition-all duration-300 z-50',
        // Móvil: overlay fijo
        'fixed inset-y-0 left-0 md:static md:inset-y-auto md:left-auto',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        // Desktop: ancho normal / colapsado
        'w-64 md:w-auto',
        sidebarOpen ? 'md:w-64' : 'md:w-16'
      )}>
        {/* Logo */}
        <div
          className="px-4 border-b border-primary-800 flex items-center gap-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 16px)', paddingBottom: '16px' }}
        >
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-gray-300 hover:text-white p-1 rounded-lg flex-shrink-0"
          >
            {sidebarOpen ? <FiX size={20} /> : <FiMenu size={20} />}
          </button>
          {sidebarOpen && (
            <div className="min-w-0">
              <h1 className="text-white font-bold text-base">ChatV3 Admin</h1>
              <p className="text-primary-300 text-xs">Panel de Control</p>
            </div>
          )}
        </div>

        {/* Menu items */}
        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
          {availableMenu.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={clsx(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-sm',
                  active === item.id
                    ? 'bg-white bg-opacity-20 text-white font-medium'
                    : 'text-gray-300 hover:bg-white hover:bg-opacity-10 hover:text-white'
                )}
                title={!sidebarOpen ? item.label : ''}
              >
                <Icon size={18} className="flex-shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* User info */}
        <div
          className={clsx(
            'border-t border-primary-800 p-3 flex items-center',
            sidebarOpen ? 'gap-3' : 'justify-center'
          )}
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
        >
          <Avatar src={user?.avatar} name={user?.fullName} size="sm" />
          {sidebarOpen && (
            <div className="min-w-0 flex-1">
              <p className="text-white text-xs font-medium truncate">{user?.fullName}</p>
              <p className="text-primary-300 text-xs capitalize">{user?.role}</p>
            </div>
          )}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top bar */}
        <div
          className="bg-white border-b px-4 md:px-6 flex items-center justify-between shadow-sm"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)', paddingBottom: '12px' }}
        >
          <div className="flex items-center gap-3">
            {/* Botón hamburguesa en móvil */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
            >
              <FiMenu size={20} />
            </button>
            <h2 className="text-base md:text-lg font-semibold text-gray-800 truncate">{activeItem?.label}</h2>
          </div>
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1 md:gap-2 text-sm text-primary-600 hover:text-primary-700 font-medium flex-shrink-0"
          >
            <FiArrowLeft size={16} />
            <span className="hidden sm:inline">Volver al Chat</span>
          </button>
        </div>

        {/* Content */}
        <div
          className="flex-1 overflow-auto p-3 md:p-6"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
        >
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
