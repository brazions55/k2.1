const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const startScreen = document.getElementById("startScreen");
const startButton = document.getElementById("startButton");
const statusEl = document.getElementById("status");

let hands;
let camera;
let messageUntil = 0;
let crackUntil = 0;
let lastCrackTime = 0;
let lastResetTime = 0;
let lastGameStartTime = 0;
let previousBothFists = false;
let cracks = [];
let gameActive = false;
let gameScore = 0;
let gameCircle = null;
let gameMessageUntil = 0;
let confetti = [];
let sparks = [];
let openPalmStartedAt = 0;
let oneFistStartedAt = 0;
let houseCooldownUntil = 0;

const CONFETTI_COLORS = [
  "#ff3c50",
  "#50dcff",
  "#3cff8c",
  "#fff028",
  "#ff50dc",
  "#b450ff",
  "#ff9628",
  "#ffffff",
];

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function fingerStates(lm) {
  return {
    thumb: dist(lm[4], lm[9]) > dist(lm[3], lm[9]),
    index: lm[8].y < lm[6].y,
    middle: lm[12].y < lm[10].y,
    ring: lm[16].y < lm[14].y,
    pinky: lm[20].y < lm[18].y,
  };
}

function openCount(lm) {
  return Object.values(fingerStates(lm)).filter(Boolean).length;
}

function isOpenHand(lm) {
  return openCount(lm) >= 4;
}

function isFist(lm) {
  return openCount(lm) <= 1;
}

function isMiddleFinger(lm) {
  const s = fingerStates(lm);
  return s.middle && lm[8].y > lm[7].y && lm[16].y > lm[15].y && lm[20].y > lm[19].y;
}

function isHouseGesture(landmarks) {
  if (landmarks.length < 2) return false;

  const h1 = landmarks[0];
  const h2 = landmarks[1];
  const indexTipsClose = dist(h1[8], h2[8]) < 0.13;
  const thumbsApart = dist(h1[4], h2[4]) > 0.16;
  const wristsApart = dist(h1[0], h2[0]) > 0.20;

  return indexTipsClose && thumbsApart && wristsApart;
}

function toScreen(p) {
  return { x: p.x * canvas.width, y: p.y * canvas.height };
}

function resetAll(now) {
  messageUntil = 0;
  crackUntil = 0;
  lastResetTime = now;
  previousBothFists = false;
  cracks = [];
  confetti = [];
  sparks = [];
  gameActive = false;
  gameScore = 0;
  gameCircle = null;
  gameMessageUntil = 0;
  openPalmStartedAt = 0;
  oneFistStartedAt = 0;
}

function makeCircle() {
  const r = 24;
  const margin = r + 30;
  return {
    x: margin + Math.random() * Math.max(1, canvas.width - margin * 2),
    y: margin + Math.random() * Math.max(1, canvas.height - margin * 2),
    r,
  };
}

function startGame(now) {
  gameActive = true;
  gameScore = 0;
  gameCircle = makeCircle();
  gameMessageUntil = 0;
  lastGameStartTime = now;
}

function makeCracks() {
  const lines = [];
  const cx = canvas.width * (0.35 + Math.random() * 0.3);
  const cy = canvas.height * (0.3 + Math.random() * 0.3);

  for (let i = 0; i < 18; i++) {
    const angle = Math.random() * Math.PI * 2;
    const length = 80 + Math.random() * 180;
    const x2 = cx + Math.cos(angle) * length;
    const y2 = cy + Math.sin(angle) * length;
    lines.push([cx, cy, x2, y2]);
  }

  return lines;
}

function addConfetti() {
  confetti = [];

  for (let i = 0; i < 260; i++) {
    confetti.push({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height,
      vx: -7 + Math.random() * 14,
      vy: 3 + Math.random() * 10,
      w: 8 + Math.random() * 18,
      h: 4 + Math.random() * 12,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: -0.25 + Math.random() * 0.5,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    });
  }
}

function addSpark(x, y, blue) {
  sparks.push({
    x,
    y,
    vx: -4 + Math.random() * 8,
    vy: -8 + Math.random() * 7,
    life: 350 + Math.random() * 500,
    age: 0,
    size: 3 + Math.random() * 7,
    blue,
  });
}

function addOpenHandFire(lm) {
  for (const i of [4, 8, 12, 16, 20]) {
    const p = toScreen(lm[i]);
    for (let j = 0; j < 3; j++) {
      addSpark(p.x + -5 + Math.random() * 10, p.y + -5 + Math.random() * 10, true);
    }
  }
}

function addFistFire(lm) {
  const p = toScreen(lm[9]);
  for (let i = 0; i < 9; i++) {
    addSpark(p.x + -25 + Math.random() * 50, p.y + -25 + Math.random() * 50, false);
  }
}

function updateGame(landmarks, now) {
  if (!gameActive || !gameCircle) return;

  for (const lm of landmarks) {
    for (const i of [4, 8, 12, 16, 20]) {
      const p = toScreen(lm[i]);
      if (Math.hypot(p.x - gameCircle.x, p.y - gameCircle.y) <= gameCircle.r + 12) {
        gameScore += 1;
        if (gameScore >= 5) {
          gameActive = false;
          gameCircle = null;
          gameMessageUntil = now + 3500;
        } else {
          gameCircle = makeCircle();
        }
        return;
      }
    }
  }
}

