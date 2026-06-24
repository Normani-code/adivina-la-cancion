import { initFirebase } from './firebase.js';
import { 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc, 
  onSnapshot, 
  collection, 
  query, 
  orderBy, 
  deleteDoc, 
  getDocs,
  serverTimestamp,
  isMock
} from './dbWrapper.js';
import confetti from 'canvas-confetti';

// Elementos de la interfaz (Vistas)
const views = {
  setup: document.getElementById('setup-overlay'),
  create: document.getElementById('view-host-create'),
  lobby: document.getElementById('view-host-lobby'),
  game: document.getElementById('view-host-game'),
  quiz: document.getElementById('view-host-quiz'),
  quizReveal: document.getElementById('view-host-quiz-reveal'),
  gameOver: document.getElementById('view-host-game-over')
};

// Configuración de Firebase
const configInput = document.getElementById('firebase-config-input');
const saveConfigBtn = document.getElementById('save-config-btn');

// Cabecera info
const hostGameInfo = document.getElementById('host-game-info');
const headerCodeDisplay = document.getElementById('header-code-display');
const headerRoundDisplay = document.getElementById('header-round-display');
const hostEndGameBtn = document.getElementById('host-end-game-btn');

// Componente 1: Creador de Canciones
const tabBtnSingle = document.getElementById('tab-btn-single');
const tabBtnBulk = document.getElementById('tab-btn-bulk');
const tabContentSingle = document.getElementById('tab-content-single');
const tabContentBulk = document.getElementById('tab-content-bulk');

const songSenderInput = document.getElementById('song-sender-input');
const songTitleInput = document.getElementById('song-title-input');
const addSongBtn = document.getElementById('add-song-btn');

const bulkSongsTextarea = document.getElementById('bulk-songs-textarea');
const bulkAddBtn = document.getElementById('bulk-add-btn');
const loadPresetsCheckbox = document.getElementById('load-presets-checkbox');

const songsCountBadge = document.getElementById('songs-count-badge');
const loadedSongsList = document.getElementById('loaded-songs-list');
const createRoomBtn = document.getElementById('create-room-btn');

// Componente 2: Lobby
const joinUrlDisplay = document.getElementById('join-url-display');
const lobbyCodeGiant = document.getElementById('lobby-code-giant');
const startGameBtn = document.getElementById('start-game-btn');
const lobbyPlayersCount = document.getElementById('lobby-players-count');
const hostLobbyPlayers = document.getElementById('host-lobby-players');

// Componente 3: Game Board
const hostGameActiveTurn = document.getElementById('host-game-active-turn');
const hostGameRoundText = document.getElementById('host-game-round-text');
const hostWordBoard = document.getElementById('host-word-board');
const hostKeyboardPreview = document.getElementById('host-keyboard-preview');
const hostTimerText = document.getElementById('host-timer-text');
const hostTimerBar = document.getElementById('host-timer-bar');
const skipTurnBtn = document.getElementById('skip-turn-btn');
const revealSongBtn = document.getElementById('reveal-song-btn');
const hostGameRankingList = document.getElementById('host-game-ranking-list');

// Componente 4: Quiz
const hostQuizSongTitle = document.getElementById('host-quiz-song-title');
const hostQuizOptions = document.getElementById('host-quiz-options');
const hostQuizSubmittedCount = document.getElementById('host-quiz-submitted-count');
const hostQuizTimerText = document.getElementById('host-quiz-timer-text');
const hostQuizTimerBar = document.getElementById('host-quiz-timer-bar');
const revealQuizAnswerBtn = document.getElementById('reveal-quiz-answer-btn');

// Componente 5: Quiz Reveal
const hostRevealSender = document.getElementById('host-reveal-sender');
const hostRevealCorrectList = document.getElementById('host-reveal-correct-list');
const hostRevealWrongList = document.getElementById('host-reveal-wrong-list');
const nextRoundBtn = document.getElementById('next-round-btn');
const hostRevealRanking = document.getElementById('host-reveal-ranking');

// Componente 6: Fin de Juego
const hostResetBtn = document.getElementById('host-reset-btn');
const hostFinalRankingList = document.getElementById('host-final-ranking-list');
const podium1Name = document.getElementById('podium-1-name');
const podium1Score = document.getElementById('podium-1-score');
const podium2Name = document.getElementById('podium-2-name');
const podium2Score = document.getElementById('podium-2-score');
const podium3Name = document.getElementById('podium-3-name');
const podium3Score = document.getElementById('podium-3-score');

// Variables de Estado
let db;
let gameCode = '';
let hostUID = '';
let songs = [];
let players = [];
let activeRounds = []; // Lista de canciones mezcladas para las rondas
let currentRoundIndex = 0; // 0-based
let gameListener = null;
let playersListener = null;
let currentGame = null;
let isSkipingTurn = false;

// Cronómetros / Loops
let gameLoopInterval = null;
let turnDuration = 20000; // 20s
let quizDuration = 20000; // 20s
let currentTurnTimerEnd = 0;
let currentQuizTimerEnd = 0;
let currentActivePlayerIndex = 0;

