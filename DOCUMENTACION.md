# ChatV3 - Documentacion Completa del Proyecto

**Aplicacion:** ChatV3 - Academia ICH (Academia Cesar Vallejo & ADUNI)
**Version:** 3.0.0
**Tipo:** Chat en tiempo real tipo WhatsApp/RocketChat para instituciones educativas

---

## 1. STACK TECNOLOGICO

### Backend
- **Runtime:** Node.js
- **Framework:** Express 4.x
- **Base de datos:** MongoDB (via Mongoose 8.x)
- **Tiempo real:** Socket.IO 4.x (WebSockets)
- **Autenticacion:** JWT (access token + refresh token)
- **Hash de contrasenas:** bcryptjs (salt rounds: 12)
- **Subida de archivos:** Multer (disk storage)
- **Procesamiento de imagenes:** Sharp
- **Push notifications (web):** web-push
- **Push notifications (movil):** Expo Push API (HTTP nativo, sin SDK)
- **Seguridad:** helmet, cors, express-rate-limit
- **Logging:** morgan

### Frontend (Web)
- **Framework:** React 18 + Vite 5
- **Estilos:** Tailwind CSS 3 + dark mode
- **Routing:** React Router DOM 6
- **HTTP:** Axios (con interceptores para JWT refresh automatico)
- **Socket:** socket.io-client
- **Animaciones:** Framer Motion
- **Notificaciones UI:** react-hot-toast
- **Emojis:** emoji-picker-react
- **Audio visual:** wavesurfer.js (visualizacion de audio)
- **QR:** qrcode.react
- **Iconos:** react-icons
- **Fechas:** date-fns

### App Movil
- **Framework:** React Native (Expo) - carpeta `chatv3-native/`
- **Push:** Expo Push Notifications (token formato `ExponentPushToken[...]`)

---

## 2. ESTRUCTURA DE ARCHIVOS

```
chatv3/
├── backend/
│   ├── server.js                        # Entry point
│   ├── package.json
│   ├── uploads/                         # Archivos subidos (generado en runtime)
│   │   ├── avatars/
│   │   ├── groups/
│   │   ├── images/
│   │   ├── audio/
│   │   ├── videos/
│   │   └── files/
│   └── src/
│       ├── config/
│       │   ├── database.js              # Conexion MongoDB
│       │   ├── permissions.js           # Sistema de permisos
│       │   └── seed.js                  # Datos iniciales (admin + settings)
│       ├── models/
│       │   ├── User.js
│       │   ├── Conversation.js
│       │   ├── Message.js
│       │   ├── Settings.js
│       │   └── AuditLog.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── userController.js
│       │   ├── conversationController.js
│       │   ├── messageController.js
│       │   └── adminController.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── users.js
│       │   ├── conversations.js
│       │   ├── messages.js
│       │   ├── admin.js
│       │   └── external.js              # API externa por API Key
│       ├── middleware/
│       │   ├── auth.js                  # JWT + roles + permisos + API Key
│       │   └── upload.js                # Multer configs por tipo de archivo
│       ├── socket/
│       │   └── index.js                 # Toda la logica de Socket.IO
│       └── utils/
│           ├── onlineUsers.js           # Map global userId -> Set<socketId>
│           └── pushNotifications.js     # Expo Push API
├── frontend/
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                      # Router + providers + tema
│       ├── services/
│       │   └── api.js                   # Todos los endpoints HTTP
│       ├── contexts/
│       │   ├── AuthContext.jsx          # Estado de autenticacion global
│       │   ├── SocketContext.jsx        # Conexion socket global
│       │   └── ChatContext.jsx          # Estado del chat global
│       ├── pages/
│       │   ├── LoginPage.jsx
│       │   ├── ChatPage.jsx
│       │   └── AdminPage.jsx
│       ├── components/
│       │   ├── Chat/
│       │   │   ├── ChatList.jsx         # Lista de conversaciones sidebar
│       │   │   ├── ChatWindow.jsx       # Ventana de mensajes
│       │   │   ├── MessageBubble.jsx    # Burbuja individual de mensaje
│       │   │   └── MessageInput.jsx     # Input + adjuntos + audio + emojis
│       │   ├── Admin/
│       │   │   ├── AdminStats.jsx
│       │   │   ├── UserManagement.jsx
│       │   │   ├── RolePermissions.jsx
│       │   │   ├── SystemSettings.jsx
│       │   │   ├── AuditLogs.jsx
│       │   │   └── ApiKeysPanel.jsx
│       │   ├── Group/
│       │   │   ├── GroupCreate.jsx
│       │   │   └── GroupInfo.jsx
│       │   ├── Call/
│       │   │   ├── CallModal.jsx        # Llamadas 1-a-1 WebRTC
│       │   │   └── GroupCallModal.jsx   # Llamadas grupales WebRTC
│       │   ├── Profile/
│       │   │   └── ProfilePanel.jsx
│       │   └── common/
│       │       ├── Avatar.jsx
│       │       ├── Modal.jsx
│       │       └── ImageViewer.jsx
│       └── utils/
│           ├── permissions.js
│           ├── dateUtils.js
│           └── imageUtils.js
└── chatv3-native/                       # App movil Expo (estructura basica)
    ├── index.js
    └── assets/
```

