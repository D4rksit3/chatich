# ICHCHAT — Descripción Completa del Sistema

**Aplicación:** ICHCHAT  
**Base:** ChatV3 - Academia ICH (César Vallejo & ADUNI)  
**Versión:** 3.0.0  
**Tipo:** Plataforma de mensajería institucional en tiempo real (estilo WhatsApp/RocketChat)  
**URL pública:** https://chatv3.ich.pe

---

## STACK TECNOLÓGICO

### Backend
- **Node.js + Express 4** — servidor REST + WebSocket
- **MongoDB + Mongoose 8** — base de datos principal
- **Socket.IO 4** — tiempo real (mensajes, llamadas, presencia)
- **JWT** — autenticación (access token 7d + refresh token 30d)
- **bcryptjs** — hash de contraseñas (salt 12)
- **Multer** — subida de archivos (imagen, audio, video, docs)
- **Sharp** — compresión/redimensionado de imágenes en servidor (max 1920×1080, WebP calidad 80)
- **web-push** — notificaciones push Web (VAPID)
- **Expo Push API** — notificaciones push móvil (HTTP nativo)
- **helmet + cors + express-rate-limit** — seguridad
- **PM2** — proceso en producción (`finia-backend`)

### Frontend Web
- **React 18 + Vite 5**
- **Tailwind CSS 3** — estilos + dark mode
- **React Router DOM 6** — routing
- **Axios** — HTTP con interceptores JWT refresh automático
- **socket.io-client** — tiempo real
- **Framer Motion** — animaciones
- **react-hot-toast** — notificaciones UI
- **emoji-picker-react** — selector de emojis
- **wavesurfer.js** — visualización de audio
- **qrcode.react** — QR para login
- **react-icons** — íconos
- **date-fns** — formateo de fechas

### App Móvil
- **Expo SDK 54** + **React Native 0.81.5** + **React 19**
- **React Navigation** — navegación nativa
- **socket.io-client** — tiempo real
- **expo-audio** — grabación y reproducción de audio
- **expo-av** — reproducción de video
- **expo-image-picker** — galería y cámara
- **expo-image-manipulator** — compresión de imágenes en cliente (1280px, q=0.75)
- **expo-sqlite** — base de datos local (ichchat.db)
- **expo-notifications** — push notifications
- **react-native-webrtc** — llamadas de voz/video (WebRTC, requiere EAS build)
- **@react-native-community/netinfo** — detección de conectividad
- Puerto Metro: **8083**
- Build: `eas build --profile development --platform android`

---

## ARQUITECTURA DEL SISTEMA

```
chatv3/
├── backend/           ← API REST + Socket.IO (puerto 5001)
│   ├── server.js
│   ├── uploads/       ← archivos en disco
│   │   ├── avatars/
│   │   ├── groups/
│   │   ├── images/
│   │   ├── audio/
│   │   ├── videos/
│   │   └── files/
│   └── src/
│       ├── config/    ← database.js, permissions.js, seed.js
│       ├── models/    ← User, Conversation, Message, Settings, AuditLog
│       ├── controllers/
│       ├── routes/    ← auth, users, conversations, messages, admin, external
│       ├── middleware/ ← auth.js (JWT+permisos+APIKey), upload.js (multer)
│       ├── socket/    ← index.js (toda la lógica Socket.IO)
│       └── utils/     ← onlineUsers.js, pushNotifications.js
├── frontend/          ← React 18 + Vite (web)
│   └── src/
│       ├── pages/     ← LoginPage, ChatPage, AdminPage
│       ├── components/
│       │   ├── Chat/  ← ChatList, ChatWindow, MessageBubble, MessageInput
│       │   ├── Call/  ← CallModal, GroupCallModal
│       │   ├── Admin/ ← UserManagement, RolePermissions, SystemSettings,
│       │   │            AdminStats, ApiKeysPanel, AuditLogs
│       │   ├── Profile/ ← ProfilePanel
│       │   ├── Group/
│       │   └── common/
│       ├── contexts/  ← AuthContext, ChatContext, SocketContext
│       ├── services/  ← api.js
│       └── hooks/
└── chatv3-native/     ← React Native / Expo (móvil)
    └── src/
        ├── screens/   ← Login, Home, Chat, Call, Profile, NewChat,
        │                GroupInfo, UserProfile, QRScanner, Onboarding
        ├── context/   ← AuthContext, ChatContext
        ├── services/  ← api.js, localDB.js (SQLite offline)
        └── utils/     ← soundManager.js
```

