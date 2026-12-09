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
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const width = canvas.width;
  const height = canvas.height;
  const keys = { left: false, right: false };
  const bestKey = 'sky-run-best';
  const settingsKey = 'sky-run-settings';
  let state = 'ready';
  let player;
  let platforms = [];
  let blocks = [];
  let stars = [];
  let enemies = [];
  let fireballs = [];
  let powerUps = [];
  let boss = null;
  let cameraX = 0;
  let score = 0;
  let combo = 0;
  let comboTimer = 0;
  let weatherWind = 0;
  let best = Number(localStorage.getItem(bestKey)) || 0;
  let lastTime = 0;
  let frame;
  let settings = loadSettings();
  let soundEnabled = settings.soundEnabled;
  let audioContext;
  let worldTime = 0;
  let lightningFlash = 0;

  bestEl.textContent = best;
  soundButton.textContent = soundEnabled ? 'SOUND ON' : 'SOUND OFF';
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  const random = (min, max) => Math.random() * (max - min) + min;

  function loadSettings() {
    try {
      const stored = JSON.parse(localStorage.getItem(settingsKey) || '{}');
      return { soundEnabled: stored.soundEnabled !== false };
    } catch {
      return { soundEnabled: true };
    }
  }

  function saveSettings() {
    localStorage.setItem(settingsKey, JSON.stringify({ soundEnabled }));
  }

  function addSegment(x, y) {
    const platform = { x, y, w: random(115, 190), h: 18 };
    platforms.push(platform);
    if (Math.random() < .5) stars.push({ x: x + platform.w * random(.25, .75), y: y - random(42, 78), r: 9, collected: false, phase: random(0, 6) });
    if (Math.random() < .38) blocks.push({ x: x + random(20, Math.max(22, platform.w - 35)), y: y - random(105, 155), w: 30, h: 30, hits: 0, broken: false });
    if (Math.random() < .22) powerUps.push({ x: x + platform.w * random(.2, .8), y: y - random(45, 85), type: ['shield', 'magnet', 'boost'][Math.floor(Math.random() * 3)], collected: false, phase: random(0, 6) });
    if (!boss && x > 1800 && Math.random() < .08) boss = { platform, x: x + platform.w / 2 - 30, y: y - 58, w: 60, h: 58, offset: platform.w / 2 - 30, vx: 34, hp: 3, cooldown: 1.5 };
    if (Math.random() < Math.min(.72, .24 + score / 1400)) {
      enemies.push({ platform, offset: random(18, Math.max(20, platform.w - 48)), w: 30, h: 28, vx: random(28, 58), shooter: Math.random() < .34, cooldown: random(1.3, 3.5), x, y });
    }
  }

  function createWorld() {
    platforms = []; blocks = []; stars = []; enemies = []; fireballs = []; powerUps = []; boss = null;
    let x = -120;
    let y = height - 72;
    platforms.push({ x, y, w: 300, h: 18 });
    while (x < 2900) {
      x += random(170, 300);
      y = Math.max(230, Math.min(height - 70, y + random(-125, 125)));
      addSegment(x, y);
    }
    stars.push({ x: 185, y: height - 145, r: 9, collected: false, phase: 0 });
  }

  function extendWorld() {
    const last = platforms[platforms.length - 1];
    let x = last.x;
    let y = last.y;
    while (x < cameraX + width + 1700) {
      x += random(170, 310);
      y = Math.max(220, Math.min(height - 72, y + random(-135, 135)));
      addSegment(x, y);
    }
  }

  function reset() {
    score = 0; combo = 0; comboTimer = 0; cameraX = 0; weatherWind = 0; createWorld();
    player = { x: 80, y: height - 130, w: 28, h: 38, vx: 0, vy: 0, grounded: false, shield: 0, magnet: 0, boost: 0 };
    updateHud();
  }

  function updateHud() { scoreEl.textContent = score; bestEl.textContent = best; }
  function award(points) { combo = Math.min(8, combo + 1); comboTimer = 3.5; score += points * Math.max(1, combo); }
  function resetCombo(delta) { comboTimer = Math.max(0, comboTimer - delta); if (!comboTimer) combo = 0; }
  function initAudio() {
    if (!soundEnabled) return;
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
  }
  function tone(frequency = 420, duration = .08) {
    if (!soundEnabled) return;
    initAudio(); if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency; oscillator.type = 'square';
    gain.gain.setValueAtTime(.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  }
  function startGame() {
    initAudio(); reset(); state = 'playing'; overlay.classList.add('hidden'); pauseButton.textContent = 'PAUSE';
    lastTime = performance.now(); cancelAnimationFrame(frame); frame = requestAnimationFrame(loop);
  }
  function gameOver() {
    state = 'over';
    if (score > best) { best = score; localStorage.setItem(bestKey, String(best)); }
    updateHud(); tone(150, .22);
    overlayTitle.textContent = 'ONE LIFE USED';
    overlayText.textContent = `You reached ${score} points. Collect stars and master the trail on your next run.`;
    startButton.textContent = 'TRY AGAIN'; overlay.classList.remove('hidden'); startButton.focus();
  }
  function togglePause() {
    if (state === 'playing') {
      state = 'paused'; pauseButton.textContent = 'RESUME'; overlayTitle.textContent = 'RUN PAUSED';
      overlayText.textContent = 'Catch your breath, then continue the trail.'; startButton.textContent = 'RESUME RUN'; overlay.classList.remove('hidden'); startButton.focus();
    } else if (state === 'paused') {
      state = 'playing'; overlay.classList.add('hidden'); pauseButton.textContent = 'PAUSE'; lastTime = performance.now(); frame = requestAnimationFrame(loop);
    }
  }
  function overlaps(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function collectPowerUp(power) { power.collected = true; if (power.type === 'shield') player.shield = 8; if (power.type === 'magnet') player.magnet = 8; if (power.type === 'boost') player.boost = 6; award(25); tone(980, .09); }
  function jump() { if (state === 'playing' && player.grounded) { player.vy = -700; player.grounded = false; tone(620, .07); } }

  function updateEnemy(enemy, delta) {
    const platform = enemy.platform;
    enemy.offset += enemy.vx * delta;
    if (enemy.offset < 8 || enemy.offset > platform.w - enemy.w - 8) enemy.vx *= -1;
    enemy.x = platform.x + enemy.offset;
    enemy.y = platform.y - enemy.h;
    if (enemy.shooter) {
      enemy.cooldown -= delta;
      if (enemy.cooldown <= 0 && Math.abs(enemy.x - player.x) < 620) {
        fireballs.push({ x: enemy.x + (player.x < enemy.x ? 0 : enemy.w), y: enemy.y + 11, vx: player.x < enemy.x ? -250 : 250, r: 7 });
        enemy.cooldown = random(2.2, 4.2); tone(230, .04);
      }
    }
  }

  function update(delta) {
    resetCombo(delta);
    player.shield = Math.max(0, player.shield - delta);
    player.magnet = Math.max(0, player.magnet - delta);
    player.boost = Math.max(0, player.boost - delta);
    const direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    player.vx += direction * 1300 * delta + weatherWind * 20 * delta;
    if (player.boost > 0) player.vx += direction * 220 * delta;
    player.vx *= Math.pow(.002, delta);
    player.vx = Math.max(-250, Math.min(250, player.vx));
    player.vy += 1450 * delta;
    const previousY = player.y;
    const previousBottom = player.y + player.h;
    player.x += player.vx * delta; player.y += player.vy * delta;
    if (player.x < cameraX - 50) player.x = cameraX - 50;
    if (player.x > cameraX + width - player.w + 50) player.x = cameraX + width - player.w + 50;
    player.grounded = false;

    if (player.vy > 0) {
      for (const platform of platforms) {
        if (previousBottom <= platform.y && player.y + player.h >= platform.y && player.x + player.w > platform.x && player.x < platform.x + platform.w) {
          player.y = platform.y - player.h; player.vy = 0; player.grounded = true; break;
        }
      }
    }
    for (const block of blocks) {
      if (block.broken) continue;
      const hitFromBelow = player.vy < 0 && previousY >= block.y + block.h && player.y <= block.y + block.h && player.x + player.w > block.x && player.x < block.x + block.w;
      if (hitFromBelow) {
        block.hits += 1; player.vy = 90; tone(block.hits >= 2 ? 180 : 320, .06);
        if (block.hits >= 2) { block.broken = true; score += 20; }
      }
    }
    for (const star of stars) {
      const distance = Math.hypot(star.x - player.x, star.y - player.y);
      if (!star.collected && (overlaps(player, { x: star.x - star.r, y: star.y - star.r, w: star.r * 2, h: star.r * 2 }) || (player.magnet > 0 && distance < 150))) {
        star.collected = true; award(50); tone(880, .08);
      }
    }
    for (const power of powerUps) {
      if (!power.collected && overlaps(player, { x: power.x - 14, y: power.y - 14, w: 28, h: 28 })) collectPowerUp(power);
    }
    for (const enemy of enemies) {
      updateEnemy(enemy, delta);
      if (overlaps(player, enemy)) {
        if (player.vy > 0 && player.y + player.h - enemy.y < 18) { enemy.offset = -1000; player.vy = -700; award(35); tone(760, .08); }
        else if (player.shield > 0) { player.shield = 0; player.vx *= -1; tone(260, .12); }
        else { gameOver(); return; }
      }
    }
    fireballs = fireballs.filter(fireball => {
      fireball.x += fireball.vx * delta;
      const hit = overlaps(player, { x: fireball.x - fireball.r, y: fireball.y - fireball.r, w: fireball.r * 2, h: fireball.r * 2 });
      if (hit && player.shield > 0) { player.shield = 0; tone(260, .12); return false; }
      if (hit) { gameOver(); return false; }
      return fireball.x > cameraX - 100 && fireball.x < cameraX + width + 100;
    });
    const targetCamera = player.x - width * .3;
    if (targetCamera > cameraX) cameraX = targetCamera;
    extendWorld(); score = Math.max(score, Math.floor((player.x - 80) / 10));
    if (score > best) { best = score; localStorage.setItem(bestKey, String(best)); }
    if (boss) updateBoss(delta);
    updateHud(); if (player.y > height + 100) gameOver();
  }

  function updateBoss(delta) {
    if (!boss || boss.hp <= 0) return;
    boss.offset += boss.vx * delta;
    if (boss.offset < 8 || boss.offset > boss.platform.w - boss.w - 8) boss.vx *= -1;
    boss.x = boss.platform.x + boss.offset;
    boss.y = boss.platform.y - boss.h;
    boss.cooldown -= delta;
    if (boss.cooldown <= 0 && Math.abs(boss.x - player.x) < 700) {
      fireballs.push({ x: boss.x + (player.x < boss.x ? 0 : boss.w), y: boss.y + 22, vx: player.x < boss.x ? -320 : 320, r: 10 });
      boss.cooldown = 1.2;
    }
    if (overlaps(player, boss)) {
      if (player.vy > 0 && player.y + player.h - boss.y < 20) {
        boss.hp -= 1; player.vy = -800; award(100); tone(900, .1);
        if (boss.hp <= 0) { score += 250; boss = null; }
      } else if (player.shield > 0) { player.shield = 0; tone(260, .12); }
      else gameOver();
    }
  }

  function updateWeather(delta) {
    worldTime += delta;
    const phase = Math.floor(worldTime / 24) % 3;
    weatherWind = phase === 1 ? Math.sin(worldTime * 1.5) : 0;
    if (Math.random() < delta * (phase === 2 ? 0.04 : 0.018)) lightningFlash = 0.22;
    lightningFlash = Math.max(0, lightningFlash - delta);
  }

  function drawMountainLayer(offset, base, color, peak) {
    ctx.save(); ctx.translate(-cameraX * offset, 0); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(-300, height); ctx.lineTo(-300, base);
    for (let x = -300; x < cameraX * offset + width + 500; x += 250) { ctx.lineTo(x + 125, base - peak); ctx.lineTo(x + 250, base); }
    ctx.lineTo(cameraX * offset + width + 500, height); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function draw() {
    const cycle = (worldTime / 38) % 2;
    const daylight = cycle <= 1 ? cycle : 2 - cycle;
    const night = 1 - daylight;
    const skyTop = `rgb(${Math.round(28 + daylight * 92)}, ${Math.round(56 + daylight * 145)}, ${Math.round(108 + daylight * 102)})`;
    const skyBottom = `rgb(${Math.round(12 + daylight * 204)}, ${Math.round(27 + daylight * 205)}, ${Math.round(48 + daylight * 145)})`;
    const gradient = ctx.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, skyTop); gradient.addColorStop(1, skyBottom); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
    if (night > .08) {
      ctx.fillStyle = `rgba(245, 248, 255, ${night * .9})`;
      for (let i = 0; i < 45; i += 1) { const x = (i * 193 - cameraX * .035) % (width + 80); const y = 28 + (i * 47) % 190; ctx.fillRect((x + width + 80) % (width + 80) - 40, y, 2, 2); }
    }
    const celestialX = 120 + ((worldTime * 13) % (width + 260)) - 130;
    ctx.fillStyle = night > .5 ? `rgba(225, 238, 255, ${night})` : `rgba(255,242,177,${daylight})`;
    ctx.beginPath(); ctx.arc(celestialX - cameraX * .06, 88, 42, 0, Math.PI * 2); ctx.fill();
    drawMountainLayer(.08, 390, `rgb(${Math.round(38 + daylight * 98)}, ${Math.round(68 + daylight * 96)}, ${Math.round(86 + daylight * 76)})`, 150); drawMountainLayer(.16, 430, `rgb(${Math.round(27 + daylight * 75)}, ${Math.round(53 + daylight * 79)}, ${Math.round(64 + daylight * 58)})`, 120);
    ctx.save(); ctx.translate(-cameraX * .27, 0); ctx.fillStyle = `rgba(255,255,255,${.18 + daylight * .4})`;
    for (let x = -100; x < cameraX * .27 + width + 250; x += 280) { ctx.beginPath(); ctx.ellipse(x + 80, 135 + (x % 40), 70, 17, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    if (lightningFlash > 0) {
      ctx.fillStyle = `rgba(235, 248, 255, ${lightningFlash * 2.4})`;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = `rgba(255, 255, 255, ${lightningFlash * 4})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(180, 20); ctx.lineTo(155, 115); ctx.lineTo(190, 105); ctx.lineTo(165, 205); ctx.stroke();
    }
    ctx.save(); ctx.translate(-cameraX, 0);
    platforms.forEach(platform => { if (platform.x + platform.w < cameraX - 30 || platform.x > cameraX + width + 30) return; ctx.fillStyle = '#4f9b72'; ctx.fillRect(platform.x, platform.y, platform.w, platform.h); ctx.fillStyle = '#b8dc84'; ctx.fillRect(platform.x, platform.y, platform.w, 5); });
    blocks.forEach(block => { if (block.broken) return; ctx.fillStyle = block.hits ? '#b66c4f' : '#d89a55'; ctx.fillRect(block.x, block.y, block.w, block.h); ctx.strokeStyle = 'rgba(60,35,30,.5)'; ctx.strokeRect(block.x, block.y, block.w, block.h); ctx.fillStyle = '#fff0a8'; ctx.font = 'bold 18px system-ui'; ctx.fillText(block.hits ? '×' : '?', block.x + 9, block.y + 22); });
    stars.forEach(star => { if (star.collected) return; const pulse = Math.sin(performance.now() / 180 + star.phase) * 2; ctx.fillStyle = '#ffe16b'; ctx.shadowColor = '#ffe16b'; ctx.shadowBlur = 16; ctx.beginPath(); for (let i = 0; i < 10; i += 1) { const angle = -Math.PI / 2 + i * Math.PI / 5; const radius = i % 2 ? 4 : 10 + pulse; ctx.lineTo(star.x + Math.cos(angle) * radius, star.y + Math.sin(angle) * radius); } ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; });
    enemies.forEach(enemy => { if (enemy.offset < 0) return; ctx.fillStyle = enemy.shooter ? '#b85b83' : '#e77968'; ctx.roundRect(enemy.x, enemy.y, enemy.w, enemy.h, 8); ctx.fill(); ctx.fillStyle = '#182536'; ctx.fillRect(enemy.x + 7, enemy.y + 8, 5, 5); ctx.fillRect(enemy.x + 18, enemy.y + 8, 5, 5); ctx.fillStyle = '#ffc857'; ctx.fillRect(enemy.x + 5, enemy.y + enemy.h - 4, 7, 4); ctx.fillRect(enemy.x + 18, enemy.y + enemy.h - 4, 7, 4); if (enemy.shooter) { ctx.fillStyle = '#ffb0a1'; ctx.fillRect(enemy.x + 12, enemy.y - 5, 7, 5); } });
    powerUps.forEach(power => { if (power.collected) return; const bob = Math.sin(performance.now() / 220 + power.phase) * 4; const colors = { shield: '#73d2ff', magnet: '#f28cff', boost: '#ffad5c' }; ctx.fillStyle = colors[power.type]; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(power.x, power.y + bob, 12, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#172b3e'; ctx.font = 'bold 12px system-ui'; ctx.fillText(power.type === 'shield' ? 'S' : power.type === 'magnet' ? 'M' : 'B', power.x - 4, power.y + bob + 4); });
    if (boss && boss.hp > 0) { ctx.fillStyle = '#654d9b'; ctx.shadowColor = '#9b7cff'; ctx.shadowBlur = 18; ctx.roundRect(boss.x, boss.y, boss.w, boss.h, 14); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#fff0a8'; ctx.fillRect(boss.x + 14, boss.y + 17, 9, 9); ctx.fillRect(boss.x + 37, boss.y + 17, 9, 9); ctx.fillStyle = '#ff806f'; ctx.fillRect(boss.x + 12, boss.y - 12, boss.w * (boss.hp / 3), 6); }
    fireballs.forEach(fireball => { ctx.fillStyle = '#ff704d'; ctx.shadowColor = '#ff704d'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(fireball.x, fireball.y, fireball.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; });
    ctx.fillStyle = '#ffd166'; ctx.shadowColor = player.shield > 0 ? '#73d2ff' : '#ffd166'; ctx.shadowBlur = 18; ctx.roundRect(player.x, player.y, player.w, player.h, 9); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#173047'; ctx.fillRect(player.x + 7, player.y + 10, 4, 5); ctx.fillRect(player.x + 18, player.y + 10, 4, 5); ctx.fillStyle = '#ff806f'; ctx.fillRect(player.x - 4, player.y + 25, 8, 5); ctx.restore();
  }
  function loop(time) { if (state !== 'playing') return; const delta = Math.min(.032, (time - lastTime) / 1000 || .016); lastTime = time; update(delta); updateWeather(delta); draw(); if (state === 'playing') frame = requestAnimationFrame(loop); }
  window.addEventListener('keydown', event => { if (['ArrowLeft', 'a', 'A'].includes(event.key)) { event.preventDefault(); keys.left = true; } if (['ArrowRight', 'd', 'D'].includes(event.key)) { event.preventDefault(); keys.right = true; } if (event.key === ' ' || event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') { event.preventDefault(); jump(); } if (event.key === 'p' || event.key === 'P') togglePause(); });
  window.addEventListener('keyup', event => { if (['ArrowLeft', 'a', 'A'].includes(event.key)) keys.left = false; if (['ArrowRight', 'd', 'D'].includes(event.key)) keys.right = false; });
  document.querySelectorAll('[data-control]').forEach(button => { const control = button.dataset.control; button.addEventListener('pointerdown', event => { event.preventDefault(); if (control === 'jump') jump(); else keys[control] = true; }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => button.addEventListener(type, () => { if (control !== 'jump') keys[control] = false; })); });
  startButton.addEventListener('click', () => state === 'paused' ? togglePause() : startGame());
  window.addEventListener('keydown', event => { if (!overlay.classList.contains('hidden') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); startButton.click(); } });
  pauseButton.addEventListener('click', togglePause); soundButton.addEventListener('click', () => { soundEnabled = !soundEnabled; saveSettings(); soundButton.textContent = soundEnabled ? 'SOUND ON' : 'SOUND OFF'; soundButton.setAttribute('aria-pressed', String(soundEnabled)); if (soundEnabled) tone(); });
  reset(); draw();
})();
