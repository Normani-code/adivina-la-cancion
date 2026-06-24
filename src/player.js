import { initFirebase } from './firebase.js';
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  collection, 
  query, 
  orderBy,
  serverTimestamp,
  isMock
} from './dbWrapper.js';
// Elementos de la interfaz
const views = {
  setup: document.getElementById('setup-overlay'),
  roleSelect: document.getElementById('view-role-select'),
  join: document.getElementById('view-join'),
  lobby: document.getElementById('view-lobby'),
  game: document.getElementById('view-game'),
  quiz: document.getElementById('view-quiz'),
  ranking: document.getElementById('view-ranking'),
  gameOver: document.getElementById('view-game-over')
};

// Configuración de Firebase
const configInput = document.getElementById('firebase-config-input');
const saveConfigBtn = document.getElementById('save-config-btn');

// Perfil de jugador en cabecera
const playerProfile = document.getElementById('player-profile');
const profileName = document.getElementById('profile-name');
const profileScore = document.getElementById('profile-score');
const playerLeaveBtn = document.getElementById('player-leave-btn');

// Inputs de ingreso
const joinCodeInput = document.getElementById('join-code');
const joinNameInput = document.getElementById('join-name');
const joinBtn = document.getElementById('join-btn');
const joinBackBtn = document.getElementById('join-back-btn');

// Botones de selección de rol
const roleSelectHostBtn = document.getElementById('role-select-host-btn');
const roleSelectPlayerBtn = document.getElementById('role-select-player-btn');
const roleSelectHostCard = document.getElementById('role-select-host-card');
const roleSelectPlayerCard = document.getElementById('role-select-player-card');

// Elementos del Lobby
const lobbyCodeDisplay = document.getElementById('lobby-code-display');
const lobbyPlayersList = document.getElementById('lobby-players-list');

// Elementos de Gameplay
const gameRoundDisplay = document.getElementById('game-round-display');
const turnIndicator = document.getElementById('turn-indicator');
const gameWordBoard = document.getElementById('game-word-board');
const turnTimerWrapper = document.getElementById('turn-timer-wrapper');
const turnTimerSec = document.getElementById('turn-timer-sec');
const turnMessage = document.getElementById('turn-message');
const keyboardContainer = document.getElementById('keyboard');

// Elementos de Quiz
const quizSongTitle = document.getElementById('quiz-song-title');
const quizTimerSec = document.getElementById('quiz-timer-sec');
const quizOptionsContainer = document.getElementById('quiz-options');
const quizStatusMsg = document.getElementById('quiz-status-msg');

// Elementos de Ranking de Ronda
const roundResultCard = document.getElementById('round-result-card');
const resultTitle = document.getElementById('result-title');
const resultSubtitle = document.getElementById('result-subtitle');
const resultRevealInfo = document.getElementById('result-reveal-info');
const rankingList = document.getElementById('ranking-list');

// Elementos de Fin de Juego
const finalRankingList = document.getElementById('final-ranking-list');
const homeBtn = document.getElementById('home-btn');

// Estado local de la app
let db;
let gameCode = '';
let playerUID = '';
let playerName = '';
let currentRole = 'player';
let myTurnActive = false;
let localGuessedLetters = [];
let turnInterval = null;
let quizInterval = null;
let myLastSelectedAnswer = null;

async function updateActiveStatus(active) {
  if (!gameCode || !playerUID || !db) return;
  try {
    const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
    await updateDoc(playerDocRef, {
      active: active,
      lastActive: serverTimestamp()
    });
  } catch (err) {
    console.error('Error updating active status:', err);
  }
}

function setupPresenceListeners() {
  window.addEventListener('beforeunload', () => {
    updateActiveStatus(false);
  });
}

// Teclado QWERTY en español
const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

// Inicialización
async function startApp() {
  const firebaseData = await initFirebase();
  db = firebaseData.db;

  const useMock = localStorage.getItem('use_mock_db') === 'true';

  if (firebaseData.isUnconfigured && !useMock) {
    views.setup.style.display = 'flex';
    setupFirebaseSetupEvents();
    return;
  }

  // Comprobar si hay una reconexión guardada
  const savedCode = localStorage.getItem('active_game_code');
  const savedName = localStorage.getItem('active_player_name');
  
  if (savedCode && savedName) {
    joinCodeInput.value = savedCode;
    joinNameInput.value = savedName;
    // Autologuear de inmediato
    signInAndJoin(savedCode, savedName, true);
  } else {
    showView('roleSelect');
  }

  setupEventListeners();
}