// Lista predeterminada para pruebas rápidas
const DEFAULT_PRESET_SONGS = [
  { sender: "Juan Pérez", title: "Bohemian Rhapsody" },
  { sender: "María Gómez", title: "Imagine" },
  { sender: "Carlos Santana", title: "Oye Cómo Va" },
  { sender: "Luis Miguel", title: "La Incondicional" },
  { sender: "Sofía Vergara", title: "Smells Like Teen Spirit" },
  { sender: "Gabriel García", title: "Cien Años" },
  { sender: "Pedro Picapiedra", title: "La Bamba" },
  { sender: "Shakira", title: "Hips Don't Lie" },
  { sender: "Diego Maradona", title: "La Mano de Dios" },
  { sender: "Ana Frank", title: "Bella Ciao" }
];

// Teclado para previsualizar (deshabilitado en el Host)
const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

// Inicialización de la APP
async function startApp() {
  const firebaseData = await initFirebase();
  db = firebaseData.db;

  const useMock = localStorage.getItem('use_mock_db') === 'true';

  if (firebaseData.isUnconfigured && !useMock) {
    views.setup.style.display = 'flex';
    setupFirebaseSetupEvents();
    return;
  }

  // Configurar URLs en pantalla de lobby
  joinUrlDisplay.textContent = window.location.origin;

  // Cargar canciones predeterminadas inicialmente si está marcado
  if (loadPresetsCheckbox.checked) {
    songs = [...DEFAULT_PRESET_SONGS];
  }
  
  renderSongsList();
  setupEventListeners();
}

function setupFirebaseSetupEvents() {
  const bypassConfigBtn = document.getElementById('bypass-config-btn');

  saveConfigBtn.addEventListener('click', () => {
    const rawVal = configInput.value.trim();
    if (!rawVal) return;
    try {
      const parsed = JSON.parse(rawVal);
      localStorage.setItem('firebase_config', JSON.stringify(parsed));
      localStorage.removeItem('use_mock_db'); // Limpiar si ingresa config real
      alert('Configuración guardada. Recargando la página...');
      window.location.reload();
    } catch (e) {
      alert('Error: Formato JSON no válido.');
    }
  });

  if (bypassConfigBtn) {
    bypassConfigBtn.addEventListener('click', () => {
      localStorage.setItem('use_mock_db', 'true');
      alert('Activando modo de prueba local sin base de datos...');
      window.location.reload();
    });
  }
}

// Modal de confirmación personalizado
function showCustomConfirm(title, message, onConfirm) {
  const modal = document.getElementById('confirm-modal');
  const titleEl = document.getElementById('confirm-title');
  const msgEl = document.getElementById('confirm-message');
  const cancelBtn = document.getElementById('confirm-cancel-btn');
  const okBtn = document.getElementById('confirm-ok-btn');

  if (!modal || !titleEl || !msgEl || !cancelBtn || !okBtn) return;

  titleEl.textContent = title;
  msgEl.textContent = message;
  
  const closeModal = () => {
    modal.classList.remove('show');
  };

  const handleCancel = () => {
    closeModal();
    cleanup();
  };

  const handleOk = () => {
    closeModal();
    cleanup();
    onConfirm();
  };

  const cleanup = () => {
    cancelBtn.removeEventListener('click', handleCancel);
    okBtn.removeEventListener('click', handleOk);
  };

  cancelBtn.addEventListener('click', handleCancel);
  okBtn.addEventListener('click', handleOk);

  modal.classList.add('show');
}

// Configurar Manejadores de Eventos
function setupEventListeners() {
  // Botón para terminar juego
  if (hostEndGameBtn) {
    hostEndGameBtn.addEventListener('click', () => {
      showCustomConfirm(
        'Terminar Juego 🛑',
        '¿Estás seguro de que deseas terminar el juego actual? Se perderá el progreso de todos los jugadores.',
        async () => {
          try {
            if (gameCode) {
              const gameDocRef = doc(db, 'games', gameCode);
              await updateDoc(gameDocRef, {
                status: 'finished'
              });
            }
          } catch (err) {
            console.error("Error al terminar la partida:", err);
          }
          window.location.reload();
        }
      );
    });
  }

  // Tabs en editor de canciones
  tabBtnSingle.addEventListener('click', () => {
    tabBtnSingle.style.background = 'rgba(255,255,255,0.08)';
    tabBtnSingle.style.borderColor = 'var(--neon-cyan)';
    tabBtnBulk.style.background = 'transparent';
    tabBtnBulk.style.borderColor = 'transparent';
    tabContentSingle.style.display = 'flex';
    tabContentBulk.style.display = 'none';
  });

  tabBtnBulk.addEventListener('click', () => {
    tabBtnBulk.style.background = 'rgba(255,255,255,0.08)';
    tabBtnBulk.style.borderColor = 'var(--neon-cyan)';
    tabBtnSingle.style.background = 'transparent';
    tabBtnSingle.style.borderColor = 'transparent';
    tabContentSingle.style.display = 'none';
    tabContentBulk.style.display = 'flex';
  });

  // Agregar canción individual
  addSongBtn.addEventListener('click', () => {
    const sender = songSenderInput.value.trim();
    const title = songTitleInput.value.trim();
    if (!sender || !title) {
      alert('Completa el remitente y el título de la canción.');
      return;
    }
    songs.push({ sender, title });
    songSenderInput.value = '';
    songTitleInput.value = '';
    renderSongsList();
  });

  // Agregar canciones en masa
  bulkAddBtn.addEventListener('click', () => {
    const text = bulkSongsTextarea.value.trim();
    if (!text) return;
    
    const lines = text.split('\n');
    let imported = 0;
    
    lines.forEach(line => {
      // Separar por coma o tabulador
      const parts = line.split(/,|\t/);
      if (parts.length >= 2) {
        const sender = parts[0].trim();
        // Unir el resto en caso de que el título tuviera comas
        const title = parts.slice(1).join(',').trim();
        if (sender && title) {
          songs.push({ sender, title });
          imported++;
        }
      }
    });
    
    bulkSongsTextarea.value = '';
    alert(`Se importaron ${imported} canciones.`);
    renderSongsList();
  });

  // Checkbox de presets
  loadPresetsCheckbox.addEventListener('change', (e) => {
    if (e.target.checked) {
      // Agregar sin duplicar por completo
      const presetSenders = DEFAULT_PRESET_SONGS.map(s => s.title);
      songs = songs.filter(s => !presetSenders.includes(s.title));
      songs = [...songs, ...DEFAULT_PRESET_SONGS];
    } else {
      // Remover presets
      const presetTitles = DEFAULT_PRESET_SONGS.map(s => s.title);
      songs = songs.filter(s => !presetTitles.includes(s.title));
    }
    renderSongsList();
  });

  // Crear sala
  createRoomBtn.addEventListener('click', async () => {
    if (songs.length === 0) {
      alert('Debes agregar al menos 1 canción para poder jugar.');
      return;
    }
    createRoomBtn.disabled = true;
    createRoomBtn.textContent = 'Creando sala...';
    await createGameSession();
  });

  // Iniciar partida
  startGameBtn.addEventListener('click', () => {
    if (players.length === 0) {
      alert('Debes esperar a que se una al menos 1 jugador.');
      return;
    }
    initGameplay();
  });

  // Host manual skipping / revealing
  skipTurnBtn.addEventListener('click', () => {
    skipActivePlayerTurn("Saltado por organizador");
  });

  revealSongBtn.addEventListener('click', () => {
    revealCurrentSongFully();
  });

  // Botón para revelar respuesta del quiz
  revealQuizAnswerBtn.addEventListener('click', () => {
    revealQuizAnswer();
  });

  // Botón para avanzar de ronda
  nextRoundBtn.addEventListener('click', () => {
    advanceToNextRound();
  });

  // Reiniciar juego completo
  hostResetBtn.addEventListener('click', () => {
    window.location.reload();
  });
}

