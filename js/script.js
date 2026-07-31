/* ============================================================
   SNAKE PRO - Edição Premium
   ============================================================ */

// ===================== CONSTANTS & CONFIG =====================
const CANVAS_SIZE = 600;
const CELL_SIZE = 30;
const GRID_CELLS = CANVAS_SIZE / CELL_SIZE; // 20

const DIFFICULTY = {
    easy:   { speed: 180, label: 'Fácil' },
    medium: { speed: 130, label: 'Médio' },
    hard:   { speed: 90,  label: 'Difícil' },
    insane: { speed: 55,  label: 'Insano' }
};

const COLORS = {
    snakeHead: '#00ff88',
    snakeHeadDark: '#00cc6a',
    snakeBodyStart: '#00e67a',
    snakeBodyEnd: '#006633',
    food: '#ff006e',
    foodGlow: 'rgba(255,0,110,0.4)',
    specialFood: '#ffd700',
    specialFoodGlow: 'rgba(255,215,0,0.5)',
    obstacle: '#444455',
    obstacleBorder: '#555566',
    grid: 'rgba(255,255,255,0.03)',
    bg: '#111118'
};

// ===================== STATE =====================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let gameState = 'start'; // start, playing, paused, gameover
let direction = null;
let nextDirection = null;
let snake = [];
let foods = [];
let obstacles = [];
let particles = [];
let powerUp = null; // { type, timer, maxTime, active }
let score = 0;
let highScore = parseInt(localStorage.getItem('snakeProHighScore')) || 0;
let level = 1;
let gameTime = 0;
let gameTimerInterval = null;
let loopId = null;
let currentSpeed = DIFFICULTY.medium.speed;
let wallsMode = true;
let shakeFrames = 0;

const initialPosition = { x: 9, y: 9 }; // grid coords

// DOM refs
const els = {
    startScreen: document.getElementById('startScreen'),
    hud: document.getElementById('hud'),
    gameWrapper: document.getElementById('gameWrapper'),
    pauseScreen: document.getElementById('pauseScreen'),
    gameOverScreen: document.getElementById('gameOverScreen'),
    scoreValue: document.getElementById('scoreValue'),
    highScoreValue: document.getElementById('highScoreValue'),
    levelBadge: document.getElementById('levelBadge'),
    timeValue: document.getElementById('timeValue'),
    finalScore: document.getElementById('finalScore'),
    finalHighScore: document.getElementById('finalHighScore'),
    finalLevel: document.getElementById('finalLevel'),
    finalTime: document.getElementById('finalTime'),
    newRecordRow: document.getElementById('newRecordRow'),
    pauseScore: document.getElementById('pauseScore'),
    pauseLevel: document.getElementById('pauseLevel'),
    powerupIndicator: document.getElementById('powerupIndicator'),
    powerupIcon: document.getElementById('powerupIcon'),
    powerupFill: document.getElementById('powerupFill'),
    toastContainer: document.getElementById('toastContainer'),
    mobileControls: document.getElementById('mobileControls')
};

// ===================== AUDIO SYSTEM (Web Audio API) =====================
const AudioSys = {
    ctx: null,
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },
    playTone(freq, type, duration, vol = 0.1) {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    },
    eat() {
        this.playTone(600, 'sine', 0.08, 0.12);
        setTimeout(() => this.playTone(900, 'sine', 0.1, 0.1), 60);
    },
    specialEat() {
        this.playTone(500, 'square', 0.06, 0.08);
        setTimeout(() => this.playTone(700, 'square', 0.06, 0.08), 60);
        setTimeout(() => this.playTone(1000, 'square', 0.1, 0.08), 120);
        setTimeout(() => this.playTone(1400, 'sine', 0.15, 0.1), 180);
    },
    powerUpSound() {
        this.playTone(400, 'sine', 0.1, 0.1);
        setTimeout(() => this.playTone(600, 'sine', 0.1, 0.1), 80);
        setTimeout(() => this.playTone(800, 'sine', 0.15, 0.12), 160);
    },
    gameOver() {
        this.playTone(300, 'sawtooth', 0.3, 0.08);
        setTimeout(() => this.playTone(200, 'sawtooth', 0.4, 0.08), 150);
        setTimeout(() => this.playTone(100, 'sawtooth', 0.5, 0.08), 300);
    },
    levelUp() {
        this.playTone(440, 'sine', 0.1, 0.1);
        setTimeout(() => this.playTone(554, 'sine', 0.1, 0.1), 100);
        setTimeout(() => this.playTone(659, 'sine', 0.1, 0.1), 200);
        setTimeout(() => this.playTone(880, 'sine', 0.3, 0.12), 300);
    },
    click() {
        this.playTone(800, 'sine', 0.05, 0.05);
    }
};

