import { useState, useEffect, useRef } from 'react';
import { FiX, FiDownload } from 'react-icons/fi';

export default function ImageViewer({ src, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const imgRef = useRef(null);

  // Touch state in a ref to avoid re-renders during gesture
  const ts = useRef({
    startDist: 0,
    startZoom: 1,
    zoom: 1,
    offset: { x: 0, y: 0 },
    isDragging: false,
    lastPos: null,
  });

  const applyTransform = (x, y, z, withTransition) => {
    if (!imgRef.current) return;
    imgRef.current.style.transition = withTransition ? 'transform 0.2s ease' : 'none';
    imgRef.current.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key === '+' || e.key === '=') {
        const z = Math.min(5, ts.current.zoom + 0.25);
        ts.current.zoom = z;
        setZoom(z);
        applyTransform(ts.current.offset.x, ts.current.offset.y, z, true);
      }
      if (e.key === '-') {
        const z = Math.max(0.5, ts.current.zoom - 0.25);
        ts.current.zoom = z;
        if (z <= 1) { ts.current.offset = { x: 0, y: 0 }; setOffset({ x: 0, y: 0 }); }
        setZoom(z);
        applyTransform(ts.current.offset.x, ts.current.offset.y, z, true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Touch events with passive:false so we can call preventDefault
  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;

    const dist = (touches) =>
      Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);

    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        ts.current.startDist = dist(e.touches);
        ts.current.startZoom = ts.current.zoom;
        ts.current.isDragging = false;
      } else if (e.touches.length === 1 && ts.current.zoom > 1) {
        e.preventDefault();
        ts.current.isDragging = true;
        ts.current.lastPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    const onTouchMove = (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const newZ = Math.min(5, Math.max(0.5, ts.current.startZoom * (dist(e.touches) / ts.current.startDist)));
        ts.current.zoom = newZ;
        applyTransform(ts.current.offset.x, ts.current.offset.y, newZ, false);
      } else if (e.touches.length === 1 && ts.current.isDragging) {
        e.preventDefault();
        const dx = e.touches[0].clientX - ts.current.lastPos.x;
        const dy = e.touches[0].clientY - ts.current.lastPos.y;
        ts.current.lastPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        ts.current.offset.x += dx;
        ts.current.offset.y += dy;
        applyTransform(ts.current.offset.x, ts.current.offset.y, ts.current.zoom, false);
      }
    };

    const onTouchEnd = () => {
      ts.current.isDragging = false;
      if (ts.current.zoom <= 1) {
        ts.current.offset = { x: 0, y: 0 };
        applyTransform(0, 0, ts.current.zoom, true);
      }
      setZoom(ts.current.zoom);
      setOffset({ ...ts.current.offset });
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  const handleDoubleClick = (e) => {
    e.stopPropagation();
    const newZ = ts.current.zoom === 1 ? 2.5 : 1;
    ts.current.zoom = newZ;
    ts.current.offset = { x: 0, y: 0 };
    setZoom(newZ);
    setOffset({ x: 0, y: 0 });
    applyTransform(0, 0, newZ, true);
  };

  const handleDownload = (e) => {
    e.stopPropagation();
    const rawUrl = src || '';
    const absUrl = rawUrl.startsWith('http')
      ? rawUrl
      : `${window.location.origin}${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;

    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'file:download',
        url: absUrl,
        fileName: 'imagen.jpg',
      }));
    } else {
      const a = document.createElement('a');
      a.href = absUrl;
      a.download = 'imagen.jpg';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black bg-opacity-95 flex items-center justify-center overflow-hidden"
      onClick={onClose}
    >
      {/* Cerrar */}
      <button
        onClick={onClose}
        className="absolute right-4 p-2.5 bg-white bg-opacity-15 hover:bg-opacity-25 rounded-full text-white transition-colors z-10"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
      >
        <FiX size={22} />
      </button>

      {/* Descargar */}
      <button
        onClick={handleDownload}
        className="absolute left-4 p-2.5 bg-white bg-opacity-15 hover:bg-opacity-25 rounded-full text-white transition-colors z-10"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
      >
        <FiDownload size={22} />
      </button>

      {/* Imagen */}
      <img
        ref={imgRef}
        src={src}
        alt="Vista completa"
        draggable={false}
        onClick={e => e.stopPropagation()}
        onDoubleClick={handleDoubleClick}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          transition: 'transform 0.2s ease',
          maxWidth: '100vw',
          maxHeight: 'calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 80px)',
          objectFit: 'contain',
          borderRadius: '8px',
          cursor: zoom > 1 ? 'grab' : 'zoom-in',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      />
    </div>
  );
}
