"use strict";

const sides = 20;
const classes = {
  pilot: { name: "Piloto", role: "Manobras e reflexos", stats: { agi: 3, int: 1, for: 0, cha: 1 } },
  engineer: { name: "Engenheira", role: "Ciência e reparos", stats: { agi: 1, int: 3, for: 1, cha: 0 } },
  psion: { name: "Psíquica", role: "Mente e sinais", stats: { agi: 0, int: 2, for: 0, cha: 3 } },
  guardian: { name: "Guardiã", role: "Combate e proteção", stats: { agi: 1, int: 0, for: 3, cha: 1 } }
};
const statNames = { agi: "Agilidade", int: "Inteligência", for: "Força", cha: "Presença" };
const statAbbreviations = { agi: "AGI", int: "INT", for: "FOR", cha: "PRE" };
const scenes = {
  initial: {
    number: "01",
    location: "Órbita de Nix",
    title: "O sinal que veio do vazio",
    text: "Há seis horas, a estação Nix-9 desapareceu dos mapas. Agora ela transmite uma mensagem impossível: seu próprio pedido de socorro, enviado daqui a 19 minutos. A bordo da nave Andorinha, vocês são a única tripulação ao alcance.",
    quote: "“Se a voz no rádio souber seu nome, corte a transmissão.”",
    source: "— protocolo de contato desconhecido",
    choices: [
      ["scan", "Rastrear o sinal", "Triangular a transmissão antes que ela suma."],
      ["approach", "Aproximar da estação", "Confiar nos motores e seguir direto ao alvo."],
      ["reply", "Responder ao chamado", "Descobrir quem — ou o que — está do outro lado."]
    ]
  },
  signal: {
    number: "02",
    location: "Perímetro de Nix-9",
    title: "A estação que não existe",
    text: "Nix-9 aparece à frente, girando devagar. As luzes estão acesas, mas as janelas mostram um céu estrelado diferente do lado de fora. O sinal vem do módulo médico. Na gravação, sua própria voz pede que vocês não atraquem.",
    quote: "O relógio da nave marca 19 minutos até o impacto. A gravação diz 18.",
    source: "— uma contagem regressiva impossível",
    choices: [
      ["dock", "Acoplar no módulo médico", "Entrar na estação e investigar o sinal."],
      ["scanstation", "Escanear o casco", "Procurar energia, vida ou algo escondido."],
      ["evade", "Manter distância", "Ganhar tempo e calcular uma rota segura."]
    ]
  },
  station: {
    number: "03",
    location: "Interior da Nix-9",
    title: "Gravidade para lugar nenhum",
    text: "O corredor está tomado por água suspensa em esferas perfeitas. Ferramentas e cadernos flutuam ao redor de uma escotilha aberta. Do outro lado, uma luz pulsa no ritmo de um coração. O rádio chia: “Vocês chegaram cedo demais.”",
    quote: "Sua sombra se move um segundo antes de você.",
    source: "— anomalia gravitacional detectada",
    choices: [
      ["cross", "Atravessar o corredor", "Chegar à escotilha sem tocar nas esferas."],
      ["repair", "Restaurar a gravidade", "Usar o painel de emergência da estação."],
      ["voice", "Seguir a voz", "Descobrir quem está falando pelo rádio."]
    ]
  },
  core: {
    number: "04",
    location: "Núcleo de Nix-9",
    title: "A mensagem de amanhã",
    text: "No núcleo, uma janela se abre para um céu sem estrelas. Do outro lado, a Andorinha aparece danificada, com sua tripulação olhando de volta. O sinal de socorro começa a ser gravado — palavra por palavra — por alguém que ainda não nasceu.",
    quote: "A decisão de vocês pode fechar o ciclo ou abrir o que está esperando.",
    source: "— continuação em aberto",
    choices: [
      ["close", "Desligar o núcleo", "Interromper o sinal antes que atravesse."],
      ["record", "Gravar uma resposta", "Enviar uma mensagem para o próprio passado."],
      ["enter", "Atravessar a janela", "Seguir a transmissão até sua origem."]
    ]
  }
};