// ===================== PARTICLES =====================
class Particle {
    constructor(x, y, color, speed = 3, life = 30) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = (Math.random() - 0.5) * speed * 2;
        this.vy = (Math.random() - 0.5) * speed * 2;
        this.life = life;
        this.maxLife = life;
        this.size = Math.random() * 4 + 2;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
        this.size *= 0.96;
        this.vx *= 0.97;
        this.vy *= 0.97;
    }
    draw(ctx) {
        const alpha = this.life / this.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function spawnParticles(x, y, color, count = 12) {
    const px = x * CELL_SIZE + CELL_SIZE / 2;
    const py = y * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(px, py, color, 4, 25 + Math.random() * 15));
    }
}

// ===================== FOOD =====================
function createFood(special = false) {
    let x, y;
    let attempts = 0;
    do {
        x = Math.floor(Math.random() * GRID_CELLS);
        y = Math.floor(Math.random() * GRID_CELLS);
        attempts++;
    } while (
        attempts < 200 && (
            snake.some(s => s.x === x && s.y === y) ||
            foods.some(f => f.x === x && f.y === y) ||
            obstacles.some(o => o.x === x && o.y === y)
        )
    );
    return {
        x, y,
        special,
        pulse: 0,
        born: Date.now()
    };
}

function spawnFoods() {
    foods = [];
    foods.push(createFood(false));
}

// ===================== OBSTACLES =====================
function generateObstacles() {
    obstacles = [];
    const count = Math.max(0, (level - 2) * 3);
    for (let i = 0; i < count; i++) {
        let x, y, attempts = 0;
        do {
            x = Math.floor(Math.random() * GRID_CELLS);
            y = Math.floor(Math.random() * GRID_CELLS);
            attempts++;
        } while (
            attempts < 200 && (
                (Math.abs(x - initialPosition.x) < 4 && Math.abs(y - initialPosition.y) < 4) ||
                snake.some(s => s.x === x && s.y === y) ||
                foods.some(f => f.x === x && f.y === y) ||
                obstacles.some(o => o.x === x && o.y === y)
            )
        );
        if (attempts < 200) obstacles.push({ x, y });
    }
}

// ===================== POWER-UPS =====================
const POWERUP_TYPES = [
    { type: 'double', label: '2x Pontos', icon: '⭐', color: '#ffd700', duration: 8000 },
    { type: 'slow',    label: 'Lento',     icon: '🐢', color: '#00f5ff', duration: 6000 },
    { type: 'shield',  label: 'Escudo',    icon: '🛡️', color: '#ff006e', duration: 5000 }
];

function spawnPowerUp() {
    if (powerUp && powerUp.active) return;
    if (Math.random() > 0.15) return; // 15% chance per food eaten
    const typeInfo = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    let x, y, attempts = 0;
    do {
        x = Math.floor(Math.random() * GRID_CELLS);
        y = Math.floor(Math.random() * GRID_CELLS);
        attempts++;
    } while (
        attempts < 200 && (
            snake.some(s => s.x === x && s.y === y) ||
            foods.some(f => f.x === x && f.y === y) ||
            obstacles.some(o => o.x === x && o.y === y)
        )
    );
    if (attempts < 200) {
        powerUp = {
            x, y,
            ...typeInfo,
            active: false,
            timer: 0,
            pulse: 0
        };
    }
}

function activatePowerUp() {
    if (!powerUp) return;
    powerUp.active = true;
    powerUp.timer = powerUp.duration;
    AudioSys.powerUpSound();
    showToast(`${powerUp.icon} ${powerUp.label} ativado!`, 'cyan');
    els.powerupIndicator.style.display = 'flex';
    els.powerupIcon.textContent = powerUp.icon;
    els.powerupFill.style.width = '100%';
    els.powerupFill.style.background = `linear-gradient(90deg, ${powerUp.color}, ${powerUp.color}88)`;
}

