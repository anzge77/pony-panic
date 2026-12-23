// =====================================================
//  Pony Panic!  –  ein kleines Tipp-Spiel
// =====================================================

// ---------- Einstellungen (hier kannst du herumspielen!) ----------
const GAME_SECONDS = 30;          // Dauer einer Runde
const HIGHSCORE_KEY = "ponyPanicHighscore";

// Die Gegenstände: Bild, Punkte und wie oft sie vorkommen (weight)
const ITEMS = [
  { emoji: "🥕", points: 10,  weight: 50 },
  { emoji: "🍎", points: 20,  weight: 25 },
  { emoji: "💩", points: -10, weight: 25 },
];

// Lustige Sprüche auf Schweizerdeutsch
const SAYINGS = {
  carrot: ["Mmmh, Rüebli!", "Fein, fein!", "Mampf mampf!", "Meh devo!", "Knusper-Rüebli!"],
  apple:  ["Öpfel-Party!", "Hammer, en Öpfel!", "Uuh, wie saftig!", "Mega guet!", "Jöö, en Öpfel!"],
  poop:   ["Wäh, e Rossbolle!", "Igitt, gopf!", "Pfui Tüüfel!", "Das isch nöd zum Ässe!", "Gruusig!"],
  missed: ["Hoppla, z'langsam!", "Wo isch es hii?", "Weg isch es!"],
  start:  ["Hopp, los gaht's!", "Ich ha Hunger!", "Gib Gas!"],
  hurry:  ["Schnell, schnell!", "Nur no chli Ziit!", "Hopp hopp!"],
};

const END_COMMENTS = [
  { min: 400, emoji: "🦄", text: "Du bisch e Legände! Sogar es Einhorn wär neidisch!" },
  { min: 250, emoji: "🤩", text: "Wow, huere starch! S'Pony isch kugelrund!" },
  { min: 150, emoji: "😄", text: "Super gmacht! S'Pony isch zfride." },
  { min: 50,  emoji: "🙂", text: "Nöd schlächt! Aber s'Pony hät no Hunger." },
  { min: 1,   emoji: "😅", text: "Das chasch besser! Nöd so vill Rossbolle tippe!" },
  { min: -Infinity, emoji: "🙈", text: "Oje... s'Pony isch hässig. Nomal probiere!" },
];

// ---------- Elemente aus der HTML-Seite holen ----------
const field          = document.getElementById("field");
const scoreEl        = document.getElementById("score");
const timeEl         = document.getElementById("time");
const timeBox        = document.getElementById("time-box");
const hsHud          = document.getElementById("highscore-hud");
const hsStart        = document.getElementById("highscore-start");
const hsEnd          = document.getElementById("highscore-end");
const bubble         = document.getElementById("bubble");
const pony           = document.getElementById("pony");
const startScreen    = document.getElementById("start-screen");
const endScreen      = document.getElementById("end-screen");
const finalScoreEl   = document.getElementById("final-score");
const newRecordEl    = document.getElementById("new-record");
const endCommentEl   = document.getElementById("end-comment");
const endEmojiEl     = document.getElementById("end-emoji");

// ---------- Spielzustand ----------
let score = 0;
let timeLeft = GAME_SECONDS;
let running = false;
let endTime = 0;
let timerId = null;
let spawnId = null;
let hurrySaid = false;
let highscore = loadHighscore();

showHighscore();

// =====================================================
//  Highscore speichern / laden (im Browser, lokal)
// =====================================================
function loadHighscore() {
  try {
    return parseInt(localStorage.getItem(HIGHSCORE_KEY), 10) || 0;
  } catch (e) {
    return 0; // falls der Browser Speichern verbietet
  }
}

function saveHighscore(value) {
  try {
    localStorage.setItem(HIGHSCORE_KEY, String(value));
  } catch (e) {
    /* nicht schlimm, dann wird halt nicht gespeichert */
  }
}

function showHighscore() {
  hsHud.textContent = highscore;
  hsStart.textContent = highscore;
  hsEnd.textContent = highscore;
}