// Renderizar canciones cargadas en UI
function renderSongsList() {
  loadedSongsList.innerHTML = '';
  songsCountBadge.textContent = `${songs.length} canciones`;

  if (songs.length === 0) {
    loadedSongsList.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 20px;">No hay canciones cargadas aún.</div>`;
    return;
  }

  songs.forEach((song, idx) => {
    const item = document.createElement('div');
    item.className = 'song-item';
    
    const info = document.createElement('div');
    info.className = 'song-info';
    
    const title = document.createElement('h4');
    title.textContent = song.title;
    
    const sender = document.createElement('span');
    sender.textContent = `Enviada por: ${song.sender}`;
    
    info.appendChild(title);
    info.appendChild(sender);
    
    const delBtn = document.createElement('button');
    delBtn.className = 'song-delete-btn';
    delBtn.textContent = 'Eliminar';
    delBtn.addEventListener('click', () => {
      songs.splice(idx, 1);
      renderSongsList();
      // Desmarcar checkbox si borran alguna de las predeterminadas
      loadPresetsCheckbox.checked = false;
    });
    
    item.appendChild(info);
    item.appendChild(delBtn);
    loadedSongsList.appendChild(item);
  });
}

// Generar código de sala único
function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Crear sesión en Firestore
async function createGameSession() {
  try {
    // Generar o recuperar un identificador de host local
    let localHostUID = localStorage.getItem('host_uid');
    if (!localHostUID) {
      localHostUID = 'host-' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem('host_uid', localHostUID);
    }
    hostUID = localHostUID;
    
    // 2. Intentar generar código de sala sin colisión
    let code = generateRoomCode();
    let collision = true;
    let attempts = 0;
    
    while (collision && attempts < 10) {
      const snap = await getDoc(doc(db, 'games', code));
      if (!snap.exists()) {
        collision = false;
      } else {
        code = generateRoomCode();
      }
      attempts++;
    }
    
    gameCode = code;

    // 3. Crear documento de juego
    const gameDocRef = doc(db, 'games', gameCode);
    await setDoc(gameDocRef, {
      hostId: hostUID,
      status: 'waiting',
      currentRound: 0,
      totalRounds: songs.length,
      activePlayerId: null,
      activePlayerName: null,
      guessedLetters: [],
      songPlaceholder: '',
      quizOptions: [],
      correctAnswer: null,
      currentSongTitle: null,
      currentSongSender: null,
      playerCycle: [],
      cycleIndex: 0,
      createdAt: serverTimestamp()
    });

    // 4. Guardar lista de canciones en la subcolección privada
    const secretDocRef = doc(db, 'games', gameCode, 'secret', 'songList');
    await setDoc(secretDocRef, {
      songs: songs
    });

    // Cambiar a pantalla de Lobby
    setupLobbyView();

  } catch (err) {
    console.error('Error al crear partida:', err);
    alert('No se pudo crear la sala. Revisa la consola o configuración.');
    createRoomBtn.disabled = false;
    createRoomBtn.textContent = 'Crear Sala y Obtener Código 🔑';
  }
}