// Configurar eventos para el cargador de credenciales
function setupFirebaseSetupEvents() {
  const bypassConfigBtn = document.getElementById('bypass-config-btn');

  saveConfigBtn.addEventListener('click', () => {
    const rawVal = configInput.value.trim();
    if (!rawVal) return;
    try {
      // Intentar parsear para validar formato
      const parsed = JSON.parse(rawVal);
      localStorage.setItem('firebase_config', JSON.stringify(parsed));
      localStorage.removeItem('use_mock_db'); // Limpiar si ingresa config real
      alert('Configuración guardada. Recargando la página...');
      window.location.reload();
    } catch (e) {
      alert('Error: El formato no es un JSON válido. Revisa las comillas y comas.');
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

function setupEventListeners() {
  if (roleSelectPlayerCard) {
    roleSelectPlayerCard.addEventListener('click', () => showView('join'));
  }
  if (roleSelectHostCard) {
    roleSelectHostCard.addEventListener('click', () => {
      window.location.href = './host.html';
    });
  }
  if (joinBackBtn) {
    joinBackBtn.addEventListener('click', () => showView('roleSelect'));
  }

  if (playerLeaveBtn) {
    playerLeaveBtn.addEventListener('click', () => {
      showCustomConfirm(
        'Salir de la Sala 🚪',
        '¿Estás seguro de que deseas salir de la sala? Se perderá tu progreso actual.',
        async () => {
          await updateActiveStatus(false);
          localStorage.removeItem('active_game_code');
          localStorage.removeItem('active_player_name');
          window.location.reload();
        }
      );
    });
  }

  joinBtn.addEventListener('click', () => {
    const code = joinCodeInput.value.trim().toUpperCase();
    const name = joinNameInput.value.trim();
    if (code.length !== 4) {
      alert('Por favor, introduce un código de 4 letras.');
      return;
    }
    if (!name) {
      alert('Por favor, introduce tu apodo.');
      return;
    }
    signInAndJoin(code, name);
  });

  homeBtn.addEventListener('click', () => {
    // Salir y resetear
    localStorage.removeItem('active_game_code');
    localStorage.removeItem('active_player_name');
    window.location.reload();
  });

  // Listener para teclado físico
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) {
      return;
    }
    if (!myTurnActive || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
      return;
    }
    const key = e.key.toUpperCase();
    if (key === 'Ñ' || (key.length === 1 && key >= 'A' && key <= 'Z')) {
      if (!localGuessedLetters.includes(key)) {
        sendLetterGuess(key);
      }
    }
  });
}

// Autenticar de forma anónima y unirse a Firestore
async function signInAndJoin(code, name, isAutoReconnect = false) {
  joinBtn.disabled = true;
  joinBtn.textContent = 'Uniéndose...';
  
  try {
    // Generar o recuperar un identificador de jugador local (persiste en este navegador)
    let localPlayerUID = localStorage.getItem('player_uid');
    if (!localPlayerUID) {
      localPlayerUID = 'player-' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem('player_uid', localPlayerUID);
    }
    playerUID = localPlayerUID;
    playerName = name;
    gameCode = code;

    // 2. Verificar si la partida existe
    const gameDocRef = doc(db, 'games', gameCode);
    const gameDocSnap = await getDoc(gameDocRef);

    if (!gameDocSnap.exists()) {
      throw new Error(`La sala con código ${gameCode} no existe.`);
    }

    const gameData = gameDocSnap.data();
    if (gameData.status === 'finished') {
      throw new Error('Esta partida ya ha finalizado.');
    }

    // 3. Crear o actualizar el registro del jugador
    const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
    const playerDocSnap = await getDoc(playerDocRef);
    let initialScore = 0;

    // Conservar puntaje si es reconexión
    if (playerDocSnap.exists()) {
      initialScore = playerDocSnap.data().score || 0;
    }

    await setDoc(playerDocRef, {
      name: playerName,
      score: initialScore,
      active: true,
      lastActive: serverTimestamp(),
      joinedAt: serverTimestamp() // Agregado para arreglar el bug de ordenamiento en Firestore
    }, { merge: true });

    // Guardar credenciales locales para auto-reconexión futura
    localStorage.setItem('active_game_code', gameCode);
    localStorage.setItem('active_player_name', playerName);

    // Configurar perfil en cabecera
    profileName.textContent = playerName;
    profileScore.textContent = `${initialScore} pts`;
    playerProfile.style.display = 'block';

    // Iniciar escucha del estado de la sala
    startListeners();
    setupPresenceListeners();

  } catch (error) {
    console.error(error);
    alert(error.message || 'Error al unirse a la partida.');
    
    // Limpiar localStorage de reconexión si falló
    if (isAutoReconnect) {
      localStorage.removeItem('active_game_code');
      localStorage.removeItem('active_player_name');
    }
    
    joinBtn.disabled = false;
    joinBtn.textContent = '¡Entrar a Jugar! 🚀';
    showView('join');
  }
}

// Escuchar cambios de Firestore
function startListeners() {
  // Ocultar formulario de ingreso
  showView('lobby');
  lobbyCodeDisplay.textContent = gameCode;

  // 1. Escuchar estado general del juego
  onSnapshot(doc(db, 'games', gameCode), (docSnap) => {
    if (!docSnap.exists()) {
      alert('La partida ha sido eliminada por el host.');
      window.location.reload();
      return;
    }
    handleGameStateChange(docSnap.data());
  });

  // 2. Escuchar lista de jugadores (para lobby y ranking)
  const playersQuery = query(collection(db, 'games', gameCode, 'players'), orderBy('score', 'desc'));
  onSnapshot(playersQuery, (querySnapshot) => {
    const playersList = [];
    querySnapshot.forEach((playerDoc) => {
      playersList.push({ id: playerDoc.id, ...playerDoc.data() });
    });
    
    // Actualizar mi puntaje en cabecera si ha cambiado
    const myProfile = playersList.find(p => p.id === playerUID);
    if (myProfile) {
      profileScore.textContent = `${myProfile.score} pts`;
    }

    renderLobbyPlayers(playersList);
    renderLeaderboard(playersList);
  });
}

// Administrar Vistas Activas
function showView(viewName) {
  Object.keys(views).forEach(key => {
    if (views[key]) {
      views[key].style.display = key === viewName ? 'block' : 'none';
    }
  });
}

// Renderizar jugadores en el lobby de espera
function renderLobbyPlayers(players) {
  lobbyPlayersList.innerHTML = '';
  players.forEach(p => {
    const chip = document.createElement('div');
    chip.className = 'glass-panel';
    chip.style.padding = '8px 16px';
    chip.style.fontSize = '14px';
    chip.style.margin = '0';
    chip.style.display = 'flex';
    chip.style.alignItems = 'center';
    chip.style.gap = '8px';
    chip.style.borderRadius = '20px';
    chip.style.borderColor = p.id === playerUID ? 'var(--neon-cyan)' : 'var(--panel-border)';
    
    const dot = document.createElement('span');
    dot.className = `status-dot ${p.active ? 'online' : ''}`;
    
    chip.appendChild(dot);
    chip.appendChild(document.createTextNode(p.name));
    
    if (p.id === playerUID) {
      chip.style.fontWeight = 'bold';
    }

    lobbyPlayersList.appendChild(chip);
  });
}

// Controlar la Máquina de Estados del Juego
function handleGameStateChange(game) {
  const status = game.status;
  
  if (status === 'waiting') {
    showView('lobby');
  } 
  else if (status === 'playing') {
    showView('game');
    
    localGuessedLetters = game.guessedLetters || [];
    
    // Actualizar ronda
    gameRoundDisplay.textContent = `${game.currentRound} / ${game.totalRounds}`;
    
    // Mostrar Tablero (Palabra oculta)
    renderWordBoard(game.songPlaceholder);
    
    // Revisar de quién es el turno
    const activePlayerId = game.activePlayerId;
    const activePlayerName = game.activePlayerName;
    
    if (activePlayerId === playerUID) {
      // ¡ES MI TURNO!
      if (!myTurnActive) {
        myTurnActive = true;
        // Lanzar una sutil vibración táctil si el dispositivo lo soporta
        if (navigator.vibrate) {
          navigator.vibrate([200, 100, 200]);
        }
      }
      turnIndicator.innerHTML = `🟢 <strong>¡Tu Turno!</strong>`;
      turnIndicator.style.borderColor = 'var(--neon-green)';
      turnMessage.innerHTML = `<span class="glow-cyan" style="color: var(--neon-cyan)">¡Es tu turno de adivinar! Elige una letra del teclado.</span>`;
      
      renderKeyboard(game.guessedLetters, false); // Teclado habilitado
    } else {
      // Turno de otro jugador
      myTurnActive = false;
      turnIndicator.innerHTML = `⏳ Turno de: <strong>${activePlayerName}</strong>`;
      turnIndicator.style.borderColor = 'var(--panel-border)';
      turnMessage.innerHTML = `Esperando a que <strong>${activePlayerName}</strong> seleccione una letra...`;
      
      renderKeyboard(game.guessedLetters, true); // Teclado deshabilitado
    }
    
    // Iniciar temporizador de turno
    setupLocalTimer('turn', game.turnTimerEnd);
  } 
  else if (status === 'quiz') {
    // Resetear intervalos previos
    clearInterval(turnInterval);
    myLastSelectedAnswer = null;
    
    showView('quiz');
    
    // Mostrar título de la canción actual para que sepan qué adivinar
    quizSongTitle.textContent = game.currentSongTitle || '¡Canción Descubierta!';
    
    // Generar botones de opción para el quiz
    renderQuizOptions(game.quizOptions);
    
    // Iniciar temporizador de quiz
    setupLocalTimer('quiz', game.quizTimerEnd);
  } 
  else if (status === 'quiz-reveal' || status === 'ranking') {
    clearInterval(turnInterval);
    clearInterval(quizInterval);
    showView('ranking');
    
    // Mostrar si acertamos o fallamos el quiz
    const correctSender = game.correctAnswer || game.currentSongSender;
    
    // Comprobar la respuesta que dio este jugador
    const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
    getDoc(playerDocRef).then((snap) => {
      if (snap.exists()) {
        const pData = snap.data();
        const myAnswer = myLastSelectedAnswer || (pData.guessedCorrectlyInQuiz ? correctSender : (pData.guessedCorrectlyInQuiz === false ? 'Respuesta Incorrecta' : null));
        
        resultRevealInfo.innerHTML = `
          La canción era: <strong class="glow-cyan" style="color:var(--neon-cyan);">${game.currentSongTitle}</strong><br>
          Enviada por: <strong style="color:var(--neon-yellow);">${correctSender}</strong>
        `;
        
        if (myAnswer === correctSender) {
          resultTitle.textContent = '¡Correcto! 🎉';
          resultTitle.className = 'glow-green';
          resultTitle.style.color = 'var(--neon-green)';
          resultSubtitle.textContent = '¡Has ganado +100 puntos!';
          roundResultCard.style.borderColor = 'var(--neon-green)';
          roundResultCard.style.background = 'rgba(0, 245, 160, 0.05)';
        } else if (myAnswer) {
          resultTitle.textContent = 'Incorrecto 😢';
          resultTitle.className = 'glow-magenta';
          resultTitle.style.color = 'var(--neon-red)';
          resultSubtitle.textContent = `Tu respuesta: "${myAnswer}"`;
          roundResultCard.style.borderColor = 'var(--neon-red)';
          roundResultCard.style.background = 'rgba(255, 8, 68, 0.05)';
        } else {
          resultTitle.textContent = 'Se acabó el tiempo ⏰';
          resultTitle.className = '';
          resultTitle.style.color = 'var(--text-muted)';
          resultSubtitle.textContent = 'No enviaste ninguna respuesta.';
          roundResultCard.style.borderColor = 'var(--panel-border)';
          roundResultCard.style.background = 'var(--panel-bg)';
        }
      }
    });
  } 
  else if (status === 'finished') {
    clearInterval(turnInterval);
    clearInterval(quizInterval);
    showView('gameOver');
  }
}

// Temporizador Local
function setupLocalTimer(type, endTimeMs) {
  if (type === 'turn') {
    clearInterval(turnInterval);
    turnTimerWrapper.style.display = 'flex';
    
    const updateTimer = () => {
      const remainingSec = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
      turnTimerSec.textContent = remainingSec;
      
      if (remainingSec <= 5) {
        turnTimerSec.style.color = 'var(--neon-red)';
        turnTimerSec.className = 'glow-magenta shake-element';
      } else {
        turnTimerSec.style.color = 'var(--neon-magenta)';
        turnTimerSec.className = 'glow-magenta';
      }
      
      if (remainingSec <= 0) {
        clearInterval(turnInterval);
      }
    };
    
    updateTimer();
    turnInterval = setInterval(updateTimer, 1000);
  } 
  else if (type === 'quiz') {
    clearInterval(quizInterval);
    
    const updateTimer = () => {
      const remainingSec = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
      quizTimerSec.textContent = remainingSec;
      
      if (remainingSec <= 5) {
        quizTimerSec.style.color = 'var(--neon-red)';
        quizTimerSec.className = 'glow-magenta shake-element';
      } else {
        quizTimerSec.style.color = 'var(--neon-magenta)';
        quizTimerSec.className = 'glow-magenta';
      }
      
      if (remainingSec <= 0) {
        clearInterval(quizInterval);
        // Deshabilitar todas las opciones
        const btns = quizOptionsContainer.querySelectorAll('button');
        btns.forEach(b => b.disabled = true);
        quizStatusMsg.textContent = 'Tiempo terminado. Esperando al presentador...';
      }
    };
    
    updateTimer();
    quizInterval = setInterval(updateTimer, 1000);
  }
}

// Renderizar el Tablero de la Canción (Guiones bajos y letras)
function renderWordBoard(placeholder) {
  gameWordBoard.innerHTML = '';
  if (!placeholder) return;

  // El placeholder viene en formato: "_ _ _ E _  /  _ _ _ _" 
  // O simplemente con espacios simples. Separemos por palabras.
  // El host formateará la cadena con "/" o doble espacio para marcar palabras.
  // Para robustez, asumiremos que "   " (triple espacio) o " / " separa palabras.
  const words = placeholder.split(/\s{2,3}|\s\/\s/);
  
  words.forEach(word => {
    const wordGroup = document.createElement('div');
    wordGroup.className = 'word-group';
    
    // Separar letras dentro de la palabra (vienen separadas por espacio simple)
    const characters = word.trim().split(' ');
    
    characters.forEach(char => {
      const tile = document.createElement('div');
      tile.className = 'letter-tile';
      
      if (char === '_') {
        tile.textContent = '';
      } else {
        tile.textContent = char;
        tile.classList.add('revealed');
        // Si no es un guion bajo ni una letra común, marcar como carácter especial (ej. !, ?, -)
        if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ]$/.test(char)) {
          tile.classList.add('special');
        }
      }
      wordGroup.appendChild(tile);
    });
    
    gameWordBoard.appendChild(wordGroup);
  });
}