---

## 3. VARIABLES DE ENTORNO (.env del backend)

El archivo `.env` debe estar en `/backend/.env`:

```env
# Base de datos
MONGODB_URI=mongodb://localhost:27017/chatv3

# JWT
JWT_SECRET=tu_secreto_jwt_muy_seguro
JWT_EXPIRE=7d
JWT_REFRESH_SECRET=tu_secreto_refresh_muy_seguro
JWT_REFRESH_EXPIRE=30d

# Servidor
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# API Externa (integracion con sistemas externos)
EXTERNAL_API_SECRET=tu_api_key_secreta_para_integracion

# Subida de archivos (MB)
UPLOAD_MAX_SIZE=50

# Web Push (opcional, para notificaciones web)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_EMAIL=mailto:admin@ich.edu.pe
```

**Notas importantes:**
- `EXTERNAL_API_SECRET`: Clave que sistemas externos deben enviar en el header `X-API-Key` para usar la API externa.
- Las push notifications moviles van via Expo Push API (sin credenciales propias, usa la infraestructura de Expo).
- No se necesitan credenciales de terceros (no hay OAuth, no hay SendGrid, no hay S3, todo es local).

---

## 4. MODELOS DE BASE DE DATOS (MongoDB)

### User
```
_id, username (unico, 3-30 chars), fullName, email (unico),
password (bcrypt), role: 'admin'|'auxiliar'|'alumno',
avatar (URL), status: 'online'|'offline'|'away'|'busy',
statusMessage (max 100), lastSeen, isActive,
permissions: [String],
pushSubscription (web push object),
expoPushToken (Expo token),
settings: { notifications, soundEnabled, theme, language, showReadReceipts, showOnlineStatus, wallpaper },
externalId (para integracion externa),
createdBy (ref User),
timestamps
```

### Conversation
```
_id, type: 'direct'|'group', name, description, avatar,
participants: [{
  user (ref User), role: 'member'|'admin'|'owner',
  joinedAt, mutedUntil, isArchived, lastRead (ref Message),
  notificationsEnabled
}],
lastMessage (ref Message), createdBy (ref User),
isActive, pinnedMessages: [ref Message],
inviteLink, isSilenced,
timestamps
```

### Message
```
_id, conversation (ref), sender (ref User),
type: 'text'|'image'|'audio'|'video'|'file'|'sticker'|'gif'|'call'|'system',
content, fileUrl, fileName, fileSize, fileMimeType,
duration (segundos, para audio/video),
thumbnailUrl, width, height (para imagenes),
replyTo (ref Message),
reactions: [{ emoji, users: [ref User] }],
deliveredTo: [{ user, at }],
readBy: [{ user, at }],
isEdited, editedAt, originalContent,
isDeleted, deletedAt, deletedBy, deleteType: 'for_me'|'for_all',
isPinned, pinnedBy, pinnedAt,
callData: { type: 'audio'|'video', status: 'missed'|'answered'|'rejected', duration },
mentions: [ref User], mentionAll,
timestamps
```

### Settings
```
_id, key (unico), value (Mixed), label, description, category,
type: 'string'|'boolean'|'number'|'json', updatedBy (ref User),
timestamps
```

### AuditLog
```
_id, user (ref User), action, resource, resourceId,
details (Mixed), ip, userAgent,
timestamps
```

---

## 5. API REST - ENDPOINTS

