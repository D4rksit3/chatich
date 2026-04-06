import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import { FiUsers, FiMessageCircle, FiUsers as FiGroups, FiActivity } from 'react-icons/fi';
import { formatMessageTime } from '../../utils/dateUtils';

export default function AdminStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminAPI.getStats().then(({ data }) => setStats(data)).finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="flex justify-center py-12">
      <div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const cards = [
    { label: 'Total Usuarios', value: stats?.totalUsers, icon: FiUsers, color: 'bg-blue-500', light: 'bg-blue-50 text-blue-600' },
    { label: 'En Línea Ahora', value: stats?.onlineUsers, icon: FiActivity, color: 'bg-green-500', light: 'bg-green-50 text-green-600' },
    { label: 'Total Mensajes', value: stats?.totalMessages?.toLocaleString(), icon: FiMessageCircle, color: 'bg-purple-500', light: 'bg-purple-50 text-purple-600' },
    { label: 'Grupos Activos', value: stats?.totalGroups, icon: FiGroups, color: 'bg-orange-500', light: 'bg-orange-50 text-orange-600' },
  ];

  const roleColors = { admin: 'bg-red-100 text-red-700', auxiliar: 'bg-blue-100 text-blue-700', alumno: 'bg-green-100 text-green-700' };

  return (
    <div className="space-y-6">
      {/* Tarjetas de estadísticas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{card.label}</p>
                  <p className="text-3xl font-bold text-gray-800 mt-1">{card.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${card.light}`}>
                  <Icon size={24} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Distribución de roles */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <FiUsers className="text-primary-600" /> Usuarios por Rol
          </h3>
          <div className="space-y-3">
            {stats?.usersByRole?.map(r => (
              <div key={r._id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${roleColors[r._id] || 'bg-gray-100 text-gray-600'}`}>
                    {r._id}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-1 mx-4">
                  <div className="flex-1 bg-gray-100 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all"
                      style={{ width: `${(r.count / stats.totalUsers) * 100}%` }}
                    />
                  </div>
                  <span className="font-semibold text-gray-700 text-sm w-8 text-right">{r.count}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actividad reciente */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <FiActivity className="text-primary-600" /> Actividad Reciente
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin">
            {stats?.recentActivity?.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-6">Sin actividad reciente</p>
            ) : (
              stats?.recentActivity?.map((log, i) => (
                <div key={i} className="flex items-start gap-2 text-xs py-1.5 border-b border-gray-50">
                  <div className="w-1.5 h-1.5 bg-primary-500 rounded-full mt-1 flex-shrink-0" />
                  <div className="flex-1">
                    <span className="font-medium text-gray-700">{log.user?.username}</span>
                    <span className="text-gray-500 mx-1">→</span>
                    <span className="text-gray-600">{log.action.replace(/_/g, ' ')}</span>
                  </div>
                  <span className="text-gray-400">{formatMessageTime(log.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