const $ = (selector) => document.querySelector(selector);
const canvas = $("#dice-canvas");
const context = canvas.getContext("2d");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const storageKey = "orbita-rpg-session-v2";
const profileKey = "orbita-rpg-profile-v1";
const playerIdKey = "orbita-rpg-player-id";
let sceneId = "initial";
let journal = [];
let lastRoll = null;
let rolling = false;
let angleX = -0.5;
let angleY = 0.6;
let animationFrame = 0;
let toastTimer;
let roomChannel = null;
let roomCode = "";
let connectionSequence = 0;
let joinedAt = 0;
let cinematicTimer;
let profile = loadProfile();
let supabaseClient = null;
const cinematicClasses = [
  "beat-approach", "beat-dock", "beat-cross", "beat-scan", "beat-scanstation",
  "beat-reply", "beat-voice", "beat-record", "beat-evade", "beat-repair",
  "beat-close", "beat-enter", "beat-roll-success", "beat-roll-failure", "beat-roll-critical"
];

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

function getPlayerId() {
  let playerId = localStorage.getItem(playerIdKey);
  if (!playerId) {
    playerId = crypto.randomUUID();
    localStorage.setItem(playerIdKey, playerId);
  }
  return playerId;
}

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey) || "null");
    if (saved && typeof saved.name === "string" && classes[saved.classKey]) return saved;
  } catch (error) {
    console.warn("O personagem salvo não pôde ser recuperado.", error);
  }
  return { name: "Comandante", classKey: "pilot" };
}

function saveProfile() {
  try {
    localStorage.setItem(profileKey, JSON.stringify(profile));
  } catch (error) {
    console.warn("O personagem não pôde ser salvo neste navegador.", error);
  }
}

function applyProfile() {
  const selectedClass = classes[profile.classKey] ? profile.classKey : "pilot";
  profile.classKey = selectedClass;
  $("#player-name").value = profile.name;
  $("#class-select").value = selectedClass;
  $("#hero-name").textContent = profile.name;
  $("#hero-class").textContent = classes[selectedClass].name;
  $("#stat-select").replaceChildren();
  Object.entries(statNames).forEach(([key, name]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = `${name} (+${classes[selectedClass].stats[key]})`;
    $("#stat-select").append(option);
  });
  renderStats();
}

function renderStats() {
  const stats = classes[profile.classKey].stats;
  $("#stat-chips").replaceChildren();
  Object.keys(statAbbreviations).forEach((key) => {
    const chip = document.createElement("span");
    chip.append(document.createTextNode(`${statAbbreviations[key]} `));
    const value = document.createElement("b");
    value.textContent = `${stats[key] >= 0 ? "+" : ""}${stats[key]}`;
    chip.append(value);
    $("#stat-chips").append(chip);
  });
}

function setScene(id, persist = true) {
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
  if (persist) saveSession();
}

function chooseAction(key, title) {
  const next = {
    scan: "signal", approach: "signal", reply: "signal",
    dock: "station", scanstation: "signal", evade: "signal",
    cross: "core", repair: "station", voice: "core",
    close: "initial", record: "initial", enter: "core"
  }[key] || (sceneId === "initial" ? "signal" : "station");
  addJournal(`${title}: a tripulação age em conjunto.`);
  setScene(next);
  const beats = {
    scan: "Sensores varrem a estação em busca de uma resposta.",
    approach: "A Andorinha acelera rumo à estação.",
    reply: "A tripulação envia uma mensagem pelo vazio.",
    dock: "A nave alinha com a escotilha de acoplagem.",
    scanstation: "Um pulso de varredura atravessa o casco.",
    evade: "A Andorinha desvia no último instante.",
    cross: "A tripulação avança pela gravidade instável.",
    repair: "As luzes da estação voltam a pulsar.",
    voice: "Uma voz responde pelo canal da tripulação.",
    close: "O núcleo começa a perder energia.",
    record: "Uma nova mensagem atravessa o tempo.",
    enter: "A nave mergulha na janela estelar."
  };
  playCinematic(key, beats[key] || "A tripulação se prepara para a próxima manobra.");
  broadcastState();
  showToast(`${profile.name} deu uma ordem à tripulação.`);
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
    text.textContent = "A missão começa quando a tripulação responder ao chamado.";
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
  const modifier = classes[profile.classKey].stats[selectedStat];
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
  lastRoll = { rawRoll, total, modifier, selectedStat, action, success, target, roller: profile.name };
  rolling = true;
  $("#roll-button").disabled = true;
  $("#roll-result").classList.remove("visible");
  $("#dice-caption").textContent = action ? "A tripulação aguarda o resultado..." : "O destino está em movimento...";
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
      finishRoll(lastRoll);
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
  $("#last-roll").textContent = `${result.roller}: ${result.rawRoll} + ${result.modifier} = ${result.total} · ${statNames[result.selectedStat]}`;
  const beat = result.rawRoll === 20 ? "roll-critical" : result.success ? "roll-success" : "roll-failure";
  playCinematic(beat, `${label} · ${result.roller} rolou ${result.rawRoll} + ${result.modifier}.`);
  const description = result.action || "Teste da tripulação";
  const outcome = result.success
    ? `${description}: sucesso de ${result.roller} — ${result.rawRoll} + ${result.modifier} = ${result.total}.`
    : `${description}: ${result.roller} obteve ${result.rawRoll} + ${result.modifier} = ${result.total}. Algo muda no plano.`;
  addJournal(outcome);
  $("#action-input").value = "";
  broadcastState();
  showToast(label);
  setTimeout(() => $("#roll-result").classList.remove("visible"), 2100);
}

