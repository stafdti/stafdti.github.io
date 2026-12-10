const COLS = 10;
const ROWS = 20;
const CELL = 30;

const SHAPES = {
    CORNER: [
        [1, 1],
        [1, 0]
    ],
    LINE3: [
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0]
    ],
    PLUS: [
        [0, 1, 0],
        [1, 1, 1],
        [0, 1, 0]
    ],
    BOX: [
        [1, 1],
        [1, 1]
    ],
    S_BLOCK: [
        [0, 1, 1],
        [1, 1, 0],
        [0, 0, 0]
    ],
    T_WIDE: [
        [1, 1, 1],
        [0, 1, 0],
        [0, 1, 0]
    ],
    Z_BLOCK: [
        [1, 1, 0],
        [0, 1, 1],
        [0, 0, 0]
    ],
    LONG5: [
        [0, 0, 1, 0, 0],
        [0, 0, 1, 0, 0],
        [0, 0, 1, 0, 0],
        [0, 0, 1, 0, 0],
        [0, 0, 1, 0, 0]
    ],
    SINGLE: [
        [1]
    ]
};

const COLORS = {
    CORNER: '#bd6cff',
    LINE3: '#35d8ff',
    PLUS: '#ffd166',
    BOX: '#ff5d8f',
    S_BLOCK: '#42e6a4',
    T_WIDE: '#5686ff',
    Z_BLOCK: '#ff9f43',
    LONG5: '#2dd4bf',
    SINGLE: '#ff8a4c',
    garbage: '#53617d'
};

const players = [
    createPlayer({
        id: 'one',
        board: 'boardOne',
        next: 'nextOne',
        hold: 'holdOne',
        scoreId: 'scoreOne',
        linesId: 'linesOne',
        levelId: 'levelOne'
    }),
    createPlayer({
        id: 'two',
        board: 'boardTwo',
        next: 'nextTwo',
        hold: 'holdTwo',
        scoreId: 'scoreTwo',
        linesId: 'linesTwo',
        levelId: 'levelTwo'
    })
];

let playing = false;
let paused = false;
let animationId = null;
let lastTime = 0;
let statusMessage = 'Press START BATTLE to begin.';
let soundEnabled = localStorage.getItem('duoBlockSound') !== 'off';
let audioContext = null;

function getAudioContext() {
    if (!audioContext) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        audioContext = new AudioContext();
    }

    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
}

function playSound(frequency, duration = 0.06, type = 'square', volume = 0.035) {
    if (!soundEnabled) return;

    const context = getAudioContext();
    if (!context) return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
}

function playSoundSequence(notes, type = 'square', volume = 0.035) {
    if (!soundEnabled) return;
    notes.forEach(([frequency, delay, duration]) => {
        window.setTimeout(() => playSound(frequency, duration, type, volume), delay);
    });
}

function updateSoundButton() {
    const button = document.getElementById('soundButton');
    button.textContent = `SOUND: ${soundEnabled ? 'ON' : 'OFF'}`;
    button.setAttribute('aria-pressed', String(soundEnabled));
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    localStorage.setItem('duoBlockSound', soundEnabled ? 'on' : 'off');
    updateSoundButton();
    if (soundEnabled) playSound(660, 0.08, 'sine', 0.03);
}

function playPlayerSound(player, frequency, duration, type, volume) {
    const isPlayerOne = player.id === 'one';
    const pitch = isPlayerOne ? frequency : frequency * 1.18;
    const waveform = isPlayerOne ? type : (type === 'square' ? 'triangle' : 'sine');
    playSound(pitch, duration, waveform, volume);
}

function playPlayerSequence(player, notes, type = 'square', volume = 0.035) {
    const isPlayerOne = player.id === 'one';
    const adjustedNotes = notes.map(([frequency, delay, duration]) => [
        isPlayerOne ? frequency : frequency * 1.18,
        delay,
        duration
    ]);
    playSoundSequence(
        adjustedNotes,
        isPlayerOne ? type : (type === 'square' ? 'triangle' : 'sine'),
        volume
    );
}

function createGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function createPlayer(elements) {
    const boardCanvas = document.getElementById(elements.board);
    return {
        ...elements,
        boardCanvas,
        boardContext: boardCanvas.getContext('2d'),
        nextCanvas: document.getElementById(elements.next),
        holdCanvas: document.getElementById(elements.hold),
        grid: createGrid(),
        current: null,
        nextType: null,
        holdType: null,
        canHold: true,
        bag: [],
        score: 0,
        lines: 0,
        level: 1,
        dropTimer: 0,
        gameOver: false
    };
}

