# ChatV3 - Documentación de API REST
**Versión:** 3.0.0 | **Base URL:** `https://chatv3.ich.pe/api` | **Academia ICH**

---

## Autenticación

ChatV3 usa **JWT Bearer Token** para autenticación interna y **API Key** para integraciones externas.

### Internal Auth (usuarios registrados)
```
Authorization: Bearer <token>
```

### External API (sistemas externos)
```
X-API-Key: <tu-api-key>
```

---

## 🔐 Auth (`/api/auth`)

### POST `/api/auth/login`
Inicia sesión y retorna token JWT.

**Body:**
```json
{
  "username": "admin",
  "password": "Admin@2024"
}
```
**Response:**
```json
{
  "token": "eyJ...",
  "refreshToken": "eyJ...",
  "user": {
    "_id": "...",
    "username": "admin",
    "fullName": "Administrador del Sistema",
    "email": "admin@ich.edu.pe",
    "role": "admin",
    "avatar": null,
    "status": "online",
    "permissions": ["send_messages", "manage_users", ...]
  }
}
```

### POST `/api/auth/refresh`
Renueva el token de acceso.

**Body:** `{ "refreshToken": "eyJ..." }`

### POST `/api/auth/logout`
Cierra sesión (requiere auth).

### GET `/api/auth/me`
Obtiene el perfil del usuario autenticado.

### PUT `/api/auth/profile`
Actualiza nombre y estado del usuario.

**Body:** `{ "fullName": "Juan Pérez", "statusMessage": "Estudiando..." }`

### POST `/api/auth/avatar`
Sube foto de perfil (multipart/form-data).

**Form field:** `avatar` (archivo imagen: jpg, png, webp)

### PUT `/api/auth/password`
Cambia contraseña.

**Body:** `{ "currentPassword": "...", "newPassword": "..." }`

---

## 👥 Usuarios (`/api/users`)

### GET `/api/users`
Lista usuarios activos. Requiere auth.

**Query params:**
- `search` - Buscar por nombre/username/email
- `role` - Filtrar por rol (admin/auxiliar/alumno)
- `page` - Página (default: 1)
- `limit` - Por página (default: 50)

**Response:**
```json
{
  "users": [{ "_id": "...", "username": "juan", "fullName": "Juan Pérez", ... }],
  "total": 150,
  "page": 1,
  "pages": 3
}
```

### GET `/api/users/:id`
Obtiene un usuario por ID. Requiere auth.

---

## 💬 Conversaciones (`/api/conversations`)

### GET `/api/conversations`
Lista todas las conversaciones del usuario autenticado.

**Response:**
```json
[
  {
    "_id": "...",
    "type": "direct",
    "participants": [{ "user": {...}, "role": "member" }],
    "lastMessage": {...},
    "unreadCount": 3,
    "updatedAt": "2024-01-15T10:00:00Z"
  }
]
```

### POST `/api/conversations/direct`
Crear o abrir conversación directa.

**Body:** `{ "userId": "..." }`

### POST `/api/conversations/group`
Crear grupo (multipart/form-data).

**Fields:**
- `name` (requerido) - Nombre del grupo
- `description` - Descripción
- `participants` - JSON array de IDs: `["id1", "id2"]`
- `avatar` - Imagen (opcional)

### GET `/api/conversations/:id`
Obtiene info de una conversación.

### PUT `/api/conversations/:id`
Actualiza nombre/descripción/foto del grupo (solo owner/admin del grupo).

### POST `/api/conversations/:id/members`
Agrega miembros al grupo.

**Body:** `{ "userIds": ["id1", "id2"] }`

### DELETE `/api/conversations/:id/members/:userId`
Elimina un miembro del grupo.

---

## ✉️ Mensajes (`/api/messages`)

### GET `/api/messages/conversation/:convId`
Obtiene mensajes de una conversación (paginados).

