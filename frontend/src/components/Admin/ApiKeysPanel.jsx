import { useState, useEffect } from 'react';
import { FiCopy, FiEye, FiEyeOff, FiCode } from 'react-icons/fi';
import toast from 'react-hot-toast';

const API_BASE = typeof window !== 'undefined' ? window.location.origin : 'https://chatv3.ich.pe';

export default function ApiKeysPanel() {
  const [showKey, setShowKey] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState('');
  const [jwtToken, setJwtToken] = useState('');
  const apiKey = 'chatv3_external_api_key_change_this';

  useEffect(() => {
    const token = localStorage.getItem('token');
    setJwtToken(token || '');
  }, []);

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copiado`);
    setCopiedEndpoint(text);
    setTimeout(() => setCopiedEndpoint(''), 2000);
  };

  const sections = [
    {
      title: '👤 Usuarios',
      endpoints: [
        {
          method: 'POST',
          path: '/api/external/users',
          description: 'Crear un nuevo usuario',
          body: JSON.stringify({ username: 'juan.perez', fullName: 'Juan Pérez García', email: 'juan@colegio.edu.pe', password: 'Password123', role: 'alumno', externalId: 'EXT-001' }, null, 2),
          response: JSON.stringify({ success: true, user: { _id: '...', username: 'juan.perez', role: 'alumno' }, message: 'Usuario creado exitosamente' }, null, 2),
        },
        {
          method: 'GET',
          path: '/api/external/users?page=1&limit=50&role=alumno&search=juan',
          description: 'Listar usuarios. Parámetros opcionales: search, role, page, limit, isActive',
          body: null,
          response: JSON.stringify({ users: [{ _id: '...', username: 'juan.perez', role: 'alumno' }], total: 100, page: 1, pages: 2 }, null, 2),
        },
        {
          method: 'PUT',
          path: '/api/external/users/:id',
          description: 'Actualizar un usuario existente. Campos opcionales: fullName, email, role, isActive, externalId',
          body: JSON.stringify({ fullName: 'Juan Pérez Actualizado', email: 'juan.actualizado@colegio.edu.pe', role: 'docente', isActive: true }, null, 2),
          response: JSON.stringify({ success: true, user: { _id: '...', username: 'juan.perez', fullName: 'Juan Pérez Actualizado', role: 'docente' }, message: 'Usuario actualizado exitosamente' }, null, 2),
        },
        {
          method: 'PUT',
          path: '/api/external/users/:id/password',
          description: 'Cambiar contraseña de usuario. Requiere currentPassword y newPassword (mínimo 6 caracteres)',
          body: JSON.stringify({ currentPassword: 'Password123', newPassword: 'NuevaPassword456' }, null, 2),
          response: JSON.stringify({ success: true, message: 'Contraseña actualizada exitosamente' }, null, 2),
        },
      ],
    },
    {
      title: '🛡 Admin (JWT)',
      auth: 'Bearer token (JWT)',
      endpoints: [
        {
          method: 'PUT',
          path: '/api/admin/users/username/:username',
          description: 'Actualizar usuario por username. Requiere JWT con permiso manage_users',
          body: JSON.stringify({ fullName: 'Juan Pérez', email: 'juan@ich.pe', role: 'auxiliar', isActive: true, status: 'online', password: 'NuevaPass123' }, null, 2),
          response: JSON.stringify({ success: true, message: 'Usuario actualizado exitosamente', user: { _id: '...', username: 'juan.perez', fullName: 'Juan Pérez', role: 'auxiliar' } }, null, 2),
        },
      ],
    },
    {
      title: '👥 Grupos',
      endpoints: [
        {
          method: 'POST',
          path: '/api/external/groups',
          description: 'Crear un grupo. Especifica miembros por memberUsernames (array de usernames) o memberIds (array de _id de MongoDB)',
          body: JSON.stringify({ name: 'Aula 5to A', description: 'Grupo del 5to año sección A', memberUsernames: ['juan.perez', 'maria.lopez', 'pedro.garcia'] }, null, 2),
          response: JSON.stringify({ success: true, group: { _id: '...', name: 'Aula 5to A', type: 'group', participants: [{ user: { username: 'juan.perez' }, role: 'member' }] } }, null, 2),
        },
        {
          method: 'GET',
          path: '/api/external/groups?search=aula&page=1&limit=50',
          description: 'Listar todos los grupos. Parámetros opcionales: search, page, limit',
          body: null,
          response: JSON.stringify({ groups: [{ _id: '...', name: 'Aula 5to A', participants: [] }], total: 5, page: 1 }, null, 2),
        },
        {
          method: 'GET',
          path: '/api/external/groups/:id',
          description: 'Obtener un grupo por ID con lista completa de miembros',
          body: null,
          response: JSON.stringify({ _id: '...', name: 'Aula 5to A', description: '...', participants: [{ user: { _id: '...', username: 'juan.perez', fullName: 'Juan Pérez', status: 'online' }, role: 'member' }] }, null, 2),
        },
        {
          method: 'PUT',
          path: '/api/external/groups/:id',
          description: 'Actualizar un grupo existente. Campos opcionales: name, description, avatar',
          body: JSON.stringify({ name: 'Aula 5to A - Actualizado', description: 'Descripción actualizada del grupo' }, null, 2),
          response: JSON.stringify({ success: true, group: { _id: '...', name: 'Aula 5to A - Actualizado', description: 'Descripción actualizada del grupo' }, message: 'Grupo actualizado exitosamente' }, null, 2),
        },
        {
          method: 'POST',
          path: '/api/external/groups/:id/members',
          description: 'Agregar miembros a un grupo existente. Usa memberUsernames o memberIds. Los usuarios ya miembros se ignoran.',
          body: JSON.stringify({ memberUsernames: ['ana.rios', 'luis.castillo'] }, null, 2),
          response: JSON.stringify({ success: true, added: 2, group: { _id: '...', name: 'Aula 5to A', participants: [] } }, null, 2),
        },
        {
          method: 'DELETE',
          path: '/api/external/groups/:id/members/:userId',
          description: 'Eliminar un miembro de un grupo por su _id de usuario',
          body: null,
          response: JSON.stringify({ success: true, message: 'Miembro eliminado del grupo' }, null, 2),
        },
      ],
    },
  ];

  const methodColors = {
    GET: 'bg-green-100 text-green-700',
    POST: 'bg-blue-100 text-blue-700',
    PUT: 'bg-orange-100 text-orange-700',
    DELETE: 'bg-red-100 text-red-700',
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* API Key */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
          🔑 API Key de integración externa
        </h3>
        <p className="text-sm text-gray-500 mb-3">
          Usa esta clave en el header <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">X-API-Key</code> para autenticar llamadas externas.
        </p>
        <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-4 py-3 font-mono text-sm">
          <span className="flex-1 truncate">{showKey ? apiKey : '•'.repeat(42)}</span>
          <button onClick={() => setShowKey(!showKey)} className="text-gray-400 hover:text-gray-600">
            {showKey ? <FiEyeOff /> : <FiEye />}
          </button>
          <button onClick={() => copyToClipboard(apiKey, 'API Key')} className="text-gray-400 hover:text-primary-600">
            <FiCopy />
          </button>
        </div>
        <p className="text-xs text-orange-500 mt-2">⚠ Cambia esta clave en el archivo .env del servidor</p>
      </div>

      {/* Endpoints por sección */}
      {sections.map((section, si) => (
        <div key={si} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-700 mb-2 flex items-center gap-2">
            <FiCode /> {section.title}
          </h3>
          {section.auth && (
            <p className="text-xs text-gray-500 mb-4">
              Autenticación: <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">{section.auth}</code>
            </p>
          )}

          <div className="space-y-5">
            {section.endpoints.map((ep, i) => (
              <div key={i} className="border border-gray-100 rounded-xl overflow-hidden">
                <div className="flex items-start gap-3 px-4 py-3 bg-gray-50 border-b">
                  <span className={`px-2 py-1 rounded text-xs font-bold flex-shrink-0 ${methodColors[ep.method]}`}>
                    {ep.method}
                  </span>
                  <code className="font-mono text-xs text-gray-700 break-all">{ep.path}</code>
                  <button onClick={() => copyToClipboard(`${API_BASE}${ep.path}`, 'URL')}
                    className="ml-auto flex-shrink-0 text-gray-400 hover:text-primary-600">
                    <FiCopy size={14} />
                  </button>
                </div>
                <div className="p-4">
                  <p className="text-sm text-gray-600 mb-3">{ep.description}</p>

                  {ep.body && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-500 mb-1">REQUEST BODY:</p>
                      <pre className="bg-gray-900 text-green-400 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin">{ep.body}</pre>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-gray-500 mb-1">RESPONSE:</p>
                    <pre className="bg-gray-900 text-blue-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin">{ep.response}</pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Ejemplos cURL */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <FiCode /> Ejemplos cURL
        </h3>
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Crear usuario:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X POST ${API_BASE}/api/external/users \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"username":"juan.perez","fullName":"Juan Pérez","email":"juan@ich.pe","password":"Pass1234","role":"alumno","externalId":"EXT-001"}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X POST ${API_BASE}/api/external/users -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"username":"juan.perez","fullName":"Juan Pérez","email":"juan@ich.pe","password":"Pass1234","role":"alumno"}'`, 'cURL usuario')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Actualizar usuario:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X PUT ${API_BASE}/api/external/users/USER_ID \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"fullName":"Juan Pérez Actualizado","role":"docente","isActive":true}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X PUT ${API_BASE}/api/external/users/USER_ID -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"fullName":"Juan Pérez Actualizado","role":"docente"}'`, 'cURL actualizar usuario')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Cambiar contraseña:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X PUT ${API_BASE}/api/external/users/USER_ID/password \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"currentPassword":"Password123","newPassword":"NuevaPass456"}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X PUT ${API_BASE}/api/external/users/USER_ID/password -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"currentPassword":"Password123","newPassword":"NuevaPass456"}'`, 'cURL cambiar contraseña')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Crear grupo con usuarios:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X POST ${API_BASE}/api/external/groups \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"name":"Aula 5to A","description":"Grupo del 5to año A","memberUsernames":["juan.perez","maria.lopez"]}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X POST ${API_BASE}/api/external/groups -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"name":"Aula 5to A","memberUsernames":["juan.perez","maria.lopez"]}'`, 'cURL grupo')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Actualizar grupo:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X PUT ${API_BASE}/api/external/groups/GROUP_ID \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"name":"Aula 5to A - Actualizado","description":"Nueva descripción"}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X PUT ${API_BASE}/api/external/groups/GROUP_ID -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"name":"Aula 5to A - Actualizado"}'`, 'cURL actualizar grupo')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Agregar miembros a grupo existente:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X POST ${API_BASE}/api/external/groups/GROUP_ID/members \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{"memberUsernames":["pedro.garcia","ana.rios"]}'`}
              </pre>
              <button onClick={() => copyToClipboard(`curl -X POST ${API_BASE}/api/external/groups/GROUP_ID/members -H "Content-Type: application/json" -H "X-API-Key: ${apiKey}" -d '{"memberUsernames":["pedro.garcia","ana.rios"]}'`, 'cURL agregar miembros')}
                className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                <FiCopy size={13} />
              </button>
            </div>
          </div>
          {jwtToken && (
            <>
              <div className="border-t border-gray-700 my-4"></div>
              <div className="text-xs font-semibold text-gray-400 mb-2">Admin (JWT):</div>
              <div>
                <p className="text-xs font-semibold text-gray-500 mb-1">Actualizar usuario por username:</p>
                <div className="relative">
                  <pre className="bg-gray-900 text-yellow-300 rounded-xl p-3 text-xs overflow-x-auto scrollbar-thin leading-relaxed whitespace-pre-wrap">
{`curl -X PUT ${API_BASE}/api/admin/users/username/juan.perez \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${jwtToken}" \\
  -d '{"fullName":"Juan Pérez","role":"auxiliar","password":"NuevaPass123"}'`}
                  </pre>
                  <button onClick={() => copyToClipboard(`curl -X PUT ${API_BASE}/api/admin/users/username/juan.perez -H "Content-Type: application/json" -H "Authorization: Bearer ${jwtToken}" -d '{"fullName":"Juan Pérez","role":"auxiliar"}'`, 'cURL admin usuario')}
                    className="absolute top-2 right-2 p-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300">
                    <FiCopy size={13} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