function randomType(player) {
    if (!player.bag.length) {
        player.bag = Object.keys(SHAPES);
        for (let i = player.bag.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [player.bag[i], player.bag[j]] = [player.bag[j], player.bag[i]];
        }
    }
    return player.bag.pop();
}

function copyMatrix(matrix) {
    return matrix.map((row) => [...row]);
}

function createPiece(type) {
    const matrix = copyMatrix(SHAPES[type]);
    return {
        type,
        matrix,
        x: Math.floor((COLS - matrix[0].length) / 2),
        y: 0
    };
}

function collides(player, piece, offsetX = 0, offsetY = 0) {
    for (let row = 0; row < piece.matrix.length; row += 1) {
        for (let col = 0; col < piece.matrix[row].length; col += 1) {
            if (!piece.matrix[row][col]) continue;

            const x = piece.x + col + offsetX;
            const y = piece.y + row + offsetY;

            if (x < 0 || x >= COLS || y >= ROWS) return true;
            if (y >= 0 && player.grid[y][x]) return true;
        }
    }
    return false;
}

function spawnPiece(player) {
    if (!player.nextType) player.nextType = randomType(player);
    player.current = createPiece(player.nextType);
    player.nextType = randomType(player);
    drawPreview(player.nextCanvas, player.nextType);

    if (collides(player, player.current)) {
        player.gameOver = true;
        updateStatus(`${player.id === 'one' ? 'PLAYER ONE' : 'PLAYER TWO'} is blocked.`);
    }
}

function rotateMatrix(matrix) {
    const height = matrix.length;
    const width = matrix[0].length;
    const rotated = Array.from({ length: width }, () => Array(height).fill(0));

    for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
            rotated[col][height - 1 - row] = matrix[row][col];
        }
    }
    return rotated;
}

function move(player, direction) {
    if (!canAct(player)) return;
    if (!collides(player, player.current, direction, 0)) {
        player.current.x += direction;
        playPlayerSound(player, 220, 0.035, 'square', 0.018);
    }
}

function rotate(player) {
    if (!canAct(player)) return;

    const original = player.current.matrix;
    player.current.matrix = rotateMatrix(original);

    if (collides(player, player.current)) {
        if (!collides(player, player.current, -1, 0)) {
            player.current.x -= 1;
        } else if (!collides(player, player.current, 1, 0)) {
            player.current.x += 1;
        } else {
            player.current.matrix = original;
        }
    }

    if (player.current.matrix !== original) {
        playPlayerSound(player, 360, 0.06, 'triangle', 0.025);
    }
}

function softDrop(player) {
    if (!canAct(player)) return false;

    if (!collides(player, player.current, 0, 1)) {
        player.current.y += 1;
        player.dropTimer = 0;
        player.score += 1;
        updateScoreboard(player);
        playPlayerSound(player, 150, 0.025, 'square', 0.012);
        return true;
    }

    lockPiece(player);
    return false;
}

function hardDrop(player) {
    if (!canAct(player)) return;

    let distance = 0;
    while (!collides(player, player.current, 0, 1)) {
        player.current.y += 1;
        distance += 1;
    }
    player.score += distance * 2;
    playPlayerSound(player, 95, 0.08, 'sawtooth', 0.03);
    lockPiece(player);
    updateScoreboard(player);
}

function lockPiece(player) {
    for (let row = 0; row < player.current.matrix.length; row += 1) {
        for (let col = 0; col < player.current.matrix[row].length; col += 1) {
            if (!player.current.matrix[row][col]) continue;

            const x = player.current.x + col;
            const y = player.current.y + row;
            if (y < 0) {
                player.gameOver = true;
            } else if (y < ROWS && x >= 0 && x < COLS) {
                player.grid[y][x] = player.current.type;
            }
        }
    }

    const cleared = clearLines(player);
    if (cleared > 0) {
        playPlayerSequence(
            player,
            [[440, 0, 0.08], [554, 70, 0.08], [659, 140, 0.12]],
            'sine',
            0.04
        );
        const opponent = players.find((candidate) => candidate !== player);
        addGarbage(opponent, cleared);
        player.lines += cleared;
        player.level = Math.floor(player.lines / 10) + 1;
        player.score += [0, 100, 300, 500, 800][cleared] * player.level;
        updateStatus(`${player.id === 'one' ? 'PLAYER ONE' : 'PLAYER TWO'} sent ${cleared} garbage ${cleared === 1 ? 'line' : 'lines'}!`);
    }

    player.canHold = true;
    if (!player.gameOver) spawnPiece(player);
    updateScoreboard(player);
}

