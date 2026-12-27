"use strict";

const sides = 20;
const stats = { agi: 3, int: 2, for: 1, cha: 0 };
const statNames = { agi: "Agilidade", int: "Inteligência", for: "Força", cha: "Presença" };
const scenes = {
  initial: {
    number: "01",
    location: "O litoral de Salmar",
    title: "A maré trouxe um presságio",
    text: "A lua se partiu sobre Salmar há três noites. Desde então, os sinos da cidade tocam sozinhos, sempre que a maré baixa. Você chega às ruínas de Véspera seguindo um mapa encharcado e uma promessa que talvez nunca devesse ter feito.",
    quote: "“Se ouvir seu nome vindo do mar, não responda.”",
    source: "— aviso rabiscado no mapa",
    choices: [
      ["ruinas", "Examinar as ruínas", "Procurar uma entrada antes que a maré suba."],
      ["mar", "Seguir os sinos", "Descer pela praia em direção ao som."],
      ["esperar", "Observar de longe", "Esperar e entender o que se move na névoa."]
    ]
  },
  ruins: {
    number: "02",
    location: "As ruínas de Véspera",
    title: "Uma porta sem fechadura",
    text: "Entre colunas comidas pelo sal, você encontra uma porta de pedra com uma cavidade no formato de lua crescente. Símbolos recentes brilham nas bordas. Atrás dela, algo bate três vezes — e espera.",
    quote: "A pedra está morna. O mar, lá embaixo, recua depressa demais.",
    source: "— as ruínas respiram",
    choices: [
      ["inspecionar", "Decifrar os símbolos", "Entender o que a porta espera de você."],
      ["abrir", "Forçar a passagem", "Usar a força antes que a maré volte."],
      ["responder", "Bater três vezes", "Devolver o chamado que veio de dentro."]
    ]
  },
  sea: {
    number: "02",
    location: "A praia das conchas negras",
    title: "O sino sob as ondas",
    text: "Cada passo pela areia molhada faz o toque ficar mais claro. A névoa se abre ao redor de uma escadaria que desce direto para o mar. No último degrau, uma luz dourada pisca sob a água, como se alguém segurasse uma lanterna.",
    quote: "Por um instante, a luz desenha seu rosto — embora esteja debaixo d’água.",
    source: "— um reflexo impossível",
    choices: [
      ["descer", "Descer os degraus", "A maré está baixa. Por enquanto."],
      ["chamar", "Chamar pela figura", "Descobrir se há alguém lá embaixo."],
      ["contornar", "Procurar outro caminho", "Seguir a falésia até a enseada."]
    ]
  },
  watch: {
    number: "02",
    location: "O alto da falésia",
    title: "A névoa tem olhos",
    text: "Você espera. A paciência recompensa: a névoa se move contra o vento, contornando as ruínas como uma criatura à procura de entrada. Por um segundo, dois pontos dourados se acendem dentro dela. Então a coisa sussurra seu nome.",
    quote: "O aviso no mapa volta à memória. Não responda.",
    source: "— mas ela já sabe que você está aqui",
    choices: [
      ["esconder", "Se esconder na falésia", "Deixar a névoa passar sem ser notado."],
      ["observar", "Estudar a criatura", "Descobrir o que ela evita."],
      ["confrontar", "Acender uma tocha", "Mostrar que você não teme a escuridão."]
    ]
  },
  door: {
    number: "03",
    location: "O limiar esquecido",
    title: "A porta respondeu",
    text: "A pedra se abre com um suspiro antigo. Uma escada espiral desce até uma câmara iluminada por cristais lunares. No centro, um pedestal vazio guarda a marca de algo que foi arrancado — e ainda deixa um rastro de luz.",
    quote: "Lá embaixo, um sino toca uma única vez.",
    source: "— a aventura continua",
    choices: [
      ["descer", "Descer até a câmara", "Seguir o rastro de luz."],
      ["examinar", "Examinar o pedestal", "Procurar pistas antes de avançar."],
      ["voltar", "Recuar e se preparar", "Nem toda coragem precisa ser imediata."]
    ]
  }
};

