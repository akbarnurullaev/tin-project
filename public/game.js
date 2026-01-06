// ----------------- Simple SPA screen controller -----------------
const screens = {
    title: document.getElementById("screen-title"),
    game: document.getElementById("screen-game"),
    gameover: document.getElementById("screen-gameover"),
    highscores: document.getElementById("screen-highscores"),
};

function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.add("hidden"));
    screens[name].classList.remove("hidden");
}

// ----------------- i18n -----------------
const langSelect = document.getElementById("langSelect");
let lang = localStorage.getItem("lang") || "en";
langSelect.value = lang;

function t(key) { return (window.I18N?.[lang]?.[key]) ?? key; }

function applyI18n() {
    document.getElementById("musicLabel").textContent = t("music");
    document.getElementById("sfxLabel").textContent = t("sfx");
    document.getElementById("titleH1").textContent = t("title");
    document.getElementById("titleP").textContent = t("titleDesc");
    document.getElementById("btnStart").textContent = t("start");
    document.getElementById("btnHighscores").textContent = t("highscores");
    document.getElementById("controlsTitle").textContent = t("controls");
    document.getElementById("ctlMove").textContent = t("move");
    document.getElementById("ctlAttack").textContent = t("attack");
    document.getElementById("ctlPause").textContent = t("pause");
    document.getElementById("btnQuit").textContent = t("quit");
    document.getElementById("pausedTitle").textContent = t("paused");
    document.getElementById("pausedHint").textContent = t("pausedHint");

    document.getElementById("hudHealth").textContent = t("health");
    document.getElementById("hudScore").textContent = t("score");
    document.getElementById("hudLevel").textContent = t("level");

    document.getElementById("gameoverH2").textContent = t("gameOver");
    document.getElementById("finalScoreLabel").textContent = t("yourScore");
    document.getElementById("finalLevelLabel").textContent = t("levelReached");
    document.getElementById("btnSubmitScore").textContent = t("submit");
    document.getElementById("btnRestart").textContent = t("playAgain");
    document.getElementById("btnBackTitle").textContent = t("backToTitle");
    document.getElementById("hsTitle").textContent = t("hsTitle");
    document.getElementById("hsOnlyTitle").textContent = t("hsTitle");
    document.getElementById("btnBackFromHS").textContent = t("back");
    document.getElementById("hsPrev").textContent = t("prev");
    document.getElementById("hsNext").textContent = t("next");
    document.getElementById("hsOnlyPrev").textContent = t("prev");
    document.getElementById("hsOnlyNext").textContent = t("next");

    const nameInput = document.getElementById("nameInput");
    nameInput.placeholder = t("namePlaceholder");
}
langSelect.addEventListener("change", () => {
    lang = langSelect.value;
    localStorage.setItem("lang", lang);
    applyI18n();
});
applyI18n();

// ----------------- Sound (WebAudio, no external assets) -----------------
const musicToggle = document.getElementById("musicToggle");
const sfxToggle = document.getElementById("sfxToggle");

let audioCtx = null;
let musicNode = null;
let musicGain = null;
let sfxGain = null;

function ensureAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    musicGain = audioCtx.createGain();
    sfxGain = audioCtx.createGain();
    musicGain.gain.value = musicToggle.checked ? 0.05 : 0.0;
    sfxGain.gain.value = sfxToggle.checked ? 0.2 : 0.0;

    musicGain.connect(audioCtx.destination);
    sfxGain.connect(audioCtx.destination);
}

function startMusic() {
    ensureAudio();
    stopMusic();
    // simple "medieval-ish" drone chord using 2 oscillators
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.value = 196; // G3
    osc2.frequency.value = 294; // D4
    const g = audioCtx.createGain();
    g.gain.value = 1.0;
    osc1.connect(g);
    osc2.connect(g);
    g.connect(musicGain);
    osc1.start();
    osc2.start();
    musicNode = { osc1, osc2, g };
}

function stopMusic() {
    if (!musicNode) return;
    try {
        musicNode.osc1.stop();
        musicNode.osc2.stop();
    } catch {}
    musicNode = null;
}

function playSfx(freq = 440, duration = 0.06, type = "square") {
    ensureAudio();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = 0.8;
    osc.connect(g);
    g.connect(sfxGain);
    const now = audioCtx.currentTime;
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.start(now);
    osc.stop(now + duration);
}