function currentState() {
  return { sceneId, journal, lastRoll };
}

function playCinematic(beat, caption) {
  const art = $(".story-art");
  art.classList.remove(...cinematicClasses);
  void art.offsetWidth;
  art.classList.add(`beat-${beat}`);
  const action = $("#scene-action");
  action.textContent = caption;
  action.classList.add("visible");
  const avatar = $(".avatar");
  avatar.classList.remove("beat-reaction");
  void avatar.offsetWidth;
  avatar.classList.add("beat-reaction");
  window.clearTimeout(cinematicTimer);
  cinematicTimer = window.setTimeout(() => {
    art.classList.remove(...cinematicClasses);
    action.classList.remove("visible");
    avatar.classList.remove("beat-reaction");
  }, 2300);
}

function validRemoteState(state) {
  return state && scenes[state.sceneId] && Array.isArray(state.journal)
    && state.journal.length <= 4
    && state.journal.every((entry) => entry && typeof entry.text === "string" && entry.text.length <= 400
      && typeof entry.time === "string" && entry.time.length <= 24);
}

function applyRemoteState(state) {
  if (!validRemoteState(state)) return;
  const sceneChanged = sceneId !== state.sceneId;
  const rollChanged = state.lastRoll?.rawRoll !== lastRoll?.rawRoll || state.lastRoll?.roller !== lastRoll?.roller;
  setScene(state.sceneId, false);
  journal = state.journal;
  lastRoll = state.lastRoll || null;
  renderJournal();
  if (lastRoll && Number.isInteger(lastRoll.rawRoll) && lastRoll.rawRoll >= 1 && lastRoll.rawRoll <= 20) {
    $("#last-roll").textContent = `${lastRoll.roller || "Tripulação"}: ${lastRoll.rawRoll} + ${lastRoll.modifier || 0} = ${lastRoll.total} · ${statNames[lastRoll.selectedStat] || "Atributo"}`;
  }
  saveSession();
  if (rollChanged && lastRoll?.rawRoll >= 1 && lastRoll.rawRoll <= 20) {
    const beat = lastRoll.rawRoll === 20 ? "roll-critical" : lastRoll.success ? "roll-success" : "roll-failure";
    playCinematic(beat, `Rolagem de ${lastRoll.roller || "tripulante"}: ${lastRoll.rawRoll} + ${lastRoll.modifier || 0}.`);
  } else if (sceneChanged) {
    playCinematic("approach", "A Andorinha segue para o próximo setor.");
  }
}