---

## MODELOS DE DATOS

### User
```
username        String  único, 3-30 chars
fullName        String  requerido
email           String  único, lowercase
password        String  hash bcrypt
role            Enum    'admin' | 'auxiliar' | 'alumno'
avatar          String  URL | null
status          Enum    'online' | 'offline' | 'away' | 'busy'
statusMessage   String  max 100 chars
lastSeen        Date
settings: {
  notifications     Boolean   default true
  soundEnabled      Boolean   default true
  theme             Enum      'light' | 'dark' | 'auto'
  language          String    default 'es'
  showReadReceipts  Boolean   default true
  showOnlineStatus  Boolean   default true
  wallpaper         String    null
}
devices[]: {
  deviceId, deviceName, deviceType('web'|'mobile'|'tablet'),
  browser, os, ip, lastSeen, linkedByQR
}
expoPushToken       String    push móvil (ExponentPushToken[...])
pushSubscription    Object    push web (VAPID)
permissions[]       String[]  permisos individuales
```

### Conversation
```
type            Enum    'direct' | 'group' | 'community'
name            String  max 100 chars (grupos/comunidades)
description     String  max 300 chars
avatar          String  URL | null
participants[]: {
  user              ref User
  role              'member' | 'admin' | 'owner'
  joinedAt          Date
  mutedUntil        Date
  isArchived        Boolean
  lastRead          ref Message
  notificationsEnabled Boolean
}
lastMessage     ref Message
createdBy       ref User
isActive        Boolean
pinnedMessages[]
inviteLink      String  UUID
isSilenced      Boolean   solo admin/auxiliar escriben si true
archivedBy[]    userIds   archivado por usuario (no global)
```

### Message
```
conversation    ref Conversation
sender          ref User
type            Enum  'text'|'image'|'audio'|'video'|'file'|'sticker'|'gif'|'call'|'system'
content         String  texto o URL sticker/gif
fileUrl         String  ruta al archivo subido
fileName        String
fileSize        Number
fileMimeType    String
duration        Number  segundos (audio/video)
thumbnailUrl    String
width, height   Number  (imágenes)
replyTo         ref Message
reactions[]: {
  emoji         String
  users[]       ref User   máx 1 emoji por usuario (toggle)
}
deliveredTo[]:  [{ user, at: Date }]
readBy[]:       [{ user, at: Date }]
isDeleted       Boolean
deleteType      'for_me' | 'for_all'
isEdited        Boolean
originalContent String
callData: { type, status, duration }
mentions[]      ref User[]
mentionAll      Boolean
```

### Settings
```
key         String  único
value       Mixed
label       String
description String
category    String
type        'string' | 'boolean' | 'number' | 'json'
updatedBy   ref User
```

### AuditLog
```
user        ref User
action      String  requerido
resource    String
resourceId  ObjectId
details     Mixed
ip          String
userAgent   String
createdAt   Date (índice desc)
```

---

## ROLES Y PERMISOS

**3 roles:** `admin` | `auxiliar` | `alumno`

