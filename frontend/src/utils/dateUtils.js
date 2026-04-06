import { format, isToday, isYesterday, formatDistanceToNow, differenceInMinutes } from 'date-fns';
import { es } from 'date-fns/locale';

export const formatMessageTime = (date) => {
  return format(new Date(date), 'HH:mm');
};

export const formatConvDate = (date) => {
  const d = new Date(date);
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Ayer';
  return format(d, 'dd/MM/yyyy');
};

export const formatLastSeen = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const diff = differenceInMinutes(new Date(), d);
  if (diff < 1) return 'hace un momento';
  if (diff < 60) return `hace ${diff} minutos`;
  if (isToday(d)) return `hoy a las ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `ayer a las ${format(d, 'HH:mm')}`;
  return format(d, "dd/MM/yyyy 'a las' HH:mm");
};

export const formatDuration = (seconds) => {
  if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const formatFileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