const $ = (selector) => document.querySelector(selector);
const canvas = $("#dice-canvas");
const context = canvas.getContext("2d");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const storageKey = "vigilia-rpg-session-v1";
let sceneId = "initial";
let journal = [];
let currentRoll = null;
let rolling = false;
let angleX = -0.5;
let angleY = 0.6;
let animationFrame = 0;
let toastTimer;

const phi = (1 + Math.sqrt(5)) / 2;
const vertices = [
  [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
  [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
  [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
];
const faces = [];
for (let a = 0; a < vertices.length; a++) {
  for (let b = a + 1; b < vertices.length; b++) {
    for (let c = b + 1; c < vertices.length; c++) {
      const distances = [
        distance(vertices[a], vertices[b]),
        distance(vertices[b], vertices[c]),
        distance(vertices[c], vertices[a])
      ];
      if (distances.every((value) => Math.abs(value - 2) < 0.001)) faces.push([a, b, c]);
    }
  }
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function rotate(point, x, y, z) {
  let [px, py, pz] = point;
  let nextY = py * Math.cos(x) - pz * Math.sin(x);
  let nextZ = py * Math.sin(x) + pz * Math.cos(x);
  [py, pz] = [nextY, nextZ];
  let nextX = px * Math.cos(y) + pz * Math.sin(y);
  nextZ = -px * Math.sin(y) + pz * Math.cos(y);
  [px, pz] = [nextX, nextZ];
  nextX = px * Math.cos(z) - py * Math.sin(z);
  nextY = px * Math.sin(z) + py * Math.cos(z);
  return [nextX, nextY, pz];
}

function drawDie() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  const scale = Math.min(width, height) * 0.35;
  const rotated = vertices.map((vertex) => rotate(vertex, angleX, angleY, Math.sin(angleY * 0.63) * 0.26));
  const projected = rotated.map(([x, y, z]) => {
    const perspective = 3.8 / (3.8 - z * 0.38);
    return [width / 2 + x * scale * perspective, height / 2 + y * scale * perspective, z];
  });
  const orderedFaces = faces.map((face, index) => {
    const points = face.map((vertex) => projected[vertex]);
    const depth = points.reduce((sum, point) => sum + point[2], 0) / 3;
    return { points, depth, index };
  }).sort((a, b) => a.depth - b.depth);

  for (const { points, depth, index } of orderedFaces) {
    const [a, b, c] = points;
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const light = Math.max(0, Math.min(1, (depth + 1.7) / 3.4));
    const shade = Math.round(63 + light * 62);
    const gradient = context.createLinearGradient(a[0], a[1], c[0], c[1]);
    gradient.addColorStop(0, `rgb(${shade + 13}, ${shade}, ${shade - 27})`);
    gradient.addColorStop(1, `rgb(${shade - 11}, ${shade - 18}, ${shade - 38})`);
    context.beginPath();
    context.moveTo(a[0], a[1]);
    context.lineTo(b[0], b[1]);
    context.lineTo(c[0], c[1]);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
    context.strokeStyle = `rgba(246, 215, 160, ${0.23 + light * 0.26})`;
    context.lineWidth = 1;
    context.stroke();
    if (depth > -0.48) {
      context.fillStyle = `rgba(255, 237, 199, ${0.62 + light * 0.32})`;
      context.font = "600 9px DM Sans, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(index + 1), cx, cy);
    }
  }
}

function idleAnimation() {
  if (!rolling) {
    angleY += 0.0012;
    angleX += 0.00055;
    drawDie();
  }
  animationFrame = window.requestAnimationFrame(idleAnimation);
}

function drawResize() {
  window.cancelAnimationFrame(animationFrame);
  animationFrame = window.requestAnimationFrame(idleAnimation);
}

function setScene(id) {
  const scene = scenes[id];
  if (!scene) return;
  sceneId = id;
  $("#scene-number").textContent = scene.number;
  $("#scene-location").textContent = scene.location;
  $("#story-title").textContent = scene.title;
  $("#story-text").textContent = scene.text;
  $("#story-quote").replaceChildren(document.createTextNode(scene.quote + " "));
  const source = document.createElement("span");
  source.textContent = scene.source;
  $("#story-quote").append(source);
  const choices = $("#choices");
  choices.replaceChildren();
  scene.choices.forEach(([key, title, description], index) => {
    const button = document.createElement("button");
    button.className = "choice-card";
    button.dataset.choice = key;
    const number = document.createElement("span");
    number.className = "choice-number";
    number.textContent = String(index + 1).padStart(2, "0");
    const copy = document.createElement("span");
    copy.className = "choice-copy";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const small = document.createElement("small");
    small.textContent = description;
    copy.append(strong, small);
    const arrow = document.createElement("span");
    arrow.className = "choice-arrow";
    arrow.textContent = "↗";
    button.append(number, copy, arrow);
    choices.append(button);
  });
  $("#story-time").textContent = id === "initial" ? "AGORA" : "HÁ POUCO";
  saveSession();
}

function chooseAction(key, title) {
  const next = {
    ruinas: "ruins", abrir: "door", inspecionar: "door", responder: "door",
    mar: "sea", descer: "door", chamar: "sea", contornar: "ruins",
    esperar: "watch", observar: "watch", esconder: "ruins", confrontar: "sea",
    examinar: "door", voltar: "initial"
  }[key] || (sceneId === "initial" ? "ruins" : "door");
  const note = `${title}: você se aproxima do desconhecido.`;
  addJournal(note);
  setScene(next);
  showToast(note);
}

function addJournal(text) {
  journal.unshift({ text, time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) });
  journal = journal.slice(0, 4);
  renderJournal();
  saveSession();
}

function renderJournal() {
  $("#journal-count").textContent = String(journal.length);
  const entry = $("#journal-entry");
  entry.replaceChildren();
  if (!journal.length) {
    const icon = document.createElement("span");
    icon.className = "journal-icon";
    icon.textContent = "✧";
    const text = document.createElement("p");
    text.textContent = "Sua história começa quando você der o primeiro passo.";
    entry.append(icon, text);
    return;
  }
  journal.slice(0, 2).forEach(({ text: note, time }) => {
    const row = document.createElement("div");
    row.className = "journal-entry";
    const icon = document.createElement("span");
    icon.className = "journal-icon";
    icon.textContent = "✧";
    const text = document.createElement("p");
    text.textContent = `${time} · ${note}`;
    row.append(icon, text);
    entry.append(row);
  });
}

function rollDie() {
  if (rolling) return;
  const selectedStat = $("#stat-select").value;
  const modifier = stats[selectedStat];
  const action = $("#action-input").value.trim();
  const target = action ? 13 : 12;
  const randomLimit = Math.floor(0x100000000 / sides) * sides;
  let randomValue;
  do {
    randomValue = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (randomValue >= randomLimit);
  const rawRoll = randomValue % sides + 1;
  const total = rawRoll + modifier;
  const success = rawRoll === sides || (rawRoll !== 1 && total >= target);
  currentRoll = { rawRoll, total, modifier, selectedStat, action, success, target };
  rolling = true;
  $("#roll-button").disabled = true;
  $("#roll-result").classList.remove("visible");
  $("#dice-caption").textContent = action ? "O destino responde à sua tentativa..." : "O destino está em movimento...";
  const startX = angleX;
  const startY = angleY;
  const duration = prefersReducedMotion ? 250 : 1550;
  const started = performance.now();
  function tumble(now) {
    const progress = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    angleX = startX + eased * 15.5;
    angleY = startY + eased * 20.2;
    drawDie();
    if (progress < 1) {
      animationFrame = window.requestAnimationFrame(tumble);
    } else {
      finishRoll(currentRoll);
    }
  }
  window.requestAnimationFrame(tumble);
}

function finishRoll(result) {
  rolling = false;
  $("#roll-button").disabled = false;
  $("#roll-result").textContent = String(result.rawRoll);
  $("#roll-result").classList.add("visible");
  const label = result.rawRoll === 20 ? "Sucesso crítico!" : result.rawRoll === 1 ? "Falha crítica." : result.success ? "Sucesso!" : "Quase — não desta vez.";
  $("#dice-caption").textContent = `${label} ${result.rawRoll} + ${result.modifier} = ${result.total}`;
  $("#last-roll").innerHTML = `<span class="roll-dot"></span><span><b style="color:#d2c08f">${result.rawRoll} + ${result.modifier} = ${result.total}</b> · ${escapeHTML(statNames[result.selectedStat])}</span>`;
  const description = result.action || "Seu teste";
  const outcome = result.success
    ? `${description}: sucesso — o d20 mostra ${result.rawRoll}, total ${result.total}. O caminho se revela.`
    : `${description}: o d20 mostra ${result.rawRoll}, total ${result.total}. Você percebe o perigo a tempo, mas algo muda.`;
  addJournal(outcome);
  $("#action-input").value = "";
  showToast(label);
  setTimeout(() => $("#roll-result").classList.remove("visible"), 2100);
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}

function saveSession() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ sceneId, journal }));
  } catch (error) {
    console.warn("Não foi possível salvar a sessão neste navegador.", error);
  }
}

function restoreSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && scenes[saved.sceneId] && Array.isArray(saved.journal)) {
      journal = saved.journal.filter((entry) => entry && typeof entry.text === "string" && typeof entry.time === "string").slice(0, 4);
      setScene(saved.sceneId);
      renderJournal();
    }
  } catch (error) {
    console.warn("A sessão salva não pôde ser recuperada.", error);
  }
}

$("#roll-button").addEventListener("click", rollDie);
$("#action-form").addEventListener("submit", (event) => {
  event.preventDefault();
  rollDie();
});
$("#choices").addEventListener("click", (event) => {
  const button = event.target.closest("[data-choice]");
  if (!button) return;
  const title = button.querySelector("strong").textContent;
  chooseAction(button.dataset.choice, title);
});
$("#reset-button").addEventListener("click", () => {
  if (rolling) return showToast("Espere a rolagem terminar para recomeçar.");
  if (!window.confirm("Recomeçar a aventura? Seu diário desta sessão será apagado.")) return;
  journal = [];
  setScene("initial");
  renderJournal();
  $("#roll-result").classList.remove("visible");
  $("#dice-caption").textContent = "Um teste aguarda sua coragem.";
  $("#last-roll").innerHTML = '<span class="roll-dot"></span><span>Aguardando sua primeira rolagem</span>';
  saveSession();
});
$("#edit-character").addEventListener("click", () => {
  const current = $("#hero-name").textContent;
  const next = window.prompt("Como se chama sua personagem?", current);
  if (next === null) return;
  const name = next.trim().slice(0, 24);
  if (!name) return showToast("O nome precisa ter pelo menos uma letra.");
  $("#hero-name").textContent = name;
  try {
    localStorage.setItem("vigilia-rpg-hero-name", name);
  } catch (error) {
    console.warn("Não foi possível salvar o nome neste navegador.", error);
  }
});
$("#diary-nav").addEventListener("click", () => {
  $("#journal-card").scrollIntoView({ behavior: prefersReducedMotion ? "instant" : "smooth", block: "center" });
});
$("#character-nav").addEventListener("click", () => {
  $("#character-card").scrollIntoView({ behavior: prefersReducedMotion ? "instant" : "smooth", block: "center" });
});
window.addEventListener("resize", drawResize);

try {
  const savedName = localStorage.getItem("vigilia-rpg-hero-name");
  if (savedName) $("#hero-name").textContent = savedName;
} catch (error) {
  console.warn("Não foi possível carregar o nome salvo.", error);
}
restoreSession();
drawDie();
idleAnimation();