musicToggle.addEventListener("change", () => {
    ensureAudio();
    musicGain.gain.value = musicToggle.checked ? 0.05 : 0.0;
});
sfxToggle.addEventListener("change", () => {
    ensureAudio();
    sfxGain.gain.value = sfxToggle.checked ? 0.2 : 0.0;
});

// ----------------- Game (Canvas) -----------------
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const healthVal = document.getElementById("healthVal");
const scoreVal = document.getElementById("scoreVal");
const levelVal = document.getElementById("levelVal");
const pausedOverlay = document.getElementById("pausedOverlay");

let rafId = null;
let lastTs = 0;

// Game state
const state = {
    running: false,
    paused: false,
    level: 1,
    score: 0,
    timeAlive: 0,
    player: null,
    enemies: [],
    projectiles: [],
    spawnAcc: 0,
    dmgCooldown: 0
};

// Level config (Multiple levels requirement)
function levelConfig(level) {
    // Increase spawn and speed with level
    return {
        enemySpeed: 70 + level * 18,
        spawnPerSec: 0.9 + level * 0.5,
        maxEnemies: 12 + level * 6,
        enemyHp: 1 + Math.floor((level - 1) / 2)
    };
}

function resetGame() {
    state.running = true;
    state.paused = false;
    state.level = 1;
    state.score = 0;
    state.timeAlive = 0;
    state.enemies = [];
    state.projectiles = [];
    state.spawnAcc = 0;
    state.dmgCooldown = 0;

    state.player = {
        x: canvas.width / 2,
        y: canvas.height / 2,
        r: 16,
        speed: 220,
        hp: 100,
        facingX: 1,
        facingY: 0
    };

    updateHud();
}

function updateHud() {
    healthVal.textContent = String(Math.max(0, Math.floor(state.player?.hp ?? 0)));
    scoreVal.textContent = String(Math.floor(state.score));
    levelVal.textContent = String(state.level);
}

const keys = new Set();
window.addEventListener("keydown", (e) => {
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());

    if (e.key.toLowerCase() === "p" && state.running) {
        togglePause();
    }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

function togglePause() {
    state.paused = !state.paused;
    pausedOverlay.classList.toggle("hidden", !state.paused);
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function dist2(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return dx*dx + dy*dy;
}

function spawnEnemy() {
    const cfg = levelConfig(state.level);
    if (state.enemies.length >= cfg.maxEnemies) return;

    // spawn at random edge
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    if (edge === 0) { x = Math.random() * canvas.width; y = -20; }
    else if (edge === 1) { x = canvas.width + 20; y = Math.random() * canvas.height; }
    else if (edge === 2) { x = Math.random() * canvas.width; y = canvas.height + 20; }
    else { x = -20; y = Math.random() * canvas.height; }

    state.enemies.push({
        x, y,
        r: 14,
        hp: cfg.enemyHp,
        speed: cfg.enemySpeed
    });
}

function shoot() {
    // simple projectile in facing direction
    const p = state.player;
    const mag = Math.hypot(p.facingX, p.facingY) || 1;
    const dirX = p.facingX / mag;
    const dirY = p.facingY / mag;

    state.projectiles.push({
        x: p.x + dirX * (p.r + 6),
        y: p.y + dirY * (p.r + 6),
        r: 5,
        vx: dirX * 520,
        vy: dirY * 520,
        life: 0.9
    });

    playSfx(520, 0.06, "square"); // attack sfx
}

let shootCooldown = 0;

function handleInput(dt) {
    const p = state.player;

    let mx = 0, my = 0;
    if (keys.has("w") || keys.has("arrowup")) my -= 1;
    if (keys.has("s") || keys.has("arrowdown")) my += 1;
    if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
    if (keys.has("d") || keys.has("arrowright")) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 0) {
        mx /= len; my /= len;
        p.facingX = mx; p.facingY = my;
    }

    p.x = clamp(p.x + mx * p.speed * dt, p.r, canvas.width - p.r);
    p.y = clamp(p.y + my * p.speed * dt, p.r, canvas.height - p.r);

    shootCooldown -= dt;
    if (keys.has(" ") && shootCooldown <= 0) {
        shootCooldown = 0.25;
        shoot();
    }
}

function updateProjectiles(dt) {
    for (const pr of state.projectiles) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
    }
    state.projectiles = state.projectiles.filter(pr =>
        pr.life > 0 &&
        pr.x > -30 && pr.x < canvas.width + 30 &&
        pr.y > -30 && pr.y < canvas.height + 30
    );
}

