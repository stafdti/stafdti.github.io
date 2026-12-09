(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayText = document.getElementById('overlayText');
  const startButton = document.getElementById('startButton');
  const pauseButton = document.getElementById('pauseButton');
  const soundButton = document.getElementById('soundButton');
  const helpButton = document.getElementById('helpButton');
  const helpDialog = document.getElementById('helpDialog');
  const closeHelpButton = document.getElementById('closeHelpButton');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const platformsEl = document.getElementById('platforms');
  const bestKey = 'jumper-highscore';
  const width = canvas.width;
  const height = canvas.height;
  const keys = { left: false, right: false };
  let audioContext;
  let soundEnabled = true;
  let state = 'ready';
  let animationFrame;
  let lastTime = 0;
  let score = 0;
  let best = Number(localStorage.getItem(bestKey)) || 0;
  let cameraY = 0;
  let platforms = [];
  let player;
  let stars = [];

  bestEl.textContent = best;

  function random(min, max) { return Math.random() * (max - min) + min; }

  function addPlatform(y) {
    const previous = platforms[platforms.length - 1];
    const progress = Math.min(.95, score / 2600);
    const minWidth = Math.max(42, 72 - progress * 30);
    const maxWidth = Math.max(58, 108 - progress * 46);
    const w = random(minWidth, maxWidth);
    const minimumCenterGap = 42 + progress * 34;
    let x = random(8, width - w - 8);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = random(8, width - w - 8);
      const previousCenter = previous.x + previous.w / 2;
      const candidateCenter = candidate + w / 2;
      if (Math.abs(candidateCenter - previousCenter) >= minimumCenterGap || attempt === 7) {
        x = candidate;
        break;
      }
    }
    const roll = Math.random();
    const type = roll < .09 ? 'jumpPad' : roll < .17 ? 'turbo' : roll < .24 ? 'moon' : 'normal';
    platforms.push({ x, y, w, h: 11, hue: random(145, 205), type });
  }

  function createPlatforms() {
    platforms = [{ x: width / 2 - 48, y: height - 54, w: 96, h: 12, hue: 165, type: 'normal' }];
    let y = height - 135;
    while (y > -4200) {
      addPlatform(y);
      const progress = Math.min(.95, score / 2600);
      y -= random(66 + progress * 24, 105 + progress * 62);
    }
  }

  function generateMorePlatforms() {
    let highest = platforms[platforms.length - 1].y;
    while (highest > -cameraY - 1800) {
      const progress = Math.min(.95, score / 2600);
      highest -= random(66 + progress * 24, 105 + progress * 62);
      addPlatform(highest);
    }
  }

  function reset() {
    score = 0;
    cameraY = 0;
    createPlatforms();
    player = { x: width / 2 - 15, y: height - 102, w: 30, h: 34, vx: 0, vy: -570, rotation: 0, slowMotion: 0 };
    stars = Array.from({ length: 90 }, () => ({ x: random(0, width), y: random(-4300, height), r: random(.5, 1.8), a: random(.25, .8) }));
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = best;
    platformsEl.textContent = Math.floor(score / 10);
  }

  function initAudio() {
    if (!soundEnabled) return;
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
  }

  function playTone(duration = .09, volume = .045) {
    if (!soundEnabled) return;
    initAudio();
    if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = 440;
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  }

  function startGame() {
    initAudio();
    reset();
    state = 'playing';
    overlay.classList.add('hidden');
    pauseButton.textContent = 'PAUSE';
    lastTime = performance.now();
    cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(loop);
  }

  function gameOver() {
    state = 'over';
    if (score > best) {
      best = score;
      localStorage.setItem(bestKey, String(best));
      playTone(.16, .07);
    } else {
      playTone(.22, .05);
    }
    updateHud();
    overlayTitle.textContent = 'RUN COMPLETE';
    overlayText.textContent = `You climbed ${score} points. Best height: ${best}.`;
    startButton.textContent = 'TRY AGAIN';
    overlay.classList.remove('hidden');
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      pauseButton.textContent = 'RESUME';
      overlayTitle.textContent = 'PAUSED';
      overlayText.textContent = 'Take a breath, then keep climbing.';
      startButton.textContent = 'RESUME RUN';
      overlay.classList.remove('hidden');
    } else if (state === 'paused') {
      state = 'playing';
      overlay.classList.add('hidden');
      pauseButton.textContent = 'PAUSE';
      lastTime = performance.now();
      animationFrame = requestAnimationFrame(loop);
    }
  }

  function update(delta) {
    const direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    player.vx += direction * 1500 * delta;
    player.vx *= Math.pow(.0008, delta);
    player.vx = Math.max(-260, Math.min(260, player.vx));
    player.x += player.vx * delta;
    if (player.x > width) player.x = -player.w;
    if (player.x + player.w < 0) player.x = width;
    const timeScale = player.slowMotion > 0 ? .7 : 1;
    player.slowMotion = Math.max(0, player.slowMotion - delta);
    const previousBottom = player.y + player.h;
    player.vy += 1450 * delta * timeScale;
    player.y += player.vy * delta * timeScale;
    player.rotation += player.vx * delta * .002;

    if (player.vy > 0) {
      for (const platform of platforms) {
        const landing = previousBottom <= platform.y && player.y + player.h >= platform.y;
        if (landing && player.x + player.w > platform.x && player.x < platform.x + platform.w) {
          player.y = platform.y - player.h;
          const jumpStrength = (platform.type === 'jumpPad' ? 1710 : platform.type === 'turbo' ? 980 : Math.min(760, 565 + score * .55)) * 1.2;
          player.vy = -jumpStrength;
          if (platform.type === 'moon') player.slowMotion = 2.4;
          playTone(.08, platform.type === 'normal' ? .035 : .06);
          break;
        }
      }
    }

    for (const platform of platforms) {
      const crossedUpward = !platform.passed && previousBottom >= platform.y && player.y + player.h < platform.y;
      if (crossedUpward) {
        platform.passed = true;
        score += platform.type === 'jumpPad' ? 25 : platform.type === 'turbo' ? 18 : platform.type === 'moon' ? 15 : 10;
        updateHud();
      }
    }

    const targetCamera = height * .62 - player.y;
    if (targetCamera > cameraY) cameraY = targetCamera;
    generateMorePlatforms();
    if (score > best) { best = score; localStorage.setItem(bestKey, String(best)); updateHud(); }
    if (player.y + cameraY > height + 80) gameOver();
    if (player.y + cameraY < -player.h) gameOver();
  }

  function draw() {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#15255c'); gradient.addColorStop(1, '#0b1230');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(0, cameraY * .16);
    stars.forEach(star => { ctx.globalAlpha = star.a; ctx.fillStyle = '#d9e8ff'; ctx.fillRect(star.x, star.y, star.r, star.r); });
    ctx.restore();
    ctx.save(); ctx.translate(0, cameraY);
    platforms.forEach(platform => {
      const visible = platform.y > -cameraY - 20 && platform.y < height - cameraY + 20;
      if (!visible) return;
      const colors = { jumpPad: '#ff79bd', turbo: '#ff9a5c', moon: '#a98bff', normal: `hsl(${platform.hue}, 78%, 63%)` };
      ctx.fillStyle = colors[platform.type]; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = platform.type === 'normal' ? 12 : 18;
      ctx.beginPath(); ctx.roundRect(platform.x, platform.y, platform.w, platform.h, 6); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(platform.x + 8, platform.y + 2, Math.max(12, platform.w * .25), 2);
      if (platform.type !== 'normal') { const labels = { jumpPad: '↑3X', turbo: '⚡', moon: '🌙' }; ctx.fillStyle = '#fff1a6'; ctx.font = 'bold 11px system-ui'; ctx.fillText(labels[platform.type], platform.x + platform.w / 2 - 10, platform.y - 5); }
    });
    ctx.save(); ctx.translate(player.x + player.w / 2, player.y + player.h / 2); ctx.rotate(player.rotation);
    ctx.fillStyle = '#ffd76b'; ctx.shadowColor = '#ffd76b'; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#17234f'; ctx.beginPath(); ctx.arc(-5, -3, 2.5, 0, Math.PI * 2); ctx.arc(5, -3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#17234f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 3, 6, .15, Math.PI - .15); ctx.stroke();
    ctx.restore(); ctx.restore();
  }

  function loop(time) {
    if (state !== 'playing') return;
    const delta = Math.min(.032, (time - lastTime) / 1000 || .016);
    lastTime = time;
    update(delta); draw();
    if (state === 'playing') animationFrame = requestAnimationFrame(loop);
  }

  function setControl(control, value) { keys[control] = value; }
  window.addEventListener('keydown', event => {
    if (['ArrowLeft', 'a', 'A'].includes(event.key)) { event.preventDefault(); setControl('left', true); }
    if (['ArrowRight', 'd', 'D'].includes(event.key)) { event.preventDefault(); setControl('right', true); }
    if (event.key === ' ' || event.key === 'p' || event.key === 'P') { event.preventDefault(); if (event.key !== ' ') togglePause(); }
  });
  window.addEventListener('keyup', event => {
    if (['ArrowLeft', 'a', 'A'].includes(event.key)) setControl('left', false);
    if (['ArrowRight', 'd', 'D'].includes(event.key)) setControl('right', false);
  });
  document.querySelectorAll('[data-control]').forEach(button => {
    const control = button.dataset.control;
    button.addEventListener('pointerdown', event => { event.preventDefault(); setControl(control, true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => button.addEventListener(type, () => setControl(control, false)));
  });
  startButton.addEventListener('click', () => state === 'paused' ? togglePause() : startGame());
  pauseButton.addEventListener('click', togglePause);
  soundButton.addEventListener('click', () => { soundEnabled = !soundEnabled; soundButton.textContent = soundEnabled ? 'SOUND ON' : 'SOUND OFF'; soundButton.setAttribute('aria-pressed', String(soundEnabled)); if (soundEnabled) playTone(); });
  helpButton.addEventListener('click', () => { helpDialog.showModal(); helpButton.setAttribute('aria-expanded', 'true'); });
  closeHelpButton.addEventListener('click', () => { helpDialog.close(); helpButton.setAttribute('aria-expanded', 'false'); });
  helpDialog.addEventListener('click', event => { if (event.target === helpDialog) { helpDialog.close(); helpButton.setAttribute('aria-expanded', 'false'); } });
  reset(); draw();
})();
