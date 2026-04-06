import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import Avatar from '../common/Avatar';
import Modal from '../common/Modal';
import {
  FiPlus, FiEdit2, FiTrash2, FiSearch,
  FiRefreshCw, FiLock, FiUnlock, FiShield
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const ROLES = ['alumno', 'auxiliar', 'admin'];
const ROLE_COLORS = {
  admin: 'bg-red-100 text-red-700',
  auxiliar: 'bg-blue-100 text-blue-700',
  alumno: 'bg-green-100 text-green-700',
};

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(null);
  const [showResetPass, setShowResetPass] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [form, setForm] = useState({ username: '', fullName: '', email: '', password: '', role: 'alumno' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadUsers();
  }, [page, search, roleFilter]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const { data } = await adminAPI.getUsers({ search, role: roleFilter, page, limit: 20 });
      setUsers(data.users);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  };

  const handleCreate = async () => {
    if (!form.username || !form.fullName || !form.email || !form.password) {
      return toast.error('Completa todos los campos');
    }
    setSaving(true);
    try {
      const { data } = await adminAPI.createUser(form);
      setUsers(prev => [data, ...prev]);
      setTotal(t => t + 1);
      toast.success(`Usuario "${data.username}" creado`);
      setShowCreate(false);
      setForm({ username: '', fullName: '', email: '', password: '', role: 'alumno' });
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error al crear usuario');
    }
    setSaving(false);
  };

  const handleUpdate = async () => {
    setSaving(true);
    try {
      const { data } = await adminAPI.updateUser(showEdit._id, {
        fullName: showEdit.fullName,
        email: showEdit.email,
        role: showEdit.role,
        isActive: showEdit.isActive,
      });
      setUsers(prev => prev.map(u => u._id === data._id ? data : u));
      toast.success('Usuario actualizado');
      setShowEdit(null);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error');
    }
    setSaving(false);
  };

  const handleToggleActive = async (user) => {
    try {
      const { data } = await adminAPI.updateUser(user._id, { isActive: !user.isActive });
      setUsers(prev => prev.map(u => u._id === data._id ? data : u));
      toast.success(data.isActive ? 'Usuario activado' : 'Usuario desactivado');
    } catch { toast.error('Error'); }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) return toast.error('Mínimo 6 caracteres');
    try {
      await adminAPI.resetPassword(showResetPass._id, newPassword);
      toast.success('Contraseña restablecida');
      setShowResetPass(null);
      setNewPassword('');
    } catch { toast.error('Error'); }
  };

  const LIMIT = 20;
  const pages = Math.ceil(total / LIMIT);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex gap-2 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
            <input
              type="text"
              placeholder="Buscar usuario..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <select
            value={roleFilter}
            onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option value="">Todos los roles</option>
            {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <button onClick={loadUsers} className="p-2 text-gray-500 hover:text-primary-600 border rounded-xl hover:bg-gray-50">
            <FiRefreshCw size={16} />
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-xl hover:bg-primary-800 text-sm font-medium shadow-sm"
          >
            <FiPlus size={16} /> Nuevo usuario
          </button>
        </div>
      </div>

      <p className="text-sm text-gray-500">{total} usuarios en total</p>

      {/* Tabla */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b text-gray-500 text-xs uppercase tracking-wide">
                <th className="text-left px-4 py-3">Usuario</th>
                <th className="text-left px-4 py-3">Email</th>
                <th className="text-left px-4 py-3">Rol</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-right px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="text-center py-12 text-gray-400">Cargando...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-12 text-gray-400">No se encontraron usuarios</td></tr>
              ) : users.map(user => (
                <tr key={user._id} className="border-b hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar src={user.avatar} name={user.fullName} size="sm" online={user.status === 'online'} />
                      <div>
                        <p className="font-semibold text-gray-800">{user.fullName}</p>
                        <p className="text-xs text-gray-400">@{user.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{user.email}</td>
                  <td className="px-4 py-3">
                    <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', ROLE_COLORS[user.role])}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={clsx('px-2 py-1 rounded-full text-xs font-medium',
                      user.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    )}>
                      {user.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setShowEdit({ ...user })} className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors" title="Editar">
                        <FiEdit2 size={14} />
                      </button>
                      <button onClick={() => setShowResetPass(user)} className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors" title="Restablecer contraseña">
                        <FiLock size={14} />
                      </button>
                      <button onClick={() => handleToggleActive(user)} className={clsx('p-1.5 rounded-lg transition-colors', user.isActive ? 'text-gray-400 hover:text-red-600 hover:bg-red-50' : 'text-gray-400 hover:text-green-600 hover:bg-green-50')} title={user.isActive ? 'Desactivar' : 'Activar'}>
                        {user.isActive ? <FiUnlock size={14} /> : <FiShield size={14} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginación */}
      {pages > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} onClick={() => setPage(i + 1)}
              className={clsx('w-8 h-8 rounded-lg text-sm font-medium transition-colors',
                page === i + 1 ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 border hover:bg-gray-50'
              )}>
              {i + 1}
            </button>
          ))}
        </div>
      )}

      {/* Modal crear usuario */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Crear nuevo usuario"
        footer={
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-xl text-gray-600 hover:bg-gray-50 text-sm">Cancelar</button>
            <button onClick={handleCreate} disabled={saving} className="px-4 py-2 bg-primary-700 text-white rounded-xl hover:bg-primary-800 text-sm disabled:opacity-50">
              {saving ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        }>
        <div className="space-y-4">
          {[
            { field: 'username', label: 'Usuario', placeholder: 'ej: juan.perez' },
            { field: 'fullName', label: 'Nombre completo', placeholder: 'Juan Pérez García' },
            { field: 'email', label: 'Email', placeholder: 'juan@ich.edu.pe', type: 'email' },
            { field: 'password', label: 'Contraseña', placeholder: 'Mínimo 6 caracteres', type: 'password' },
          ].map(({ field, label, placeholder, type = 'text' }) => (
            <div key={field}>
              <label className="block text-sm font-medium text-gray-600 mb-1">{label}</label>
              <input type={type} value={form[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))}
                placeholder={placeholder}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
          ))}
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Rol</label>
            <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400">
              {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
      </Modal>

      {/* Modal editar */}
      <Modal open={!!showEdit} onClose={() => setShowEdit(null)} title="Editar usuario"
        footer={
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowEdit(null)} className="px-4 py-2 border rounded-xl text-gray-600 hover:bg-gray-50 text-sm">Cancelar</button>
            <button onClick={handleUpdate} disabled={saving} className="px-4 py-2 bg-primary-700 text-white rounded-xl text-sm disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        }>
        {showEdit && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Nombre completo</label>
              <input value={showEdit.fullName} onChange={e => setShowEdit(u => ({ ...u, fullName: e.target.value }))}
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
              <input value={showEdit.email} onChange={e => setShowEdit(u => ({ ...u, email: e.target.value }))}
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Rol</label>
              <select value={showEdit.role} onChange={e => setShowEdit(u => ({ ...u, role: e.target.value }))}
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400">
                {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-600">Activo</label>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" checked={showEdit.isActive} onChange={e => setShowEdit(u => ({ ...u, isActive: e.target.checked }))} className="sr-only peer" />
                <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600" />
              </label>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal reset password */}
      <Modal open={!!showResetPass} onClose={() => { setShowResetPass(null); setNewPassword(''); }} title="Restablecer contraseña" size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button onClick={() => { setShowResetPass(null); setNewPassword(''); }} className="px-4 py-2 border rounded-xl text-gray-600 text-sm">Cancelar</button>
            <button onClick={handleResetPassword} className="px-4 py-2 bg-orange-600 text-white rounded-xl text-sm hover:bg-orange-700">Restablecer</button>
          </div>
        }>
        {showResetPass && (
          <div>
            <p className="text-sm text-gray-600 mb-3">Nueva contraseña para <strong>{showResetPass.fullName}</strong></p>
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}
              placeholder="Nueva contraseña (mín. 6 caracteres)"
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400" />
          </div>
        )}
      </Modal>
    </div>
  );
}
