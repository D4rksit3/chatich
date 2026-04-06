import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { messagesAPI } from '../../services/api';
import Avatar from '../common/Avatar';
import ImageViewer from '../common/ImageViewer';
import { formatMessageTime, formatFileSize, formatDuration } from '../../utils/dateUtils';
import {
  FiDownload, FiPlay, FiPause, FiFile,
  FiEdit2, FiTrash2, FiCornerUpLeft, FiSmile,
  FiMoreVertical, FiClock, FiX, FiCheck, FiEye
} from 'react-icons/fi';
import { MdDoneAll } from 'react-icons/md';
import EmojiPicker from 'emoji-picker-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';

const COMMON_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export default function MessageBubble({ message, isGroup, onReply, onDelete, isHighlighted, isCurrentMatch, msgRef }) {
  const { user } = useAuth();
  const isMine = message.sender?._id === user?._id || message.sender === user?._id;
  const [showActions, setShowActions] = useState(false);
  const [showMenu, setShowMenu] = useState(false);       // dropdown desktop
  const [showSheet, setShowSheet] = useState(false);     // bottom-sheet móvil
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showReaders, setShowReaders] = useState(false);
  const [readers, setReaders] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [viewImage, setViewImage] = useState(null);
  const audioRef = useRef(null);
  const actionsRef = useRef(null);
  const longPressTimer = useRef(null);

  // isDeleted debe declararse ANTES de los handlers que lo usan
  const isDeleted = message.isDeleted || message.deleteType === 'for_all';

  const handleTouchStart = useCallback(() => {
    if (isDeleted) return;
    longPressTimer.current = setTimeout(() => {
      setShowSheet(true);
    }, 500);
  }, [isDeleted]);

  const handleTouchCancel = useCallback(() => {
    clearTimeout(longPressTimer.current);
  }, []);

  // Cerrar menú al hacer click fuera
  useEffect(() => {
    if (!showMenu) return;
    const handler = (e) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showMenu]);

  // Bloquear scroll del body cuando el bottom-sheet está abierto
  useEffect(() => {
    if (showSheet) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showSheet]);

  const handleReact = async (emoji) => {
    try {
      await messagesAPI.react(message._id, emoji);
      setShowEmojiPicker(false);
    } catch { toast.error('Error al reaccionar'); }
  };

  const handleDelete = async (forAll) => {
    try {
      await messagesAPI.delete(message._id, forAll ? 'for_all' : 'for_me');
      onDelete?.(message._id, forAll ? 'for_all' : 'for_me');
    } catch { toast.error('Error al eliminar mensaje'); }
    setShowActions(false);
    setShowMenu(false);
    setShowSheet(false);
  };

  const handleShowReaders = async () => {
    if (readers) { setShowReaders(true); return; }
    try {
      const { data } = await messagesAPI.getReaders(message._id);
      setReaders(data);
      setShowReaders(true);
    } catch {}
  };

  const getReadStatus = () => {
    if (!isMine) return null;
    if (message.pending) return 'pending';
    if (message.readBy?.length > 0) return 'read';
    if (message.deliveredTo?.length > 0) return 'delivered';
    return 'sent';
  };

  if (message.type === 'system') {
    return (
      <div className="flex justify-center my-2">
        <span className="bg-white bg-opacity-70 text-gray-500 text-xs px-3 py-1 rounded-full shadow-sm">
          {message.content}
        </span>
      </div>
    );
  }

  const readStatus = getReadStatus();

  return (
    <>
      <div
        ref={msgRef}
        className={clsx('flex gap-1.5 mb-1 group relative', isMine ? 'flex-row-reverse' : 'flex-row')}
        onMouseEnter={() => setShowActions(true)}
        onMouseLeave={() => { setShowActions(false); setShowEmojiPicker(false); setShowMenu(false); }}
        onClick={() => { if (!window.matchMedia('(hover: none)').matches) setShowActions(v => !v); }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchCancel}
        onTouchMove={handleTouchCancel}
      >
        {/* Avatar en grupos */}
        {isGroup && !isMine && (
          <Avatar src={message.sender?.avatar} name={message.sender?.fullName} size="xs" className="mt-auto mb-1 flex-shrink-0" />
        )}

        {/* Contenedor de burbuja: más ancho en móvil */}
        <div className={clsx(
          'flex flex-col',
          isMine ? 'items-end' : 'items-start',
          // Móvil: 85%, tablet: 75%, desktop: 65%
          'max-w-[85%] sm:max-w-[75%] md:max-w-[65%]'
        )}>
          {/* Nombre en grupo */}
          {isGroup && !isMine && (
            <span className="text-xs font-semibold text-primary-600 px-1 mb-0.5">
              {message.sender?.fullName}
            </span>
          )}

          {/* Burbuja */}
          <div
            className={clsx(
              'rounded-2xl px-3 py-2 shadow-sm relative w-full overflow-hidden',
              isMine ? 'bg-sent bubble-sent text-gray-800' : 'bg-white bubble-received text-gray-800',
              isDeleted && 'opacity-60 italic',
              isCurrentMatch && 'ring-2 ring-yellow-400 bg-yellow-50',
              !isCurrentMatch && isHighlighted && 'ring-1 ring-yellow-200 bg-yellow-50/40',
            )}
          >
            {/* Reply */}
            {message.replyTo && !isDeleted && (
              <div className={clsx('border-l-4 pl-2 mb-2 rounded-sm text-xs', isMine ? 'border-primary-400' : 'border-gray-400')}>
                <p className="font-semibold text-primary-600">{message.replyTo?.sender?.fullName}</p>
                <p className="text-gray-500 truncate">{message.replyTo?.content || '📎 Archivo'}</p>
              </div>
            )}

            {/* Contenido */}
            {isDeleted ? (
              <p className="text-gray-400 text-sm italic">🚫 Este mensaje fue eliminado</p>
            ) : (
              <MessageContent
                message={message}
                isPlaying={isPlaying}
                setIsPlaying={setIsPlaying}
                audioRef={audioRef}
                isMine={isMine}
                onViewImage={setViewImage}
              />
            )}

            {/* Footer: hora + estado */}
            <div className={clsx('flex items-center gap-1 mt-1', isMine ? 'justify-end' : 'justify-start')}>
              {message.isEdited && <span className="text-xs text-gray-400 italic">editado</span>}
              <span className="text-xs text-gray-400">{formatMessageTime(message.createdAt)}</span>
              {isMine && (
                <span
                  className="cursor-pointer"
                  onClick={readStatus !== 'pending' ? handleShowReaders : undefined}
                  title={readStatus === 'pending' ? 'Pendiente de envío' : 'Ver quién leyó'}
                >
                  {readStatus === 'pending'   ? <FiClock className="text-gray-400 text-sm" /> :
                   readStatus === 'read'      ? <MdDoneAll className="text-blue-500 text-sm" /> :
                   readStatus === 'delivered' ? <MdDoneAll className="text-gray-400 text-sm" /> :
                                               <FiCheck className="text-gray-400 text-sm" />}
                </span>
              )}
            </div>
          </div>

          {/* Reacciones */}
          {message.reactions?.length > 0 && (
            <div className="flex gap-1 flex-wrap mt-0.5 px-1">
              {message.reactions.map(r => (
                <button
                  key={r.emoji}
                  onClick={() => handleReact(r.emoji)}
                  className="bg-white border border-gray-200 rounded-full px-2 py-0.5 text-xs flex items-center gap-1 hover:bg-gray-50 shadow-sm"
                >
                  {r.emoji} <span className="text-gray-500">{r.users?.length}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Botones de acción — solo en desktop (md+), en móvil se usa bottom sheet */}
        {!isDeleted && (
          <div
            className={clsx(
              'hidden md:flex items-center gap-0.5 self-center transition-all duration-150',
              isMine ? 'flex-row' : 'flex-row-reverse',
              showActions ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}
            onClick={e => e.stopPropagation()}
          >
            {/* Reaccionar */}
            <div className="relative">
              <button
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="p-1.5 bg-white rounded-full shadow-md hover:bg-gray-50 text-gray-500"
              >
                <FiSmile size={14} />
              </button>
              {showEmojiPicker && (
                <>
                  {/* Backdrop */}
                  <div className="fixed inset-0 z-40" onClick={() => setShowEmojiPicker(false)} />
                  {/* Emojis rápidos — siempre por encima */}
                  <div className={clsx(
                    'z-50 bg-white rounded-2xl shadow-xl p-2 flex gap-1 items-center',
                    'fixed bottom-28 left-1/2 -translate-x-1/2',
                    'md:absolute md:bottom-full md:mb-2 md:translate-x-0',
                    isMine ? 'md:right-0 md:left-auto' : 'md:left-0 md:right-auto'
                  )}>
                    {COMMON_EMOJIS.map(e => (
                      <button key={e} onClick={() => handleReact(e)} className="text-2xl hover:scale-125 transition-transform p-1">{e}</button>
                    ))}
                    <button
                      onClick={() => setShowEmojiPicker('full')}
                      className="text-gray-400 hover:text-gray-600 px-1 text-lg font-bold"
                    >+</button>
                  </div>
                  {showEmojiPicker === 'full' && (
                    <div className="fixed bottom-40 left-1/2 -translate-x-1/2 z-50 shadow-2xl rounded-xl overflow-hidden">
                      <EmojiPicker onEmojiClick={e => handleReact(e.emoji)} height={350} width={Math.min(320, window.innerWidth - 32)} />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Responder */}
            <button
              onClick={() => onReply?.(message)}
              className="p-1.5 bg-white rounded-full shadow-md hover:bg-gray-50 text-gray-500"
            >
              <FiCornerUpLeft size={14} />
            </button>

            {/* Más opciones — en móvil abre bottom sheet, en desktop dropdown */}
            <div className="relative" ref={actionsRef}>
              <button
                onClick={() => {
                  // Detectar si es touch device
                  const isTouch = window.matchMedia('(hover: none)').matches;
                  if (isTouch) {
                    setShowSheet(true);
                  } else {
                    setShowMenu(v => !v);
                  }
                }}
                className="p-1.5 bg-white rounded-full shadow-md hover:bg-gray-50 text-gray-500"
              >
                <FiMoreVertical size={14} />
              </button>

              {/* Dropdown desktop (hover: pointer) */}
              {showMenu && (
                <div className={clsx(
                  'absolute bg-white rounded-xl shadow-xl z-50 overflow-hidden min-w-[160px]',
                  // Siempre abre HACIA ARRIBA desde el botón
                  'bottom-full mb-1',
                  isMine ? 'right-0' : 'left-0'
                )}>
                  {isMine && message.type === 'text' && (
                    <button className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-gray-50 text-gray-700">
                      <FiEdit2 size={14} /> Editar
                    </button>
                  )}
                  <button
                    onClick={() => { handleDelete(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-gray-50 text-gray-700"
                  >
                    <FiTrash2 size={14} /> Eliminar para mí
                  </button>
                  {isMine && (
                    <button
                      onClick={() => { handleDelete(true); }}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-red-50 text-red-600"
                    >
                      <FiTrash2 size={14} /> Eliminar para todos
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Visor de imagen fullscreen */}
        {viewImage && <ImageViewer src={viewImage} onClose={() => setViewImage(null)} />}

        {/* Modal lecturas */}
        <Modal open={showReaders} onClose={() => setShowReaders(false)} title="Leído por" size="sm">
          {readers ? (
            <div className="space-y-2">
              {readers.readBy.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-4">Nadie lo ha leído aún</p>
              ) : (
                readers.readBy.map(r => (
                  <div key={r.user._id} className="flex items-center gap-3">
                    <Avatar src={r.user.avatar} name={r.user.fullName} size="sm" />
                    <div>
                      <p className="text-sm font-medium">{r.user.fullName}</p>
                      <p className="text-xs text-gray-400">{formatMessageTime(r.at)}</p>
                    </div>
                    <FiEye className="ml-auto text-blue-500" />
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex justify-center py-4">
              <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </Modal>
      </div>

      {/* Bottom Sheet móvil para acciones de mensaje */}
      {showSheet && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black bg-opacity-40 z-50"
            onClick={() => setShowSheet(false)}
          />
          {/* Sheet */}
          <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl shadow-2xl bottom-sheet-enter"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
          >
            {/* Pill handle */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-10 h-1 bg-gray-300 rounded-full" />
            </div>

            {/* Reacciones rápidas */}
            <div className="flex justify-center gap-3 px-6 py-3 border-b">
              {COMMON_EMOJIS.map(e => (
                <button
                  key={e}
                  onClick={() => { handleReact(e); setShowSheet(false); }}
                  className="text-3xl hover:scale-125 active:scale-110 transition-transform p-1"
                >
                  {e}
                </button>
              ))}
            </div>

            {/* Opciones */}
            <div className="py-2">
              <button
                onClick={() => { onReply?.(message); setShowSheet(false); }}
                className="w-full flex items-center gap-4 px-6 py-3.5 text-gray-700 active:bg-gray-50"
              >
                <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center">
                  <FiCornerUpLeft size={18} />
                </div>
                <span className="font-medium">Responder</span>
              </button>

              {isMine && message.type === 'text' && (
                <button
                  className="w-full flex items-center gap-4 px-6 py-3.5 text-gray-700 active:bg-gray-50"
                >
                  <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center">
                    <FiEdit2 size={18} />
                  </div>
                  <span className="font-medium">Editar mensaje</span>
                </button>
              )}

              <button
                onClick={() => handleDelete(false)}
                className="w-full flex items-center gap-4 px-6 py-3.5 text-gray-700 active:bg-gray-50"
              >
                <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center">
                  <FiTrash2 size={18} />
                </div>
                <span className="font-medium">Eliminar para mí</span>
              </button>

              {isMine && (
                <button
                  onClick={() => handleDelete(true)}
                  className="w-full flex items-center gap-4 px-6 py-3.5 text-red-600 active:bg-red-50"
                >
                  <div className="w-9 h-9 bg-red-50 rounded-full flex items-center justify-center">
                    <FiTrash2 size={18} className="text-red-500" />
                  </div>
                  <span className="font-medium">Eliminar para todos</span>
                </button>
              )}
            </div>

            {/* Cancelar */}
            <div className="px-6 pb-4">
              <button
                onClick={() => setShowSheet(false)}
                className="w-full py-3 bg-gray-100 rounded-2xl text-gray-700 font-semibold active:bg-gray-200"
              >
                Cancelar
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ─── MessageContent ──────────────────────────────────────────────────────── */
function MessageContent({ message, isPlaying, setIsPlaying, audioRef, isMine, onViewImage }) {
  const [audioDuration, setAudioDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const renderText = (content) => {
    if (!content) return null;
    const parts = [];
    const regex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)|(@[\w\u00C0-\u024F]+(?:\s[\w\u00C0-\u024F]+)*)/g;
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', value: content.slice(lastIndex, match.index) });
      }
      if (match[1]) {
        parts.push({ type: 'url', value: match[1] });
      } else if (match[2]) {
        parts.push({ type: 'mention', value: match[2] });
      }
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < content.length) {
      parts.push({ type: 'text', value: content.slice(lastIndex) });
    }
    return parts.map((part, i) => {
      if (part.type === 'url') {
        return (
          <span
            key={i}
            className="text-primary-600 underline cursor-pointer break-all"
            onClick={e => {
              e.stopPropagation();
              const url = part.value;
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'open:url', url }));
              } else {
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }}
          >
            {part.value}
          </span>
        );
      }
      if (part.type === 'mention') {
        return <span key={i} className="text-primary-600 font-semibold">{part.value}</span>;
      }
      return <span key={i}>{part.value}</span>;
    });
  };

  if (message.type === 'text') {
    const urlMatch = message.content?.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/);
    return (
      <>
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
          {renderText(message.content)}
        </p>
        {urlMatch ? <LinkPreviewCard key={urlMatch[0]} url={urlMatch[0]} isMine={isMine} /> : null}
      </>
    );
  }

  if (message.type === 'image') {
    return (
      <div className="relative">
        <img
          src={message.fileUrl}
          alt="Imagen"
          className="w-full max-h-64 rounded-xl object-cover cursor-pointer hover:opacity-90 transition-opacity"
          style={{ maxWidth: '100%' }}
          onClick={() => onViewImage?.(message.fileUrl)}
        />
        {message.content && <p className="text-sm mt-1">{message.content}</p>}
      </div>
    );
  }

  if (message.type === 'audio') {
    const progress = audioDuration > 0 ? (currentTime / audioDuration) * 100 : 0;

    return (
      <div className="flex items-center gap-2 w-full">
        {/* Play / Pause */}
        <button
          onClick={() => {
            if (isPlaying) { audioRef.current?.pause(); setIsPlaying(false); }
            else           { audioRef.current?.play();  setIsPlaying(true);  }
          }}
          className="w-9 h-9 rounded-full bg-primary-600 flex items-center justify-center flex-shrink-0 shadow"
        >
          {isPlaying
            ? <FiPause className="text-white" size={15} />
            : <FiPlay  className="text-white ml-0.5" size={15} />
          }
        </button>

        {/* Barra de progreso + ondas */}
        <div className="flex-1 min-w-0">
          {/* Ondas animadas mientras toca, estáticas si está pausado */}
          {isPlaying ? (
            <div className="flex items-end gap-[3px] h-5 mb-1">
              {[10, 14, 18, 12, 16, 10, 13, 17, 11, 15, 10, 14].map((h, i) => (
                <span
                  key={i}
                  className="wave-bar opacity-80"
                  style={{
                    height: `${h}px`,
                    background: isMine ? '#3949ab' : '#6b7280',
                    animationDelay: `${(i * 0.07).toFixed(2)}s`,
                  }}
                />
              ))}
            </div>
          ) : (
            /* Barra de progreso */
            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mb-1">
              <div
                className="h-full bg-primary-500 rounded-full transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {/* Duración */}
          <p className="text-xs text-gray-400 leading-none">
            {isPlaying
              ? formatDuration(Math.floor(currentTime))
              : formatDuration(Math.floor(audioDuration || 0))
            }
          </p>
        </div>

        <audio
          ref={audioRef}
          src={message.fileUrl}
          className="hidden"
          onLoadedMetadata={e => setAudioDuration(e.target.duration)}
          onTimeUpdate={e => setCurrentTime(e.target.currentTime)}
          onEnded={() => { setIsPlaying(false); setCurrentTime(0); }}
        />
      </div>
    );
  }

  if (message.type === 'video') {
    // En React Native WebView: delegar apertura al nativo (más confiable)
    if (window.ReactNativeWebView) {
      return (
        <button
          className="w-full flex items-center gap-3 bg-black bg-opacity-10 rounded-xl p-3"
          onClick={() => window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'open:url', url: message.fileUrl }))}
        >
          <div className="w-12 h-12 bg-primary-700 rounded-full flex items-center justify-center flex-shrink-0">
            <FiPlay className="text-white ml-0.5" size={20} />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium truncate max-w-[160px]">{message.fileName || 'Video'}</p>
            <p className="text-xs text-gray-400">Toca para reproducir</p>
          </div>
        </button>
      );
    }
    return (
      <video
        src={message.fileUrl}
        controls
        playsInline
        className="w-full max-h-64 rounded-xl"
        preload="metadata"
        style={{ maxWidth: '100%' }}
        // Atributos de compatibilidad iOS Safari
        x-webkit-airplay="allow"
      />
    );
  }

  if (message.type === 'file') {
    const handleDownload = () => {
      // Construir URL absoluta (fileUrl puede ser relativa: /uploads/...)
      const rawUrl = message.fileUrl || '';
      const absUrl = rawUrl.startsWith('http')
        ? rawUrl
        : `${window.location.origin}${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;

      // En React Native WebView: delegar al nativo via postMessage
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'file:download',
          url: absUrl,
          fileName: message.fileName || 'archivo',
        }));
      } else {
        // En navegador web normal: descarga directa
        const a = document.createElement('a');
        a.href = absUrl;
        a.download = message.fileName || 'archivo';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    };

    return (
      <div className="flex items-center gap-2 bg-white bg-opacity-50 rounded-xl p-2 w-full">
        <div className="w-9 h-9 bg-primary-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <FiFile className="text-primary-600" size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{message.fileName}</p>
          <p className="text-xs text-gray-400">{formatFileSize(message.fileSize || 0)}</p>
        </div>
        <button onClick={handleDownload} className="p-1.5 hover:bg-gray-100 rounded-lg flex-shrink-0">
          <FiDownload className="text-primary-600" size={16} />
        </button>
      </div>
    );
  }

  if (message.type === 'call') {
    const isVideo = message.callData?.type === 'video';
    return (
      <div className="flex items-center gap-2">
        <span className="text-lg">{isVideo ? '📹' : '📞'}</span>
        <div>
          <p className="text-sm font-medium">
            {message.callData?.status === 'missed'   ? 'Llamada perdida' :
             message.callData?.status === 'rejected' ? 'Llamada rechazada' : 'Llamada'}
          </p>
          {message.callData?.duration && (
            <p className="text-xs text-gray-400">{formatDuration(message.callData.duration)}</p>
          )}
        </div>
      </div>
    );
  }

  return <p className="text-sm text-gray-500">Tipo de mensaje no soportado</p>;
}

/* ─── LinkPreviewCard ─────────────────────────────────────────────────────── */
function LinkPreviewCard({ url, isMine }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    import('../../services/api').then(({ messagesAPI }) => {
      messagesAPI.getLinkPreview(url)
        .then(({ data }) => {
          if (!cancelled && data.title) setPreview(data);
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLoading(false); });
    });
    return () => { cancelled = true; };
  }, [url]);

  if (loading || !preview) return null;

  const openUrl = (e) => {
    e.stopPropagation();
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'open:url', url }));
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onClick={openUrl}
      className={clsx(
        'mt-2 rounded-xl overflow-hidden border cursor-pointer hover:opacity-90 transition-opacity',
        isMine ? 'border-primary-300 bg-white bg-opacity-40' : 'border-gray-200 bg-gray-50'
      )}
    >
      {preview.image && (
        <img src={preview.image} alt="" className="w-full max-h-36 object-cover" onError={e => e.target.style.display='none'} />
      )}
      <div className="px-3 py-2">
        {preview.siteName && <p className="text-xs text-gray-400 uppercase tracking-wide mb-0.5">{preview.siteName}</p>}
        <p className="text-sm font-semibold text-gray-800 leading-tight line-clamp-2">{preview.title}</p>
        {preview.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{preview.description}</p>}
      </div>
    </div>
  );
}
