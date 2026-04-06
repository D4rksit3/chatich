import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiUser, FiLock, FiEye, FiEyeOff, FiSmartphone, FiCheckCircle } from 'react-icons/fi';
import { QRCodeCanvas } from 'qrcode.react';
import { io } from 'socket.io-client';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginMethod, setLoginMethod] = useState('credentials');
  const [qrCode, setQrCode] = useState('');
  const [qrExpiry, setQrExpiry] = useState(0);
  const [countdown, setCountdown] = useState(30);
  const [qrScanned, setQrScanned] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const currentQrRef = useRef('');
  const qrSocketRef = useRef(null);
  const qrScannedRef = useRef(false);

  // Finalizar login QR con los tokens recibidos
  const finishQRLogin = useCallback((data) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    if (data.deviceId) localStorage.setItem('deviceId', data.deviceId);
    toast.success(`¡Bienvenido, ${data.user.fullName}!`);
    window.location.href = '/';
  }, []);

  // Llamado por el socket qr:linked — consume el código y hace login
  const doQRLogin = useCallback(async (code) => {
    if (qrScannedRef.current) return;
    qrScannedRef.current = true;
    setQrScanned(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/qr-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        finishQRLogin(await res.json());
      }
      // No reseteamos en error: el polling puede haber consumido el código primero
    } catch {
      qrScannedRef.current = false;
      setQrScanned(false);
    }
  }, [finishQRLogin]);

  useEffect(() => {
    if (loginMethod === 'qr') {
      generateQR();
    } else {
      currentQrRef.current = '';
      qrScannedRef.current = false;
      setQrCode('');
      setQrScanned(false);
      if (qrSocketRef.current) {
        qrSocketRef.current.disconnect();
        qrSocketRef.current = null;
      }
    }
  }, [loginMethod]);

  // Socket /qr (sin auth) — detecta el escaneo al instante
  useEffect(() => {
    if (loginMethod !== 'qr' || !qrCode) return;

    // Desconectar socket anterior si existía
    if (qrSocketRef.current) qrSocketRef.current.disconnect();

    const sock = io('/qr', {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });

    sock.on('connect', () => {
      sock.emit('qr:join', qrCode);
    });

    sock.on('qr:linked', ({ code }) => {
      if (code === currentQrRef.current) doQRLogin(code);
    });

    qrSocketRef.current = sock;

    return () => {
      sock.emit('qr:leave', qrCode);
      sock.disconnect();
      qrSocketRef.current = null;
    };
  }, [qrCode, loginMethod]);

  // Countdown y regeneración
  useEffect(() => {
    if (loginMethod !== 'qr' || !qrCode) return;
    const interval = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = Math.max(0, qrExpiry - now);
      setCountdown(remaining);
      if (remaining <= 0) generateQR();
    }, 1000);
    return () => clearInterval(interval);
  }, [qrCode, qrExpiry, loginMethod]);

  // Polling de backup (cada 3s) — maneja la respuesta directamente sin pasar por doQRLogin
  // para evitar doble consumo del código QR
  useEffect(() => {
    if (loginMethod !== 'qr' || !qrCode || qrScanned) return;
    const poll = setInterval(async () => {
      if (qrScannedRef.current) return;
      const code = currentQrRef.current;
      if (!code) return;
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/qr-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (res.ok) {
          if (qrScannedRef.current) return; // El socket ya lo manejó
          qrScannedRef.current = true;
          setQrScanned(true);
          finishQRLogin(await res.json());
        }
      } catch (_) {}
    }, 3000);
    return () => clearInterval(poll);
  }, [qrCode, loginMethod, qrScanned, finishQRLogin]);

  const generateQR = async () => {
    try {
      const code = `QR_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const expiresAt = Math.floor(Date.now() / 1000) + 30;
      currentQrRef.current = code;
      setQrCode(code);
      setQrExpiry(expiresAt);
      setCountdown(30);
      setQrScanned(false);
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/qr-generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, expiresAt }),
      });
    } catch (error) {
      console.error('Error generating QR:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      return toast.error('Completa todos los campos');
    }
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      toast.success(`¡Bienvenido, ${user.fullName}!`);
      navigate('/');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #1b2a4a 0%, #1a4a6b 50%, #0f5c52 100%)',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      {/* Formas geométricas de fondo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-80px] right-[-80px] w-72 h-72 rounded-full opacity-10" style={{ background: '#f0b429' }} />
        <div className="absolute bottom-[-60px] left-[-60px] w-56 h-56 rounded-full opacity-10" style={{ background: '#48bb78' }} />
        <div className="absolute top-1/2 right-1/4 w-20 h-20 rounded-full opacity-5" style={{ background: '#fff' }} />
        <svg className="absolute bottom-0 left-0 w-full opacity-5" viewBox="0 0 1440 100" fill="none">
          <path d="M0 50 Q360 0 720 50 Q1080 100 1440 50 L1440 100 L0 100 Z" fill="white" />
        </svg>
      </div>

      <div className="w-full max-w-sm mx-4 relative z-10">
        {/* Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          {/* Encabezado */}
          <div className="px-8 pt-8 pb-5 text-center">
            <div className="flex items-center justify-center gap-4 mb-6">
              <img 
                src="https://ichvirtual.edu.pe/ich-intranetalumnos/public/ich_img/brand/logo-academia-cesar-vallejo.png" 
                alt="Academia César Vallejo" 
                className="h-10 w-auto object-contain"
              />
              <img 
                src="https://ichvirtual.edu.pe/ich-intranetalumnos/public/ich_img/brand/logo-academia-aduni.png" 
                alt="Academia ADUNI" 
                className="h-10 w-auto object-contain"
              />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: '#1b2a4a' }}>ICH CHAT</h1>
            <p className="text-xs text-gray-400 mt-1 font-medium uppercase tracking-widest">SISTEMA DE COMUNICACIÓN INTERNA</p>
          </div>

          {/* Selector de método de login */}
          <div className="px-6 pt-2 pb-4">
            <div className="flex bg-gray-100 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setLoginMethod('credentials')}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                  loginMethod === 'credentials' 
                    ? 'bg-white text-primary-700 shadow-sm' 
                    : 'text-gray-500'
                }`}
              >
                Credenciales
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod('qr')}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  loginMethod === 'qr' 
                    ? 'bg-white text-primary-700 shadow-sm' 
                    : 'text-gray-500'
                }`}
              >
                <FiSmartphone size={16} />
                App Móvil
              </button>
            </div>
          </div>

          {/* Separador */}
          <div className="mx-6 h-px" style={{ background: 'linear-gradient(to right, transparent, #cbd5e1, transparent)' }} />

          {/* Formulario */}
          <div className="px-8 pt-5 pb-8">
            {loginMethod === 'credentials' ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wide mb-1.5">
                    CÓDIGO
                  </label>
                  <div className="relative">
                    <FiUser className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                    <input
                      type="text"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="Ingresa tu usuario"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-base focus:outline-none focus:ring-2 transition-all"
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wide mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Tu contraseña"
                      className="w-full pl-10 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl text-base focus:outline-none focus:ring-2 transition-all"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    >
                      {showPassword ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 mt-1 text-white font-bold rounded-xl shadow-lg transition-opacity disabled:opacity-60 flex items-center justify-center gap-2 text-sm"
                  style={{ background: loading ? '#6b7280' : 'linear-gradient(135deg, #1b2a4a, #0f5c52)' }}
                >
                  {loading
                    ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Ingresando...</>
                    : 'Ingresar al Chat'
                  }
                </button>
              </form>
            ) : (
              <div className="text-center space-y-4">
                {qrScanned ? (
                  <div className="flex flex-col items-center gap-3 py-6">
                    <FiCheckCircle size={56} className="text-green-500" />
                    <p className="text-base font-semibold text-gray-700">¡QR escaneado!</p>
                    <p className="text-sm text-gray-500">Iniciando sesión...</p>
                    <div className="w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-gray-600">
                      Abre la app en tu celular, inicia sesión y pulsa <strong>QR Web</strong> para escanear
                    </p>
                    <div className="flex justify-center">
                      <div className="bg-white p-4 rounded-xl shadow-lg border border-gray-100">
                        {qrCode && (
                          <QRCodeCanvas
                            value={qrCode}
                            size={180}
                            level="M"
                            includeMargin={false}
                          />
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-gray-400">
                      Expira en <span className="text-primary-600 font-bold">{countdown}</span>s · Esperando escaneo...
                    </p>
                    <div className="border-t pt-4">
                      <button
                        onClick={() => setLoginMethod('credentials')}
                        className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                      >
                        Iniciar sesión con credenciales
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="mt-5 text-center space-y-1">
              <p className="text-xs text-gray-400">Sistema de comunicación interna</p>
              <p className="text-xs text-gray-300">¿Sin acceso? Contacte con tu Tutor(a)</p>
            </div>
          </div>
        </div>

        <p className="text-center text-white text-opacity-40 text-xs mt-5">
          © {new Date().getFullYear()} Academias Aduni & César Vallejo · Todos los derechos reservados
        </p>
      </div>
    </div>
  );
}
