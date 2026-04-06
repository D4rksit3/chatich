import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import Avatar from '../common/Avatar';
import { FiRefreshCw } from 'react-icons/fi';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLogs();
  }, [page]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const { data } = await adminAPI.getAuditLogs({ page, limit: 30 });
      setLogs(data.logs);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  };

  const ACTION_LABELS = {
    create_user: 'Crear usuario',
    update_user: 'Actualizar usuario',
    delete_user: 'Desactivar usuario',
    reset_password: 'Restablecer contraseña',
    update_role_permissions: 'Actualizar permisos del rol',
    update_user_permissions: 'Actualizar permisos del usuario',
    login: 'Iniciar sesión',
  };

  const ACTION_COLORS = {
    create_user: 'bg-green-100 text-green-700',
    update_user: 'bg-blue-100 text-blue-700',
    delete_user: 'bg-red-100 text-red-700',
    reset_password: 'bg-orange-100 text-orange-700',
    update_role_permissions: 'bg-purple-100 text-purple-700',
    update_user_permissions: 'bg-indigo-100 text-indigo-700',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{total} registros en total</p>
        <button onClick={loadLogs} className="p-2 text-gray-500 hover:text-primary-600 border rounded-xl hover:bg-gray-50">
          <FiRefreshCw size={16} />
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="divide-y">
            {logs.map((log, i) => (
              <div key={i} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                <Avatar src={log.user?.avatar} name={log.user?.fullName || '?'} size="xs" className="mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-gray-800 text-sm">{log.user?.username || 'Sistema'}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${ACTION_COLORS[log.action] || 'bg-gray-100 text-gray-600'}`}>
                      {ACTION_LABELS[log.action] || log.action.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {log.details && (
                    <p className="text-xs text-gray-400 mt-0.5 truncate">
                      {JSON.stringify(log.details)}
                    </p>
                  )}
                  {log.ip && <p className="text-xs text-gray-300">IP: {log.ip}</p>}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 mt-0.5">
                  {format(new Date(log.createdAt), "dd/MM HH:mm", { locale: es })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Paginación */}
      {Math.ceil(total / 30) > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: Math.min(Math.ceil(total / 30), 10) }, (_, i) => (
            <button key={i} onClick={() => setPage(i + 1)}
              className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${page === i + 1 ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 border hover:bg-gray-50'}`}>
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