// Configurar vista del Lobby y escuchas de jugadores
function setupLobbyView() {
  showView('lobby');
  lobbyCodeGiant.textContent = gameCode;
  
  // Actualizar cabecera info
  hostGameInfo.style.display = 'block';
  headerCodeDisplay.textContent = gameCode;
  headerRoundDisplay.textContent = `LOBBY DE ESPERA`;

  // Escuchar a los jugadores que ingresan
  const playersQuery = query(collection(db, 'games', gameCode, 'players'), orderBy('joinedAt', 'desc'));
  playersListener = onSnapshot(playersQuery, (snap) => {
    players = [];
    snap.forEach(docSnap => {
      players.push({ id: docSnap.id, ...docSnap.data() });
    });
    
    // Si la partida está en modo lobby (waiting)
    if (!currentGame || currentGame.status === 'waiting') {
      lobbyPlayersCount.textContent = players.length;
      renderLobbyPlayers();
      
      if (players.length > 0) {
        startGameBtn.disabled = false;
        startGameBtn.textContent = `Iniciar Partida con ${players.length} jugador(es) 🎮`;
      } else {
        startGameBtn.disabled = true;
        startGameBtn.textContent = 'Iniciar Partida (Esperando jugadores...) 🎮';
      }
    }
    // Si la partida está activa (playing)
    else if (currentGame.status === 'playing') {
      const activePlayer = players.find(p => p.id === currentGame.activePlayerId);
      
      // 1. Si el jugador activo envió una letra
      if (activePlayer && activePlayer.pendingGuess) {
        const guess = activePlayer.pendingGuess;
        activePlayer.pendingGuess = null; // Limpiar localmente para evitar doble procesamiento
        processPlayerGuess(currentGame, guess, activePlayer.id, activePlayer.score);
      }
      
      // 2. Si el jugador activo se desconecta
      if (activePlayer && !activePlayer.active) {
        skipActivePlayerTurn("Jugador desconectado");
      }
    }
    // Si la partida está en el quiz
    else if (currentGame.status === 'quiz') {
      const activePlayers = players.filter(p => p.active);
      const respondedCount = activePlayers.filter(p => p.quizAnswer).length;
      const totalCount = activePlayers.length;
      
      hostQuizSubmittedCount.textContent = `Respuestas recibidas: ${respondedCount} / ${totalCount} jugadores`;
      
      // Si todos los jugadores activos han respondido, revelar de inmediato
      if (respondedCount === totalCount && totalCount > 0) {
        revealQuizAnswer();
      }
    }
  });
}

// Renderizar fichas de jugadores en lobby
function renderLobbyPlayers() {
  hostLobbyPlayers.innerHTML = '';
  players.forEach(p => {
    const card = document.createElement('div');
    card.className = 'glass-panel';
    card.style.padding = '12px 18px';
    card.style.borderRadius = '12px';
    card.style.display = 'flex';
    card.style.alignItems = 'center';
    card.style.justifyContent = 'space-between';
    card.style.margin = '0';
    
    const nameSpan = document.createElement('span');
    nameSpan.textContent = p.name;
    nameSpan.style.fontWeight = '700';
    nameSpan.style.fontSize = '18px';
    
    const statusSpan = document.createElement('span');
    statusSpan.className = `status-dot ${p.active ? 'online' : ''}`;
    
    card.appendChild(nameSpan);
    card.appendChild(statusSpan);
    hostLobbyPlayers.appendChild(card);
  });
}

// Mezclar arreglos (Algoritmo de Fisher-Yates)
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Inicializar ciclo de rondas
async function initGameplay() {
  // 1. Obtener canciones secretas y barajarlas para las rondas
  try {
    const secretSnap = await getDoc(doc(db, 'games', gameCode, 'secret', 'songList'));
    const secretSongs = secretSnap.data().songs;
    
    activeRounds = shuffleArray(secretSongs);
    currentRoundIndex = 0;

    // 2. Inicializar primer ronda
    startNewRound();

    // 3. Comenzar el Loop Supervisor del Presentador (revisa timers y respuestas de usuarios)
    startGameLoop();

  } catch (err) {
    console.error('Error al iniciar partida:', err);
    alert('Error al inicializar la partida. No se pudieron obtener las canciones.');
  }
}

// Iniciar una Nueva Ronda
async function startNewRound() {
  const currentSong = activeRounds[currentRoundIndex];
  
  // Preparar marcador de posición
  const initialPlaceholder = getPlaceholderForSong(currentSong.title, []);
  
  // Definir ciclo de turnos de jugadores (barajado al inicio de ronda, priorizando jugadores activos)
  const activePlayers = players.filter(p => p.active);
  const pool = activePlayers.length > 0 ? activePlayers : players;
  const playerCycleIds = shuffleArray(pool).map(p => p.id);
  currentActivePlayerIndex = 0;
  
  const activePlayer = players.find(p => p.id === playerCycleIds[0]) || { id: null, name: 'Sin jugador' };
  
  currentTurnTimerEnd = Date.now() + turnDuration;
  
  // Actualizar documento público
  const gameDocRef = doc(db, 'games', gameCode);
  await updateDoc(gameDocRef, {
    status: 'playing',
    currentRound: currentRoundIndex + 1,
    totalRounds: activeRounds.length,
    guessedLetters: [],
    songPlaceholder: initialPlaceholder,
    activePlayerId: activePlayer.id,
    activePlayerName: activePlayer.name,
    turnTimerEnd: currentTurnTimerEnd,
    playerCycle: playerCycleIds,
    cycleIndex: 0,
    correctAnswer: null,
    currentSongTitle: null,
    currentSongSender: null
  });

  // Mostrar vista de juego en presentador
  showView('game');
  headerRoundDisplay.textContent = `Ronda ${currentRoundIndex + 1} de ${activeRounds.length}`;
  hostGameRoundText.textContent = `${currentRoundIndex + 1} / ${activeRounds.length}`;
}