**Base URL:** `/api`
**Autenticacion:** Header `Authorization: Bearer <token>` (excepto login y QR)
**API Externa:** Header `X-API-Key: <EXTERNAL_API_SECRET>`

### 5.1 Auth (`/api/auth`)

| Metodo | Ruta | Auth | Descripcion |
|--------|------|------|-------------|
| POST | `/login` | No | Login con username/email + password. Rate limit: 20/15min |
| POST | `/logout` | Si | Cierra sesion, marca usuario offline |
| POST | `/refresh` | No | Renueva token con refreshToken |
| GET | `/me` | Si | Retorna usuario autenticado |
| PUT | `/profile` | Si | Actualiza fullName, statusMessage, settings, status |
| POST | `/avatar` | Si + permiso CHANGE_AVATAR | Sube avatar (multipart/form-data, campo `avatar`) |
| PUT | `/password` | Si | Cambia contrasena (currentPassword, newPassword) |
| PUT | `/push-token` | Si | Guarda Expo push token |
| POST | `/qr-generate` | No | Genera codigo QR (body: { code, expiresAt }) |
| POST | `/qr-login` | No | Login con QR (header X-QR-Code o body: { code }) |
| POST | `/qr-link` | Si | Vincula usuario al codigo QR (body: { code, userId }) |

**Respuesta de login/qr-login:**
```json
{
  "token": "eyJ...",
  "refreshToken": "eyJ...",
  "user": { ...usuario sin password }
}
```

### 5.2 Users (`/api/users`) - Requiere auth

| Metodo | Ruta | Descripcion |
|--------|------|-------------|
| GET | `/` | Lista usuarios (params: search, role) |
| GET | `/:id` | Obtiene usuario por ID |

### 5.3 Conversations (`/api/conversations`) - Requiere auth

| Metodo | Ruta | Descripcion |
|--------|------|-------------|
| GET | `/` | Lista conversaciones del usuario autenticado |
| POST | `/direct` | Crea o retorna conversacion directa (body: { userId }) |
| POST | `/group` | Crea grupo (multipart: name, description, userIds[], avatar?) |
| GET | `/:id` | Obtiene conversacion por ID |
| PUT | `/:id` | Actualiza grupo (multipart: name, description, avatar?) |
| POST | `/:id/members` | Agrega miembros (body: { userIds: [] }) |
| DELETE | `/:id/members/:userId` | Elimina miembro |
| PUT | `/:id/silence` | Toggle silencio del grupo |

### 5.4 Messages (`/api/messages`) - Requiere auth

| Metodo | Ruta | Descripcion |
|--------|------|-------------|
| GET | `/link-preview?url=` | Preview de URL |
| GET | `/conversation/:id?page=1&limit=50` | Mensajes paginados |
| POST | `/conversation/:id?type=text` | Envia mensaje (multipart si hay archivo, campo `file`) |
| PUT | `/:msgId` | Edita mensaje (body: { content }) |
| DELETE | `/:msgId` | Elimina mensaje (body: { deleteFor: 'for_me'|'for_all' }) |
| POST | `/:msgId/react` | Reacciona (body: { emoji }) |
| POST | `/conversation/:id/read` | Marca como leido (body: { messageId }) |
| GET | `/:msgId/readers` | Lista de usuarios que leyeron |

**Tipos de mensaje al enviar (query param `type`):**
`text`, `image`, `audio`, `video`, `file`

### 5.5 Admin (`/api/admin`) - Requiere auth + permiso especifico

| Metodo | Ruta | Permiso | Descripcion |
|--------|------|---------|-------------|
| GET | `/stats` | VIEW_ADMIN_PANEL | Estadisticas generales |
| GET | `/audit-logs?page=1&limit=50` | VIEW_AUDIT_LOGS | Logs de auditoria |
| GET | `/users?search=&role=&page=1&limit=50` | MANAGE_USERS | Lista todos los usuarios |
| POST | `/users` | MANAGE_USERS | Crea usuario (username, fullName, email, password, role) |
| PUT | `/users/:id` | MANAGE_USERS | Actualiza usuario |
| PUT | `/users/username/:username` | MANAGE_USERS | Actualiza usuario por username |
| DELETE | `/users/:id` | MANAGE_USERS | Desactiva usuario (soft delete) |
| POST | `/users/:id/reset-password` | MANAGE_USERS | Resetea contrasena (body: { newPassword }) |
| PUT | `/users/:id/permissions` | MANAGE_PERMISSIONS | Permisos individuales (body: { permissions: [] }) |
| PUT | `/roles/permissions` | MANAGE_PERMISSIONS | Permisos de un rol (body: { role, permissions: [] }) |
| GET | `/roles/permissions/:role` | MANAGE_PERMISSIONS | Obtiene permisos del rol |
| GET | `/settings` | MANAGE_SETTINGS | Obtiene configuracion del sistema |
| PUT | `/settings` | MANAGE_SETTINGS | Actualiza configuracion (body: { key: value, ... }) |