| Permiso | Admin | Auxiliar | Alumno |
|---|:---:|:---:|:---:|
| Enviar mensajes | ✅ | ✅ | ✅ |
| Enviar imágenes | ✅ | ✅ | ✅ |
| Enviar audio | ✅ | ✅ | ✅ |
| Enviar video | ✅ | ✅ | ✅ |
| Enviar archivos | ✅ | ✅ | ✅ |
| Enviar stickers/GIFs | ✅ | ✅ | ❌ |
| Usar emojis | ✅ | ✅ | ✅ |
| Reaccionar a mensajes | ✅ | ✅ | ✅ |
| Mencionar @todos/@aqui | ✅ | ✅ | ❌ |
| Fijar mensajes | ✅ | ✅ | ❌ |
| Eliminar propios mensajes | ✅ | ✅ | ✅ |
| Eliminar cualquier mensaje | ✅ | ❌ | ❌ |
| Editar propios mensajes | ✅ | ✅ | ✅ |
| Crear conversaciones directas | ✅ | ✅ | ✅ |
| Crear grupos | ✅ | ✅ | ❌ |
| Administrar grupos | ✅ | ✅ | ❌ |
| Invitar miembros | ✅ | ✅ | ✅ |
| Expulsar miembros | ✅ | ✅ | ❌ |
| Cambiar info del grupo | ✅ | ✅ | ❌ |
| Silenciar grupo | ✅ | ✅ | ❌ |
| Publicar en comunidades | ✅ | ✅ | ❌ |
| Cambiar foto de perfil | ✅ | ✅ | ✅ |
| Cambiar estado | ✅ | ✅ | ✅ |
| Ver estado en línea | ✅ | ✅ | ✅ |
| Cambiar propia contraseña | ✅ | ✅ | ✅ |
| Llamadas de voz | ✅ | ✅ | ✅ |
| Videollamadas | ✅ | ✅ | ✅ |
| Ver panel admin | ✅ | ❌ | ❌ |
| Gestionar usuarios | ✅ | ❌ | ❌ |
| Gestionar roles/permisos | ✅ | ❌ | ❌ |
| Gestionar configuración | ✅ | ❌ | ❌ |
| Ver reportes/auditoría | ✅ | ❌ | ❌ |
| Usar API externa | ✅ | ❌ | ❌ |

> Los permisos por rol son configurables desde el panel admin. También se pueden sobreescribir individualmente por usuario.

---

## API REST

### Auth — `/api/auth`
```
POST   /login                   username + password → { token, refreshToken, user, deviceId }
POST   /refresh                 refreshToken → { token, refreshToken }
POST   /logout
GET    /me
PUT    /profile                 fullName, statusMessage, settings
POST   /avatar                  multipart (requiere permiso CHANGE_AVATAR)
PUT    /password                currentPassword + newPassword
PUT    /push-token              expoPushToken (móvil)
POST   /web-push                PushSubscription (web)
DELETE /web-push
GET    /devices                 lista dispositivos vinculados
DELETE /devices/:deviceId
POST   /qr-generate             genera código QR para login web
POST   /qr-login                login por QR (web escanea móvil)
POST   /qr-link                 vincula dispositivo por QR (requiere auth)
```

### Conversaciones — `/api/conversations`
```
GET    /                        lista chats (unreadCount, lastMessage populado)
GET    /archived                conversaciones archivadas
GET    /communities             solo comunidades
POST   /direct                  crear o recuperar chat 1:1 { userId }
POST   /group                   crear grupo (requiere CREATE_GROUPS)
POST   /community               crear comunidad (admin/auxiliar)
GET    /:id
PUT    /:id                     actualizar grupo (nombre, avatar multipart)
POST   /:id/members             agregar miembros { userIds[] }
DELETE /:id/members/:userId     expulsar miembro
PUT    /:id/silence             toggle silenciar grupo
PUT    /:id/archive             archivar para el usuario actual
PUT    /:id/unarchive
DELETE /:id                     eliminar conversación
```

