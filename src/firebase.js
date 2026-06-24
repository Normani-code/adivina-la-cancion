import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// Configuración por defecto (marcador de posición)
// Si despliegas en Firebase Hosting, esto se autodetectará de forma transparente.
// En desarrollo local, puedes guardar tu configuración en un archivo llamado 'firebase-config.json' en la raíz pública.
const firebaseConfigPlaceholder = {
  apiKey: "AIzaSyBf7VKmoCmzSZSK-yMs19Yd00C184pujA8",
  authDomain: "adivina-la-cancion-21595.firebaseapp.com",
  databaseURL: "https://adivina-la-cancion-21595-default-rtdb.firebaseio.com",
  projectId: "adivina-la-cancion-21595",
  storageBucket: "adivina-la-cancion-21595.firebasestorage.app",
  messagingSenderId: "847551203319",
  appId: "1:847551203319:web:f79dae24c9d917fac950f2"
};

let app;
let db;

async function getFirebaseConfig() {
  // 1. Intentar cargar desde el endpoint automático de Firebase Hosting
  try {
    const response = await fetch('/__/firebase/init.json');
    if (response.ok) {
      const config = await response.json();
      console.log('Firebase inicializado usando auto-configuración de Hosting.');
      return config;
    }
  } catch (e) {
    // Silencioso, esperado en entorno local
  }

  // 2. Intentar cargar desde un archivo firebase-config.json en la raíz del dev server
  try {
    const response = await fetch('/firebase-config.json');
    if (response.ok) {
      const config = await response.json();
      console.log('Firebase inicializado usando firebase-config.json local.');
      return config;
    }
  } catch (e) {
    // Silencioso
  }

  // 3. Intentar cargar desde localStorage (guardado mediante interfaz web)
  const savedConfig = localStorage.getItem('firebase_config');
  if (savedConfig) {
    try {
      const config = JSON.parse(savedConfig);
      console.log('Firebase inicializado usando la configuración guardada en localStorage.');
      return config;
    } catch (e) {
      // Silencioso
    }
  }

  // 4. Intentar cargar desde variables de entorno de Vite (útil en Vercel)
  if (import.meta.env.VITE_FIREBASE_API_KEY) {
    console.log('Firebase inicializado usando variables de entorno de Vite.');
    return {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID
    };
  }

  return firebaseConfigPlaceholder;
}

export async function initFirebase() {
  if (app) return { app, db, isUnconfigured: false };

  const config = await getFirebaseConfig();
  const isUnconfigured = !config.apiKey || config.apiKey.includes('YOUR_');

  app = initializeApp(config);
  db = getFirestore(app);

  return { app, db, isUnconfigured };
}