function drawHand(lm) {
  ctx.strokeStyle = "rgb(80, 220, 255)";
  ctx.lineWidth = 3;
  for (const [a, b] of CONNECTIONS) {
    const pa = toScreen(lm[a]);
    const pb = toScreen(lm[b]);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  ctx.fillStyle = "white";
  for (const point of lm) {
    const p = toScreen(point);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCracks() {
  for (const [x1, y1, x2, y2] of cracks) {
    ctx.strokeStyle = "rgb(230, 245, 255)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = "rgb(40, 45, 60)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawConfetti() {
  if (confetti.length === 0) return;

  ctx.save();
  ctx.fillStyle = "rgba(20, 10, 45, 0.18)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const c of confetti) {
    c.x += c.vx + Math.sin(performance.now() * 0.008 + c.y * 0.02) * 2.5;
    c.y += c.vy;
    c.vy += 0.1;
    c.vx *= 0.985;
    c.rot += c.rotSpeed;

    if (c.y > canvas.height + 40) {
      c.y = -120 + Math.random() * 110;
      c.x = Math.random() * canvas.width;
      c.vx = -7 + Math.random() * 14;
      c.vy = 3 + Math.random() * 10;
    }

    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  ctx.restore();
}

function drawSparks() {
  const dt = 16.7;

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.22;

    const t = 1 - s.age / s.life;
    if (t <= 0) {
      sparks.splice(i, 1);
      continue;
    }

    const r = Math.max(1, s.size * t);
    ctx.fillStyle = s.blue ? "rgb(80, 220, 255)" : "rgb(255, 160, 40)";
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSmallText(text, x, y) {
  ctx.font = "bold 28px Arial";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "black";
  ctx.fillStyle = "white";
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawCenterText(text, size, color) {
  ctx.font = `bold ${size}px Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "black";
  ctx.fillStyle = color;
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  ctx.textAlign = "left";
}

function drawGame() {
  if (!gameActive || !gameCircle) return;
  ctx.fillStyle = "red";
  ctx.beginPath();
  ctx.arc(gameCircle.x, gameCircle.y, gameCircle.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  ctx.stroke();
  drawSmallText(`score ${gameScore}/5`, 40, 110);
}

function onResults(results) {
  const now = performance.now();
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(results.image, -canvas.width, 0, canvas.width, canvas.height);
  ctx.restore();

  const landmarks = results.multiHandLandmarks || [];
  let openHands = 0;
  let fists = 0;

  for (const lm of landmarks) {
    for (const p of lm) p.x = 1 - p.x;
    drawHand(lm);
    if (isOpenHand(lm)) {
      openHands += 1;
      addOpenHandFire(lm);
    }
    if (isFist(lm)) {
      fists += 1;
      addFistFire(lm);
    }
    if (isMiddleFinger(lm) && now - lastCrackTime > 1000) {
      cracks = makeCracks();
      crackUntil = now + 2500;
      lastCrackTime = now;
    }
  }

  const oneOpenPalm = landmarks.length === 1 && openHands === 1 && fists === 0;
  const oneFist = landmarks.length === 1 && fists === 1;

  if (oneOpenPalm) {
    if (openPalmStartedAt === 0) openPalmStartedAt = now;
    if (now - openPalmStartedAt > 850 && now - lastResetTime > 1200) {
      resetAll(now);
    }
  } else {
    openPalmStartedAt = 0;
  }

  if (oneFist) {
    if (oneFistStartedAt === 0) oneFistStartedAt = now;
    if (now - oneFistStartedAt > 450 && !gameActive && now - lastGameStartTime > 1200 && now > gameMessageUntil) {
      startGame(now);
    }
  } else {
    oneFistStartedAt = 0;
  }

  if (landmarks.length >= 2 && fists >= 2 && !previousBothFists) {
    messageUntil = now + 3000;
    previousBothFists = true;
  }
  if (!(landmarks.length >= 2 && fists >= 2)) previousBothFists = false;

  if (isHouseGesture(landmarks) && now > houseCooldownUntil) {
    addConfetti();
    messageUntil = now + 3500;
    houseCooldownUntil = now + 4500;
  }

  updateGame(landmarks, now);

  drawConfetti();
  drawSparks();
  if (now < crackUntil) drawCracks();
  drawGame();
  if (now < messageUntil) drawCenterText("happy birthday krishnaa", 64, "rgb(255, 240, 80)");
  if (now < gameMessageUntil) drawCenterText("CONGRATS U R OLDER", 58, "white");
  drawSmallText(`${landmarks.length} hands detected`, 40, 60);
}

async function startApp() {
  statusEl.textContent = "Starting camera...";
  hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });
  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });
  hands.onResults(onResults);

  camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video });
    },
    width: 1280,
    height: 720,
  });

  await camera.start();
  startScreen.classList.add("hidden");
  statusEl.textContent = "Camera running";
}

startButton.addEventListener("click", () => {
  startApp().catch((err) => {
    statusEl.textContent = "Camera failed. Check browser permission.";
    console.error(err);
  });
});