**Query params:**
- `limit` - Mensajes por página (default: 50)
- `before` - ISO date para paginación hacia atrás

### POST `/api/messages/conversation/:convId?type=text`
Envía un mensaje.

**Para texto:**
```json
Content-Type: application/json
{
  "content": "Hola!",
  "type": "text",
  "replyToId": "...",
  "mentions": ["userId1"]
}
```

**Para media (multipart/form-data):**
- `file` - Archivo
- `type` - `image` | `audio` | `video` | `file`
- `content` - Caption opcional
- URL query: `?type=image` (o audio/video/file)

### PUT `/api/messages/:msgId`
Edita un mensaje de texto.

**Body:** `{ "content": "Texto editado" }`

### DELETE `/api/messages/:msgId`
Elimina un mensaje.

**Body:** `{ "deleteFor": "for_me" | "for_all" }`

### POST `/api/messages/:msgId/react`
Reacciona a un mensaje con emoji.

**Body:** `{ "emoji": "👍" }`

### POST `/api/messages/conversation/:convId/read`
Marca mensajes como leídos.

**Body:** `{ "messageId": "..." }` (ID del último mensaje leído)

### GET `/api/messages/:msgId/readers`
Obtiene quiénes leyeron el mensaje.

**Response:**
```json
{
  "readBy": [{ "user": {...}, "at": "2024-01-15T10:05:00Z" }],
  "deliveredTo": [...]
}
```

---

## 🛡 Admin (`/api/admin`)
*Requiere permisos de administración*

### GET `/api/admin/stats`
Dashboard estadísticas del sistema.

### GET `/api/admin/users`
Lista todos los usuarios (activos e inactivos).

**Query params:** `search`, `role`, `isActive`, `page`, `limit`

### POST `/api/admin/users`
Crea un nuevo usuario.

```json
{
  "username": "ana.garcia",
  "fullName": "Ana García Mendoza",
  "email": "ana@ich.edu.pe",
  "password": "Pass1234",
  "role": "auxiliar"
}
```

### PUT `/api/admin/users/:id`
Actualiza datos de usuario.

```json
{
  "fullName": "...",
  "email": "...",
  "role": "alumno",
  "isActive": true
}
```

### PUT `/api/admin/users/username/:username`
Actualiza datos de usuario por username (identificador único).

```json
{
  "fullName": "Nuevo Nombre",
  "email": "nuevo@email.com",
  "role": "auxiliar",
  "isActive": true,
  "permissions": ["send_messages", "send_images"],
  "status": "online"
}
```

**Campos disponibles:**
- `fullName` - Nombre completo
- `email` - Correo electrónico
- `role` - Rol del usuario (admin/auxiliar/alumno)
- `isActive` - Estado activo/inactivo
- `permissions` - Array de permisos personalizados
- `status` - Estado del usuario (online/offline/away/busy)

**Response 200:**
```json
{
  "success": true,
  "message": "Usuario actualizado exitosamente por username",
  "user": { "_id": "...", "username": "juan.perez", ... }
}
```

**Response 404:** Usuario no encontrado

**Response 409:** Email ya está en uso por otro usuario

### DELETE `/api/admin/users/:id`
Desactiva un usuario (soft delete).

### POST `/api/admin/users/:id/reset-password`
Restablece la contraseña de un usuario.

**Body:** `{ "newPassword": "NuevaPass123" }`

### PUT `/api/admin/users/:id/permissions`
Actualiza permisos individuales de un usuario.

**Body:** `{ "permissions": ["send_messages", "send_images", ...] }`

### PUT `/api/admin/roles/permissions`
Actualiza permisos para todos los usuarios de un rol.

```json
{
  "role": "alumno",
  "permissions": ["send_messages", "use_emojis", ...]
}
```

### GET `/api/admin/settings`
Obtiene configuración del sistema.

### PUT `/api/admin/settings`
Actualiza configuración del sistema.