### 5.6 API Externa (`/api/external`) - Requiere header `X-API-Key`

Esta API es para integracion con sistemas externos (ej: sistema academico).

**Usuarios:**
| Metodo | Ruta | Descripcion |
|--------|------|-------------|
| POST | `/users` | Crea usuario (username, fullName, email, password, role?, externalId?) |
| GET | `/users?search=&role=&page=1&limit=50&isActive=` | Lista usuarios |
| PUT | `/users/:id` | Actualiza usuario (fullName, email, role, isActive, externalId) |
| PUT | `/users/:id/password` | Cambia contrasena (currentPassword, newPassword) |

**Grupos:**
| Metodo | Ruta | Descripcion |
|--------|------|-------------|
| POST | `/groups` | Crea grupo (name, description?, memberUsernames[]? o memberIds[]?) |
| GET | `/groups?search=&page=1&limit=50` | Lista grupos |
| GET | `/groups/:id` | Obtiene grupo por ID |
| PUT | `/groups/:id` | Actualiza grupo (name, description, avatar) |
| POST | `/groups/:id/members` | Agrega miembros (memberUsernames[] o memberIds[]) |
| DELETE | `/groups/:id/members/:userId` | Elimina miembro |

---

## 6. SOCKET.IO - EVENTOS EN TIEMPO REAL

**Autenticacion:** El cliente debe enviar el JWT en el handshake:
```js
const socket = io(SERVER_URL, {
  auth: { token: 'Bearer eyJ...' }
  // o query: { token: 'eyJ...' }
});
```

### Eventos que el CLIENTE emite (cliente -> servidor)

| Evento | Payload | Descripcion |
|--------|---------|-------------|
| `message:send` | `{ conversationId, content, type?, replyToId?, mentions? }` | Envia mensaje de texto |
| `typing:start` | `{ conversationId }` | Inicio de escritura |
| `typing:stop` | `{ conversationId }` | Fin de escritura |
| `message:read` | `{ conversationId, messageId }` | Marca mensajes como leidos |
| `status:update` | `{ status }` | Cambia estado (online/away/busy/offline) |
| `conversation:join` | `{ conversationId }` | Une al socket a la sala de conversacion |
| `call:initiate` | `{ targetUserId, type, conversationId }` | Inicia llamada 1-a-1 |
| `call:accept` | `{ callerId }` | Acepta llamada entrante |
| `call:reject` | `{ callerId }` | Rechaza llamada |
| `call:answer` | `{ callerId, accepted }` | Responde llamada |
| `call:end` | `{ targetUserId, conversationId, duration }` | Termina llamada |
| `call:offer` | `{ targetUserId, sdp }` | WebRTC offer |
| `call:sdp-answer` | `{ callerId, sdp }` | WebRTC answer |
| `call:ice-candidate` | `{ targetUserId, candidate }` | ICE candidate |
| `call:group-start` | `{ conversationId, type }` | Inicia llamada grupal |
| `call:group-join` | `{ callId }` | Se une a llamada grupal |
| `call:group-leave` | `{ callId }` | Sale de llamada grupal |
| `call:group-offer` | `{ callId, targetPeerId, sdp }` | WebRTC offer grupal |
| `call:group-answer` | `{ callId, targetPeerId, sdp }` | WebRTC answer grupal |
| `call:group-ice` | `{ callId, targetPeerId, candidate }` | ICE candidate grupal |

### Eventos que el SERVIDOR emite (servidor -> cliente)

