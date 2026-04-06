import clsx from 'clsx';

const COLORS = [
  'bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-yellow-500',
  'bg-lime-500', 'bg-green-500', 'bg-teal-500', 'bg-cyan-500',
  'bg-blue-500', 'bg-indigo-500', 'bg-violet-500', 'bg-purple-500',
  'bg-pink-500', 'bg-rose-500',
];

const getColor = (name = '') => COLORS[name.charCodeAt(0) % COLORS.length];

const getInitials = (name = '') => {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

const STATUS_COLORS = {
  online: 'bg-green-400',
  away:   'bg-yellow-400',
  busy:   'bg-red-500',
  offline:'bg-gray-300',
};

export default function Avatar({
  src, name = '', size = 'md', online, status, className,
  onClick, ring = false,
}) {
  const sizes = { xs: 'w-7 h-7 text-xs', sm: 'w-9 h-9 text-sm', md: 'w-11 h-11 text-base', lg: 'w-14 h-14 text-xl', xl: 'w-20 h-20 text-3xl' };
  const dotSizes = { xs: 'w-2 h-2', sm: 'w-2.5 h-2.5', md: 'w-3 h-3', lg: 'w-3.5 h-3.5', xl: 'w-4 h-4' };

  // Determinar color del dot: status tiene prioridad sobre online (bool)
  const dotColor = status !== undefined
    ? (STATUS_COLORS[status] ?? STATUS_COLORS.offline)
    : online !== undefined
      ? (online ? STATUS_COLORS.online : STATUS_COLORS.offline)
      : null;

  return (
    <div
      className={clsx('relative flex-shrink-0', onClick && 'cursor-pointer', className)}
      onClick={onClick}
    >
      <div className={clsx(
        sizes[size],
        'rounded-full overflow-hidden flex items-center justify-center font-semibold text-white select-none',
        ring && 'ring-2 ring-primary-500 ring-offset-1',
        !src && getColor(name),
      )}>
        {src ? (
          <img
            src={src.startsWith('/') ? src : `/${src}`}
            alt={name}
            className="w-full h-full object-cover"
            onError={e => { e.target.style.display = 'none'; e.target.parentElement.innerHTML = `<span>${getInitials(name)}</span>`; }}
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {dotColor && (
        <span className={clsx(
          dotSizes[size],
          'absolute bottom-0 right-0 rounded-full border-2 border-white',
          dotColor,
        )} />
      )}
    </div>
  );
}
