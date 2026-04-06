import { useState, useRef, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import EmojiPicker from 'emoji-picker-react';
import {
  FiSend, FiSmile, FiMic, FiPaperclip, FiImage,
  FiX, FiSquare, FiFile, FiVideo
} from 'react-icons/fi';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { formatDuration } from '../../utils/dateUtils';
import { compressImage } from '../../utils/imageUtils';

export default function MessageInput({ onSend, onTyping, replyTo, onCancelReply, disabled, participants = [], uploadProgress }) {
  const { hasPermission } = useAuth();
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingType, setPendingType] = useState(null);
  const [previewCaption, setPreviewCaption] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [sendingPreview, setSendingPreview] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordingTimerRef = useRef(null);
  const chunksRef = useRef([]);

  const canSendImages = hasPermission('send_images');
  const canSendAudio = hasPermission('send_audio');
  const canSendFiles = hasPermission('send_files');
  const canSendVideo = hasPermission('send_video');
  const canUseEmojis = hasPermission('use_emojis');

  const mentionSuggestions = mentionQuery !== null
    ? participants.filter(p =>
        p.fullName?.toLowerCase().includes(mentionQuery) ||
        p.username?.toLowerCase().includes(mentionQuery)
      ).slice(0, 5)
    : [];

  const insertMention = (participant) => {
    const ta = textareaRef.current;
    const cursorPos = ta.selectionStart;
    const textBeforeCursor = text.slice(0, cursorPos);
    const textAfterCursor = text.slice(cursorPos);
    const newBefore = textBeforeCursor.replace(/@(\w*)$/, `@${participant.fullName} `);
    const newText = newBefore + textAfterCursor;
    setText(newText);
    setMentionQuery(null);
    setTimeout(() => {
      ta.focus();
      const newPos = newBefore.length;
      ta.setSelectionRange(newPos, newPos);
    }, 10);
  };

  const handleTextChange = (e) => {
    setText(e.target.value);
    onTyping?.();
    // Auto-resize
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    }
    // Detect @ mention
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPos);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
    if (mentionMatch) {
      setMentionQuery(mentionMatch[1].toLowerCase());
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const handleKeyDown = (e) => {
    if (mentionSuggestions.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIndex(i => Math.min(i + 1, mentionSuggestions.length - 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIndex(i => Math.max(i - 1, 0)); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertMention(mentionSuggestions[mentionIndex]); return; }
      if (e.key === 'Escape') { setMentionQuery(null); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  };

  const handleSendText = () => {
    if (!text.trim()) return;
    onSend(text.trim(), 'text');
    setText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleEmojiClick = (emojiData) => {
    const ta = textareaRef.current;
    if (ta) {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newText = text.slice(0, start) + emojiData.emoji + text.slice(end);
      setText(newText);
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(start + emojiData.emoji.length, start + emojiData.emoji.length);
      }, 10);
    } else {
      setText(t => t + emojiData.emoji);
    }
  };

  const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileSelect = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    
    if (file.size > MAX_FILE_SIZE) {
      toast.error(`Archivo muy grande. Máximo ${MAX_FILE_SIZE / (1024 * 1024)}MB`);
      return;
    }
    
    setShowAttachMenu(false);
    setPendingFile(file);
    setPendingType(type);
    setPreviewCaption('');
    
    if (type === 'image') {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleSendPreview = async () => {
    if (!pendingFile || sendingPreview) return;
    setSendingPreview(true);
    try {
      let fileToSend = pendingFile;
      if (pendingType === 'image' && pendingFile.type.startsWith('image/')) {
        fileToSend = await compressImage(pendingFile);
      }
      await onSend(previewCaption || '', pendingType, fileToSend);
      closePreview();
    } catch (err) {
      toast.error(err?.isForbidden ? 'No permitido' : `Error al enviar ${pendingType}`);
    } finally {
      setSendingPreview(false);
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingFile(null);
    setPendingType(null);
    setPreviewCaption('');
    setPreviewUrl(null);
  };

  const sendFileWithCompression = async (file, type) => {
    try {
      let fileToSend = file;
      if (type === 'image' && file.type.startsWith('image/')) {
        fileToSend = await compressImage(file);
      }
      await onSend('', type, fileToSend);
    } catch (err) {
      toast.error(err?.isForbidden ? 'No permitido' : `Error al enviar ${type}`);
    }
  };

  const handlePaste = useCallback(async (e) => {
    if (!canSendImages) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find(item => item.type.startsWith('image/'));
    if (!imageItem) return;
    e.preventDefault();
    const file = imageItem.getAsFile();
    if (!file) return;
    toast('Enviando imagen pegada...', { icon: '📋', duration: 2000 });
    await sendFileWithCompression(new File([file], `paste-${Date.now()}.jpg`, { type: file.type }), 'image');
  }, [canSendImages, onSend]); // eslint-disable-line

  const startRecording = async () => {
    if (!canSendAudio) return toast.error('No permitido');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];

      // Detectar MIME type compatible (iOS Safari soporta audio/mp4, Chrome usa audio/webm)
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = mimeTypes.find(t => MediaRecorder.isTypeSupported(t)) || '';
      const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'oga' : 'webm';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = e => chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        const file = new File([blob], `audio-${Date.now()}.${ext}`, { type: mimeType || 'audio/webm' });
        try {
          await onSend('', 'audio', file);
        } catch {
          toast.error('Error al enviar audio');
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingDuration(0);
      recordingTimerRef.current = setInterval(() => setRecordingDuration(d => d + 1), 1000);
    } catch (err) {
      console.error('Error acceso micrófono:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        toast.error('Permiso de micrófono denegado. Permite el acceso en la configuración del navegador.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        toast.error('No se encontró ningún micrófono conectado.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        toast.error('El micrófono está siendo usado por otra aplicación.');
      } else {
        toast.error('No se pudo acceder al micrófono');
      }
    }
  };

  const stopRecording = () => {
    clearInterval(recordingTimerRef.current);
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
    setRecordingDuration(0);
  };

  const cancelRecording = () => {
    clearInterval(recordingTimerRef.current);
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingDuration(0);
  };

  if (disabled) {
    return (
      <div className="px-4 py-3 bg-gray-50 border-t text-center text-sm text-gray-400">
        No puedes enviar mensajes en esta conversación
      </div>
    );
  }

  return (
    <div
      className="bg-gray-50 border-t relative"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
      onPaste={handlePaste}
    >
      {/* Mention suggestions dropdown */}
      {mentionSuggestions.length > 0 && (
        <div className="absolute bottom-full mb-1 left-0 right-0 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 mx-3">
          {mentionSuggestions.map((p, i) => (
            <button
              key={p._id}
              type="button"
              onMouseDown={e => { e.preventDefault(); insertMention(p); }}
              className={clsx(
                'w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50',
                i === mentionIndex && 'bg-primary-50 text-primary-700'
              )}
            >
              <div className="w-7 h-7 rounded-full bg-primary-200 flex items-center justify-center text-xs font-semibold text-primary-700 flex-shrink-0">
                {p.fullName?.[0]?.toUpperCase()}
              </div>
              <div>
                <span className="font-medium">{p.fullName}</span>
                <span className="text-gray-400 ml-1 text-xs">@{p.username}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      {/* Reply preview */}
      {replyTo && (
        <div className="flex items-center gap-2 px-4 py-2 bg-white border-b">
          <div className="flex-1 border-l-4 border-primary-500 pl-2">
            <p className="text-xs font-semibold text-primary-600">{replyTo.sender?.fullName}</p>
            <p className="text-xs text-gray-500 truncate">{replyTo.content || '📎 Archivo'}</p>
          </div>
          <button onClick={onCancelReply} className="p-1 text-gray-400 hover:text-gray-600">
            <FiX size={16} />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2 px-3 py-2">
        {/* Emoji — oculto al grabar para liberar espacio */}
        {!isRecording && canUseEmojis && (
          <div className="relative">
            <button
              onClick={() => setShowEmoji(!showEmoji)}
              className={clsx('p-2 rounded-full transition-colors', showEmoji ? 'text-primary-600 bg-primary-50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200')}
            >
              <FiSmile size={22} />
            </button>
            {showEmoji && (
              <div className="absolute bottom-full mb-2 left-0 z-50 shadow-xl rounded-xl overflow-hidden"
                style={{ width: 'min(330px, calc(100vw - 2rem))' }}>
                <EmojiPicker onEmojiClick={handleEmojiClick} height={350} width={330} />
              </div>
            )}
          </div>
        )}

        {/* Adjuntar — oculto al grabar y al subir archivo */}
        {!isRecording && uploadProgress === null && <div className="relative">
          <button
            onClick={() => setShowAttachMenu(!showAttachMenu)}
            className={clsx('p-2 rounded-full transition-colors', showAttachMenu ? 'text-primary-600 bg-primary-50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200')}
          >
            <FiPaperclip size={22} />
          </button>
          {showAttachMenu && (
            <div className="absolute bottom-full mb-2 left-0 bg-white rounded-2xl shadow-xl p-3 z-50">
              <div className="flex gap-4">
                {canSendImages && (
                  <label className="flex flex-col items-center gap-1.5 cursor-pointer group">
                    <div className="w-12 h-12 rounded-full bg-[#00897b] flex items-center justify-center shadow group-hover:opacity-90 transition-opacity">
                      <FiImage size={22} className="text-white" />
                    </div>
                    <span className="text-[11px] text-gray-500 font-medium">Galería</span>
                    <input type="file" accept="image/*" className="hidden" onChange={e => handleFileSelect(e, 'image')} />
                  </label>
                )}
                {canSendImages && (
                  <label className="flex flex-col items-center gap-1.5 cursor-pointer group">
                    <div className="w-12 h-12 rounded-full bg-[#1a237e] flex items-center justify-center shadow group-hover:opacity-90 transition-opacity">
                      <FiImage size={22} className="text-white" />
                    </div>
                    <span className="text-[11px] text-gray-500 font-medium">Cámara</span>
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => handleFileSelect(e, 'image')} />
                  </label>
                )}
                {canSendVideo && (
                  <label className="flex flex-col items-center gap-1.5 cursor-pointer group">
                    <div className="w-12 h-12 rounded-full bg-[#7b1fa2] flex items-center justify-center shadow group-hover:opacity-90 transition-opacity">
                      <FiVideo size={22} className="text-white" />
                    </div>
                    <span className="text-[11px] text-gray-500 font-medium">Video</span>
                    <input type="file" accept="video/*" className="hidden" onChange={e => handleFileSelect(e, 'video')} />
                  </label>
                )}
                {canSendFiles && (
                  <label className="flex flex-col items-center gap-1.5 cursor-pointer group">
                    <div className="w-12 h-12 rounded-full bg-[#e65100] flex items-center justify-center shadow group-hover:opacity-90 transition-opacity">
                      <FiFile size={22} className="text-white" />
                    </div>
                    <span className="text-[11px] text-gray-500 font-medium">Archivo</span>
                    <input type="file" className="hidden" onChange={e => handleFileSelect(e, 'file')} />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>}

        {/* Input de texto / estado de grabación / progreso */}
        <div className="flex-1">
          {uploadProgress !== null ? (
            <div className="flex items-center gap-3 bg-white border border-primary-200 rounded-xl px-4 py-3">
              <div className="relative w-6 h-6">
                <svg className="w-6 h-6 animate-spin text-primary-600" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </div>
              <div className="flex-1">
                <div className="flex justify-between text-xs text-primary-600 font-medium mb-1">
                  <span>Subiendo...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-primary-600 transition-all duration-200 rounded-full"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            </div>
          ) : isRecording ? (
            <div className="flex items-center gap-2 bg-white border border-red-200 rounded-xl px-4 py-2">
              <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
              <span className="text-red-600 font-medium text-sm">{formatDuration(recordingDuration)}</span>
              <span className="text-gray-400 text-xs flex-1">Grabando...</span>
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              onClick={() => { setShowEmoji(false); setShowAttachMenu(false); }}
              placeholder="Escribe un mensaje..."
              rows={1}
              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-base resize-none focus:outline-none focus:ring-1 focus:ring-primary-400 scrollbar-thin"
              style={{ maxHeight: '120px' }}
            />
          )}
        </div>

        {/* Botón enviar / grabar */}
        {isRecording ? (
          <div className="flex gap-1">
            <button onClick={cancelRecording} className="p-2.5 bg-gray-200 text-gray-600 rounded-full hover:bg-gray-300 transition-colors">
              <FiX size={20} />
            </button>
            <button onClick={stopRecording} className="p-2.5 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors">
              <FiSquare size={18} />
            </button>
          </div>
        ) : text.trim() || pendingFile ? (
          <button
            onClick={pendingFile ? handleSendPreview : handleSendText}
            disabled={sendingPreview}
            className="p-2.5 bg-primary-700 text-white rounded-full hover:bg-primary-800 transition-colors shadow-md disabled:opacity-50"
          >
            {sendingPreview ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <FiSend size={20} />
            )}
          </button>
        ) : canSendAudio ? (
          <button
            onClick={startRecording}
            className="p-2.5 bg-primary-700 text-white rounded-full hover:bg-primary-800 transition-colors shadow-md"
            title="Grabar audio"
          >
            <FiMic size={20} />
          </button>
        ) : null}
      </div>

      {/* Info del archivo arriba del input */}
      {pendingFile && (
        <div className="bg-gray-50 border-t border-gray-200 px-3 py-1.5 flex items-center gap-2">
          <button onClick={closePreview} className="p-0.5 text-gray-400 hover:text-gray-600">
            <FiX size={14} />
          </button>
          
          {pendingType === 'image' && previewUrl ? (
            <img src={previewUrl} alt="Preview" className="w-6 h-6 rounded object-cover" />
          ) : (
            <div className="w-6 h-6 rounded bg-primary-100 flex items-center justify-center">
              {pendingType === 'video' ? (
                <FiVideo size={12} className="text-primary-600" />
              ) : (
                <FiFile size={12} className="text-primary-600" />
              )}
            </div>
          )}
          
          <span className="text-xs text-gray-600 truncate flex-1">{pendingFile.name}</span>
          <span className="text-xs text-gray-400">{formatFileSize(pendingFile.size)}</span>
        </div>
      )}
    </div>
  );
}