| Evento | Payload | Descripcion |
|--------|---------|-------------|
| `message:new` | `{ ...mensaje_populado }` | Nuevo mensaje en conversacion |
| `message:read` | `{ conversationId, userId, messageId }` | Mensaje leido |
| `typing:start` | `{ conversationId, user: { _id, username, fullName } }` | Alguien escribe |
| `typing:stop` | `{ conversationId, userId }` | Alguien dejo de escribir |
| `user:online` | `{ userId, status: 'online' }` | Usuario se conecto |
| `user:offline` | `{ userId, lastSeen }` | Usuario se desconecto |
| `user:status` | `{ userId, status }` | Cambio de estado |
| `user:avatar-updated` | `{ userId, avatar }` | Avatar actualizado |
| `call:incoming` | `{ callerId, callerName, callerAvatar, type, conversationId, socketId }` | Llamada entrante |
| `call:ringing` | `{ targetUserId }` | Llamada en tono |
| `call:accepted` | `{ calleeId }` | Llamada aceptada |
| `call:rejected` | `{ rejecterId }` | Llamada rechazada |
| `call:answered` | `{ accepted, answererId }` | Respuesta de llamada |
| `call:ended` | `{ enderId, duration }` | Llamada terminada |
| `call:user-offline` | `{ targetUserId }` | Usuario destino offline |
| `call:offer` | `{ sdp, callerId }` | WebRTC offer recibido |
| `call:sdp-answer` | `{ sdp, answererId }` | WebRTC answer recibido |
| `call:ice-candidate` | `{ candidate, senderId }` | ICE candidate recibido |
| `call:group-incoming` | `{ callId, conversationId, type, callerId, callerName, callerAvatar, groupName }` | Llamada grupal entrante |
| `call:group-started` | `{ callId, participants }` | Llamada grupal iniciada |
| `call:group-joined` | `{ callId, peers }` | Se unio a llamada grupal |
| `call:group-peer-joined` | `{ callId, peerId, peerName, peerAvatar }` | Nuevo peer en llamada |
| `call:group-peer-left` | `{ callId, peerId }` | Peer salio de llamada |
| `call:group-offer` | `{ callId, sdp, senderId }` | Offer grupal |
| `call:group-answer` | `{ callId, sdp, senderId }` | Answer grupal |
| `call:group-ice` | `{ callId, candidate, senderId }` | ICE grupal |
| `error` | `{ message }` | Error generico |

### Salas (Rooms) de Socket.IO
- `user:{userId}` - Sala personal de cada usuario
- `conv:{conversationId}` - Sala de cada conversacion

---

## 7. SISTEMA DE ROLES Y PERMISOS

### Roles
- `admin` - Acceso total a todo
- `auxiliar` - Moderador con casi todos los permisos
- `alumno` - Usuario basico

### Permisos disponibles

**Mensajeria:**
`send_messages`, `send_images`, `send_audio`, `send_files`, `send_video`,
`send_stickers`, `send_gifs`, `use_emojis`, `react_to_messages`

**Moderacion:**
`mention_all`, `mention_here`, `pin_messages`,
`delete_own_messages`, `delete_any_messages`, `edit_own_messages`, `silence_group`

**Grupos:**
`create_direct_messages`, `create_groups`, `manage_groups`, `invite_members`,
`kick_members`, `change_group_info`, `change_group_avatar`

**Perfil:**
`change_avatar`, `change_status`, `view_online_status`, `change_own_password`

**Comunicacion:**
`make_audio_calls`, `make_video_calls`

**Administracion:**
`view_admin_panel`, `manage_users`, `manage_roles`, `manage_permissions`,
`manage_settings`, `view_reports`, `view_audit_logs`, `use_api`

### Permisos por defecto

| Permiso | admin | auxiliar | alumno |
|---------|-------|----------|--------|
| Todos los permisos | SI | - | - |
| Enviar mensajes/imagenes/audio/video/archivos | - | SI | texto + imagenes + audio |
| Stickers/GIFs | - | SI | No |
| Mencionar @todos | - | SI | No |
| Fijar mensajes | - | SI | No |
| Crear grupos | - | SI | No |
| Silenciar grupo | - | SI | No |
| Llamadas audio/video | - | SI | SI |
| Panel admin | SI | No (solo VIEW si se asigna) | No |

---

## 8. CONFIGURACION DEL SISTEMA (Settings)

Claves de configuracion almacenadas en MongoDB (coleccion `settings`):

