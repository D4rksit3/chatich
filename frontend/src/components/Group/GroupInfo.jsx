import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { conversationsAPI } from '../../services/api';
import { useChat } from '../../contexts/ChatContext';
import Avatar from '../common/Avatar';
import Modal from '../common/Modal';
import { usersAPI } from '../../services/api';
import {
  FiX, FiCamera, FiUserPlus, FiUserMinus,
  FiShield, FiEdit2, FiSave
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import clsx from 'clsx';

export default function GroupInfo({ conversation, onClose }) {
  const { user, hasPermission } = useAuth();
  const { setConversations, setActiveConversation } = useChat();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(conversation.name || '');
  const [description, setDescription] = useState(conversation.description || '');
  const [loading, setLoading] = useState(false);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [searchUsers, setSearchUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [avatarProgress, setAvatarProgress] = useState(null);

  const isDirect = conversation.type === 'direct';
  const myParticipant = conversation.participants?.find(p => p.user?._id === user?._id);
  const isOwnerOrAdmin = ['owner', 'admin'].includes(myParticipant?.role);
  const canEdit = isOwnerOrAdmin && hasPermission('change_group_info');

  const handleSave = async () => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('description', description);
      const { data } = await conversationsAPI.update(conversation._id, formData);
      setConversations(prev => prev.map(c => c._id === data._id ? data : c));
      setActiveConversation(data);
      toast.success('Grupo actualizado');
      setEditing(false);
    } catch {
      toast.error('Error al actualizar grupo');
    } finally { setLoading(false); }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('avatar', file);
    formData.append('name', conversation.name);
    try {
      const { data } = await conversationsAPI.update(conversation._id, formData, (percent) => setAvatarProgress(percent));
      setConversations(prev => prev.map(c => c._id === data._id ? data : c));
      setActiveConversation(data);
      toast.success('Foto del grupo actualizada');
    } catch {
      toast.error('Error al actualizar foto');
    }
    setAvatarProgress(null);
  };

  const handleRemoveMember = async (userId) => {
    try {
      await conversationsAPI.removeMember(conversation._id, userId);
      setConversations(prev => prev.map(c => {
        if (c._id !== conversation._id) return c;
        return { ...c, participants: c.participants.filter(p => p.user?._id !== userId) };
      }));
      toast.success('Miembro eliminado del grupo');
    } catch { toast.error('Error al eliminar miembro'); }
  };

  const searchForUsers = async (q) => {
    setUserSearch(q);
    if (!q) { setSearchUsers([]); return; }
    const { data } = await usersAPI.getAll({ search: q });
    const existingIds = conversation.participants.map(p => p.user?._id);
    setSearchUsers(data.users.filter(u => !existingIds.includes(u._id)));
  };

  const addMember = async (userId) => {
    try {
      const { data } = await conversationsAPI.addMembers(conversation._id, [userId]);
      setConversations(prev => prev.map(c => c._id === data._id ? data : c));
      setActiveConversation(data);
      toast.success('Miembro agregado');
      setShowAddMembers(false);
    } catch { toast.error('Error al agregar miembro'); }
  };

  const handleLeaveGroup = async () => {
    if (!confirm('¿Salir del grupo?')) return;
    try {
      await conversationsAPI.removeMember(conversation._id, user._id);
      setConversations(prev => prev.filter(c => c._id !== conversation._id));
      setActiveConversation(null);
      onClose();
    } catch { toast.error('Error al salir del grupo'); }
  };

  return (
    <div className="absolute inset-0 bg-white z-40 flex flex-col shadow-2xl">
      {/* Header */}
      <div
        className="bg-primary-900 px-4 flex items-center gap-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)', paddingBottom: '12px' }}
      >
        <button onClick={onClose} className="p-1 text-gray-300 hover:text-white">
          <FiX size={22} />
        </button>
        <h2 className="text-white font-semibold text-base">
          {isDirect ? 'Información del contacto' : 'Información del grupo'}
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {/* Avatar del grupo */}
        <div className="bg-gray-50 px-6 py-6 flex flex-col items-center">
          <div className="relative">
            {avatarProgress !== null ? (
              <div className="w-24 h-24 rounded-full bg-gray-200 flex flex-col items-center justify-center border-2 border-primary-200">
                <svg className="w-8 h-8 animate-spin text-primary-600 mb-1" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span className="text-xs text-primary-600 font-medium">{avatarProgress}%</span>
              </div>
            ) : (
              <Avatar
                src={conversation.avatar || (isDirect ? conversation.participants?.find(p => p.user?._id !== user._id)?.user?.avatar : null)}
                name={isDirect ? conversation.participants?.find(p => p.user?._id !== user._id)?.user?.fullName : conversation.name}
                size="xl"
              />
            )}
            {!isDirect && canEdit && avatarProgress === null && (
              <label className="absolute bottom-1 right-1 bg-primary-600 rounded-full p-1.5 cursor-pointer hover:bg-primary-700">
                <FiCamera className="text-white text-xs" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
            )}
          </div>

          {editing ? (
            <div className="w-full mt-4 space-y-2">
              <input value={name} onChange={e => setName(e.target.value)} className="w-full border rounded-xl px-3 py-2 text-sm text-center font-semibold focus:outline-none focus:ring-2 focus:ring-primary-400" />
              <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="Descripción..." className="w-full border rounded-xl px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-400" />
              <div className="flex gap-2">
                <button onClick={() => setEditing(false)} className="flex-1 py-1.5 border rounded-xl text-gray-600 text-sm hover:bg-gray-50">Cancelar</button>
                <button onClick={handleSave} disabled={loading} className="flex-1 py-1.5 bg-primary-600 text-white rounded-xl text-sm hover:bg-primary-700 flex items-center justify-center gap-1">
                  <FiSave size={14} /> Guardar
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mt-3">
                <h3 className="text-xl font-bold text-gray-900">
                  {isDirect
                    ? conversation.participants?.find(p => p.user?._id !== user._id)?.user?.fullName
                    : conversation.name}
                </h3>
                {!isDirect && canEdit && (
                  <button onClick={() => setEditing(true)} className="p-1 text-gray-400 hover:text-primary-600">
                    <FiEdit2 size={14} />
                  </button>
                )}
              </div>
              {!isDirect && conversation.description && (
                <p className="text-sm text-gray-500 mt-1 text-center">{conversation.description}</p>
              )}
              {isDirect && (
                <p className="text-sm text-gray-500 mt-1">
                  @{conversation.participants?.find(p => p.user?._id !== user._id)?.user?.username}
                </p>
              )}
            </>
          )}
        </div>

        {/* Miembros del grupo */}
        {!isDirect && (
          <div className="px-4 py-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-gray-700 text-sm">
                {conversation.participants?.length} miembros
              </h4>
              {isOwnerOrAdmin && hasPermission('invite_members') && (
                <button onClick={() => setShowAddMembers(true)} className="flex items-center gap-1 text-primary-600 text-sm hover:text-primary-700">
                  <FiUserPlus size={16} /> Agregar
                </button>
              )}
            </div>
            <div className="space-y-2">
              {conversation.participants?.map(p => {
                const u = p.user;
                if (!u) return null;
                const isMe = u._id === user._id;
                return (
                  <div key={u._id} className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl">
                    <Avatar src={u.avatar} name={u.fullName} size="sm" online={u.status === 'online'} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {u.fullName} {isMe && <span className="text-gray-400">(tú)</span>}
                      </p>
                      <p className="text-xs text-gray-400">@{u.username}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.role === 'owner' && <span className="text-xs bg-gold-500 text-white px-2 py-0.5 rounded-full">Admin</span>}
                      {p.role === 'admin' && <span className="text-xs bg-primary-200 text-primary-700 px-2 py-0.5 rounded-full">Admin</span>}
                      {!isMe && isOwnerOrAdmin && hasPermission('kick_members') && (
                        <button onClick={() => handleRemoveMember(u._id)} className="p-1 text-gray-400 hover:text-red-500 transition-colors">
                          <FiUserMinus size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Acciones del grupo */}
        {!isDirect && (
          <div className="px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 8px)' }}>
            <button onClick={handleLeaveGroup} className="w-full py-3 text-red-500 border border-red-200 rounded-xl hover:bg-red-50 text-sm font-medium transition-colors">
              Salir del grupo
            </button>
          </div>
        )}
      </div>

      {/* Modal agregar miembros */}
      <Modal open={showAddMembers} onClose={() => setShowAddMembers(false)} title="Agregar miembros" size="sm">
        <input
          type="text"
          placeholder="Buscar usuario..."
          value={userSearch}
          onChange={e => searchForUsers(e.target.value)}
          className="w-full border rounded-xl px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-primary-400"
        />
        <div className="space-y-1 max-h-60 overflow-y-auto">
          {searchUsers.map(u => (
            <button key={u._id} onClick={() => addMember(u._id)}
              className="w-full flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl text-left">
              <Avatar src={u.avatar} name={u.fullName} size="sm" online={u.status === 'online'} />
              <div>
                <p className="text-sm font-medium">{u.fullName}</p>
                <p className="text-xs text-gray-400">@{u.username}</p>
              </div>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