function clearLines(player) {
    let cleared = 0;

    for (let row = ROWS - 1; row >= 0; row -= 1) {
        if (player.grid[row].every(Boolean)) {
            player.grid.splice(row, 1);
            player.grid.unshift(Array(COLS).fill(0));
            cleared += 1;
            row += 1;
        }
    }

    return cleared;
}

function addGarbage(player, count) {
    if (player.gameOver) return;

    playPlayerSound(player, 80, 0.1, 'sawtooth', 0.025);
    for (let line = 0; line < count; line += 1) {
        player.grid.shift();
        const hole = Math.floor(Math.random() * COLS);
        const garbageRow = Array.from({ length: COLS }, (_, col) => (
            col === hole ? 0 : 'garbage'
        ));
        player.grid.push(garbageRow);
    }
}

function hold(player) {
    if (!canAct(player) || !player.canHold) return;

    const currentType = player.current.type;
    playPlayerSound(player, 280, 0.07, 'triangle', 0.025);
    if (player.holdType) {
        const swap = player.holdType;
        player.holdType = currentType;
        player.current = createPiece(swap);

        if (collides(player, player.current)) {
            player.gameOver = true;
            updateStatus(`${player.id === 'one' ? 'PLAYER ONE' : 'PLAYER TWO'} is blocked.`);
        }
    } else {
        player.holdType = currentType;
        spawnPiece(player);
    }

    player.canHold = false;
    drawPreview(player.holdCanvas, player.holdType);
}

function canAct(player) {
    return playing && !paused && !player.gameOver && player.current;
}

function getDropInterval(player) {
    return Math.max(90, 850 - (player.level - 1) * 65);
}

function drawBoard(player) {
    const context = player.boardContext;
    context.clearRect(0, 0, player.boardCanvas.width, player.boardCanvas.height);
    context.fillStyle = '#050712';
    context.fillRect(0, 0, player.boardCanvas.width, player.boardCanvas.height);

    context.strokeStyle = '#131c32';
    context.lineWidth = 1;
    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            context.strokeRect(col * CELL, row * CELL, CELL, CELL);
        }
    }

    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            if (player.grid[row][col]) drawBlock(context, col, row, player.grid[row][col]);
        }
    }

    if (!player.current || player.gameOver) return;

    let ghostY = player.current.y;
    while (!collides(player, player.current, 0, ghostY - player.current.y + 1)) {
        ghostY += 1;
    }

    drawPiece(context, player.current, ghostY, true);
    drawPiece(context, player.current, player.current.y, false);
}

function drawPiece(context, piece, y, ghost) {
    for (let row = 0; row < piece.matrix.length; row += 1) {
        for (let col = 0; col < piece.matrix[row].length; col += 1) {
            if (piece.matrix[row][col]) {
                drawBlock(context, piece.x + col, y + row, piece.type, ghost);
            }
        }
    }
}

function drawBlock(context, col, row, type, ghost = false) {
    if (row < 0) return;

    const x = col * CELL;
    const y = row * CELL;
    const color = COLORS[type] || COLORS.garbage;

    if (ghost) {
        context.fillStyle = `${color}22`;
        context.strokeStyle = `${color}88`;
        context.lineWidth = 2;
        context.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
        context.strokeRect(x + 4, y + 4, CELL - 8, CELL - 8);
        return;
    }

    context.fillStyle = color;
    context.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    context.fillStyle = 'rgba(255, 255, 255, 0.35)';
    context.fillRect(x + 2, y + 2, CELL - 4, 4);
    context.fillStyle = 'rgba(0, 0, 0, 0.28)';
    context.fillRect(x + 2, y + CELL - 6, CELL - 4, 4);
    context.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    context.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
}

function drawPreview(canvas, type) {
    const context = canvas.getContext('2d');
    const size = canvas.width;
    context.fillStyle = '#050712';
    context.fillRect(0, 0, size, size);
    if (!type) return;

    const matrix = SHAPES[type];
    const cell = 18;
    const width = matrix[0].length * cell;
    const height = matrix.length * cell;
    const offsetX = Math.floor((size - width) / 2);
    const offsetY = Math.floor((size - height) / 2);

    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row].length; col += 1) {
            if (!matrix[row][col]) continue;
            context.fillStyle = COLORS[type];
            context.fillRect(offsetX + col * cell + 1, offsetY + row * cell + 1, cell - 2, cell - 2);
        }
    }
}

function updateScoreboard(player) {
    document.getElementById(player.scoreId).textContent = String(player.score).padStart(6, '0');
    document.getElementById(player.linesId).textContent = player.lines;
    document.getElementById(player.levelId).textContent = player.level;
}

function updateStatus(message) {
    statusMessage = message;
}