| Clave | Tipo | Default | Descripcion |
|-------|------|---------|-------------|
| `app_name` | string | "ChatV3 - Academia ICH" | Nombre de la app |
| `app_logo` | string | null | URL del logo |
| `registration_enabled` | boolean | false | Registro publico habilitado |
| `max_file_size_mb` | number | 50 | Tamano maximo de archivo en MB |
| `allowed_file_types` | string | "image,audio,video,pdf,doc" | Tipos permitidos |
| `maintenance_mode` | boolean | false | Modo mantenimiento |
| `default_role` | string | "alumno" | Rol por defecto para nuevos usuarios |
| `message_retention_days` | number | 365 | Dias de retencion de mensajes |

---

## 9. SUBIDA DE ARCHIVOS

Los archivos se almacenan en disco en `backend/uploads/`:

| Tipo | Carpeta | Extensiones | Tamano max |
|------|---------|-------------|------------|
| Avatar de usuario | `uploads/avatars/` | .jpg .jpeg .png .webp | 5 MB |
| Avatar de grupo | `uploads/groups/` | .jpg .jpeg .png .webp | 5 MB |
| Imagenes | `uploads/images/` | .jpg .jpeg .png .gif .webp | UPLOAD_MAX_SIZE |
| Audio | `uploads/audio/` | .mp3 .wav .ogg .m4a .webm .oga .mp4 | UPLOAD_MAX_SIZE |
| Video | `uploads/videos/` | .mp4 .webm .mov .avi | UPLOAD_MAX_SIZE |
| Archivos | `uploads/files/` | Cualquiera | UPLOAD_MAX_SIZE |

Los archivos se sirven estaticamente en `/uploads/{filename}`.

Socket.IO tiene un buffer maximo de 100 MB para transferencia directa por socket.

---

## 10. AUTENTICACION - FLUJO COMPLETO

### Login normal
1. `POST /api/auth/login` con `{ username, password }`
2. Recibe `{ token, refreshToken, user }`
3. Guardar en `localStorage` con keys `token` y `refreshToken`
4. Cada request lleva header `Authorization: Bearer <token>`
5. Si el request retorna 401, el interceptor de Axios intenta `POST /api/auth/refresh` con el refreshToken
6. Si el refresh falla, limpia localStorage y redirige a `/login`

### Login por QR
1. App web genera un UUID + expiresAt y llama `POST /api/auth/qr-generate`
2. Muestra el codigo como QR en pantalla
3. App movil escanea el QR y llama `POST /api/auth/qr-link` (con su JWT) para vincular su userId al codigo
4. App web hace polling a `POST /api/auth/qr-login` con el codigo
5. Si el codigo ya tiene userId vinculado, retorna tokens

### Socket autenticacion
```js
const socket = io(SERVER_URL, {
  auth: { token: localStorage.getItem('token') }
});
```

---

## 11. RATE LIMITING

- `/api/auth/login`: Max 20 requests cada 15 minutos (por IP)
- `/api/*`: Max 300 requests por minuto (por IP)

---

## 12. USUARIO ADMIN POR DEFECTO (seed)

Ejecutar `npm run seed` en el backend para crear:
- **username:** `admin`
- **password:** `Admin@2024`
- **email:** `admin@ich.edu.pe`
- **rol:** `admin`

---

## 13. LLAMADAS WEBRTC - FLUJO

### Llamada 1-a-1
1. Caller emite `call:initiate` -> servidor lo reenvía al callee como `call:incoming`
2. Callee emite `call:accept` -> servidor notifica al caller como `call:accepted`
3. Caller emite `call:offer` (SDP offer) -> reenvía al callee
4. Callee emite `call:sdp-answer` (SDP answer) -> reenvía al caller
5. Ambos intercambian `call:ice-candidate`
6. Cualquiera emite `call:end` para terminar

### Llamada grupal (Mesh P2P)
1. Iniciador emite `call:group-start` -> servidor notifica a todos como `call:group-incoming`
2. Cada participante emite `call:group-join`
3. Servidor retorna lista de peers existentes (`call:group-joined`)
4. El nuevo peer crea offers para cada peer existente (`call:group-offer`)
5. Peers responden con `call:group-answer`
6. Intercambio de `call:group-ice`
7. Al salir: `call:group-leave`

---

## 14. PUSH NOTIFICATIONS

