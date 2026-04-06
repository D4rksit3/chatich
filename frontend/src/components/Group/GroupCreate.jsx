import { useState, useEffect } from 'react';
import { usersAPI, conversationsAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import Avatar from '../common/Avatar';
import { FiSearch, FiX, FiCamera } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { compressImage } from '../../utils/imageUtils';

export default function GroupCreate({ onCreated, onClose }) {
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async (q = '') => {
    try {
      const { data } = await usersAPI.getAll({ search: q });
      setUsers(data.users.filter(u => u._id !== user._id));
    } catch {}
  };

  const toggleUser = (u) => {
    setSelected(prev =>
      prev.find(s => s._id === u._id) ? prev.filter(s => s._id !== u._id) : [...prev, u]
    );
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, { maxWidth: 512, maxHeight: 512, quality: 0.8 });
      setAvatar(compressed);
      setAvatarPreview(URL.createObjectURL(compressed));
    } catch {
      setAvatar(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleCreate = async () => {
    if (!groupName.trim()) return toast.error('Ingresa el nombre del grupo');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('name', groupName.trim());
      formData.append('description', description);
      formData.append('participants', JSON.stringify(selected.map(u => u._id)));
      if (avatar) formData.append('avatar', avatar);

      const { data } = await conversationsAPI.createGroup(formData);
      toast.success(`Grupo "${groupName}" creado`);
      onCreated(data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al crear grupo');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {step === 1 ? (
        <>
          <h3 className="font-semibold text-gray-700">Agregar participantes</h3>
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar usuarios..."
              value={search}
              onChange={e => { setSearch(e.target.value); loadUsers(e.target.value); }}
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 text-sm"
            />
          </div>

          {selected.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selected.map(u => (
                <div key={u._id} className="flex items-center gap-1 bg-primary-100 text-primary-700 rounded-full px-2 py-1 text-xs">
                  <Avatar src={u.avatar} name={u.fullName} size="xs" />
                  {u.fullName.split(' ')[0]}
                  <button onClick={() => toggleUser(u)} className="ml-1 hover:text-red-500">
                    <FiX size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1 max-h-60 overflow-y-auto scrollbar-thin">
            {users.map(u => (
              <label key={u._id} className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!selected.find(s => s._id === u._id)}
                  onChange={() => toggleUser(u)}
                  className="accent-primary-600"
                />
                <Avatar src={u.avatar} name={u.fullName} size="sm" online={u.status === 'online'} />
                <div>
                  <p className="text-sm font-medium text-gray-800">{u.fullName}</p>
                  <p className="text-xs text-gray-400">@{u.username}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="flex justify-between gap-2">
            <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 text-sm">
              Cancelar
            </button>
            <button
              onClick={() => setStep(2)}
              disabled={selected.length === 0}
              className="flex-1 py-2 bg-primary-700 text-white rounded-xl hover:bg-primary-800 text-sm disabled:opacity-50"
            >
              Siguiente ({selected.length})
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center">
            <label className="cursor-pointer relative">
              <div className="w-20 h-20 rounded-full bg-gray-200 overflow-hidden flex items-center justify-center">
                {avatarPreview
                  ? <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
                  : <FiCamera className="text-3xl text-gray-400" />
                }
              </div>
              <div className="absolute bottom-0 right-0 bg-primary-600 rounded-full p-1.5">
                <FiCamera className="text-white text-xs" />
              </div>
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            </label>
            <p className="text-xs text-gray-400 mt-2">Foto del grupo (opcional)</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Nombre del grupo *</label>
            <input
              type="text"
              value={groupName}
              onChange={e => setGroupName(e.target.value)}
              placeholder="Ej: Matemáticas 2024"
              maxLength={100}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 text-sm"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Descripción</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Descripción del grupo..."
              rows={2}
              maxLength={300}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 text-sm resize-none"
            />
          </div>

          <p className="text-xs text-gray-500">{selected.length} participante(s) seleccionado(s)</p>

          <div className="flex gap-2">
            <button onClick={() => setStep(1)} className="flex-1 py-2 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 text-sm">
              Atrás
            </button>
            <button
              onClick={handleCreate}
              disabled={loading || !groupName.trim()}
              className="flex-1 py-2 bg-primary-700 text-white rounded-xl hover:bg-primary-800 text-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Creando...</> : 'Crear grupo'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