function updatePowerUp(dt) {
    if (!powerUp || !powerUp.active) return;
    powerUp.timer -= dt;
    const pct = Math.max(0, powerUp.timer / powerUp.duration * 100);
    els.powerupFill.style.width = pct + '%';
    if (powerUp.timer <= 0) {
        showToast(`${powerUp.icon} ${powerUp.label} acabou`, 'pink');
        powerUp = null;
        els.powerupIndicator.style.display = 'none';
    }
}

function getEffectiveSpeed() {
    let speed = currentSpeed;
    if (powerUp && powerUp.active && powerUp.type === 'slow') {
        speed *= 1.6;
    }
    return Math.max(40, speed - (level - 1) * 5);
}

function getScoreMultiplier() {
    let mult = 1;
    if (powerUp && powerUp.active && powerUp.type === 'double') mult = 2;
    return mult;
}

// ===================== DRAWING =====================
function drawGrid() {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_CELLS; i++) {
        const pos = i * CELL_SIZE;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, CANVAS_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(CANVAS_SIZE, pos);
        ctx.stroke();
    }
}

function drawFoods() {
    const time = Date.now();
    foods.forEach(food => {
        const px = food.x * CELL_SIZE;
        const py = food.y * CELL_SIZE;
        const pulse = Math.sin(time / 200) * 0.15 + 1;
        const color = food.special ? COLORS.specialFood : COLORS.food;
        const glow = food.special ? COLORS.specialFoodGlow : COLORS.foodGlow;
        const size = CELL_SIZE - 6;
        const offset = 3;

        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 15 * pulse;
        ctx.fillStyle = color;
        ctx.beginPath();
        const cx = px + CELL_SIZE / 2;
        const cy = py + CELL_SIZE / 2;
        ctx.arc(cx, cy, size / 2 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // inner highlight
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        ctx.arc(cx - 2, cy - 2, size / 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

function drawPowerUp() {
    if (!powerUp || powerUp.active) return;
    const time = Date.now();
    const px = powerUp.x * CELL_SIZE;
    const py = powerUp.y * CELL_SIZE;
    const pulse = Math.sin(time / 150) * 0.2 + 1;
    const cx = px + CELL_SIZE / 2;
    const cy = py + CELL_SIZE / 2;

    ctx.save();
    ctx.shadowColor = powerUp.color;
    ctx.shadowBlur = 20 * pulse;
    ctx.fillStyle = powerUp.color;
    ctx.font = `${CELL_SIZE * 0.7}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(powerUp.icon, cx, cy);
    ctx.restore();

    // ring
    ctx.save();
    ctx.strokeStyle = powerUp.color;
    ctx.globalAlpha = 0.3 + Math.sin(time / 200) * 0.2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, CELL_SIZE / 2 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function drawObstacles() {
    obstacles.forEach(obs => {
        const px = obs.x * CELL_SIZE;
        const py = obs.y * CELL_SIZE;
        ctx.save();
        ctx.fillStyle = COLORS.obstacle;
        ctx.strokeStyle = COLORS.obstacleBorder;
        ctx.lineWidth = 2;
        const pad = 2;
        ctx.fillRect(px + pad, py + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2);
        ctx.strokeRect(px + pad, py + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2);
        // X detail
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 6);
        ctx.lineTo(px + CELL_SIZE - 6, py + CELL_SIZE - 6);
        ctx.moveTo(px + CELL_SIZE - 6, py + 6);
        ctx.lineTo(px + 6, py + CELL_SIZE - 6);
        ctx.stroke();
        ctx.restore();
    });
}

function drawSnake() {
    const time = Date.now();
    snake.forEach((segment, index) => {
        const px = segment.x * CELL_SIZE;
        const py = segment.y * CELL_SIZE;
        const isHead = index === snake.length - 1;
        const progress = index / Math.max(1, snake.length - 1);

        ctx.save();

        // Shield glow
        if (powerUp && powerUp.active && powerUp.type === 'shield') {
            ctx.shadowColor = powerUp.color;
            ctx.shadowBlur = 12;
        }

        if (isHead) {
            // Head
            ctx.fillStyle = COLORS.snakeHead;
            ctx.shadowColor = COLORS.snakeHead;
            ctx.shadowBlur = 15;
            const pad = 1;
            roundRect(ctx, px + pad, py + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2, 8);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Eyes
            const eyeSize = 4;
            const eyeOffset = 7;
            const pupilSize = 2;
            let ex1, ey1, ex2, ey2;
            if (direction === 'right' || !direction) {
                ex1 = px + CELL_SIZE - 8; ey1 = py + eyeOffset;
                ex2 = px + CELL_SIZE - 8; ey2 = py + CELL_SIZE - eyeOffset;
            } else if (direction === 'left') {
                ex1 = px + 8; ey1 = py + eyeOffset;
                ex2 = px + 8; ey2 = py + CELL_SIZE - eyeOffset;
            } else if (direction === 'up') {
                ex1 = px + eyeOffset; ey1 = py + 8;
                ex2 = px + CELL_SIZE - eyeOffset; ey2 = py + 8;
            } else {
                ex1 = px + eyeOffset; ey1 = py + CELL_SIZE - 8;
                ex2 = px + CELL_SIZE - eyeOffset; ey2 = py + CELL_SIZE - 8;
            }
            ctx.fillStyle = 'white';
            ctx.beginPath(); ctx.arc(ex1, ey1, eyeSize, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(ex2, ey2, eyeSize, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath(); ctx.arc(ex1, ey1, pupilSize, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(ex2, ey2, pupilSize, 0, Math.PI * 2); ctx.fill();
        } else {
            // Body with gradient
            const r = Math.floor(0 + (0x00 - 0) * progress);
            const g = Math.floor(0xe6 + (0x66 - 0xe6) * progress);
            const b = Math.floor(0x7a + (0x33 - 0x7a) * progress);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            const pad = 1;
            const radius = 6;
            roundRect(ctx, px + pad, py + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2, radius);
            ctx.fill();

            // Scale pattern
            ctx.fillStyle = 'rgba(0,0,0,0.15)';
            ctx.beginPath();
            ctx.arc(px + CELL_SIZE / 2, py + CELL_SIZE / 2, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    });
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

// ===================== GAME LOGIC =====================
function initGame() {
    direction = null;
    nextDirection = null;
    snake = [{ ...initialPosition }];
    score = 0;
    level = 1;
    gameTime = 0;
    particles = [];
    powerUp = null;
    els.powerupIndicator.style.display = 'none';
    spawnFoods();
    generateObstacles();
    updateHUD();
}

function updateHUD() {
    els.scoreValue.textContent = score;
    els.highScoreValue.textContent = highScore;
    els.levelBadge.textContent = `NÍVEL ${level}`;
    els.timeValue.textContent = formatTime(gameTime);
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function moveSnake() {
    if (!nextDirection) return;
    direction = nextDirection;
    const head = { ...snake[snake.length - 1] };
    if (direction === 'right') head.x++;
    if (direction === 'left')  head.x--;
    if (direction === 'down')  head.y++;
    if (direction === 'up')    head.y--;

    // Wall wrapping
    if (!wallsMode) {
        if (head.x < 0) head.x = GRID_CELLS - 1;
        if (head.x >= GRID_CELLS) head.x = 0;
        if (head.y < 0) head.y = GRID_CELLS - 1;
        if (head.y >= GRID_CELLS) head.y = 0;
    }

    snake.push(head);

    // Check eat
    let ate = false;
    for (let i = foods.length - 1; i >= 0; i--) {
        const f = foods[i];
        if (head.x === f.x && head.y === f.y) {
            ate = true;
            const basePoints = f.special ? 50 : 10;
            const pts = basePoints * getScoreMultiplier();
            score += pts;
            if (f.special) {
                AudioSys.specialEat();
                showToast(`⭐ +${pts} pontos!`, 'gold');
                spawnParticles(f.x, f.y, COLORS.specialFood, 20);
            } else {
                AudioSys.eat();
                spawnParticles(f.x, f.y, COLORS.food, 12);
            }
            foods.splice(i, 1);
        }
    }

    // Check power-up pickup
    if (powerUp && !powerUp.active && head.x === powerUp.x && head.y === powerUp.y) {
        ate = true;
        activatePowerUp();
        spawnParticles(powerUp.x, powerUp.y, powerUp.color, 16);
    }

    if (!ate) {
        snake.shift();
    } else {
        // Spawn new food
        if (foods.length === 0) {
            foods.push(createFood(false));
            // Chance for special food
            if (Math.random() < 0.25) {
                foods.push(createFood(true));
            }
        }
        spawnPowerUp();
        checkLevelUp();
    }
}

function checkLevelUp() {
    const newLevel = Math.floor(score / 100) + 1;
    if (newLevel > level) {
        level = newLevel;
        AudioSys.levelUp();
        showToast(`🚀 Nível ${level}! Velocidade aumentada!`, 'cyan');
        generateObstacles();
        // Flash effect
        flashScreen('rgba(0,255,136,0.15)');
    }
}

function flashScreen(color) {
    const flash = document.createElement('div');
    flash.style.cssText = `position:fixed;inset:0;z-index:99;background:${color};pointer-events:none;transition:opacity 0.4s;`;
    document.body.appendChild(flash);
    requestAnimationFrame(() => { flash.style.opacity = '0'; });
    setTimeout(() => flash.remove(), 400);
}

function checkCollision() {
    const head = snake[snake.length - 1];

    // Shield power-up
    if (powerUp && powerUp.active && powerUp.type === 'shield') return;

    // Wall collision
    if (wallsMode) {
        if (head.x < 0 || head.x >= GRID_CELLS || head.y < 0 || head.y >= GRID_CELLS) {
            triggerGameOver();
            return;
        }
    }

    // Self collision
    const neckIndex = snake.length - 2;
    for (let i = 0; i <= neckIndex; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
            triggerGameOver();
            return;
        }
    }

    // Obstacle collision
    for (const obs of obstacles) {
        if (obs.x === head.x && obs.y === head.y) {
            triggerGameOver();
            return;
        }
    }
}

function triggerGameOver() {
    gameState = 'gameover';
    clearTimeout(loopId);
    clearInterval(gameTimerInterval);
    AudioSys.gameOver();
    shakeFrames = 15;

    // Update high score
    const isNewRecord = score > highScore;
    if (isNewRecord) {
        highScore = score;
        localStorage.setItem('snakeProHighScore', highScore);
    }

    // Show screen after shake
    setTimeout(() => {
        els.finalScore.textContent = score;
        els.finalHighScore.textContent = highScore;
        els.finalLevel.textContent = level;
        els.finalTime.textContent = formatTime(gameTime);
        els.newRecordRow.style.display = isNewRecord ? 'flex' : 'none';
        els.hud.style.display = 'none';
        els.gameWrapper.style.display = 'none';
        els.gameOverScreen.style.display = 'flex';
    }, 400);
}

// ===================== GAME LOOP =====================
let lastTime = 0;
let accumulator = 0;

function gameLoop(timestamp) {
    if (gameState !== 'playing') return;
    if (!lastTime) lastTime = timestamp;
    const dt = timestamp - lastTime;
    lastTime = timestamp;

    accumulator += dt;
    const step = getEffectiveSpeed();

    // Update particles
    particles.forEach(p => p.update());
    particles = particles.filter(p => p.life > 0);

    // Update power-up
    updatePowerUp(dt);

    while (accumulator >= step) {
        moveSnake();
        checkCollision();
        accumulator -= step;
    }

    // Render
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    drawGrid();
    drawObstacles();
    drawFoods();
    drawPowerUp();
    drawSnake();
    particles.forEach(p => p.draw(ctx));

    // Screen shake
    if (shakeFrames > 0) {
        shakeFrames--;
        const intensity = shakeFrames / 2;
        ctx.save();
        ctx.translate((Math.random() - 0.5) * intensity * 3, (Math.random() - 0.5) * intensity * 3);
        ctx.restore();
    }

    loopId = requestAnimationFrame(gameLoop);
}

// ===================== START / PAUSE / RESUME =====================
function startGame() {
    AudioSys.init();
    initGame();
    gameState = 'playing';
    lastTime = 0;
    accumulator = 0;

    els.startScreen.style.display = 'none';
    els.gameOverScreen.style.display = 'none';
    els.hud.style.display = 'flex';
    els.gameWrapper.style.display = 'flex';
    els.pauseScreen.style.display = 'none';

    // Show mobile controls on touch devices
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
        els.mobileControls.style.display = 'flex';
    }

    gameTimerInterval = setInterval(() => {
        if (gameState === 'playing') {
            gameTime++;
            updateHUD();
        }
    }, 1000);

    loopId = requestAnimationFrame(gameLoop);
}

function pauseGame() {
    if (gameState !== 'playing') return;
    gameState = 'paused';
    cancelAnimationFrame(loopId);
    clearInterval(gameTimerInterval);
    els.pauseScore.textContent = score;
    els.pauseLevel.textContent = level;
    els.pauseScreen.style.display = 'flex';
}

function resumeGame() {
    if (gameState !== 'paused') return;
    gameState = 'playing';
    lastTime = 0;
    accumulator = 0;
    els.pauseScreen.style.display = 'none';
    gameTimerInterval = setInterval(() => {
        if (gameState === 'playing') {
            gameTime++;
            updateHUD();
        }
    }, 1000);
    loopId = requestAnimationFrame(gameLoop);
}

// ===================== TOASTS =====================
function showToast(message, type = '') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ===================== INPUT HANDLING =====================
function setDirection(newDir) {
    const opposites = { up: 'down', down: 'up', left: 'right', right: 'left' };
    if (direction && opposites[newDir] === direction) return;
    nextDirection = newDir;
}

document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'w', ' '].includes(key)) { e.preventDefault(); setDirection('up'); }
    if (['arrowdown', 's'].includes(key)) { e.preventDefault(); setDirection('down'); }
    if (['arrowleft', 'a'].includes(key)) { e.preventDefault(); setDirection('left'); }
    if (['arrowright', 'd'].includes(key)) { e.preventDefault(); setDirection('right'); }
    if (key === 'p' || key === 'escape') {
        e.preventDefault();
        if (gameState === 'playing') pauseGame();
        else if (gameState === 'paused') resumeGame();
    }
});

// Mobile buttons
els.mobileControls.querySelectorAll('[data-dir]').forEach(btn => {
    btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        setDirection(btn.dataset.dir);
    });
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        setDirection(btn.dataset.dir);
    });
});

// Swipe controls
let touchStartX = 0, touchStartY = 0;
canvas.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const minSwipe = 30;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > minSwipe) {
        setDirection(dx > 0 ? 'right' : 'left');
    } else if (Math.abs(dy) > minSwipe) {
        setDirection(dy > 0 ? 'down' : 'up');
    }
}, { passive: true });

// ===================== UI BUTTONS =====================
// Difficulty selector
document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSpeed = DIFFICULTY[btn.dataset.diff].speed;
        AudioSys.click();
    });
});

// Mode selector
document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        wallsMode = btn.dataset.mode === 'walls';
        AudioSys.click();
    });
});

// Start
document.getElementById('btnStart').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.click();
    startGame();
});

// Pause
document.getElementById('btnPause').addEventListener('click', pauseGame);

// Resume
document.getElementById('btnResume').addEventListener('click', () => {
    AudioSys.click();
    resumeGame();
});

// Quit
document.getElementById('btnQuit').addEventListener('click', () => {
    AudioSys.click();
    gameState = 'start';
    els.pauseScreen.style.display = 'none';
    els.hud.style.display = 'none';
    els.gameWrapper.style.display = 'none';
    els.startScreen.style.display = 'flex';
    clearInterval(gameTimerInterval);
    cancelAnimationFrame(loopId);
});

// Play Again
document.getElementById('btnPlayAgain').addEventListener('click', () => {
    AudioSys.click();
    startGame();
});

// Menu
document.getElementById('btnMenu').addEventListener('click', () => {
    AudioSys.click();
    gameState = 'start';
    els.gameOverScreen.style.display = 'none';
    els.startScreen.style.display = 'flex';
});

// ===================== INIT =====================
// Pre-render some bg particles for start screen
(function initBgParticles() {
    const container = document.getElementById('bgParticles');
    for (let i = 0; i < 30; i++) {
        const p = document.createElement('div');
        p.style.cssText = `
            position: absolute;
            width: ${Math.random() * 4 + 1}px;
            height: ${Math.random() * 4 + 1}px;
            background: ${Math.random() > 0.5 ? 'rgba(0,255,136,0.2)' : 'rgba(255,0,110,0.15)'};
            border-radius: 50%;
            left: ${Math.random() * 100}%;
            top: ${Math.random() * 100}%;
            animation: float ${Math.random() * 10 + 10}s linear infinite;
            animation-delay: -${Math.random() * 10}s;
        `;
        container.appendChild(p);
    }
})();

// Add float keyframes dynamically
const style = document.createElement('style');
style.textContent = `
    @keyframes float {
        0% { transform: translateY(0) translateX(0); opacity: 0; }
        10% { opacity: 1; }
        90% { opacity: 1; }
        100% { transform: translateY(-100vh) translateX(${Math.random() * 100 - 50}px); opacity: 0; }
    }
`;
document.head.appendChild(style);

// Set initial high score display
document.getElementById('highScoreValue').textContent = highScore;