### Mensajes — `/api/messages`
```
GET    /conversation/:id        paginación cursor ?before=timestamp&limit=15
POST   /conversation/:id        enviar mensaje (multipart para archivos)
                                ?type=text|image|audio|video|file|sticker|gif
PUT    /:msgId                  editar mensaje { content }
DELETE /:msgId                  eliminar ?deleteType=for_me|for_all
POST   /:msgId/react            reacción { emoji } (toggle, 1 por usuario)
POST   /conversation/:id/read   marcar como leído
GET    /:msgId/readers          quiénes leyeron el mensaje
GET    /link-preview            ?url=... → preview de enlace
```

### Admin — `/api/admin` (requiere view_admin_panel)
```
GET    /stats                   dashboard: métricas generales
GET    /audit-logs              registros con filtros (user, action, fechas)
GET    /users                   todos los usuarios
POST   /users                   crear usuario
PUT    /users/:id               editar usuario
PUT    /users/username/:username
DELETE /users/:id
POST   /users/:id/reset-password
PUT    /users/:id/permissions   permisos individuales { permissions[] }
PUT    /roles/permissions       permisos del rol { role, permissions[] }
GET    /roles/permissions/:role
GET    /settings                configuración del sistema
PUT    /settings                { key, value }
```

### API Externa — `/api/external` (header `X-API-Key`)
```
POST   /users                   crear usuario externo
GET    /users                   listar usuarios
PUT    /users/:id               actualizar usuario
PUT    /users/:id/password      cambiar contraseña
POST   /groups                  crear grupo
GET    /groups
GET    /groups/:id
PUT    /groups/:id
POST   /groups/:id/members      agregar miembros
DELETE /groups/:id/members/:userId
```

### Usuarios — `/api/users`
```
GET    /         lista de usuarios (para iniciar conversación)
GET    /:id      perfil de usuario
```

---

## SOCKET.IO — EVENTOS

### Mensajería
```
EMIT   message:send          { conversationId, content, type, replyToId }
ON     message:new           ← mensaje nuevo
ON     message:reaction      ← { messageId, reactions[] }
ON     message:deleted       ← { messageId, deleteFor }
EMIT   typing:start          { conversationId }
EMIT   typing:stop           { conversationId }
EMIT   message:read          { conversationId, messageId? }
```

### Llamadas 1:1
```
EMIT   call:initiate         { targetUserId, type, conversationId }
ON     call:incoming         ← { callerId, callerName, callerAvatar, type, conversationId }
ON     call:ringing          ← destino recibió
EMIT   call:accept           { callerId }
ON     call:accepted         ← { calleeId }
EMIT   call:reject           { callerId }
ON     call:rejected
EMIT   call:end              { targetUserId, conversationId, duration }
ON     call:ended
ON     call:user-offline     ← destino no disponible
```

### WebRTC Signaling (1:1)
```
EMIT   call:offer            { targetUserId, sdp }
ON     call:offer            ← { callerId, sdp }
EMIT   call:sdp-answer       { callerId, sdp }
ON     call:sdp-answer       ← { sdp }
EMIT   call:ice-candidate    { targetUserId, candidate }
ON     call:ice-candidate    ← { candidate }
```

### Llamadas Grupales
```
EMIT   call:group-start      { conversationId, type }
ON     call:group-incoming   ← notificación a participantes
EMIT   call:group-join       { callId }
ON     call:group-joined     ← { peerId, participants[] }
EMIT   call:group-offer      { callId, targetPeerId, sdp }
EMIT   call:group-answer     { callId, targetPeerId, sdp }
EMIT   call:group-ice        { callId, targetPeerId, candidate }
EMIT   call:group-leave      { callId }
```

### Presencia
```
ON     user:online           ← { userId }
ON     user:offline          ← { userId, lastSeen }
ON     user:status           ← { userId, status }
EMIT   status:update         { status }   'online'|'away'|'busy'|'offline'
```

### Conversaciones / Misc
```
EMIT   conversation:join     { conversationId }
ON     conversation:new      ← nueva conversación
ON     conversation:updated  ← grupo/comunidad actualizado
ON     device:removed        ← dispositivo desvinculado → force logout
EMIT   qr:join / qr:leave    { code }
ON     qr:authenticated      ← login por QR completado
```