```json
{
  "app_name": "ChatV3 - ICH",
  "max_file_size_mb": 50,
  "registration_enabled": false
}
```

### GET `/api/admin/audit-logs`
Obtiene registros de auditoría.

---

## 🔗 API Externa (`/api/external`)
*Solo para integración con sistemas externos - requiere header `X-API-Key`*

### POST `/api/external/users`
Crea usuario desde sistema externo (ej: ERP académico).

**Headers:** `X-API-Key: tu-api-key-secreta`

**Body:**
```json
{
  "username": "maria.lopez",
  "fullName": "María López García",
  "email": "maria@colegio.edu.pe",
  "password": "ContrasenaInicial123",
  "role": "alumno",
  "externalId": "ALUMNO-001"
}
```

**Response 201:**
```json
{
  "success": true,
  "message": "Usuario creado exitosamente",
  "user": {
    "_id": "...",
    "username": "maria.lopez",
    "fullName": "María López García",
    "role": "alumno",
    "externalId": "ALUMNO-001",
    "createdAt": "2024-01-15T00:00:00Z"
  }
}
```

**Response 409 (ya existe):**
```json
{
  "message": "Usuario ya existe",
  "user": { existing user data }
}
```

### GET `/api/external/users`
Lista usuarios para sincronización.

**Query params:** `page`, `limit`, `role`, `search`

---

## 🌐 WebSocket (Socket.io)

**URL:** `wss://chatv3.ich.pe/socket.io/`

**Autenticación:**
```javascript
const socket = io('https://chatv3.ich.pe', {
  auth: { token: 'Bearer eyJ...' }
});
```

### Eventos emitidos (cliente → servidor)

| Evento | Datos | Descripción |
|--------|-------|-------------|
| `message:send` | `{ conversationId, content, type, replyToId }` | Enviar mensaje |
| `typing:start` | `{ conversationId }` | Inicio de escritura |
| `typing:stop` | `{ conversationId }` | Fin de escritura |
| `message:read` | `{ conversationId, messageId }` | Marcar como leído |
| `conversation:join` | `{ conversationId }` | Unirse a sala |
| `call:initiate` | `{ targetUserId, type, conversationId }` | Iniciar llamada |
| `call:answer` | `{ callerId, accepted, sdp }` | Responder llamada |
| `call:reject` | `{ callerId }` | Rechazar llamada |
| `call:end` | `{ targetUserId, duration }` | Terminar llamada |
| `call:ice-candidate` | `{ targetUserId, candidate }` | ICE candidate (WebRTC) |
| `call:offer` | `{ targetUserId, sdp }` | SDP offer (WebRTC) |
| `call:sdp-answer` | `{ callerId, sdp }` | SDP answer (WebRTC) |
| `status:update` | `{ status }` | Cambiar estado |

### Eventos recibidos (servidor → cliente)

| Evento | Datos | Descripción |
|--------|-------|-------------|
| `message:new` | Objeto mensaje completo | Nuevo mensaje |
| `message:edited` | Mensaje editado | Mensaje editado |
| `message:deleted` | `{ messageId, conversationId, deleteFor }` | Mensaje eliminado |
| `message:reaction` | `{ messageId, reactions }` | Nueva reacción |
| `message:read` | `{ conversationId, userId, messageId }` | Leído por usuario |
| `typing:start` | `{ conversationId, user }` | Usuario escribiendo |
| `typing:stop` | `{ conversationId, userId }` | Paró de escribir |
| `user:online` | `{ userId, status }` | Usuario se conectó |
| `user:offline` | `{ userId, lastSeen }` | Usuario se desconectó |
| `user:status` | `{ userId, status }` | Cambio de estado |
| `conversation:new` | Conversación completa | Nueva conversación |
| `conversation:updated` | Conversación actualizada | Grupo actualizado |
| `call:incoming` | `{ callerId, callerName, type, conversationId }` | Llamada entrante |
| `call:answered` | `{ accepted, sdp, answererId }` | Llamada respondida |
| `call:rejected` | `{ rejecterId }` | Llamada rechazada |
| `call:ended` | `{ enderId, duration }` | Llamada terminada |
| `call:ice-candidate` | `{ candidate, senderId }` | ICE candidate |
| `call:offer` | `{ sdp, callerId }` | SDP offer |
| `call:sdp-answer` | `{ sdp, answererId }` | SDP answer |

