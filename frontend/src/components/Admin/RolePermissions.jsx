import { useState, useEffect } from 'react';
import { adminAPI, usersAPI } from '../../services/api';
import { PERMISSION_GROUPS, PERMISSION_LABELS, DEFAULT_ROLE_PERMISSIONS } from '../../utils/permissions';
import Avatar from '../common/Avatar';
import Modal from '../common/Modal';
import { FiSave, FiRefreshCw, FiUser, FiShield, FiChevronDown, FiLock } from 'react-icons/fi';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const ROLES = ['alumno', 'auxiliar', 'admin'];
const ROLE_LABELS = { alumno: '📚 Alumno', auxiliar: '🎓 Auxiliar', admin: '🛡 Administrador' };
const ROLE_COLORS = { admin: 'text-red-600', auxiliar: 'text-blue-600', alumno: 'text-green-600' };

export default function RolePermissions() {
  const [activeTab, setActiveTab] = useState('roles'); // 'roles' | 'users'
  const [selectedRole, setSelectedRole] = useState('alumno');
  const [rolePerms, setRolePerms] = useState({});
  const [loadingRole, setLoadingRole] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openGroups, setOpenGroups] = useState({});
  // User permissions
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [userPerms, setUserPerms] = useState([]);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    loadRolePermissions(selectedRole);
  }, [selectedRole]);

  const loadRolePermissions = async (role) => {
    setLoadingRole(true);
    try {
      const { data } = await adminAPI.getRolePermissions(role);
      setRolePerms(prev => ({ ...prev, [role]: data.permissions || [] }));
    } catch {
      setRolePerms(prev => ({
        ...prev,
        [role]: [...(DEFAULT_ROLE_PERMISSIONS[role] || [])],
      }));
    }
    setLoadingRole(false);
  };

  const selectRole = (role) => {
    setSelectedRole(role);
  };

  useEffect(() => {
    if (activeTab === 'users') loadUsers();
  }, [activeTab, userSearch]);

  const loadUsers = async () => {
    try {
      const { data } = await adminAPI.getUsers({ search: userSearch, limit: 50 });
      setUsers(data.users);
    } catch {}
  };

  const togglePerm = (perm) => {
    setRolePerms(prev => {
      const current = prev[selectedRole] || [];
      const updated = current.includes(perm) ? current.filter(p => p !== perm) : [...current, perm];
      return { ...prev, [selectedRole]: updated };
    });
  };

  const toggleUserPerm = (perm) => {
    setUserPerms(prev =>
      prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]
    );
  };

  const saveRolePerms = async () => {
    setSaving(true);
    try {
      await adminAPI.updateRolePermissions(selectedRole, rolePerms[selectedRole]);
      toast.success(`Permisos del rol "${selectedRole}" guardados`);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error al guardar');
    }
    setSaving(false);
  };

  const saveUserPerms = async () => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      await adminAPI.updateUserPermissions(selectedUser._id, userPerms);
      toast.success(`Permisos de ${selectedUser.fullName} guardados`);
    } catch { toast.error('Error al guardar'); }
    setSaving(false);
  };

  const selectUser = (u) => {
    setSelectedUser(u);
    setUserPerms([...(u.permissions || [])]);
  };

  const resetToDefault = () => {
    setRolePerms(prev => ({
      ...prev,
      [selectedRole]: [...(DEFAULT_ROLE_PERMISSIONS[selectedRole] || [])],
    }));
    toast('Permisos restablecidos al valor por defecto', { icon: '🔄' });
  };

  const toggleGroup = (g) => setOpenGroups(prev => ({ ...prev, [g]: !prev[g] }));

  const handleChangePassword = async () => {
    if (!newPassword || !confirmPassword) {
      toast.error('Ingresa la nueva contraseña y confirmación');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    setChangingPassword(true);
    try {
      await adminAPI.resetPassword(selectedUser._id, newPassword);
      toast.success('Contraseña actualizada exitosamente');
      setShowPasswordModal(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error al cambiar contraseña');
    }
    setChangingPassword(false);
  };

  const PermissionsMatrix = ({ perms, onToggle, disabled }) => (
    <div className="space-y-3">
      {Object.entries(PERMISSION_GROUPS).map(([group, groupPerms]) => {
        const isOpen = openGroups[group] !== false;
        const enabledCount = groupPerms.filter(p => perms.includes(p)).length;
        return (
          <div key={group} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <button
              onClick={() => toggleGroup(group)}
              className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="font-semibold text-gray-700 text-sm">{group}</span>
                <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">
                  {enabledCount}/{groupPerms.length}
                </span>
              </div>
              <FiChevronDown className={clsx('text-gray-400 transition-transform', !isOpen && 'rotate-180')} />
            </button>
            {isOpen && (
              <div className="border-t px-4 py-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {groupPerms.map(perm => (
                  <label key={perm} className="flex items-center gap-2 py-1.5 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={perms.includes(perm)}
                      onChange={() => !disabled && onToggle(perm)}
                      disabled={disabled}
                      className="accent-primary-600 w-4 h-4"
                    />
                    <span className={clsx('text-sm', perms.includes(perm) ? 'text-gray-800' : 'text-gray-400')}>
                      {PERMISSION_LABELS[perm] || perm}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-sm border border-gray-100 w-fit">
        <button
          onClick={() => setActiveTab('roles')}
          className={clsx('flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors',
            activeTab === 'roles' ? 'bg-primary-700 text-white' : 'text-gray-600 hover:bg-gray-50')}
        >
          <FiShield size={15} /> Permisos por Rol
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={clsx('flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors',
            activeTab === 'users' ? 'bg-primary-700 text-white' : 'text-gray-600 hover:bg-gray-50')}
        >
          <FiUser size={15} /> Permisos por Usuario
        </button>
      </div>

      {activeTab === 'roles' && (
        <div className="space-y-4">
          {/* Selector de rol */}
          <div className="flex gap-3">
            {ROLES.map(role => (
              <button
                key={role}
                onClick={() => selectRole(role)}
                className={clsx('flex-1 py-3 rounded-xl border-2 text-sm font-semibold transition-all',
                  selectedRole === role
                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                    : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
                )}
              >
                <span className={ROLE_COLORS[role]}>{ROLE_LABELS[role]}</span>
              </button>
            ))}
          </div>

          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-500">
              {loadingRole ? 'Cargando...' : `${rolePerms[selectedRole]?.length || 0} permisos activos para`} <strong>{selectedRole}</strong>
            </p>
            <div className="flex gap-2">
              <button onClick={resetToDefault} className="flex items-center gap-1 text-gray-500 hover:text-gray-700 text-sm border border-gray-200 px-3 py-1.5 rounded-xl hover:bg-gray-50">
                <FiRefreshCw size={13} /> Restaurar
              </button>
              <button onClick={saveRolePerms} disabled={saving} className="flex items-center gap-1 bg-primary-700 text-white text-sm px-4 py-1.5 rounded-xl hover:bg-primary-800 disabled:opacity-50">
                <FiSave size={13} /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>

          <PermissionsMatrix
            perms={rolePerms[selectedRole] || []}
            onToggle={togglePerm}
            disabled={selectedRole === 'admin'}
          />
          {selectedRole === 'admin' && (
            <p className="text-sm text-gray-400 text-center py-2">El administrador siempre tiene todos los permisos</p>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="flex gap-4">
          {/* Lista de usuarios */}
          <div className="w-64 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
            <div className="p-3 border-b">
              <input
                type="text"
                placeholder="Buscar usuario..."
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin max-h-[500px]">
              {users.map(u => (
                <button key={u._id} onClick={() => selectUser(u)}
                  className={clsx('w-full flex items-center gap-2 p-3 hover:bg-gray-50 text-left border-b border-gray-50 transition-colors',
                    selectedUser?._id === u._id && 'bg-primary-50 border-l-4 border-l-primary-600'
                  )}>
                  <Avatar src={u.avatar} name={u.fullName} size="xs" online={u.status === 'online'} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">{u.fullName}</p>
                    <p className="text-xs text-gray-400">{u.role}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Permisos del usuario */}
          <div className="flex-1 space-y-4">
            {!selectedUser ? (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center text-gray-400">
                <FiUser className="text-5xl mx-auto mb-3 opacity-30" />
                <p>Selecciona un usuario</p>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar src={selectedUser.avatar} name={selectedUser.fullName} size="sm" />
                    <div>
                      <p className="font-semibold text-gray-800">{selectedUser.fullName}</p>
                      <p className="text-xs text-gray-400">@{selectedUser.username} • {selectedUser.role}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setShowPasswordModal(true)} className="flex items-center gap-1 text-gray-600 border border-gray-200 text-sm px-3 py-2 rounded-xl hover:bg-gray-50">
                      <FiLock size={13} /> Cambiar contraseña
                    </button>
                    <button onClick={saveUserPerms} disabled={saving} className="flex items-center gap-1 bg-primary-700 text-white text-sm px-4 py-2 rounded-xl hover:bg-primary-800 disabled:opacity-50">
                      <FiSave size={13} /> {saving ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
                <p className="text-sm text-gray-500">{userPerms.length} permisos activos</p>
                <PermissionsMatrix perms={userPerms} onToggle={toggleUserPerm} disabled={selectedUser.role === 'admin'} />
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal para cambiar contraseña */}
      <Modal isOpen={showPasswordModal} onClose={() => setShowPasswordModal(false)} title="Cambiar contraseña">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Nueva contraseña para <strong>{selectedUser?.fullName}</strong>
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nueva contraseña</label>
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirmar contraseña</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              placeholder="Repite la contraseña"
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setShowPasswordModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-xl">Cancelar</button>
            <button onClick={handleChangePassword} disabled={changingPassword} className="px-4 py-2 text-sm bg-primary-700 text-white rounded-xl hover:bg-primary-800 disabled:opacity-50">
              {changingPassword ? 'Cambiando...' : 'Cambiar contraseña'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