// Normalización de texto en español (Sin tildes y en mayúsculas)
function normalizeChar(char) {
  const mapping = {
    'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'Ü': 'U',
    'á': 'A', 'é': 'E', 'í': 'I', 'ó': 'O', 'ú': 'U', 'ü': 'U',
    'ñ': 'Ñ', 'Ñ': 'Ñ'
  };
  const upper = char.toUpperCase();
  return mapping[upper] || upper;
}

function normalizeString(str) {
  return str.split('').map(normalizeChar).join('');
}

// Genera la cadena de guiones bajos, respetando espacios y signos
function getPlaceholderForSong(title, guessedLetters) {
  const normalizedGuessed = (guessedLetters || []).map(normalizeChar);
  const words = title.trim().split(/\s+/);
  
  const formattedWords = words.map(word => {
    return word.split('').map(char => {
      // Verificar si es una letra
      if (/^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ]$/.test(char)) {
        const normChar = normalizeChar(char);
        if (normalizedGuessed.includes(normChar)) {
          return char.toUpperCase(); // Revelar letra original
        } else {
          return '_';
        }
      } else {
        // Revelar signos de puntuación, números, etc. automáticamente
        return char;
      }
    }).join(' '); // Espacio simple entre letras
  });

  return formattedWords.join('  /  '); // Separación visual de palabras
}

// Administrador de visualización del Host
function showView(viewName) {
  Object.keys(views).forEach(key => {
    if (views[key]) {
      views[key].style.display = key === viewName ? (viewName === 'game' || viewName === 'quiz' ? 'flex' : 'block') : 'none';
    }
  });
}

// Bucle Supervisor del Servidor Virtual (Host)
function startGameLoop() {
  if (gameLoopInterval) clearInterval(gameLoopInterval);
  
  // Escuchar cambios en el documento del juego para refrescar UI local del Host
  gameListener = onSnapshot(doc(db, 'games', gameCode), (docSnap) => {
    const game = docSnap.data();
    if (!game) return;
    currentGame = game; // Guardar estado global en memoria
    
    if (game.status === 'playing') {
      renderHostWordBoard(game.songPlaceholder);
      hostGameActiveTurn.innerHTML = `Turno de: <span style="color:var(--neon-magenta);">${game.activePlayerName}</span>`;
      renderHostKeyboardPreview(game.guessedLetters);
    } 
    else if (game.status === 'quiz') {
      hostQuizSongTitle.textContent = game.currentSongTitle;
      renderHostQuizOptions(game.quizOptions);
    }
  });

  // Ticks cada 500ms para precisión en los tiempos y procesamiento inmediato de sospechas
  gameLoopInterval = setInterval(async () => {
    if (!currentGame) return;
    
    const now = Date.now();

    if (currentGame.status === 'playing') {
      // 1. Actualizar barra de tiempo del presentador
      const timeLeft = Math.max(0, currentGame.turnTimerEnd - now);
      const secondsLeft = Math.ceil(timeLeft / 1000);
      hostTimerText.textContent = secondsLeft;
      
      const pct = (timeLeft / turnDuration) * 283; // 283 es el perímetro del círculo SVG (2 * PI * 45)
      hostTimerBar.style.strokeDashoffset = 283 - pct;

      const timerSvg = document.getElementById('host-timer-svg');
      if (secondsLeft <= 5) {
        timerSvg.classList.add('danger');
        timerSvg.classList.remove('warning');
      } else if (secondsLeft <= 10) {
        timerSvg.classList.add('warning');
        timerSvg.classList.remove('danger');
      } else {
        timerSvg.classList.remove('warning', 'danger');
      }

      // 2. Procesar timeout automático de turno
      if (timeLeft <= 0) {
        skipActivePlayerTurn("¡Se acabó el tiempo!");
        return;
      }
    } 
    else if (currentGame.status === 'quiz') {
      // 1. Actualizar barra de tiempo del quiz
      const timeLeft = Math.max(0, currentGame.quizTimerEnd - now);
      const secondsLeft = Math.ceil(timeLeft / 1000);
      hostQuizTimerText.textContent = secondsLeft;
      
      const pct = (timeLeft / quizDuration) * 283;
      hostQuizTimerBar.style.strokeDashoffset = 283 - pct;

      const quizSvg = document.getElementById('host-quiz-timer-svg');
      if (secondsLeft <= 5) {
        quizSvg.classList.add('danger');
      } else {
        quizSvg.classList.remove('danger');
      }

      // 2. Contar cuántos han respondido (usando la variable local en memoria)
      const activePlayers = players.filter(p => p.active);
      const respondedCount = activePlayers.filter(p => p.quizAnswer).length;
      const totalCount = activePlayers.length;
      
      hostQuizSubmittedCount.textContent = `Respuestas recibidas: ${respondedCount} / ${totalCount} jugadores`;

      // 3. Timeout automático del quiz
      if (timeLeft <= 0) {
        revealQuizAnswer();
      }
    }
  }, 500);

  // Escuchar ranking general para la barra lateral
  const rankingQuery = query(collection(db, 'games', gameCode, 'players'), orderBy('score', 'desc'));
  onSnapshot(rankingQuery, (snap) => {
    const list = [];
    snap.forEach(d => list.push({ id: d.id, ...d.data() }));
    renderSidebarLeaderboard(list);
  });
}