---

## FUNCIONALIDADES DETALLADAS

### Mensajería
- Texto, imagen, audio (grabado en app o subido), video, documentos, stickers (Twemoji CDN), GIFs
- Preview inline de imágenes y video en el chat
- Reproductor de audio con barra de progreso y animación wave
- Responder a mensaje (quote/reply con vista previa)
- Editar y eliminar mensajes (para mí / para todos)
- Reacciones emoji (6 emojis: 👍❤️😂😮😢🙏, 1 por usuario, toggle)
- Fijar mensajes en conversación
- Menciones `@usuario`, `@todos`, `@aqui`
- Vista de quiénes leyeron el mensaje
- Indicador de escritura en tiempo real (tres puntos animados)
- Preview de enlaces (link preview)
- Paginación cursor infinita (15 mensajes por página, carga hacia arriba)
- Búsqueda de mensajes dentro del chat

### Estado del mensaje (tipo WhatsApp)
- ⏱ **Reloj** → pendiente (sin conexión, en cola local)
- ✓ **Una palomita gris** → enviado al servidor
- ✓✓ **Dos palomitas grises** → entregado al destinatario
- ✓✓ **Dos palomitas azules** → leído

### Conversaciones
- Chats directos 1:1
- Grupos (participantes ilimitados, avatar, nombre, descripción, roles miembro/admin/owner)
- Comunidades (canal de anuncios unidireccional, solo admin/auxiliar publican, todos leen)
- Archivar conversaciones individualmente (no afecta a otros)
- Silenciar notificaciones por conversación
- Favoritos (guardados localmente en AsyncStorage)
- Filtros: todos / no leídos / favoritos / grupos
- Fondos de chat personalizables (10 colores preset)
- Búsqueda de conversaciones por nombre

### Llamadas
- Llamadas de voz 1:1 (WebRTC P2P, STUN: `stun.l.google.com:19302`)
- Videollamadas 1:1 (WebRTC P2P)
- Llamadas grupales (WebRTC multi-peer)
- Push notification siempre al llamar (funciona con app cerrada/background)
- Modal global de llamada entrante (aceptar/rechazar)
- Controles: silenciar micrófono, toggle altavoz (earpiece ↔ speaker con `setAudioModeAsync`)
- Temporizador de duración de llamada
- Ringback: tono de espera para el que llama
- Ringtone: tono de entrada para el que recibe
- Audio se corta al colgar (cleanup de streams + modo de audio restaurado)
- Requires EAS build (no Expo Go)

### Perfiles y Estado
- Foto de perfil (upload con compresión Sharp en servidor)
- Nombre completo, mensaje de estado personalizado
- Estado de presencia con colores: 🟢 online / 🟡 away / 🔴 busy / sin punto offline
- Historial de dispositivos vinculados
- Cambio de contraseña (requiere contraseña actual)

### Offline (solo app móvil)
- Cola de mensajes pendientes guardada en SQLite (`ichchat.db`)
- Al reconectar (socket `connect`), se envían todos los pendientes en orden
- Conversaciones cargadas instantáneamente desde DB local (antes de la petición al servidor)
- Mensajes cargados localmente primero, luego sincronizados con servidor
- Mensajes de archivo en cola se reenvían con el URI local (válido mientras el archivo exista)

### Notificaciones Push
**Móvil (Expo Push API):**
- Canal `chat` → importancia ALTA, vibración, mensajes normales
- Canal `communities` → importancia ALTA, anuncios de comunidades
- Canal `calls` → importancia MÁXIMA, bypassDnd, timbres de llamada
- Preview del mensaje en la notificación (texto, o emoji según tipo: 📷🎵📎🎬)

**Web (Web Push VAPID):**
- Notificaciones en segundo plano (Service Worker)
- TTL: 86400 segundos para mensajes, 30 segundos para llamadas

> Las notificaciones se suprimen si la app está activa en primer plano (el socket entrega el mensaje en tiempo real).