### Web (web-push / VAPID)
- Requiere VAPID keys en `.env`
- Usuario suscribe al servicio worker
- El objeto `pushSubscription` se guarda en el modelo User

### Movil (Expo)
- No requiere credenciales propias
- Token formato: `ExponentPushToken[xxxxxx]`
- Se envia via `PUT /api/auth/push-token`
- El servidor llama directamente a `https://exp.host/--/api/v2/push/send`
- Se envian automaticamente cuando llega un mensaje y el usuario esta offline

---

## 15. HEALTH CHECK

```
GET /api/health

Respuesta:
{
  "status": "OK",
  "version": "3.0.0",
  "app": "ChatV3 - Academia ICH",
  "timestamp": "2024-..."
}
```

---

## 16. PRODUCCION

En `NODE_ENV=production`:
- El backend sirve el frontend desde `frontend/dist/`
- Todas las rutas no-API retornan `frontend/dist/index.html`
- Comando de build: `cd frontend && npm run build`

---

## 17. DEPENDENCIAS COMPLETAS

### Backend (`backend/package.json`)
```json
{
  "express": "^4.18.2",
  "socket.io": "^4.7.2",
  "mongoose": "^8.0.3",
  "bcryptjs": "^2.4.3",
  "jsonwebtoken": "^9.0.2",
  "multer": "^1.4.5-lts.1",
  "sharp": "^0.33.1",
  "cors": "^2.8.5",
  "dotenv": "^16.3.1",
  "express-rate-limit": "^7.1.5",
  "helmet": "^7.1.0",
  "morgan": "^1.10.0",
  "uuid": "^9.0.1",
  "web-push": "^3.6.7",
  "date-fns": "^3.0.6",
  "nodemon": "^3.0.2"
}
```

### Frontend (`frontend/package.json`)
```json
{
  "react": "^18.2.0",
  "react-dom": "^18.2.0",
  "react-router-dom": "^6.21.1",
  "axios": "^1.6.3",
  "socket.io-client": "^4.7.2",
  "framer-motion": "^10.17.9",
  "react-hot-toast": "^2.4.1",
  "react-icons": "^5.0.1",
  "emoji-picker-react": "^4.6.4",
  "wavesurfer.js": "^7.7.2",
  "qrcode.react": "^4.2.0",
  "date-fns": "^3.0.6",
  "clsx": "^2.1.0",
  "tailwindcss": "^3.4.0",
  "vite": "^5.0.8"
}
```

---

## 18. SCRIPTS DE INICIO

```bash
# Backend - desarrollo
cd backend && npm install && npm run dev

# Backend - seed (primer uso)
cd backend && npm run seed

# Frontend - desarrollo
cd frontend && npm install && npm run dev

# Frontend - build produccion
cd frontend && npm run build

# Produccion completa (backend sirve frontend)
cd backend && NODE_ENV=production npm start
```

---

## 19. SEGURIDAD

- Contrasenas hasheadas con bcrypt (12 rounds)
- JWT con access token (7d) + refresh token (30d)
- Helmet para headers HTTP seguros
- CORS configurado por `CLIENT_URL`
- Rate limiting en login y API general
- Middleware de autenticacion en todas las rutas protegidas
- Sistema de permisos granular por accion
- Audit log de todas las acciones administrativas
- `toJSON()` del modelo User excluye `password` y `pushSubscription`

---

## 20. NOTAS DE ARQUITECTURA

- El servidor inyecta la instancia `io` de Socket.IO en `req.io` para que los controladores HTTP puedan emitir eventos en tiempo real.
- `onlineUsers` es un Map global (en memoria) que mapea `userId -> Set<socketId>`. Un usuario puede tener multiples conexiones simultaneas.
- Las llamadas grupales usan `groupCalls` (Map en memoria) para trackear participantes. Si el servidor se reinicia, las llamadas en curso se pierden.
- La API externa (`/api/external`) esta disenada para integracion con el sistema academico: puede crear/actualizar usuarios y grupos sin autenticacion de usuario, solo con la API Key.
- El "silenciado" de un grupo (`isSilenced: true`) significa que solo auxiliares y admins pueden escribir en el.
- `deleteType: 'for_me'` oculta el mensaje solo para el que lo borra; `for_all` lo marca como eliminado para todos (`isDeleted: true`).