// Renderizar Teclado Virtual
function renderKeyboard(guessedLetters, isDisabled) {
  keyboardContainer.innerHTML = '';
  
  const guesses = guessedLetters || [];
  
  KEYBOARD_ROWS.forEach(row => {
    const keyboardRow = document.createElement('div');
    keyboardRow.className = 'keyboard-row';
    
    row.forEach(letter => {
      const btn = document.createElement('button');
      btn.className = 'key-btn';
      btn.textContent = letter;
      
      const isGuessed = guesses.includes(letter);
      
      if (isGuessed) {
        btn.disabled = true;
        // Marcar si fue acierto o fallo visualmente si estuviéramos guardando esa info,
        // pero por simplicidad ponemos clase "hit" o "miss" genérica según fue seleccionada.
        btn.classList.add('miss');
      }
      
      if (isDisabled) {
        btn.disabled = true;
      }
      
      btn.addEventListener('click', () => {
        // Enviar la letra como sospecha a Firestore en mi documento de jugador
        sendLetterGuess(letter);
      });
      
      keyboardRow.appendChild(btn);
    });
    
    keyboardContainer.appendChild(keyboardRow);
  });
}

// Enviar letra al Firestore
async function sendLetterGuess(letter) {
  // Deshabilitar inmediatamente el teclado de forma local para evitar doble toque
  renderKeyboard([], true);
  myTurnActive = false;
  
  try {
    const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
    await updateDoc(playerDocRef, {
      pendingGuess: letter
    });
    turnMessage.innerHTML = `<span style="color:var(--neon-green)">Enviando letra <strong>${letter}</strong>...</span>`;
  } catch (err) {
    console.error('Error al enviar letra:', err);
    alert('Error al enviar la selección.');
  }
}

