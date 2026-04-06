import { useState } from 'react';

const slides = [
  {
    emoji: '👋',
    title: 'Bienvenido a ICH Chat',
    desc: 'La plataforma de comunicación oficial de la Academia ICH con los estudiantes se da en tiempo real y de forma confiable.',
    color: '#1a237e',
  },
  {
    emoji: '💬',
    title: 'Mensajes en tiempo real',
    desc: 'Envía mensajes de texto, imágenes, audios y archivos. Responde mensajes, añade reacciones y mantente conectado.',
    color: '#0d47a1',
  },
  {
    emoji: '📞',
    title: 'Llamadas de voz y video',
    desc: 'Realiza llamadas de voz y videollamadas directamente desde la app. Comunicación clara y sin interrupciones.',
    color: '#1565c0',
  },
  {
    emoji: '📢',
    title: 'Comunidades ICH',
    desc: 'Mantente informado con los canales de avisos oficiales. Recibe anuncios importantes de tu academia.',
    color: '#e65100',
  },
  {
    emoji: '🚀',
    title: '¡Todo listo!',
    desc: 'Ya puedes empezar a usar ICH Chat. Si tienes dudas, contacta a tu tutor de aula.',
    color: '#1a237e',
  },
];

export default function OnboardingModal({ onFinish }) {
  const [current, setCurrent] = useState(0);
  const slide = slides[current];
  const isLast = current === slides.length - 1;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden">
        {/* Color header */}
        <div className="flex flex-col items-center justify-center py-10 px-6" style={{ background: slide.color }}>
          <div className="text-7xl mb-4">{slide.emoji}</div>
          <h2 className="text-white text-xl font-bold text-center">{slide.title}</h2>
        </div>

        {/* Content */}
        <div className="p-6">
          <p className="text-gray-600 text-center text-sm leading-relaxed">{slide.desc}</p>

          {/* Dots */}
          <div className="flex justify-center gap-2 my-5">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                className="transition-all duration-200"
                style={{
                  width: i === current ? 20 : 8, height: 8,
                  borderRadius: 4,
                  backgroundColor: i === current ? slide.color : '#e2e8f0',
                }}
              />
            ))}
          </div>

          <div className="flex gap-3">
            {current > 0 && (
              <button onClick={() => setCurrent(c => c - 1)}
                className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-600 font-semibold text-sm hover:bg-gray-50">
                Anterior
              </button>
            )}
            <button
              onClick={() => isLast ? onFinish() : setCurrent(c => c + 1)}
              className="flex-1 py-3 rounded-xl text-white font-semibold text-sm"
              style={{ backgroundColor: slide.color }}
            >
              {isLast ? '¡Empezar!' : 'Siguiente'}
            </button>
          </div>

          {!isLast && (
            <button onClick={onFinish} className="w-full text-center mt-3 text-xs text-gray-400 hover:text-gray-600">
              Saltar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