### Panel de Administración (solo web)
- **Dashboard:** usuarios activos, mensajes totales, conversaciones, llamadas
- **Gestión de usuarios:** CRUD completo, reset de contraseña, foto de perfil
- **Roles y permisos:** configuración granular de 38 permisos por rol, en tiempo real
- **Permisos individuales:** sobreescribir permisos específicos para un usuario
- **Configuración del sistema:** ajustes globales (Settings model key-value)
- **API Externa:** gestión de API Keys para integración con sistemas externos
- **Auditoría:** log completo de acciones administrativas con IP, user-agent, timestamp

### Autenticación
- Login username + contraseña
- Login por QR: web genera QR, móvil escanea para sesión automática
- Multi-dispositivo: mismo usuario puede estar en web + móvil simultáneamente
- JWT access token (7d) + refresh token (30d) con rotación automática
- Interceptores Axios para refresh transparente en 401
- Force logout remoto desde panel admin (evento `device:removed`)
- Onboarding: pantalla de bienvenida primera vez en móvil

### API Externa (integración con sistemas del colegio)
- Autenticación por `X-API-Key` en header (sin JWT)
- CRUD de usuarios desde sistema externo (SIS, ERP, etc.)
- CRUD de grupos desde sistema externo
- Sin acceso a mensajes (solo estructura organizacional)

---

## COLORES DE MARCA
```
Primario 900:  #1a237e   fondos de header, pantalla de llamada
Primario 800:  #283593
Primario 600:  #3949ab
Primario 500:  #3f51b5
SENT_BG:       #dcf8c6   burbujas enviadas (verde claro tipo WhatsApp)
RECV_BG:       #ffffff   burbujas recibidas
CHAT_BG:       #efeae2   fondo del chat (beige tipo WhatsApp)
```

---

## INFRAESTRUCTURA
- **Servidor:** Ubuntu en AWS
- **Reverse proxy:** Apache → `https://chatv3.ich.pe`
- **Backend:** PM2 (proceso `finia-backend`)
- **Frontend web:** build estático (`/frontend/dist`) servido por Express en producción
- **Base de datos:** MongoDB (instancia local)
- **Archivos subidos:** `/home/ubuntu/chatv3/backend/uploads/`
- **Seguridad:** rate limiting (20 req/15min login, 300 req/min general), helmet, CORS
- **Límites de archivo:** imágenes 50MB, audio 50MB, video 50MB, avatares 5MB
- **Compresión servidor:** Sharp (PNG→WebP q80, JPEG progresivo q80, max 1920×1080)
- **Compresión cliente móvil:** expo-image-manipulator (1280px, q=0.75, antes de subir)

---

## ARCHIVOS CLAVE

| Archivo | Descripción |
|---|---|
| `backend/server.js` | Entry point Express + Socket.IO |
| `backend/src/socket/index.js` | Toda la lógica de tiempo real |
| `backend/src/config/permissions.js` | Definición de 38 permisos y roles |
| `backend/src/utils/pushNotifications.js` | Expo Push + Web Push |
| `backend/src/utils/onlineUsers.js` | Map global userId→Set\<socketId\> |
| `frontend/src/contexts/ChatContext.jsx` | Estado global de mensajería web |
| `frontend/src/contexts/SocketContext.jsx` | Conexión socket web |
| `frontend/src/pages/AdminPage.jsx` | Panel de administración |
| `chatv3-native/src/context/ChatContext.js` | Estado global móvil + cola offline |
| `chatv3-native/src/services/localDB.js` | SQLite local (conversaciones, mensajes, cola) |
| `chatv3-native/src/screens/ChatScreen.js` | Pantalla principal de chat |
| `chatv3-native/src/screens/CallScreen.js` | Llamadas WebRTC |
| `chatv3-native/src/utils/soundManager.js` | Gestión de sonidos de llamada |
| `chatv3-native/App.js` | Entry point, IncomingCallModal global |
