(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const startBtn = document.getElementById("startBtn");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const waveEl = document.getElementById("wave");
  const energyEl = document.getElementById("energy");
  const weaponEl = document.getElementById("weapon");
  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const keys = new Set();
  const W = canvas.width, H = canvas.height;
  let running = false, paused = false, last = 0, spawnClock = 0, orbClock = 0, weaponClock = 0;
  let score = 0, wave = 1, energy = 100, best = Number(localStorage.getItem("meteroite-best") || 0);
  let fireHeld = false, fireCooldown = 0;
  let activeWeapon = "pulse", weaponTime = 0;
  let debris = [], orbs = [], weaponDrops = [], shots = [], particles = [], stars = [];
  const WEAPONS = {
    pulse: { label: "PULSE", color: "#ffd166", cooldown: .19 },
    double: { label: "DOUBLE LASER", color: "#55e6ff", cooldown: .2 },
    spread: { label: "SPREAD SHOT", color: "#c58cff", cooldown: .25 },
    rapid: { label: "RAPID FIRE", color: "#63f5a6", cooldown: .075 },
    bomb: { label: "NOVA BOMBS", color: "#ff8f66", cooldown: .42 },
    triple: { label: "TRIPLE LASER", color: "#f58cff", cooldown: .23 }
  };
  const weaponOrder = ["double", "spread", "rapid", "bomb", "triple"];
  let soundOn = localStorage.getItem("meteroite-sound") !== "off";
  let audioContext = null;

  for (let i = 0; i < 100; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: .2 + Math.random() * .8 });

  const player = { x: 145, y: H / 2, r: 16, invulnerable: 0 };

  function audio() {
    if (!soundOn) return null;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      return audioContext;
    } catch { return null; }
  }
  function tone(freq, duration, type = "sine", volume = .045, slide = 0) {
    const ac = audio(); if (!ac) return;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, ac.currentTime);
    osc.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + duration);
    gain.gain.setValueAtTime(volume, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + duration);
    osc.connect(gain).connect(ac.destination); osc.start(); osc.stop(ac.currentTime + duration);
  }
  const sfx = {
    shoot: () => tone(520, .07, "square", .025, -160),
    collect: () => { tone(660, .1, "triangle", .04, 220); setTimeout(() => tone(880, .1, "triangle", .03), 55); },
    weapon: () => { tone(320, .08, "square", .04, 240); setTimeout(() => tone(720, .16, "triangle", .035, 260), 70); },
    hit: () => { tone(120, .28, "sawtooth", .08, -80); },
    boost: () => tone(190, .06, "sawtooth", .018, 90),
    start: () => { tone(260, .1, "triangle", .04, 140); setTimeout(() => tone(520, .18, "triangle", .035, 180), 90); }
  };

  function resetGame() {
    score = 0; wave = 1; energy = 100; debris = []; orbs = []; weaponDrops = []; shots = []; particles = [];
    fireHeld = false; fireCooldown = 0; activeWeapon = "pulse"; weaponTime = 0; weaponClock = 0;
    player.x = 145; player.y = H / 2; player.invulnerable = 1.5;
    updateHud();
  }
  function startGame() {
    resetGame(); running = true; paused = false; overlay.classList.add("hidden");
    pauseBtn.textContent = "PAUSE"; sfx.start(); last = performance.now();
  }
  function endGame() {
    running = false; paused = false; sfx.hit();
    if (score > best) { best = score; localStorage.setItem("meteroite-best", best); }
    updateHud(); overlayTitle.textContent = "MISSION LOST"; overlayText.textContent = `Final score: ${Math.floor(score)}. The orbital field is still out there.`;
    startBtn.textContent = "TRY AGAIN"; overlay.classList.remove("hidden");
  }
  function updateHud() {
    scoreEl.textContent = String(Math.floor(score)).padStart(6, "0");
    bestEl.textContent = String(Math.floor(best)).padStart(6, "0");
    waveEl.textContent = String(wave).padStart(2, "0");
    energyEl.textContent = `${Math.max(0, Math.ceil(energy))}%`;
    const weapon = WEAPONS[activeWeapon];
    weaponEl.textContent = weaponTime > 0 ? `${weapon.label} ${Math.ceil(weaponTime)}s` : "PULSE";
    weaponEl.style.color = weaponTime > 0 ? weapon.color : "";
  }
  function burst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, speed = 30 + Math.random() * 130;
      particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: .45 + Math.random() * .5, color });
    }
  }
  function spawnDebris() {
    const r = 13 + Math.random() * 25;
    debris.push({ x: W + r, y: 30 + Math.random() * (H - 60), r, vx: -(110 + wave * 12 + Math.random() * 80), spin: Math.random() * 6, angle: 0, points: 7 + Math.floor(Math.random() * 3) });
  }
  function spawnOrb() {
    orbs.push({ x: W + 16, y: 35 + Math.random() * (H - 70), r: 8, vx: -(120 + wave * 10), phase: Math.random() * 6 });
  }
  function spawnWeaponDrop() {
    const type = weaponOrder[Math.floor(Math.random() * weaponOrder.length)];
    weaponDrops.push({ type, x: W + 18, y: 35 + Math.random() * (H - 70), r: 12, vx: -(105 + wave * 8), phase: Math.random() * 6 });
  }
  function addShot(angle = 0, kind = activeWeapon) {
    shots.push({
      x: player.x + 20, y: player.y, vx: Math.cos(angle) * 510, vy: Math.sin(angle) * 510,
      life: kind === "bomb" ? 1.35 : 1.2, kind, radius: kind === "bomb" ? 10 : 5
    });
  }
  function shoot() {
    if (!running || paused || energy < 3 || fireCooldown > 0) return;
    energy -= 3;
    if (activeWeapon === "double") {
      addShot(-.055, "double"); addShot(.055, "double");
    } else if (activeWeapon === "triple") {
      [-.08, 0, .08].forEach(angle => addShot(angle, "triple"));
    } else if (activeWeapon === "spread") {
      [-.16, -.08, 0, .08, .16].forEach(angle => addShot(angle, "spread"));
    } else {
      addShot(0, activeWeapon);
    }
    fireCooldown = WEAPONS[activeWeapon].cooldown;
    sfx.shoot(); updateHud();
  }
  function pressed(...names) { return names.some(name => keys.has(name)); }

  function update(dt) {
    const boost = pressed("Shift", "boost") && energy > 0;
    const speed = boost ? 310 : 195;
    fireCooldown = Math.max(0, fireCooldown - dt);
    if (fireHeld) shoot();
    if (weaponTime > 0) {
      weaponTime = Math.max(0, weaponTime - dt);
      if (weaponTime === 0) activeWeapon = "pulse";
    }
    if (pressed("ArrowUp", "w", "up")) player.y -= speed * dt;
    if (pressed("ArrowDown", "s", "down")) player.y += speed * dt;
    if (pressed("ArrowLeft", "a", "left")) player.x -= speed * dt;
    if (pressed("ArrowRight", "d", "right")) player.x += speed * dt;
    if (boost) { energy -= 22 * dt; if (Math.random() < dt * 7) sfx.boost(); }
    else energy = Math.min(100, energy + 4 * dt);
    player.x = Math.max(35, Math.min(W * .55, player.x)); player.y = Math.max(28, Math.min(H - 28, player.y));
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    spawnClock += dt; orbClock += dt; weaponClock += dt;
    const gap = Math.max(.34, 1.1 - wave * .055);
    if (spawnClock > gap) { spawnClock = 0; spawnDebris(); }
    if (orbClock > 2.2) { orbClock = 0; spawnOrb(); }
    if (weaponClock > 8.5) { weaponClock = 0; spawnWeaponDrop(); }
    debris.forEach(d => { d.x += d.vx * dt; d.angle += d.spin * dt; });
    orbs.forEach(o => { o.x += o.vx * dt; o.phase += dt * 4; });
    weaponDrops.forEach(d => { d.x += d.vx * dt; d.phase += dt * 4; });
    shots.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; });
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.vy += 35 * dt; });
    debris = debris.filter(d => d.x > -60);
    orbs = orbs.filter(o => o.x > -30);
    weaponDrops = weaponDrops.filter(d => d.x > -35);
    shots = shots.filter(s => s.life > 0 && s.x < W + 30);
    particles = particles.filter(p => p.life > 0);
    for (const d of debris) {
      if (player.invulnerable <= 0 && Math.hypot(d.x - player.x, d.y - player.y) < d.r + player.r - 3) { burst(player.x, player.y, "#ff5fb7", 24); endGame(); return; }
    }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      if (Math.hypot(o.x - player.x, o.y - player.y) < o.r + player.r) { energy = Math.min(100, energy + 22); score += 75; burst(o.x, o.y, "#55e6ff", 12); orbs.splice(i, 1); sfx.collect(); }
    }
    for (let i = weaponDrops.length - 1; i >= 0; i--) {
      const drop = weaponDrops[i];
      if (Math.hypot(drop.x - player.x, drop.y - player.y) < drop.r + player.r) {
        activeWeapon = drop.type; weaponTime = 30; score += 125;
        burst(drop.x, drop.y, WEAPONS[drop.type].color, 20); weaponDrops.splice(i, 1); sfx.weapon(); updateHud();
      }
    }
    for (let i = debris.length - 1; i >= 0; i--) for (let j = shots.length - 1; j >= 0; j--) {
      if (Math.hypot(debris[i].x - shots[j].x, debris[i].y - shots[j].y) < debris[i].r + shots[j].radius) {
        const d = debris[i]; const shot = shots[j];
        score += Math.round(40 + d.r * 2); burst(d.x, d.y, shot.kind === "bomb" ? "#ff8f66" : "#ffd166", 15);
        debris.splice(i, 1); shots.splice(j, 1); break;
      }
    }
    score += dt * (8 + wave * 2);
    wave = 1 + Math.floor(score / 600);
    updateHud();
  }

  function drawShip() {
    ctx.save(); ctx.translate(player.x, player.y);
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0) ctx.globalAlpha = .35;
    ctx.shadowBlur = 16; ctx.shadowColor = "#55e6ff"; ctx.strokeStyle = "#55e6ff"; ctx.fillStyle = "#0d2d48"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-15, -13); ctx.lineTo(-9, 0); ctx.lineTo(-15, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ff5fb7"; ctx.beginPath(); ctx.arc(-8, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 8; ctx.strokeStyle = "#ffd166"; ctx.beginPath(); ctx.moveTo(-14, -7); ctx.lineTo(-24, 0); ctx.lineTo(-14, 7); ctx.stroke(); ctx.restore();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const gradient = ctx.createLinearGradient(0, 0, W, H); gradient.addColorStop(0, "#080d26"); gradient.addColorStop(1, "#060713"); ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);
    stars.forEach(star => { star.x -= (20 + wave * 3) * star.z / 2 * .016; if (star.x < 0) star.x = W; ctx.fillStyle = `rgba(165, 190, 255, ${.2 + star.z * .6})`; ctx.fillRect(star.x, star.y, star.z * 2, star.z * 2); });
    ctx.strokeStyle = "rgba(85, 230, 255, .08)"; ctx.beginPath(); ctx.moveTo(0, H * .5); ctx.lineTo(W, H * .5); ctx.stroke();
    orbs.forEach(o => { ctx.save(); ctx.translate(o.x, o.y + Math.sin(o.phase) * 5); ctx.shadowBlur = 18; ctx.shadowColor = "#55e6ff"; ctx.fillStyle = "#55e6ff"; ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#e9ffff"; ctx.beginPath(); ctx.arc(-2, -2, 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); });
    weaponDrops.forEach(drop => {
      const weapon = WEAPONS[drop.type];
      ctx.save(); ctx.translate(drop.x, drop.y + Math.sin(drop.phase) * 5);
      ctx.rotate(Math.PI / 4); ctx.shadowBlur = 22; ctx.shadowColor = weapon.color;
      ctx.fillStyle = "#10152f"; ctx.strokeStyle = weapon.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.rect(-drop.r, -drop.r, drop.r * 2, drop.r * 2); ctx.fill(); ctx.stroke();
      ctx.rotate(-Math.PI / 4); ctx.fillStyle = weapon.color; ctx.font = "bold 12px Segoe UI"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(drop.type === "double" ? "â…¡" : drop.type === "spread" ? "âœ¦" : drop.type === "rapid" ? "Â»" : drop.type === "triple" ? "â…¢" : "âœ¹", 0, 1);
      ctx.restore();
    });
    debris.forEach(d => { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.angle); ctx.shadowBlur = 13; ctx.shadowColor = "#ff5fb7"; ctx.strokeStyle = "#ff5fb7"; ctx.fillStyle = "#371536"; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < d.points; i++) { const a = i / d.points * Math.PI * 2, rr = d.r * (.72 + Math.sin(i * 9.7) * .2); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); });
    shots.forEach(s => {
      const color = WEAPONS[s.kind]?.color || WEAPONS.pulse.color;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.strokeStyle = color; ctx.shadowBlur = s.kind === "bomb" ? 18 : 12; ctx.shadowColor = color; ctx.lineWidth = s.kind === "bomb" ? 6 : 3;
      ctx.beginPath(); ctx.moveTo(s.kind === "bomb" ? -8 : -12, 0); ctx.lineTo(s.kind === "bomb" ? 8 : 10, 0); ctx.stroke();
      if (s.kind === "bomb") { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    });
    particles.forEach(p => { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 3, 3); }); ctx.globalAlpha = 1;
    drawShip();
  }
  function frame(time) { const dt = Math.min(.035, (time - last) / 1000 || 0); last = time; if (running && !paused) update(dt); draw(); requestAnimationFrame(frame); }

  function setKey(key, down) { if (down) keys.add(key); else keys.delete(key); }
  window.addEventListener("keydown", e => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Shift"].includes(e.key)) e.preventDefault();
    if (e.key === " ") { fireHeld = true; if (!e.repeat) shoot(); return; }
    if (e.key === "p" || e.key === "P") { if (running) togglePause(); return; }
    setKey(key, true);
  });
  window.addEventListener("keyup", e => {
    if (e.key === " ") fireHeld = false;
    setKey(e.key.length === 1 ? e.key.toLowerCase() : e.key, false);
  });
  function togglePause() {
    if (!running) return; paused = !paused; pauseBtn.textContent = paused ? "RESUME" : "PAUSE";
    if (paused) { overlayTitle.textContent = "PAUSED"; overlayText.textContent = "The flight computer is holding position."; startBtn.textContent = "RESUME MISSION"; overlay.classList.remove("hidden"); }
    else overlay.classList.add("hidden");
  }
  document.querySelectorAll("[data-key]").forEach(button => {
    const key = button.dataset.key;
    const down = e => { e.preventDefault(); if (key === "fire") { fireHeld = true; shoot(); } else setKey(key, true); };
    const up = e => { e.preventDefault(); if (key === "fire") fireHeld = false; setKey(key, false); };
    button.addEventListener("pointerdown", down); button.addEventListener("pointerup", up); button.addEventListener("pointerleave", up);
  });
  startBtn.addEventListener("click", () => paused ? togglePause() : startGame());
  document.getElementById("restartBtn").addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  soundBtn.addEventListener("click", () => { soundOn = !soundOn; localStorage.setItem("meteroite-sound", soundOn ? "on" : "off"); soundBtn.textContent = `SOUND: ${soundOn ? "ON" : "OFF"}`; soundBtn.setAttribute("aria-pressed", soundOn); });
  document.getElementById("resetBestBtn").addEventListener("click", () => { best = 0; localStorage.removeItem("meteroite-best"); updateHud(); });
  soundBtn.textContent = `SOUND: ${soundOn ? "ON" : "OFF"}`; soundBtn.setAttribute("aria-pressed", soundOn); updateHud(); requestAnimationFrame(frame);
})();