function updateEnemies(dt) {
    const p = state.player;

    for (const e of state.enemies) {
        // NPC behavior: chase player
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const mag = Math.hypot(dx, dy) || 1;
        e.x += (dx / mag) * e.speed * dt;
        e.y += (dy / mag) * e.speed * dt;
    }

    // Enemy contact damage (with cooldown)
    state.dmgCooldown -= dt;
    if (state.dmgCooldown <= 0) {
        for (const e of state.enemies) {
            const rr = (p.r + e.r);
            if (dist2(p.x, p.y, e.x, e.y) <= rr * rr) {
                p.hp -= 10;
                state.dmgCooldown = 0.5;
                playSfx(180, 0.08, "sawtooth"); // hit sfx
                break;
            }
        }
    }
}

function handleCollisions() {
    // Projectiles hit enemies
    for (const pr of state.projectiles) {
        for (const e of state.enemies) {
            const rr = pr.r + e.r;
            if (dist2(pr.x, pr.y, e.x, e.y) <= rr * rr) {
                pr.life = 0;
                e.hp -= 1;
                if (e.hp <= 0) {
                    state.score += 100;
                    playSfx(320, 0.06, "triangle"); // kill sfx
                    e.dead = true;
                }
            }
        }
    }
    state.enemies = state.enemies.filter(e => !e.dead);

    // Level progression: every 600 score, level up
    const newLevel = 1 + Math.floor(state.score / 600);
    state.level = clamp(newLevel, 1, 99);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // background grid
    ctx.globalAlpha = 0.15;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 40) {
        ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height);
    }
    for (let y = 0; y <= canvas.height; y += 40) {
        ctx.moveTo(0, y); ctx.lineTo(canvas.width, y);
    }
    ctx.strokeStyle = "#5b6b83";
    ctx.stroke();
    ctx.globalAlpha = 1;

    // player (knight) - circle + "shield" wedge
    const p = state.player;
    ctx.fillStyle = "#dfe6ee";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();

    // facing marker
    ctx.strokeStyle = "#2b5cff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.facingX * 22, p.y + p.facingY * 22);
    ctx.stroke();

    // enemies (monsters)
    for (const e of state.enemies) {
        ctx.fillStyle = "#ff6b6b";
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();

        // tiny hp bars if hp > 1
        if (e.hp > 1) {
            ctx.fillStyle = "#12141a";
            ctx.fillRect(e.x - 14, e.y - e.r - 10, 28, 5);
            ctx.fillStyle = "#ffb3b3";
            const w = (e.hp / levelConfig(state.level).enemyHp) * 28;
            ctx.fillRect(e.x - 14, e.y - e.r - 10, w, 5);
        }
    }

    // projectiles
    for (const pr of state.projectiles) {
        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Level info hint
    ctx.fillStyle = "rgba(233,237,241,0.85)";
    ctx.font = "14px system-ui";
    ctx.fillText(`${t("level")}: ${state.level}  |  ${t("score")}: ${Math.floor(state.score)}  |  ${t("health")}: ${Math.floor(p.hp)}`, 14, 22);
}

function gameOver() {
    state.running = false;
    cancelAnimationFrame(rafId);
    rafId = null;
    stopMusic();

    // show gameover screen
    document.getElementById("finalScore").textContent = String(Math.floor(state.score));
    document.getElementById("finalLevel").textContent = String(state.level);

    showScreen("gameover");
    // also load highscores
    hsPage = 1;
    loadHighscoresInto("hsTable", "hsPageInfo", hsPage);
}

function tick(ts) {
    if (!state.running) return;
    const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0);
    lastTs = ts;

    if (!state.paused) {
        state.timeAlive += dt;

        handleInput(dt);

        // spawn logic
        const cfg = levelConfig(state.level);
        state.spawnAcc += dt * cfg.spawnPerSec;
        while (state.spawnAcc >= 1) {
            state.spawnAcc -= 1;
            spawnEnemy();
        }

        updateProjectiles(dt);
        updateEnemies(dt);
        handleCollisions();

        // survive score small
        state.score += dt * 10;

        if (state.player.hp <= 0) {
            updateHud();
            draw();
            return gameOver();
        }

        updateHud();
    }

    draw();
    rafId = requestAnimationFrame(tick);
}

function startGame() {
    ensureAudio(); // init audio on user action
    startMusic();
    resetGame();
    showScreen("game");
    pausedOverlay.classList.add("hidden");
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
}

// ----------------- High scores UI (pagination + backend comms) -----------------
function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
        "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"
    }[c]));
}

