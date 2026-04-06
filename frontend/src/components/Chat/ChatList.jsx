import { useState, useRef, useCallback, useEffect } from 'react';
import { useChat } from '../../contexts/ChatContext';
import { useAuth } from '../../contexts/AuthContext';
import { usersAPI, conversationsAPI } from '../../services/api';
import Avatar from '../common/Avatar';
import Modal from '../common/Modal';
import GroupCreate from '../Group/GroupCreate';
import ProfilePanel from '../Profile/ProfilePanel';
import { formatConvDate } from '../../utils/dateUtils';
import {
  FiSearch, FiPlus, FiEdit, FiUsers, FiMessageCircle,
  FiSettings, FiLogOut, FiShield, FiUser, FiStar, FiMail, FiRadio, FiX, FiCheck,
  FiMoreVertical, FiBellOff, FiArchive, FiTrash2
} from 'react-icons/fi';
import { MdDoneAll, MdCampaign } from 'react-icons/md';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

export default function ChatList() {
  const { conversations, activeConversation, selectConversation, loadingConvs, setConversations } = useChat();
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const searchInputRef = useRef(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'communities'
  const [filter, setFilter] = useState('all'); // 'all' | 'unread' | 'favorites' | 'groups'
  const [favorites, setFavorites] = useState(new Set(JSON.parse(localStorage.getItem('chat_favorites') || '[]')));
  const [communities, setCommunities] = useState([]);
  const [loadingComm, setLoadingComm] = useState(false);
  const [showCreateCommunity, setShowCreateCommunity] = useState(false);
  const [newCommName, setNewCommName] = useState('');
  const [newCommDesc, setNewCommDesc] = useState('');
  const [creatingComm, setCreatingComm] = useState(false);
  const [actionMenuConv, setActionMenuConv] = useState(null);
  const [actionMenuPos, setActionMenuPos] = useState({ top: 0, left: 0 });
  const [archivedConvs, setArchivedConvs] = useState([]);
  const [showArchived, setShowArchived] = useState(false);

  const canCreateCommunity = user?.role === 'admin' || user?.role === 'auxiliar';

  // Fetch archived conversations
  useEffect(() => {
    conversationsAPI.getArchivedConversations?.()
      .then(({ data }) => setArchivedConvs(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  // Fetch communities
  useEffect(() => {
    if (activeTab === 'communities') {
      setLoadingComm(true);
      conversationsAPI.getCommunities?.()
        .then(({ data }) => {
          const newComms = (Array.isArray(data) ? data : []).map(c => ({
            ...c,
            type: 'community'
          }));
          setCommunities(prev => {
            const existingIds = new Set(newComms.map(c => c._id));
            return [...newComms, ...prev.filter(c => !existingIds.has(c._id))];
          });
        })
        .catch(() => {})
        .finally(() => setLoadingComm(false));
    }
  }, [activeTab]);

  // Filtered conversations
  const filteredConversations = conversations.filter(conv => {
    if (conv.type === 'community') return false;
    const name = getConvName(conv, user);
    if (search && !name.toLowerCase().includes(search.toLowerCase())) return false;
    if (filter === 'unread' && !(conv.unreadCount > 0)) return false;
    if (filter === 'favorites' && !favorites.has(conv._id)) return false;
    if (filter === 'groups' && conv.type !== 'group') return false;
    return true;
  });

  const filteredCommunities = communities.filter(c =>
    !search || (c.name || '').toLowerCase().includes(search.toLowerCase())
  );

  function getConvName(conv, me) {
    if (conv.type === 'group' || conv.type === 'community') return conv.name || (conv.type === 'community' ? 'Comunidad' : 'Grupo');
    const other = conv.participants?.find(p => p.user?._id !== me?._id);
    return other?.user?.fullName || 'Usuario desconocido';
  }

  function getConvAvatar(conv, me) {
    const convType = conv.type || (conv._id ? 'community' : null);
    if (convType === 'group' || convType === 'community') return conv.avatar;
    const other = conv.participants?.find(p => p.user?._id !== me?._id);
    return other?.user?.avatar || null;
  }

  function getConvStatus(conv, me) {
    const convType = conv.type || (conv._id ? 'community' : null);
    if (convType === 'group' || convType === 'community') return null;
    const other = conv.participants?.find(p => p.user?._id !== me?._id);
    return other?.user?.status;
  }

  function getLastMessage(conv) {
    const convType = conv.type || (conv._id ? 'community' : null);
    const msg = conv.lastMessage;
    if (!msg) return convType === 'community' ? 'Canal de anuncios' : '';
    if (msg.isDeleted) return '🚫 Mensaje eliminado';
    if (msg.type === 'image') return '📷 Imagen';
    if (msg.type === 'audio') return '🎵 Audio';
    if (msg.type === 'video') return '🎬 Video';
    if (msg.type === 'file') return `📎 ${msg.fileName || 'Archivo'}`;
    if (msg.type === 'system') return msg.content;
    return msg.content?.length > 45 ? msg.content.slice(0, 45) + '...' : msg.content;
  }

  function getReadStatus(conv) {
    const msg = conv.lastMessage;
    if (!msg || msg.sender?._id !== user?._id) return null;
    if (msg.readBy?.length > 0) return 'read';
    if (msg.deliveredTo?.length > 0) return 'delivered';
    return 'sent';
  }

  const toggleFavorite = (convId, e) => {
    e.stopPropagation();
    const next = new Set(favorites);
    if (next.has(convId)) next.delete(convId); else next.add(convId);
    setFavorites(next);
    localStorage.setItem('chat_favorites', JSON.stringify([...next]));
  };

  const handleChatAction = async (action, conv) => {
    setActionMenuConv(null);
    const isCurrentlySilenced = conv.isSilenced;
    try {
      switch (action) {
        case 'mute':
          await conversationsAPI.toggleSilence(conv._id);
          const newSilencedState = !isCurrentlySilenced;
          setConversations(prev => prev.map(c => 
            c._id === conv._id ? { ...c, isSilenced: newSilencedState } : c
          ));
          setCommunities(prev => prev.map(c => 
            c._id === conv._id ? { ...c, isSilenced: newSilencedState } : c
          ));
          toast.success(newSilencedState ? 'Chat silenciado' : 'Chat desbloqueado');
          break;
        case 'archive':
          await conversationsAPI.archiveConversation(conv._id);
          setConversations(prev => prev.filter(c => c._id !== conv._id));
          setCommunities(prev => prev.filter(c => c._id !== conv._id));
          setArchivedConvs(prev => prev.find(c => c._id === conv._id) ? prev : [conv, ...prev]);
          toast.success('Chat archivado');
          break;
        case 'unarchive':
          await conversationsAPI.unarchiveConversation(conv._id);
          setArchivedConvs(prev => prev.filter(c => c._id !== conv._id));
          setConversations(prev => prev.find(c => c._id === conv._id) ? prev : [conv, ...prev]);
          toast.success('Chat desarchivado');
          break;
        case 'delete':
          if (!confirm('¿Estás seguro de eliminar este chat? Esta acción no se puede deshacer.')) return;
          await conversationsAPI.deleteConversation(conv._id);
          setConversations(prev => prev.filter(c => c._id !== conv._id));
          setCommunities(prev => prev.filter(c => c._id !== conv._id));
          if (activeConversation?._id === conv._id) {
            setConversations(prev => prev[0] || null);
          }
          toast.success('Chat eliminado');
          break;
        case 'favorite':
          toggleFavorite(conv._id, { stopPropagation: () => {} });
          break;
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error en la acción');
    }
  };

  const openActionMenu = (e, conv) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setActionMenuConv(conv);
    setActionMenuPos({ top: rect.bottom + 4, left: rect.right - 180 });
  };

  const searchUsers = async (q) => {
    setUserSearch(q);
    if (!q.trim()) { setUsers([]); return; }
    setSearchingUsers(true);
    try {
      const { data } = await usersAPI.getAll({ search: q });
      setUsers(data.users.filter(u => u._id !== user._id));
    } catch {}
    setSearchingUsers(false);
  };

  const startDirect = async (userId) => {
    try {
      const { data } = await conversationsAPI.createDirect(userId);
      setConversations(prev => {
        if (prev.find(c => c._id === data._id)) return prev;
        return [data, ...prev];
      });
      await selectConversation(data);
      setShowNewChat(false);
      setUserSearch('');
      setUsers([]);
    } catch (e) {
      toast.error(e?.isForbidden ? 'No permitido' : 'Error al crear conversación');
    }
  };

  const handleSelectConversation = useCallback((conv) => {
    selectConversation(conv);
    if (search) { setSearch(''); searchInputRef.current?.blur(); }
  }, [selectConversation, search]);

  const handleGroupCreated = async (conv) => {
    setConversations(prev => [conv, ...prev]);
    await selectConversation(conv);
    setShowCreateGroup(false);
  };

  const handleCreateCommunity = async () => {
    if (!newCommName.trim()) return;
    setCreatingComm(true);
    try {
      const { data } = await conversationsAPI.createCommunity(newCommName.trim(), newCommDesc.trim());
      const commWithType = { ...data, type: 'community' };
      setCommunities(prev => {
        if (prev.some(c => c._id === commWithType._id)) return prev;
        return [commWithType, ...prev];
      });
      setShowCreateCommunity(false);
      setNewCommName(''); setNewCommDesc('');
      toast.success('Comunidad creada');
      // Select conversation after closing modal (don't let selection failure mask creation success)
      selectConversation(commWithType).catch(() => {});
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error al crear comunidad');
    } finally {
      setCreatingComm(false);
    }
  };

  const totalCommUnread = communities.reduce((a, c) => a + (c.unreadCount || 0), 0);

  const listData = activeTab === 'chats' ? filteredConversations : filteredCommunities;

  const ConvItem = ({ conv, isArchived = false }) => {
    const name = getConvName(conv, user);
    const avatar = getConvAvatar(conv, user);
    const status = getConvStatus(conv, user);
    const lastMsg = getLastMessage(conv);
    const readStatus = getReadStatus(conv);
    const isActive = activeConversation?._id === conv._id;
    const convType = conv.type || (conv._id ? 'community' : null);
    const isGroup = convType === 'group';
    const isCommunity = convType === 'community';
    const isFav = favorites.has(conv._id);
    const time = conv.lastMessage?.createdAt ? formatConvDate(conv.lastMessage.createdAt) : (conv.updatedAt ? formatConvDate(conv.updatedAt) : '');

    return (
      <div
        onClick={() => handleSelectConversation(conv)}
        className={clsx(
          'group flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-all duration-150 relative',
          isActive
            ? 'bg-primary-50 border-l-[3px] border-l-primary-600'
            : 'hover:bg-gray-50 border-l-[3px] border-l-transparent'
        )}
      >
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          {isCommunity ? (
            <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center border-2 border-orange-200">
              <MdCampaign className="text-orange-600 text-xl" />
            </div>
          ) : (
            <Avatar src={avatar} name={name} size="md" status={!isGroup ? status : undefined} />
          )}
          {isGroup && !isCommunity && (
            <span className="absolute -bottom-0.5 -right-0.5 bg-primary-600 rounded-full p-0.5 border border-white">
              <FiUsers className="text-white" style={{fontSize: '9px'}} />
            </span>
          )}
          {isCommunity && (
            <span className="absolute -bottom-0.5 -right-0.5 bg-orange-500 rounded-full p-0.5 border border-white">
              <MdCampaign className="text-white" style={{fontSize: '8px'}} />
            </span>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              <span className={clsx('text-sm truncate', conv.unreadCount ? 'font-bold text-gray-900' : 'font-semibold text-gray-800')}>
                {name}
              </span>
              {isFav && <FiStar className="text-amber-400 flex-shrink-0 text-xs" />}
            </div>
            <span className={clsx('text-xs flex-shrink-0', conv.unreadCount ? 'text-primary-600 font-semibold' : 'text-gray-400')}>
              {time}
            </span>
          </div>
          <div className="flex items-center justify-between mt-0.5 gap-1">
            <div className="flex items-center gap-1 min-w-0">
              {readStatus === 'read' && <MdDoneAll className="text-primary-500 flex-shrink-0 text-xs" />}
              {readStatus === 'delivered' && <MdDoneAll className="text-gray-400 flex-shrink-0 text-xs" />}
              {readStatus === 'sent' && <FiCheck className="text-gray-400 flex-shrink-0 text-xs" />}
              <span className={clsx('text-xs truncate', conv.unreadCount ? 'text-gray-700 font-medium' : 'text-gray-500')}>
                {lastMsg}
              </span>
            </div>
            {conv.unreadCount > 0 && (
              <span className="bg-primary-600 text-white text-xs rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 flex-shrink-0 font-bold">
                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
              </span>
            )}
          </div>
        </div>

        {/* Long-press favorite (click right side) */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => { e.stopPropagation(); openActionMenu(e, conv); }}
            className="p-1 rounded-full hover:bg-gray-200 flex-shrink-0"
            title="Más opciones"
          >
            <FiMoreVertical className="text-gray-500 text-sm" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-gray-200 relative">
      {showProfile && <ProfilePanel onClose={() => setShowProfile(false)} />}

      {/* Header */}
      <div
        className="bg-primary-900 px-4 flex items-center justify-between"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: '12px' }}
      >
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setShowProfile(true)}>
          <Avatar src={user?.avatar} name={user?.fullName} size="sm" status={user?.status || 'online'} />
          <div>
            <p className="text-white font-semibold text-sm leading-tight">{user?.fullName}</p>
            <p className={clsx('text-xs', {
              'text-green-300': user?.role === 'admin',
              'text-blue-300': user?.role === 'auxiliar',
              'text-gray-300': user?.role === 'alumno',
            })}>
              {user?.role === 'admin' ? '🛡 Administrador' : user?.role === 'auxiliar' ? '🎓 Auxiliar' : '📚 Alumno'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 relative">
          {activeTab === 'chats' && hasPermission('create_direct_messages') && (
            <button onClick={() => setShowNewChat(true)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors" title="Nueva conversación">
              <FiMessageCircle size={20} />
            </button>
          )}
          {activeTab === 'chats' && hasPermission('create_groups') && (
            <button onClick={() => setShowCreateGroup(true)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors" title="Nuevo grupo">
              <FiUsers size={20} />
            </button>
          )}
          {activeTab === 'communities' && canCreateCommunity && (
            <button onClick={() => setShowCreateCommunity(true)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors" title="Nueva comunidad">
              <FiPlus size={20} />
            </button>
          )}
          <div className="relative">
            <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors">
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
              </svg>
            </button>
            {showMenu && (
              <div className="absolute right-0 top-full mt-1 bg-white rounded-xl shadow-xl z-50 overflow-hidden min-w-[190px] border border-gray-100">
                <button onClick={() => { setShowProfile(true); setShowMenu(false); }} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm">
                  <FiUser className="text-gray-400" /> Mi perfil
                </button>
                {hasPermission('view_admin_panel') && (
                  <button onClick={() => { navigate('/admin'); setShowMenu(false); }} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm">
                    <FiShield className="text-gray-400" /> Panel Admin
                  </button>
                )}
                <div className="border-t border-gray-100" />
                <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-red-50 text-red-600 text-sm">
                  <FiLogOut /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-gray-200 bg-white">
        <button
          onClick={() => setActiveTab('chats')}
          className={clsx('flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold border-b-2 transition-colors',
            activeTab === 'chats' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-400 hover:text-gray-600')}
        >
          <FiMessageCircle size={15} />
          Mensajes
          {conversations.reduce((a, c) => a + (c.unreadCount || 0), 0) > 0 && (
            <span className="bg-primary-600 text-white text-xs rounded-full min-w-[16px] h-4 flex items-center justify-center px-1 font-bold">
              {conversations.reduce((a, c) => a + (c.unreadCount || 0), 0)}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('communities')}
          className={clsx('flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold border-b-2 transition-colors',
            activeTab === 'communities' ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-400 hover:text-gray-600')}
        >
          <MdCampaign size={13} />
          Comunidades
          {totalCommUnread > 0 && (
            <span className="bg-orange-500 text-white text-xs rounded-full min-w-[16px] h-4 flex items-center justify-center px-1 font-bold">
              {totalCommUnread}
            </span>
          )}
        </button>
      </div>

      {/* Search bar */}
      <div className="px-3 py-2 bg-white border-b border-gray-100">
        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder={activeTab === 'chats' ? 'Buscar conversaciones...' : 'Buscar comunidades...'}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <FiX size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Filter chips (chats tab only) */}
      {activeTab === 'chats' && (
        <div className="flex gap-2 px-3 py-2 overflow-x-auto scrollbar-none border-b border-gray-100 bg-white">
          {[
            { key: 'all', label: 'Todos', icon: <FiMessageCircle size={11} /> },
            { key: 'unread', label: 'No leídos', icon: <FiMail size={11} /> },
            { key: 'favorites', label: 'Favoritos', icon: <FiStar size={11} /> },
            { key: 'groups', label: 'Grupos', icon: <FiUsers size={11} /> },
          ].map(chip => (
            <button
              key={chip.key}
              onClick={() => setFilter(chip.key)}
              className={clsx(
                'flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition-all',
                filter === chip.key
                  ? 'bg-primary-600 text-white border-primary-600'
                  : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
              )}
            >
              {chip.icon} {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {(loadingConvs || loadingComm) ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : listData.length === 0 && !(activeTab === 'chats' && archivedConvs.length > 0) ? (
          <div className="text-center py-12 px-4">
            {activeTab === 'communities'
              ? <MdCampaign className="text-5xl text-orange-200 mx-auto mb-3" />
              : <FiMessageCircle className="text-5xl text-gray-300 mx-auto mb-3" />
            }
            <p className="text-gray-400 text-sm">
              {search ? 'No se encontraron resultados'
                : activeTab === 'communities' ? 'Sin comunidades aún'
                : 'Sin conversaciones aún'}
            </p>
            {!search && activeTab === 'chats' && hasPermission('create_direct_messages') && (
              <button onClick={() => setShowNewChat(true)} className="mt-3 text-primary-600 text-sm hover:underline">
                Iniciar una conversación
              </button>
            )}
            {!search && activeTab === 'communities' && canCreateCommunity && (
              <button onClick={() => setShowCreateCommunity(true)} className="mt-3 text-orange-600 text-sm hover:underline">
                Crear primera comunidad
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {listData.map(conv => <ConvItem key={conv._id} conv={conv} />)}
          </div>
        )}

        {/* Archived section (chats tab only) */}
        {activeTab === 'chats' && archivedConvs.length > 0 && (
          <div>
            <button
              onClick={() => setShowArchived(v => !v)}
              className="w-full flex items-center gap-3 px-4 py-3 text-gray-500 hover:bg-gray-50 border-t border-gray-100 text-sm"
            >
              <FiArchive size={15} />
              <span className="flex-1 text-left font-medium">Archivados</span>
              <span className="bg-gray-200 text-gray-600 text-xs rounded-full px-2 py-0.5 font-semibold">{archivedConvs.length}</span>
              <svg className={`w-4 h-4 transition-transform ${showArchived ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showArchived && (
              <div className="divide-y divide-gray-50 bg-gray-50/50">
                {archivedConvs.map(conv => (
                  <ConvItem key={conv._id} conv={conv} isArchived />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Nueva conversación */}
      <Modal open={showNewChat} onClose={() => { setShowNewChat(false); setUsers([]); setUserSearch(''); }} title="Nueva conversación">
        <div className="relative mb-4">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Buscar usuario..." value={userSearch}
            onChange={e => searchUsers(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400"
            autoFocus />
        </div>
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {searchingUsers ? (
            <div className="flex justify-center py-4"><div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>
          ) : users.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-6">{userSearch ? 'No se encontraron usuarios' : 'Escribe para buscar usuarios'}</p>
          ) : (
            users.map(u => (
              <button key={u._id} onClick={() => startDirect(u._id)}
                className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl text-left transition-colors">
                <Avatar src={u.avatar} name={u.fullName} size="sm" online={u.status === 'online'} />
                <div>
                  <p className="font-semibold text-gray-800 text-sm">{u.fullName}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1">
                    <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${u.status === 'online' ? 'bg-green-500' : u.status === 'away' ? 'bg-yellow-500' : u.status === 'busy' ? 'bg-red-500' : 'bg-gray-400'}`} />
                    {u.status === 'online' ? 'En línea' : u.status === 'away' ? 'Ausente' : u.status === 'busy' ? 'Ocupado' : 'Desconectado'}
                    {' · '}{u.role === 'admin' ? 'Administrador' : u.role === 'auxiliar' ? 'Auxiliar' : 'Alumno'}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </Modal>

      {/* Modal: Crear grupo */}
      <Modal open={showCreateGroup} onClose={() => setShowCreateGroup(false)} title="Crear grupo" size="md">
        <GroupCreate onCreated={handleGroupCreated} onClose={() => setShowCreateGroup(false)} />
      </Modal>

      {/* Modal: Crear comunidad */}
      <Modal open={showCreateCommunity} onClose={() => { setShowCreateCommunity(false); setNewCommName(''); setNewCommDesc(''); }} title="Nueva Comunidad">
        <div className="space-y-4">
          <div className="flex justify-center py-2">
            <div className="w-16 h-16 rounded-full bg-orange-100 flex items-center justify-center">
              <MdCampaign className="text-orange-500 text-3xl" />
            </div>
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 block mb-1">Nombre de la comunidad</label>
            <input type="text" value={newCommName} onChange={e => setNewCommName(e.target.value)}
              placeholder="Ej: Avisos Generales, Circulares..."
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              autoFocus maxLength={100} />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 block mb-1">Descripción (opcional)</label>
            <textarea value={newCommDesc} onChange={e => setNewCommDesc(e.target.value)}
              placeholder="Describe el propósito de esta comunidad..."
              rows={3} maxLength={300}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none" />
          </div>
          <p className="text-xs text-gray-500 bg-orange-50 rounded-lg p-3">
            📢 Solo auxiliares y administradores pueden publicar. Los alumnos podrán leer los mensajes.
          </p>
          <button
            onClick={handleCreateCommunity}
            disabled={!newCommName.trim() || creatingComm}
            className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <MdCampaign />
            {creatingComm ? 'Creando...' : 'Crear comunidad'}
          </button>
        </div>
      </Modal>

      {/* Chat Action Menu */}
      {actionMenuConv && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setActionMenuConv(null)} />
          <div 
            className="fixed bg-white rounded-xl shadow-xl z-50 overflow-hidden min-w-[200px] border border-gray-100"
            style={{ top: actionMenuPos.top, left: actionMenuPos.left }}
          >
            <button 
              onClick={() => handleChatAction('favorite', actionMenuConv)} 
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm"
            >
              <FiStar className={favorites.has(actionMenuConv._id) ? 'text-amber-400' : 'text-gray-400'} />
              {favorites.has(actionMenuConv._id) ? 'Quitar de favoritos' : 'Añadir a favoritos'}
            </button>
            <button 
              onClick={() => handleChatAction('mute', actionMenuConv)} 
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm"
            >
              {actionMenuConv.isSilenced ? (
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" clipRule="evenodd" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                </svg>
              ) : (
                <FiBellOff className="text-gray-400" />
              )}
              {actionMenuConv.isSilenced ? 'Desbloquear notificaciones' : 'Silenciar chat'}
            </button>
            {archivedConvs.some(c => c._id === actionMenuConv._id) ? (
              <button
                onClick={() => handleChatAction('unarchive', actionMenuConv)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm"
              >
                <FiArchive className="text-gray-400" />
                Desarchivar chat
              </button>
            ) : (
              <button
                onClick={() => handleChatAction('archive', actionMenuConv)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-gray-700 text-sm"
              >
                <FiArchive className="text-gray-400" />
                Archivar chat
              </button>
            )}
            <div className="border-t border-gray-100" />
            <button 
              onClick={() => handleChatAction('delete', actionMenuConv)} 
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-red-50 text-red-600 text-sm"
            >
              <FiTrash2 className="text-gray-400" />
              Eliminar chat
            </button>
          </div>
        </>
      )}
    </div>
  );
}