// Procesar el intento de adivinar letra
async function processPlayerGuess(game, rawGuess, playerUID, currentScore) {
  const guess = normalizeChar(rawGuess);
  
  // Limpiar el guess del jugador de inmediato para no procesarlo dos veces
  const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
  await updateDoc(playerDocRef, {
    pendingGuess: null
  });

  const song = activeRounds[currentRoundIndex];
  const normalizedTitle = normalizeString(song.title);
  
  // Verificar si la letra ya fue adivinada
  if (game.guessedLetters.includes(guess)) {
    // Si de casualidad ya estaba, solo avanzamos
    advanceTurn(game);
    return;
  }

  // Comprobar apariciones
  let occurrences = 0;
  for (let i = 0; i < normalizedTitle.length; i++) {
    if (normalizedTitle[i] === guess) {
      occurrences++;
    }
  }

  const updatedGuessed = [...game.guessedLetters, guess];
  const newPlaceholder = getPlaceholderForSong(song.title, updatedGuessed);

  if (occurrences > 0) {
    // ACIERTO: Sumar puntos
    const pointsGained = occurrences * 10;
    const newScore = currentScore + pointsGained;
    
    await updateDoc(playerDocRef, {
      score: newScore
    });

    // Actualizar estado público de la ronda sin avanzar el turno
    // Pero espera, las reglas dicen: 
    // "El jugador seleccionado tendrá 20 segundos para elegir una letra. Si la letra existe... obtiene puntos. Si no... no. Un participante que ya haya jugado deberá esperar..."
    // Esto implica que independientemente de si acierta o no, el turno termina y pasa al siguiente jugador del ciclo.
    // Procedemos a avanzar el turno.
    
    const isCompleted = !newPlaceholder.includes('_');
    
    if (isCompleted) {
      // ¡CANCIÓN ADIVINADA COMPLETAMENTE!
      transitionToQuizPhase(song, updatedGuessed, newPlaceholder);
    } else {
      // Solo avanzar turno con letras actualizadas
      advanceTurn(game, updatedGuessed, newPlaceholder);
    }
  } else {
    // FALLO: Solo avanzar turno
    advanceTurn(game, updatedGuessed, newPlaceholder);
  }
}

// Avanzar Turno
async function advanceTurn(game, updatedGuessed = null, newPlaceholder = null) {
  const guesses = updatedGuessed || game.guessedLetters;
  const placeholder = newPlaceholder || game.songPlaceholder;
  
  const cycle = game.playerCycle;
  let nextIndex = game.cycleIndex + 1;
  
  let newCycle = [...cycle];
  
  // Filtrar los jugadores que están realmente activos para barajar si es necesario
  const activePlayers = players.filter(p => p.active);
  
  // Si no hay jugadores activos en absoluto, esperamos a que alguno se reconecte
  if (activePlayers.length === 0) {
    console.log("No hay jugadores activos para continuar. Esperando reconexión...");
    currentTurnTimerEnd = Date.now() + turnDuration;
    await updateDoc(doc(db, 'games', gameCode), {
      turnTimerEnd: currentTurnTimerEnd
    });
    return;
  }

  let foundActive = false;
  let attempts = 0;
  
  while (!foundActive && attempts < newCycle.length * 2) { // 2 cycles maximum attempt
    if (nextIndex >= newCycle.length) {
      newCycle = shuffleArray(activePlayers).map(p => p.id);
      nextIndex = 0;
    }
    
    const nextPlayerId = newCycle[nextIndex];
    const nextPlayer = players.find(p => p.id === nextPlayerId);
    
    if (nextPlayer && nextPlayer.active) {
      foundActive = true;
    } else {
      nextIndex++;
      attempts++;
    }
  }

  const nextPlayerId = newCycle[nextIndex];
  const nextPlayer = players.find(p => p.id === nextPlayerId);
  currentTurnTimerEnd = Date.now() + turnDuration;

  await updateDoc(doc(db, 'games', gameCode), {
    guessedLetters: guesses,
    songPlaceholder: placeholder,
    activePlayerId: nextPlayer.id,
    activePlayerName: nextPlayer.name,
    turnTimerEnd: currentTurnTimerEnd,
    playerCycle: newCycle,
    cycleIndex: nextIndex
  });
}

// Saltar Turno (por organizador o por timeout de 20s)
async function skipActivePlayerTurn(reason) {
  if (!currentGame || isSkipingTurn) return;
  isSkipingTurn = true;

  console.log(`Turno saltado para ${currentGame.activePlayerName}. Razón: ${reason}`);

  try {
    // Limpiar pendingGuess del jugador por si acaso
    const playerDocRef = doc(db, 'games', gameCode, 'players', currentGame.activePlayerId);
    await updateDoc(playerDocRef, {
      pendingGuess: null
    });

    await advanceTurn(currentGame);
  } catch (err) {
    console.error("Error al saltar turno:", err);
  } finally {
    isSkipingTurn = false;
  }
}

// Revelar canción completa manualmente (End Round)
async function revealCurrentSongFully() {
  const song = activeRounds[currentRoundIndex];
  // Revelamos todas las letras
  const allLetters = normalizeString(song.title).split('');
  const fullPlaceholder = getPlaceholderForSong(song.title, allLetters);
  
  transitionToQuizPhase(song, allLetters, fullPlaceholder);
}