function presencePlayers() {
  if (!roomChannel) return [];
  const presence = roomChannel.presenceState();
  const players = Object.entries(presence).flatMap(([key, entries]) => entries.map((entry) => ({
    id: entry.playerId || key,
    name: typeof entry.name === "string" ? entry.name : "Tripulante",
    classKey: classes[entry.classKey] ? entry.classKey : "pilot",
    joinedAt: Number(entry.joinedAt) || 0
  })));
  return [...new Map(players.map((player) => [player.id, player])).values()]
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

function renderPlayers() {
  const players = presencePlayers();
  $("#crew-count").textContent = `${players.length}/4`;
  const list = $("#player-list");
  list.replaceChildren();
  players.forEach((player, index) => {
    const row = document.createElement("div");
    row.className = "player-chip";
    const dot = document.createElement("span");
    dot.className = "online-dot";
    const name = document.createElement("span");
    name.textContent = player.name + (player.id === getPlayerId() ? " (você)" : "");
    const role = document.createElement("small");
    role.textContent = `${index === 0 ? "CAPITÃ · " : ""}${classes[player.classKey].name}`;
    row.append(dot, name, role);
    list.append(row);
  });
}

function setRoomStatus(message) {
  $("#room-status").textContent = message;
}

async function broadcast(event, payload) {
  if (!roomChannel) return;
  try {
    const result = await roomChannel.send({ type: "broadcast", event, payload });
    if (result !== "ok") {
      setRoomStatus("A sincronização falhou. Verifique a conexão e tente novamente.");
      console.error("Supabase Realtime broadcast failed:", result);
    }
  } catch (error) {
    setRoomStatus("A conexão com a sala caiu. Tente entrar novamente.");
    console.error("Supabase Realtime broadcast failed:", error);
  }
}

function broadcastState() {
  if (roomChannel) broadcast("game_state", currentState());
}

async function disconnectRoom(message = "Você saiu da sala.") {
  connectionSequence++;
  if (roomChannel) {
    const channel = roomChannel;
    roomChannel = null;
    await channel.unsubscribe();
  }
  roomCode = "";
  $("#share-room").hidden = true;
  $("#crew-count").textContent = "0/4";
  $("#player-list").replaceChildren();
  setRoomStatus(message);
}

function makeRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

async function connectRoom(code, isHost) {
  if (!supabaseClient) {
    setRoomStatus("Configure o projeto Supabase no arquivo config.js para ativar salas online.");
    showToast("Falta configurar a conexão Supabase.");
    return;
  }
  const playerName = $("#player-name").value.trim().slice(0, 24);
  if (!playerName) {
    $("#player-name").focus();
    showToast("Digite seu nome de chamada.");
    return;
  }
  profile = { name: playerName, classKey: $("#class-select").value };
  saveProfile();
  applyProfile();
  await disconnectRoom("Conectando à sala...");
  const sequence = ++connectionSequence;
  roomCode = code;
  $("#room-code").value = code;
  $("#share-room").hidden = false;
  const playerId = getPlayerId();
  let channel;
  try {
    channel = supabaseClient.channel(`room:${code}`, {
      config: { broadcast: { self: false }, presence: { key: playerId } }
    });
    roomChannel = channel;
    channel
      .on("broadcast", { event: "game_state" }, ({ payload }) => applyRemoteState(payload))
      .on("broadcast", { event: "sync_request" }, async () => {
        const players = presencePlayers();
        if (players[0]?.id === playerId) await broadcast("game_state", currentState());
      })
      .on("presence", { event: "sync" }, renderPlayers);
    setRoomStatus("Conectando com segurança...");
    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("A conexão expirou.")), 12000);
      channel.subscribe((status, error) => {
        if (sequence !== connectionSequence) return;
        if (status === "SUBSCRIBED") {
          window.clearTimeout(timeout);
          resolve();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          window.clearTimeout(timeout);
          reject(error || new Error(`Realtime: ${status}`));
        }
      });
    });
    const currentPlayers = presencePlayers();
    if (!isHost && currentPlayers.length >= 4) {
      await disconnectRoom("Essa sala já está cheia (limite: 4 tripulantes).");
      return;
    }
    const tracked = await channel.track({
      playerId,
      name: profile.name,
      classKey: profile.classKey,
      joinedAt: Date.now()
    });
    if (tracked !== "ok") throw new Error("Não foi possível registrar sua presença na sala.");
    joinedAt = Date.now();
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    const players = presencePlayers();
    if (players.length > 4) {
      await disconnectRoom("Essa sala já está cheia (limite: 4 tripulantes).");
      return;
    }
    renderPlayers();
    const inviteUrl = new URL(window.location.href);
    inviteUrl.searchParams.set("room", code);
    window.history.replaceState({}, "", inviteUrl);
    setRoomStatus(`Sala ${code} · ${players.length}/4 tripulantes online`);
    if (isHost) await broadcast("game_state", currentState());
    else await broadcast("sync_request", { playerId });
  } catch (error) {
    if (roomChannel === channel) await disconnectRoom("Não foi possível conectar. Confira o código e a configuração Supabase.");
    console.error("Não foi possível entrar na sala:", error);
    showToast(error.message || "Falha ao conectar à sala.");
  }
}