function makeTable(rows) {
    const header = `
    <table class="table">
      <thead><tr>
        <th>#</th>
        <th>Name</th>
        <th>Score</th>
        <th>Level</th>
        <th>Date</th>
      </tr></thead><tbody>
  `;
    const body = rows.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${escapeHtml(r.playerName)}</td>
      <td>${r.score}</td>
      <td>${r.levelReached}</td>
      <td>${escapeHtml(r.createdAt)}</td>
    </tr>
  `).join("");
    return header + body + "</tbody></table>";
}

async function fetchHighscores(page, pageSize = 10) {
    const resp = await fetch(`/api/highscores?page=${page}&pageSize=${pageSize}`);
    if (!resp.ok) throw new Error("Failed");
    return resp.json();
}

async function loadHighscoresInto(tableElId, pageInfoElId, page) {
    const tableEl = document.getElementById(tableElId);
    const pageInfoEl = document.getElementById(pageInfoElId);
    try {
        const data = await fetchHighscores(page, 10);
        tableEl.innerHTML = makeTable(data.rows);
        const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
        pageInfoEl.textContent = `Page ${data.page} / ${totalPages}`;
    } catch {
        tableEl.innerHTML = `<div class="error">Failed to load scores</div>`;
        pageInfoEl.textContent = `Page ${page}`;
    }
}

let hsPage = 1;
let hsOnlyPage = 1;

// ----------------- Client-side validation (required!) -----------------
function validateName(name) {
    // 2..20, letters/numbers/space/_-
    return /^[\p{L}\p{N} _-]{2,20}$/u.test(String(name).trim());
}

async function submitScore() {
    const nameInput = document.getElementById("nameInput");
    const errEl = document.getElementById("submitError");
    const playerName = nameInput.value.trim();
    const score = Math.floor(state.score);
    const levelReached = state.level;

    // client validation
    if (!validateName(playerName)) {
        errEl.textContent = t("invalidName");
        errEl.classList.remove("hidden");
        return;
    }

    errEl.classList.add("hidden");

    try {
        const resp = await fetch("/api/highscores", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ playerName, score, levelReached })
        });

        if (!resp.ok) {
            const data = await resp.json().catch(() => ({}));
            errEl.textContent = data.error || t("submitFail");
            errEl.classList.remove("hidden");
            return;
        }

        errEl.textContent = t("submitOk");
        errEl.classList.remove("hidden");

        // reload highscores
        hsPage = 1;
        await loadHighscoresInto("hsTable", "hsPageInfo", hsPage);
    } catch {
        errEl.textContent = t("submitFail");
        errEl.classList.remove("hidden");
    }
}

// ----------------- Buttons / Navigation -----------------
document.getElementById("btnStart").addEventListener("click", () => startGame());
document.getElementById("btnQuit").addEventListener("click", () => {
    // quit -> title
    state.running = false;
    cancelAnimationFrame(rafId);
    rafId = null;
    stopMusic();
    showScreen("title");
});

document.getElementById("btnRestart").addEventListener("click", () => startGame());
document.getElementById("btnBackTitle").addEventListener("click", () => showScreen("title"));

document.getElementById("btnSubmitScore").addEventListener("click", () => submitScore());

document.getElementById("btnHighscores").addEventListener("click", async () => {
    showScreen("highscores");
    hsOnlyPage = 1;
    await loadHighscoresInto("hsOnlyTable", "hsOnlyPageInfo", hsOnlyPage);
});

document.getElementById("btnBackFromHS").addEventListener("click", () => showScreen("title"));

// Pagination buttons
document.getElementById("hsPrev").addEventListener("click", async () => {
    hsPage = Math.max(1, hsPage - 1);
    await loadHighscoresInto("hsTable", "hsPageInfo", hsPage);
});
document.getElementById("hsNext").addEventListener("click", async () => {
    hsPage += 1;
    await loadHighscoresInto("hsTable", "hsPageInfo", hsPage);
});

document.getElementById("hsOnlyPrev").addEventListener("click", async () => {
    hsOnlyPage = Math.max(1, hsOnlyPage - 1);
    await loadHighscoresInto("hsOnlyTable", "hsOnlyPageInfo", hsOnlyPage);
});
document.getElementById("hsOnlyNext").addEventListener("click", async () => {
    hsOnlyPage += 1;
    await loadHighscoresInto("hsOnlyTable", "hsOnlyPageInfo", hsOnlyPage);
});

// initial screen
showScreen("title");
