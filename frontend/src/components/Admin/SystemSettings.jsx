import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import { FiSave } from 'react-icons/fi';
import toast from 'react-hot-toast';

export default function SystemSettings() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminAPI.getSettings()
      .then(({ data }) => setSettings(data))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminAPI.updateSettings(settings);
      toast.success('Configuración guardada');
    } catch { toast.error('Error al guardar'); }
    setSaving(false);
  };

  if (loading) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>;

  const settingGroups = [
    {
      title: 'General',
      items: [
        { key: 'app_name', label: 'Nombre de la aplicación', type: 'text' },
        { key: 'default_role', label: 'Rol por defecto para nuevos usuarios', type: 'select', options: ['alumno', 'auxiliar'] },
        { key: 'registration_enabled', label: 'Registro público habilitado', type: 'toggle' },
        { key: 'maintenance_mode', label: 'Modo mantenimiento', type: 'toggle' },
      ],
    },
    {
      title: 'Archivos y Medios',
      items: [
        { key: 'max_file_size_mb', label: 'Tamaño máximo de archivo (MB)', type: 'number', min: 1, max: 500 },
        { key: 'allowed_file_types', label: 'Tipos de archivo permitidos', type: 'text', hint: 'Separados por coma: image,audio,video,pdf' },
      ],
    },
    {
      title: 'Mensajes',
      items: [
        { key: 'message_retention_days', label: 'Días de retención de mensajes', type: 'number', min: 30, max: 3650 },
      ],
    },
  ];

  return (
    <div className="max-w-2xl space-y-6">
      {settingGroups.map(group => (
        <div key={group.title} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-700 mb-4 text-base">{group.title}</h3>
          <div className="space-y-4">
            {group.items.map(item => (
              <div key={item.key}>
                <label className="block text-sm font-medium text-gray-600 mb-1">{item.label}</label>
                {item.type === 'toggle' ? (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!settings[item.key]}
                      onChange={e => setSettings(s => ({ ...s, [item.key]: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600" />
                  </label>
                ) : item.type === 'select' ? (
                  <select
                    value={settings[item.key] || ''}
                    onChange={e => setSettings(s => ({ ...s, [item.key]: e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  >
                    {item.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    type={item.type}
                    value={settings[item.key] || ''}
                    min={item.min}
                    max={item.max}
                    onChange={e => setSettings(s => ({ ...s, [item.key]: item.type === 'number' ? Number(e.target.value) : e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  />
                )}
                {item.hint && <p className="text-xs text-gray-400 mt-1">{item.hint}</p>}
              </div>
            ))}
          </div>
        </div>
      ))}

      <button onClick={handleSave} disabled={saving}
        className="flex items-center gap-2 px-6 py-2.5 bg-primary-700 text-white rounded-xl hover:bg-primary-800 text-sm font-medium disabled:opacity-50 shadow-sm">
        <FiSave size={16} /> {saving ? 'Guardando...' : 'Guardar configuración'}
      </button>
    </div>
  );
}