// =====================================================
//  Soundeffekte (werden mit dem Browser selbst erzeugt,
//  darum braucht es keine Sounddateien und kein Internet)
// =====================================================
let audio = null;

function initAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audio = new AC();
  }
  if (audio && audio.state === "suspended") audio.resume();
}

// Spielt einen kurzen Ton. type: "sine", "square", "triangle", "sawtooth"
function tone(freqStart, freqEnd, duration, type = "sine", volume = 0.2, delay = 0) {
  if (!audio) return;
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

const sounds = {
  carrot() { tone(500, 900, 0.12, "triangle"); },
  apple()  { tone(600, 1200, 0.1, "triangle"); tone(900, 1600, 0.12, "triangle", 0.2, 0.08); },
  poop()   { tone(220, 70, 0.35, "sawtooth", 0.15); },
  start()  { [523, 659, 784].forEach((f, i) => tone(f, f, 0.15, "square", 0.08, i * 0.12)); },
  tick()   { tone(1000, 1000, 0.05, "square", 0.05); },
  end()    {
    // kleines Pferde-Wiehern
    tone(700, 1100, 0.15, "sawtooth", 0.08);
    tone(1100, 600, 0.15, "sawtooth", 0.08, 0.15);
    tone(900, 500, 0.15, "sawtooth", 0.08, 0.3);
    tone(700, 300, 0.3, "sawtooth", 0.08, 0.45);
  },
  record() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, "triangle", 0.15, 0.8 + i * 0.12)); },
};

// =====================================================
//  Hilfsfunktionen
// =====================================================
function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function pickItem() {
  // Je höher der Punktestand, desto mehr Rossbolle – das macht's spannender!
  const extraPoop = Math.min(15, Math.floor(Math.max(score, 0) / 30));
  const list = ITEMS.map(it => ({
    ...it,
    weight: it.points < 0 ? it.weight + extraPoop : it.weight,
  }));
  const total = list.reduce((sum, it) => sum + it.weight, 0);
  let r = Math.random() * total;
  for (const it of list) {
    r -= it.weight;
    if (r < 0) return it;
  }
  return list[0];
}

// Wartezeit bis zum nächsten Gegenstand: mehr Punkte = schneller
function spawnDelay() {
  const s = Math.max(score, 0);
  return Math.max(300, 900 - s * 2);   // von 900 ms runter bis 300 ms
}

// Wie lange ein Gegenstand sichtbar bleibt
function itemLifetime() {
  const s = Math.max(score, 0);
  return Math.max(1100, 2200 - s * 3); // von 2.2 s runter bis 1.1 s
}

function say(text) {
  bubble.textContent = text;
  bubble.classList.remove("pop");
  void bubble.offsetWidth; // Trick, damit die Animation neu startet
  bubble.classList.add("pop");
}

function ponyReact(cls) {
  pony.classList.remove("happy", "yuck");
  void pony.offsetWidth;
  pony.classList.add(cls);
}

function updateScore(delta) {
  score += delta;
  scoreEl.textContent = score;
}

function showPoints(x, y, points) {
  const el = document.createElement("div");
  el.className = "points " + (points > 0 ? "plus" : "minus");
  el.textContent = (points > 0 ? "+" : "") + points;
  el.style.left = x + "px";
  el.style.top = y + "px";
  field.appendChild(el);
  setTimeout(() => el.remove(), 800);
}

// =====================================================
//  Gegenstände erscheinen lassen
// =====================================================
const ITEM_SIZE = 76;

function spawnItem() {
  if (!running) return;

  const w = field.clientWidth - ITEM_SIZE;
  const h = field.clientHeight - ITEM_SIZE;
  if (w > 0 && h > 0) {
    const data = pickItem();
    const pos = findFreeSpot(w, h);

    const el = document.createElement("div");
    el.className = "item";
    el.textContent = data.emoji;
    el.style.left = pos.x + "px";
    el.style.top = pos.y + "px";

    // Antippen (pointerdown reagiert sofort, auch auf dem Handy)
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      catchItem(el, data, pos);
    });

    // Nach einer Weile verschwindet der Gegenstand von selbst
    el.removeTimer = setTimeout(() => {
      el.classList.add("fading");
      setTimeout(() => el.remove(), 300);
      if (data.points > 0 && running && Math.random() < 0.3) say(randomFrom(SAYINGS.missed));
    }, itemLifetime());

    field.appendChild(el);
  }

  // Nächsten Gegenstand planen
  spawnId = setTimeout(spawnItem, spawnDelay());
}