---

## 📋 Sistema de Permisos

Los permisos se gestionan por rol y también individualmente por usuario.

| Permiso | Descripción |
|---------|-------------|
| `send_messages` | Enviar mensajes de texto |
| `send_images` | Enviar imágenes |
| `send_audio` | Enviar mensajes de voz |
| `send_files` | Enviar archivos |
| `send_video` | Enviar videos |
| `use_emojis` | Usar emojis |
| `react_to_messages` | Reaccionar a mensajes |
| `pin_messages` | Fijar mensajes |
| `delete_own_messages` | Eliminar propios mensajes |
| `delete_any_messages` | Eliminar cualquier mensaje |
| `edit_own_messages` | Editar propios mensajes |
| `mention_all` | Usar @todos |
| `mention_here` | Usar @aqui |
| `create_groups` | Crear grupos |
| `manage_groups` | Administrar grupos |
| `invite_members` | Invitar miembros |
| `kick_members` | Expulsar miembros |
| `change_group_info` | Modificar info del grupo |
| `change_group_avatar` | Cambiar foto del grupo |
| `change_avatar` | Cambiar foto de perfil |
| `change_status` | Cambiar estado |
| `view_online_status` | Ver estado de otros |
| `make_audio_calls` | Hacer llamadas de audio |
| `make_video_calls` | Hacer videollamadas |
| `view_admin_panel` | Acceder al panel admin |
| `manage_users` | Gestionar usuarios |
| `manage_roles` | Gestionar roles |
| `manage_permissions` | Gestionar permisos |
| `manage_settings` | Gestionar configuración |
| `view_reports` | Ver reportes |
| `view_audit_logs` | Ver auditoría |
| `use_api` | Usar API externa |

---

## 🚀 Configuración Rápida

### 1. Variables de entorno (`.env`)
```env
PORT=5001
MONGODB_URI=mongodb://localhost:27018/chatv3
JWT_SECRET=tu-secreto-muy-seguro
JWT_EXPIRE=7d
CLIENT_URL=https://chatv3.ich.pe
EXTERNAL_API_SECRET=tu-api-key-externa
```

### 2. Usuario admin por defecto
- **Usuario:** `admin`
- **Contraseña:** `Admin@2024`
- ⚠️ Cambia la contraseña inmediatamente después del primer login

### 3. Ejemplo de integración desde PHP
```php
<?php
$apiKey = 'tu-api-key-secreta';
$apiUrl = 'https://chatv3.ich.pe/api/external/users';

$userData = [
  'username' => 'pedro.gomez',
  'fullName' => 'Pedro Gómez',
  'email' => 'pedro@colegio.edu.pe',
  'password' => 'Pass1234',
  'role' => 'alumno',
  'externalId' => 'ALU-' . $alumnoId
];

$ch = curl_init($apiUrl);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($userData));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
  'Content-Type: application/json',
  'X-API-Key: ' . $apiKey
]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$response = curl_exec($ch);
$result = json_decode($response, true);
```

### 4. SSL con Let's Encrypt
```bash
sudo apt install certbot python3-certbot-apache
sudo certbot --apache -d chatv3.ich.pe
# Luego copiar la config SSL:
sudo cp /home/ubuntu/chatv3/apache/chatv3.ich.pe.conf /etc/apache2/sites-available/
sudo apache2ctl configtest && sudo systemctl reload apache2
```

---

*Documentación generada para ChatV3 v3.0.0 - Academia ICH*