async function initializeSupabase() {
  const config = window.RPG_CONFIG || {};
  if (!config.supabaseUrl || !config.supabaseAnonKey) return;
  $("#create-room").disabled = true;
  $("#join-room").disabled = true;
  setRoomStatus("Preparando a conexão online...");
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    supabaseClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      realtime: { params: { eventsPerSecond: 5 } }
    });
    setRoomStatus("Pronto para criar uma sala online · até 4 tripulantes");
  } catch (error) {
    console.error("Configuração Supabase inválida:", error);
    setRoomStatus("Não foi possível iniciar o Supabase. Confira a conexão e o arquivo config.js.");
  } finally {
    $("#create-room").disabled = false;
    $("#join-room").disabled = false;
  }
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function saveSession() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(currentState()));
  } catch (error) {
    console.warn("Não foi possível salvar a sessão neste navegador.", error);
  }
}

function restoreSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (validRemoteState(saved)) {
      sceneId = saved.sceneId;
      journal = saved.journal;
      lastRoll = saved.lastRoll || null;
      setScene(sceneId, false);
      renderJournal();
      if (lastRoll?.rawRoll) {
        $("#last-roll").textContent = `${lastRoll.roller || "Tripulação"}: ${lastRoll.rawRoll} + ${lastRoll.modifier || 0} = ${lastRoll.total}`;
      }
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
  chooseAction(button.dataset.choice, button.querySelector("strong").textContent);
});
$("#reset-button").addEventListener("click", () => {
  if (rolling) return showToast("Espere a rolagem terminar para reiniciar.");
  if (!window.confirm("Reiniciar a missão para toda a tripulação?")) return;
  journal = [];
  lastRoll = null;
  setScene("initial");
  renderJournal();
  $("#roll-result").classList.remove("visible");
  $("#dice-caption").textContent = "Um teste aguarda a tripulação.";
  $("#last-roll").textContent = "Aguardando a primeira rolagem";
  broadcastState();
});
$("#player-name").addEventListener("input", () => {
  profile.name = $("#player-name").value.trim().slice(0, 24) || "Comandante";
  $("#hero-name").textContent = profile.name;
  saveProfile();
});
$("#class-select").addEventListener("change", async () => {
  profile.classKey = $("#class-select").value;
  saveProfile();
  applyProfile();
  if (roomChannel) {
    await roomChannel.track({
      playerId: getPlayerId(), name: profile.name, classKey: profile.classKey, joinedAt
    });
    renderPlayers();
  }
});
$("#create-room").addEventListener("click", () => connectRoom(makeRoomCode(), true));
$("#join-room").addEventListener("click", () => {
  const code = $("#room-code").value.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
    showToast("O código da sala deve ter 8 caracteres.");
    return;
  }
  connectRoom(code, false);
});
$("#room-code").addEventListener("input", () => {
  $("#room-code").value = $("#room-code").value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 8);
});
$("#share-room").addEventListener("click", async () => {
  if (!roomCode) return;
  const inviteUrl = new URL(window.location.href);
  inviteUrl.searchParams.set("room", roomCode);
  try {
    await navigator.clipboard.writeText(inviteUrl.href);
    showToast("Convite copiado! Envie para sua tripulação.");
  } catch (error) {
    showToast(`Código da sala: ${roomCode}`);
  }
});
$("#edit-character").addEventListener("click", () => $("#player-name").focus());
$("#diary-nav").addEventListener("click", () => {
  $("#journal-card").scrollIntoView({ behavior: prefersReducedMotion ? "instant" : "smooth", block: "center" });
});
$("#character-nav").addEventListener("click", () => {
  $("#character-card").scrollIntoView({ behavior: prefersReducedMotion ? "instant" : "smooth", block: "center" });
});
window.addEventListener("resize", drawResize);
window.addEventListener("beforeunload", () => {
  if (roomChannel) roomChannel.unsubscribe();
});

applyProfile();
setScene("initial", false);
const roomFromInvite = new URLSearchParams(window.location.search).get("room");
if (roomFromInvite && /^[A-HJ-NP-Z2-9]{8}$/.test(roomFromInvite)) $("#room-code").value = roomFromInvite;
restoreSession();
initializeSupabase();
drawDie();
idleAnimation();