// Renderizar opciones del Quiz
function renderQuizOptions(options) {
  quizOptionsContainer.innerHTML = '';
  quizStatusMsg.textContent = 'Elige una opción arriba...';
  
  if (!options || options.length === 0) return;
  
  // Revisar si ya contestamos previamente
  const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
  getDoc(playerDocRef).then((snap) => {
    let selectedAns = null;
    if (snap.exists()) {
      selectedAns = snap.data().quizAnswer;
    }
    
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'quiz-option-btn';
      btn.textContent = opt;
      
      if (selectedAns) {
        btn.disabled = true;
        if (selectedAns === opt) {
          btn.classList.add('selected');
          quizStatusMsg.textContent = `Tu respuesta: "${opt}" (Enviada)`;
        }
      }
      
      btn.addEventListener('click', () => {
        submitQuizAnswer(opt, btn);
      });
      
      quizOptionsContainer.appendChild(btn);
    });
  });
}

// Enviar respuesta de Quiz a Firestore
async function submitQuizAnswer(option, btnElement) {
  myLastSelectedAnswer = option;
  
  // Deshabilitar todos los botones inmediatamente
  const btns = quizOptionsContainer.querySelectorAll('button');
  btns.forEach(b => {
    b.disabled = true;
    if (b === btnElement) {
      b.classList.add('selected');
    }
  });
  
  quizStatusMsg.textContent = 'Guardando respuesta...';
  
  try {
    const playerDocRef = doc(db, 'games', gameCode, 'players', playerUID);
    await updateDoc(playerDocRef, {
      quizAnswer: option,
      quizAnswerTime: Date.now()
    });
    quizStatusMsg.textContent = `Respuesta "${option}" enviada con éxito.`;
  } catch (err) {
    console.error('Error al enviar quiz:', err);
    quizStatusMsg.textContent = 'Error al enviar. Vuelve a intentarlo.';
    // Rehabilita botones
    btns.forEach(b => b.disabled = false);
  }
}

