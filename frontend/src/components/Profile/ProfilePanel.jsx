import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { authAPI } from '../../services/api';
import Avatar from '../common/Avatar';
import { FiArrowLeft, FiCamera, FiEdit2, FiSave, FiLock, FiBell, FiMoon, FiSun, FiMonitor, FiSmartphone, FiTablet, FiTrash2, FiWifi, FiVolume2, FiCheckSquare, FiEye } from 'react-icons/fi';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const STATUSES = [
  { value: 'online', label: 'Disponible', color: 'text-green-500' },
  { value: 'away', label: 'Ausente', color: 'text-yellow-500' },
  { value: 'busy', label: 'Ocupado', color: 'text-red-500' },
];

export default function ProfilePanel({ onClose }) {
  const { user, updateUser, hasPermission, logout } = useAuth();
  const { socket } = useSocket();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');
  const [showPassForm, setShowPassForm] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [activeSection, setActiveSection] = useState('profile');
  const [devices, setDevices] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(null);
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);

  const handleAvatarChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!hasPermission('change_avatar')) return toast.error('No permitido');
    setShowAvatarMenu(false);
    const formData = new FormData();
    formData.append('avatar', file);
    try {
      const { data } = await authAPI.updateAvatar(formData, (percent) => setAvatarProgress(percent));
      updateUser({ avatar: data.avatar });
      toast.success('Foto actualizada');
    } catch { toast.error('Error al actualizar foto'); }
    setAvatarProgress(null);
  };

  const handleSaveProfile = async () => {
    setLoading(true);
    try {
      const { data } = await authAPI.updateProfile({ fullName, statusMessage });
      updateUser(data);
      toast.success('Perfil actualizado');
      setEditing(false);
    } catch { toast.error('Error al actualizar perfil'); } finally { setLoading(false); }
  };

  const handleChangePassword = async () => {
    if (passwords.new !== passwords.confirm) return toast.error('Las contraseñas no coinciden');
    if (passwords.new.length < 6) return toast.error('La contraseña debe tener al menos 6 caracteres');
    setLoading(true);
    try {
      await authAPI.changePassword({ currentPassword: passwords.current, newPassword: passwords.new });
      toast.success('Contraseña cambiada');
      setPasswords({ current: '', new: '', confirm: '' });
      setShowPassForm(false);
    } catch (e) { toast.error(e.response?.data?.message || 'Error'); } finally { setLoading(false); }
  };

  const handleSettingChange = async (key, value) => {
    try {
      await authAPI.updateProfile({ settings: { [key]: value } });
      updateUser({ settings: { ...user.settings, [key]: value } });
    } catch {}
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await authAPI.updateProfile({ status: newStatus });
      updateUser({ status: newStatus });
      socket?.emit('status:update', { status: newStatus });
    } catch {}
  };

  useEffect(() => {
    if (activeSection !== 'devices') return;
    setLoadingDevices(true);
    authAPI.getDevices().then(({ data }) => setDevices(data)).catch(() => {}).finally(() => setLoadingDevices(false));
  }, [activeSection]);

  const handleLogoutDevice = async (deviceId, isCurrent) => {
    if (!window.confirm('¿Cerrar sesión en este dispositivo?')) return;
    try {
      await authAPI.deleteDevice(deviceId);
      setDevices(prev => prev.filter(d => d.deviceId !== deviceId));
      if (isCurrent) logout();
    } catch { toast.error('Error al cerrar sesión'); }
  };

  return (
    <div
      className="absolute inset-0 bg-white z-50 flex flex-col"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
    >
      {/* Header */}
      <div
        className="px-4 border-b flex items-center gap-3 bg-white"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: '12px' }}
      >
        <button onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800">
          <FiArrowLeft size={22} />
        </button>
        <h2 className="text-gray-800 font-semibold">Mi Perfil</h2>
      </div>

      {/* Tabs */}
      <div className="flex border-b">
        {[
          { id: 'profile', label: 'Perfil' },
          { id: 'settings', label: 'Configuración' },
          { id: 'security', label: 'Seguridad' },
          { id: 'devices', label: 'Dispositivos' },
        ].filter(tab => tab.id !== 'security' || hasPermission('change_own_password')).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSection(tab.id)}
            className={clsx('flex-1 py-3 text-sm font-medium transition-colors',
              activeSection === tab.id ? 'text-primary-600 border-b-2 border-primary-600' : 'text-gray-500'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {activeSection === 'profile' && (
          <div className="p-6 space-y-5">
            {/* Avatar */}
            <div className="flex flex-col items-center">
              <div className="relative">
                {avatarProgress !== null ? (
                  <div className="w-24 h-24 rounded-full bg-gray-100 flex flex-col items-center justify-center border-2 border-primary-200">
                    <svg className="w-8 h-8 animate-spin text-primary-600 mb-1" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span className="text-xs text-primary-600 font-medium">{avatarProgress}%</span>
                  </div>
                ) : (
                  <Avatar src={user?.avatar} name={user?.fullName} size="xl" />
                )}
                {hasPermission('change_avatar') && avatarProgress === null && (
                  <button
                    onClick={() => setShowAvatarMenu(m => !m)}
                    className="absolute bottom-1 right-1 bg-primary-600 rounded-full p-2 hover:bg-primary-700 focus:outline-none"
                  >
                    <FiCamera className="text-white text-sm" />
                  </button>
                )}
              </div>
              {showAvatarMenu && hasPermission('change_avatar') && (
                <div className="flex gap-2 mt-3">
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-primary-50 border border-primary-200 rounded-lg text-xs text-primary-700 cursor-pointer hover:bg-primary-100">
                    <FiCamera size={13} />
                    Tomar foto
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleAvatarChange} />
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700 cursor-pointer hover:bg-gray-100">
                    <FiCamera size={13} />
                    Galería
                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                  </label>
                  <button onClick={() => setShowAvatarMenu(false)} className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-400 hover:bg-gray-100">
                    ✕
                  </button>
                </div>
              )}

              {/* Estado */}
              <div className="flex gap-2 mt-3">
                {STATUSES.map(s => (
                  <button
                    key={s.value}
                    onClick={() => handleStatusChange(s.value)}
                    className={clsx('flex items-center gap-1 px-2 py-1 rounded-full text-xs border transition-colors',
                      user?.status === s.value ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                    )}
                  >
                    <span className={`inline-block w-2 h-2 rounded-full ${s.color.replace('text-', 'bg-')}`} />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Info del usuario */}
            <div className="bg-gray-50 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-700">Información personal</h3>
                <button onClick={() => setEditing(!editing)} className="text-primary-600 text-sm flex items-center gap-1">
                  {editing ? <><FiSave size={14} /></> : <><FiEdit2 size={14} /> Editar</>}
                </button>
              </div>

              {editing ? (
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-gray-500">Nombre completo</label>
                    <input value={fullName} onChange={e => setFullName(e.target.value)}
                      className="w-full border rounded-lg px-3 py-1.5 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-primary-400" />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">Mensaje de estado</label>
                    <input value={statusMessage} onChange={e => setStatusMessage(e.target.value)}
                      placeholder="Disponible para estudiar..."
                      maxLength={100}
                      className="w-full border rounded-lg px-3 py-1.5 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-primary-400" />
                  </div>
                  <button onClick={handleSaveProfile} disabled={loading}
                    className="w-full py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50">
                    {loading ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-xs text-gray-400">Nombre</p>
                    <p className="text-sm font-medium text-gray-800">{user?.fullName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Estado</p>
                    <p className="text-sm text-gray-800 flex items-center gap-1.5">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${user?.status === 'online' ? 'bg-green-500' : user?.status === 'away' ? 'bg-yellow-500' : user?.status === 'busy' ? 'bg-red-500' : 'bg-gray-400'}`} />
                      {user?.status === 'online' ? 'En línea' : user?.status === 'away' ? 'Ausente' : user?.status === 'busy' ? 'Ocupado' : 'Desconectado'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Email</p>
                    <p className="text-sm text-gray-800">{user?.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">Rol</p>
                    <p className="text-sm font-medium capitalize text-primary-700">{user?.role}</p>
                  </div>
                  {user?.statusMessage && (
                    <div>
                      <p className="text-xs text-gray-400">Estado</p>
                      <p className="text-sm text-gray-800">"{user.statusMessage}"</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {activeSection === 'settings' && (
          <div className="p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Preferencias</h3>

            {[
              { key: 'notifications', label: 'Notificaciones', icon: FiBell },
              { key: 'soundEnabled', label: 'Sonidos', icon: FiVolume2 },
              { key: 'showReadReceipts', label: 'Confirmaciones de lectura', icon: FiCheckSquare },
              { key: 'showOnlineStatus', label: 'Mostrar estado en línea', icon: FiEye },
            ].map(({ key, label, icon: Icon }) => (
              <div key={key} className="flex items-center justify-between py-3 border-b">
                <span className="text-sm text-gray-700">{label}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={user?.settings?.[key] !== false}
                    onChange={e => handleSettingChange(key, e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600" />
                </label>
              </div>
            ))}

            <div className="flex items-center justify-between py-3">
              <span className="text-sm text-gray-700">Tema</span>
              <div className="flex gap-2">
                {[{ v: 'light', label: 'Claro', icon: FiSun }, { v: 'dark', label: 'Oscuro', icon: FiMoon }].map(({ v, label, icon: Icon }) => (
                  <button key={v} onClick={() => handleSettingChange('theme', v)}
                    className={clsx('flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border transition-colors',
                      user?.settings?.theme === v ? 'bg-primary-600 text-white border-primary-600' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    )}>
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeSection === 'devices' && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-700">Sesiones activas</h3>
              <span className="text-xs text-gray-400">{devices.filter(d => d.linkedByQR).length}/4 webs</span>
            </div>

            {loadingDevices ? (
              <div className="flex justify-center py-8">
                <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : devices.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No hay sesiones web activas</p>
            ) : (
              <div className="space-y-3">
                {devices.map(device => (
                  <div key={device.deviceId} className={`bg-gray-50 rounded-xl p-4 border ${device.isCurrent ? 'border-primary-300' : 'border-gray-100'}`}>
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-lg ${device.isCurrent ? 'bg-primary-100' : 'bg-gray-100'}`}>
                        {device.deviceType === 'mobile'
                          ? <FiSmartphone className={device.isCurrent ? 'text-primary-600' : 'text-gray-500'} size={20} />
                          : device.deviceType === 'tablet'
                            ? <FiTablet className={device.isCurrent ? 'text-primary-600' : 'text-gray-500'} size={20} />
                            : <FiMonitor className={device.isCurrent ? 'text-primary-600' : 'text-gray-500'} size={20} />
                        }
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-gray-800 text-sm truncate">{device.deviceName}</p>
                          {device.isCurrent && <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full font-medium">Esta sesión</span>}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">{device.browser} · {device.os}</p>
                        <div className="flex items-center gap-1 mt-1">
                          <FiWifi size={10} className="text-gray-400" />
                          <p className="text-xs text-gray-400">
                            Última vez: {device.lastSeen ? new Date(device.lastSeen).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : 'Desconocido'}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleLogoutDevice(device.deviceId, device.isCurrent)}
                        className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Cerrar sesión en este dispositivo"
                      >
                        <FiTrash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-gray-400 text-center">Máximo 4 sesiones web vinculadas por QR</p>
          </div>
        )}

        {activeSection === 'security' && hasPermission('change_own_password') && (
          <div className="p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Seguridad</h3>

            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="font-medium text-gray-700 flex items-center gap-2"><FiLock /> Contraseña</p>
                <button onClick={() => setShowPassForm(!showPassForm)} className="text-primary-600 text-sm">
                  {showPassForm ? 'Cancelar' : 'Cambiar'}
                </button>
              </div>

              {showPassForm && (
                <div className="space-y-2">
                  {['current', 'new', 'confirm'].map(field => (
                    <input
                      key={field}
                      type="password"
                      placeholder={field === 'current' ? 'Contraseña actual' : field === 'new' ? 'Nueva contraseña' : 'Confirmar nueva'}
                      value={passwords[field]}
                      onChange={e => setPasswords(p => ({ ...p, [field]: e.target.value }))}
                      className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                  ))}
                  <button onClick={handleChangePassword} disabled={loading}
                    className="w-full py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50">
                    {loading ? 'Actualizando...' : 'Actualizar contraseña'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