// Transición al Quiz
async function transitionToQuizPhase(song, guessedLetters, revealedPlaceholder) {
  // 1. Obtener opciones del Quiz (Remitente Correcto + 4 Falsos Aleatorios)
  const correctSender = song.sender;
  
  // Extraer remitentes únicos del pool total de canciones
  const allSenders = [...new Set(songs.map(s => s.sender))];
  const incorrectSenders = allSenders.filter(sender => sender !== correctSender);
  
  // Mezclar remitentes incorrectos y tomar hasta 4
  const shuffledIncorrect = shuffleArray(incorrectSenders);
  const quizOptions = shuffledIncorrect.slice(0, 4);
  
  // Agregar la opción correcta y barajar final
  quizOptions.push(correctSender);
  const finalQuizOptions = shuffleArray(quizOptions);

  currentQuizTimerEnd = Date.now() + quizDuration;

  // 2. Actualizar estado del juego
  await updateDoc(doc(db, 'games', gameCode), {
    status: 'quiz',
    songPlaceholder: revealedPlaceholder,
    guessedLetters: guessedLetters,
    quizOptions: finalQuizOptions,
    quizTimerEnd: currentQuizTimerEnd,
    currentSongTitle: song.title,
    currentSongSender: correctSender
  });
  
  showView('quiz');
}

// Revelar la Respuesta del Quiz y computar puntuaciones
async function revealQuizAnswer() {
  clearInterval(gameLoopInterval); // Detener bucle ticks temporalmente

  const gameSnap = await getDoc(doc(db, 'games', gameCode));
  const game = gameSnap.data();
  if (game.status !== 'quiz') {
    // Si ya fue revelada por otra rama, salir
    return;
  }

  const correctSender = game.currentSongSender;

  // 1. Consultar respuestas de todos los jugadores
  const playersSnap = await getDocs(collection(db, 'games', gameCode, 'players'));
  
  const correctPlayers = [];
  const wrongPlayers = [];
  
  // Batch de actualización para Firestore
  const updates = [];

  playersSnap.forEach(pDoc => {
    const pData = pDoc.data();
    const pId = pDoc.id;
    
    // Process all players regardless of active state
    if (pData.quizAnswer === correctSender) {
      correctPlayers.push(pData.name);
      // Sumar +100 puntos en memoria
      const finalScore = (pData.score || 0) + 100;
      
      updates.push(
        updateDoc(doc(db, 'games', gameCode, 'players', pId), {
          score: finalScore,
          quizAnswer: null, // Limpiar
          guessedCorrectlyInQuiz: true
        })
      );
    } else {
      wrongPlayers.push(`${pData.name} (${pData.quizAnswer || 'Sin respuesta'})`);
      updates.push(
        updateDoc(doc(db, 'games', gameCode, 'players', pId), {
          quizAnswer: null, // Limpiar
          guessedCorrectlyInQuiz: false
        })
      );
    }
  });

  // Ejecutar actualizaciones de jugadores
  await Promise.all(updates);

  // 2. Actualizar estado del juego para activar VISTA DE REVELACIÓN en todos
  await updateDoc(doc(db, 'games', gameCode), {
    status: 'quiz-reveal',
    correctAnswer: correctSender
  });

  // Mostrar en host
  showView('quizReveal');
  hostRevealSender.textContent = correctSender;
  
  const hostRevealSongTitle = document.getElementById('host-reveal-song-title');
  if (hostRevealSongTitle) {
    hostRevealSongTitle.textContent = game.currentSongTitle || '';
  }
  
  // Render lists
  hostRevealCorrectList.innerHTML = correctPlayers.length > 0 
    ? correctPlayers.map(name => `<div>✅ ${name}</div>`).join('')
    : '<div style="color:var(--text-muted); italic">Nadie acertó... 😢</div>';
    
  hostRevealWrongList.innerHTML = wrongPlayers.length > 0
    ? wrongPlayers.map(name => `<div>❌ ${name}</div>`).join('')
    : '<div style="color:var(--text-muted); italic">Nadie falló...</div>';

  // Mostrar ranking actualizado de la ronda
  const sortedPlayersSnap = await getDocs(query(collection(db, 'games', gameCode, 'players'), orderBy('score', 'desc')));
  const revealRankingList = [];
  sortedPlayersSnap.forEach(d => revealRankingList.push(d.data()));
  renderRevealLeaderboard(revealRankingList);

  // Ajustar texto del botón siguiente
  if (currentRoundIndex + 1 >= activeRounds.length) {
    nextRoundBtn.textContent = 'Ver Podio Final 🏆';
  } else {
    nextRoundBtn.textContent = 'Siguiente Ronda ➡️';
  }
}

// Avanzar a la siguiente ronda o finalizar juego
async function advanceToNextRound() {
  currentRoundIndex++;
  
  if (currentRoundIndex >= activeRounds.length) {
    // FIN DEL JUEGO
    await updateDoc(doc(db, 'games', gameCode), {
      status: 'finished'
    });
    
    showView('gameOver');
    triggerConfettiShow();
    renderFinalLeaderboard();
  } else {
    // Iniciar nueva ronda y relanzar bucle supervisor
    await startNewRound();
    startGameLoop();
  }
}

