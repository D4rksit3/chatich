import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// En navegador web (no WebView nativo), visualViewport ajusta #root cuando aparece el teclado.
// En WebView nativo (Expo), el ajuste lo hace App.js via Keyboard listener + injectJavaScript.
if (window.visualViewport && !window.ReactNativeWebView) {
  const setVh = () => {
    const vh = Math.round(window.visualViewport.height);
    document.getElementById('root').style.height = vh + 'px';
  };
  window.visualViewport.addEventListener('resize', setVh);
  setVh();
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