function showOverlay(title, text, buttonText = 'START BATTLE') {
    document.getElementById('overlayTitle').textContent = title;
    document.getElementById('overlayText').textContent = text;
    document.getElementById('overlayButton').textContent = buttonText;
    document.getElementById('overlay').classList.remove('hidden');
}

function hideOverlay() {
    document.getElementById('overlay').classList.add('hidden');
}

function focusStartButton() {
    const button = document.getElementById('overlayButton');
    if (!document.getElementById('overlay').classList.contains('hidden')) {
        button.focus();
    }
}

function resetPlayer(player) {
    player.grid = createGrid();
    player.current = null;
    player.nextType = null;
    player.holdType = null;
    player.canHold = true;
    player.bag = [];
    player.score = 0;
    player.lines = 0;
    player.level = 1;
    player.dropTimer = 0;
    player.gameOver = false;
    drawPreview(player.holdCanvas, null);
    updateScoreboard(player);
}

function startBattle() {
    players.forEach(resetPlayer);
    players.forEach(spawnPiece);
    playing = true;
    paused = false;
    lastTime = performance.now();
    hideOverlay();
    updateStatus('Battle active — clear lines to send garbage.');
    if (!animationId) animationId = requestAnimationFrame(gameLoop);
}

function resetBattle() {
    playing = false;
    paused = false;
    players.forEach(resetPlayer);
    players.forEach(drawBoard);
    updateStatus('Press START BATTLE to begin.');
    showOverlay('READY?', 'Clear a line and an unfinished garbage line appears on the other player\'s board.');
}

function togglePause() {
    if (!playing || players.some((player) => player.gameOver)) return;

    paused = !paused;
    if (paused) {
        showOverlay('PAUSED', 'Press P or RESUME to continue.', 'RESUME');
        updateStatus('Battle paused.');
    } else {
        hideOverlay();
        updateStatus(statusMessage === 'Battle paused.' ? 'Battle active — clear lines to send garbage.' : statusMessage);
    }
}

function finishBattle() {
    if (!players.some((player) => player.gameOver)) return;

    playing = false;
    const winner = players[0].gameOver && !players[1].gameOver
        ? 'PLAYER TWO WINS'
        : players[1].gameOver && !players[0].gameOver
            ? 'PLAYER ONE WINS'
            : 'DRAW GAME';

    playSoundSequence(
        [[220, 0, 0.12], [165, 120, 0.12], [110, 240, 0.2]],
        'sawtooth',
        0.04
    );
    showOverlay(winner, 'The blocked board loses. Start another battle when ready.');
    updateStatus(winner);
}

function gameLoop(time) {
    const delta = Math.min(time - lastTime, 100);
    lastTime = time;

    if (playing && !paused) {
        players.forEach((player) => {
            if (player.gameOver) return;
            player.dropTimer += delta;
            if (player.dropTimer >= getDropInterval(player)) {
                player.dropTimer = 0;
                softDrop(player);
            }
        });
        finishBattle();
    }

    players.forEach(drawBoard);
    animationId = requestAnimationFrame(gameLoop);
}

function handleKeyDown(event) {
    const code = event.code;

    if (!playing && (code === 'Space' || code === 'Enter')) {
        event.preventDefault();
        startBattle();
        return;
    }

    if (code === 'KeyP') {
        togglePause();
        return;
    }

    if (!playing || paused) return;

    if (code === 'KeyA') move(players[0], -1);
    else if (code === 'KeyD') move(players[0], 1);
    else if (code === 'KeyW') rotate(players[0]);
    else if (code === 'KeyS') softDrop(players[0]);
    else if (code === 'Space') hardDrop(players[0]);
    else if (code === 'KeyQ') hold(players[0]);
    else if (code === 'ArrowLeft') move(players[1], -1);
    else if (code === 'ArrowRight') move(players[1], 1);
    else if (code === 'ArrowUp') rotate(players[1]);
    else if (code === 'ArrowDown') softDrop(players[1]);
    else if (code === 'Enter') hardDrop(players[1]);
    else if (code === 'Period') hold(players[1]);
    else return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(code)) {
        event.preventDefault();
    }
    finishBattle();
}

window.startDuoBattle = startBattle;

document.getElementById('pauseButton').addEventListener('click', togglePause);
document.getElementById('resetButton').addEventListener('click', resetBattle);
document.getElementById('soundButton').addEventListener('click', toggleSound);
updateSoundButton();
document.addEventListener('keydown', handleKeyDown);
window.addEventListener('load', focusStartButton);

players.forEach((player) => {
    drawPreview(player.nextCanvas, null);
    drawPreview(player.holdCanvas, null);
    drawBoard(player);
    updateScoreboard(player);
});