// Renderizar podio y clasificaciones finales
async function renderFinalLeaderboard() {
  const snap = await getDocs(query(collection(db, 'games', gameCode, 'players'), orderBy('score', 'desc')));
  const finalPlayers = [];
  snap.forEach(d => finalPlayers.push(d.data()));
  
  // Rellenar podio
  podium1Name.textContent = finalPlayers[0] ? finalPlayers[0].name : '----';
  podium1Score.textContent = finalPlayers[0] ? `${finalPlayers[0].score} pts` : '-- pts';

  podium2Name.textContent = finalPlayers[1] ? finalPlayers[1].name : '----';
  podium2Score.textContent = finalPlayers[1] ? `${finalPlayers[1].score} pts` : '-- pts';

  podium3Name.textContent = finalPlayers[2] ? finalPlayers[2].name : '----';
  podium3Score.textContent = finalPlayers[2] ? `${finalPlayers[2].score} pts` : '-- pts';

  // Renderizar la tabla de posiciones completa abajo
  hostFinalRankingList.innerHTML = '';
  finalPlayers.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'leaderboard-row';
    
    const pos = document.createElement('div');
    pos.className = 'leaderboard-pos';
    pos.textContent = idx + 1;
    
    const name = document.createElement('div');
    name.className = 'leaderboard-name';
    name.textContent = p.name;
    
    const score = document.createElement('div');
    score.className = 'leaderboard-score';
    score.textContent = `${p.score} pts`;
    
    row.appendChild(pos);
    row.appendChild(name);
    row.appendChild(score);
    
    hostFinalRankingList.appendChild(row);
  });
}

// Lluvia de Confetti al terminar
function triggerConfettiShow() {
  const duration = 8 * 1000;
  const end = Date.now() + duration;

  (function frame() {
    confetti({
      particleCount: 3,
      angle: 60,
      spread: 55,
      origin: { x: 0 },
      colors: ['#00f2fe', '#f857a6', '#8a2387']
    });
    confetti({
      particleCount: 3,
      angle: 120,
      spread: 55,
      origin: { x: 1 },
      colors: ['#00f2fe', '#f857a6', '#8a2387']
    });

    if (Date.now() < end) {
      requestAnimationFrame(frame);
    }
  }());
}

// Renderizadores UI auxiliares en el Host
function renderHostWordBoard(placeholder) {
  hostWordBoard.innerHTML = '';
  if (!placeholder) return;
  
  const words = placeholder.split(/\s{2,3}|\s\/\s/);
  
  words.forEach(word => {
    const wordGroup = document.createElement('div');
    wordGroup.className = 'word-group';
    
    const characters = word.trim().split(' ');
    characters.forEach(char => {
      const tile = document.createElement('div');
      tile.className = 'letter-tile';
      tile.style.width = '64px';
      tile.style.height = '80px';
      tile.style.fontSize = '42px';
      
      if (char === '_') {
        tile.textContent = '';
      } else {
        tile.textContent = char;
        tile.classList.add('revealed');
        if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ]$/.test(char)) {
          tile.classList.add('special');
        }
      }
      wordGroup.appendChild(tile);
    });
    
    hostWordBoard.appendChild(wordGroup);
  });
}

function renderHostKeyboardPreview(guessedLetters) {
  hostKeyboardPreview.innerHTML = '';
  const guesses = guessedLetters || [];
  
  KEYBOARD_ROWS.forEach(row => {
    const keyboardRow = document.createElement('div');
    keyboardRow.className = 'keyboard-row';
    
    row.forEach(letter => {
      const btn = document.createElement('button');
      btn.className = 'key-btn';
      btn.textContent = letter;
      
      if (guesses.includes(letter)) {
        btn.classList.add('miss');
        btn.style.opacity = '0.3';
      }
      
      keyboardRow.appendChild(btn);
    });
    hostKeyboardPreview.appendChild(keyboardRow);
  });
}

function renderHostQuizOptions(options) {
  hostQuizOptions.innerHTML = '';
  if (!options) return;
  
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'quiz-option-btn';
    btn.textContent = opt;
    btn.style.padding = '24px';
    btn.style.fontSize = '24px';
    hostQuizOptions.appendChild(btn);
  });
}

function renderSidebarLeaderboard(list) {
  hostGameRankingList.innerHTML = '';
  list.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'leaderboard-row';
    row.style.padding = '10px 14px';
    
    const pos = document.createElement('div');
    pos.className = 'leaderboard-pos';
    pos.style.width = '28px';
    pos.style.height = '28px';
    pos.style.fontSize = '13px';
    pos.style.marginRight = '10px';
    pos.textContent = idx + 1;
    
    const name = document.createElement('div');
    name.className = 'leaderboard-name';
    name.style.fontSize = '15px';
    name.textContent = p.name;
    
    const score = document.createElement('div');
    score.className = 'leaderboard-score';
    score.style.fontSize = '16px';
    score.textContent = `${p.score} pts`;
    
    row.appendChild(pos);
    row.appendChild(name);
    row.appendChild(score);
    
    hostGameRankingList.appendChild(row);
  });
}

function renderRevealLeaderboard(list) {
  hostRevealRanking.innerHTML = '';
  list.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'leaderboard-row';
    
    const pos = document.createElement('div');
    pos.className = 'leaderboard-pos';
    pos.textContent = idx + 1;
    
    const name = document.createElement('div');
    name.className = 'leaderboard-name';
    name.textContent = p.name;
    
    const score = document.createElement('div');
    score.className = 'leaderboard-score';
    score.textContent = `${p.score} pts`;
    
    row.appendChild(pos);
    row.appendChild(name);
    row.appendChild(score);
    
    hostRevealRanking.appendChild(row);
  });
}

// Iniciar
startApp();