// Sucht einen Platz, der nicht genau auf einem anderen Gegenstand liegt
function findFreeSpot(w, h) {
  const others = [...field.querySelectorAll(".item:not(.fading):not(.caught)")].map(el => ({
    x: parseFloat(el.style.left),
    y: parseFloat(el.style.top),
  }));
  let best = { x: Math.random() * w, y: Math.random() * h };
  for (let i = 0; i < 10; i++) {
    const p = { x: Math.random() * w, y: Math.random() * h };
    const free = others.every(o => Math.abs(o.x - p.x) > ITEM_SIZE || Math.abs(o.y - p.y) > ITEM_SIZE);
    if (free) return p;
    best = p;
  }
  return best;
}

function catchItem(el, data, pos) {
  if (!running || el.classList.contains("caught")) return;
  clearTimeout(el.removeTimer);
  el.classList.add("caught");
  setTimeout(() => el.remove(), 300);

  updateScore(data.points);
  showPoints(pos.x + 10, pos.y, data.points);

  if (data.points < 0) {
    sounds.poop();
    ponyReact("yuck");
    say(randomFrom(SAYINGS.poop));
    if (navigator.vibrate) navigator.vibrate(120); // Handy vibriert kurz
  } else if (data.points >= 20) {
    sounds.apple();
    ponyReact("happy");
    say(randomFrom(SAYINGS.apple));
  } else {
    sounds.carrot();
    ponyReact("happy");
    say(randomFrom(SAYINGS.carrot));
  }
}

// =====================================================
//  Spielablauf: Start, Timer, Ende
// =====================================================
function startGame() {
  initAudio();
  sounds.start();

  // alles zurücksetzen
  score = 0;
  timeLeft = GAME_SECONDS;
  hurrySaid = false;
  scoreEl.textContent = "0";
  timeEl.textContent = GAME_SECONDS;
  timeBox.classList.remove("hurry");
  field.innerHTML = "";

  startScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  say(randomFrom(SAYINGS.start));

  running = true;
  endTime = Date.now() + GAME_SECONDS * 1000;
  timerId = setInterval(updateTimer, 100);
  spawnId = setTimeout(spawnItem, 400);
}

function updateTimer() {
  const newTime = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  if (newTime !== timeLeft) {
    timeLeft = newTime;
    timeEl.textContent = timeLeft;
    if (timeLeft <= 5 && timeLeft > 0) {
      timeBox.classList.add("hurry");
      sounds.tick();
      if (!hurrySaid) { say(randomFrom(SAYINGS.hurry)); hurrySaid = true; }
    }
  }
  if (timeLeft <= 0) endGame();
}

function endGame() {
  running = false;
  clearInterval(timerId);
  clearTimeout(spawnId);
  timeBox.classList.remove("hurry");

  // übrige Gegenstände wegräumen
  field.querySelectorAll(".item").forEach(el => {
    clearTimeout(el.removeTimer);
    el.remove();
  });

  // Highscore prüfen
  const isRecord = score > highscore;
  if (isRecord) {
    highscore = score;
    saveHighscore(highscore);
  }
  showHighscore();

  // Endbildschirm füllen
  const comment = END_COMMENTS.find(c => score >= c.min);
  finalScoreEl.textContent = score;
  endEmojiEl.textContent = comment.emoji;
  endCommentEl.textContent = comment.text;
  newRecordEl.classList.toggle("hidden", !isRecord);
  say(isRecord ? "Rekord! Juhuuu!" : "Puh, fertig!");

  sounds.end();
  if (isRecord) sounds.record();

  endScreen.classList.remove("hidden");
}

// ---------- Buttons verbinden ----------
document.getElementById("start-btn").addEventListener("click", startGame);
document.getElementById("again-btn").addEventListener("click", startGame);