// Renderizar tabla de clasificación en la vista de ranking
function renderLeaderboard(players) {
  rankingList.innerHTML = '';
  finalRankingList.innerHTML = '';
  
  players.forEach((p, idx) => {
    const row = createLeaderboardRow(p, idx);
    rankingList.appendChild(row);
    
    const finalRow = createLeaderboardRow(p, idx);
    finalRankingList.appendChild(finalRow);
  });
}

function createLeaderboardRow(player, index) {
  const row = document.createElement('div');
  row.className = 'leaderboard-row';
  if (player.id === playerUID) {
    row.style.borderColor = 'rgba(255, 255, 255, 0.2)';
    row.style.background = 'rgba(255, 255, 255, 0.05)';
  }
  
  const pos = document.createElement('div');
  pos.className = 'leaderboard-pos';
  pos.textContent = index + 1;
  
  const name = document.createElement('div');
  name.className = 'leaderboard-name';
  name.textContent = player.name;
  if (player.id === playerUID) {
    name.innerHTML += ' <span style="font-size: 12px; color: var(--neon-cyan);">(Tú)</span>';
  }
  
  const score = document.createElement('div');
  score.className = 'leaderboard-score';
  score.textContent = `${player.score} pts`;
  
  row.appendChild(pos);
  row.appendChild(name);
  row.appendChild(score);
  
  return row;
}

// Iniciar aplicación
startApp();
