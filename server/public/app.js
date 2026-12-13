/* مافیا لایف — کلاینت آلفا */
/* global io */

const $ = (id) => document.getElementById(id);

const state = {
  socket: null,
  playerId: localStorage.getItem("ml_player_id") || crypto.randomUUID(),
  name: localStorage.getItem("ml_name") || "",
  myId: null,
  roomCode: null,
  room: null,
  priv: null,
  scenarios: [],
  selectedTarget: null,
  phase: null,
  remaining: 0,
  total: 0,
  lastPhaseKey: null,
};

localStorage.setItem("ml_player_id", state.playerId);

// ------------------------------------------------------------ utilities

let toastTimer = null;

function toast(message, isError = false) {
  const el = $("toast");
  el.textContent = message;
  el.classList.toggle("error", isError);
  el.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

function show(screen) {
  for (const section of document.querySelectorAll(".screen")) {
    section.classList.toggle("active", section.id === `screen-${screen}`);
  }
}

function fmt(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

const TEAM_NAMES = { MAFIA: "مافیا", CITIZEN: "شهر", NEUTRAL: "مستقل" };

/** The signed-in player id, known even before a game starts. */
function myPlayerId() {
  return state.myId;
}

// ------------------------------------------------------------ auth

function enter(name) {
  const trimmed = (name || "").trim();

  if (trimmed.length < 2) {
    toast("نام باید حداقل ۲ حرف باشد.", true);

    return;
  }

  state.name = trimmed;
  localStorage.setItem("ml_name", trimmed);

  state.socket.emit("join", { playerId: state.playerId, name: trimmed });
}

// ------------------------------------------------------------ socket setup

function connect() {
  const socket = io({ transports: ["websocket", "polling"] });
  state.socket = socket;

  socket.on("connect", () => {
    if (state.name) {
      socket.emit("join", { playerId: state.playerId, name: state.name });
    }
  });

  socket.on("disconnect", () => {
    toast("اتصال قطع شد؛ در حال تلاش برای اتصال مجدد…", true);
  });

  socket.on("scenarios", (list) => {
    state.scenarios = list;
    renderScenarios();
  });

  socket.on("joined", (data) => {
    state.myId = data.playerId ?? state.myId;
    state.roomCode = data.roomCode;

    if (data.roomCode) {
      show("room");
    } else {
      show("home");
      $("home-who").textContent = `وارد شده‌اید به عنوان ${state.name}`;
    }
  });

  socket.on("room-state", (snapshot) => {
    state.room = snapshot;
    state.roomCode = snapshot.code;
    renderRoom();
  });

  socket.on("private-state", (snapshot) => {
    state.priv = snapshot;
    renderPrivate();
  });

  socket.on("phase", (info) => {
    state.phase = info.phase;
    state.remaining = info.seconds;
    state.total = info.seconds;
    state.selectedTarget = null;
    renderPhase();
    renderActions();
    renderPlayers();
  });

  socket.on("tick", (info) => {
    state.remaining = info.remainingSeconds;

    if (info.totalSeconds) state.total = info.totalSeconds;

    renderTimer();
  });

  socket.on("chat", (msg) => {
    appendChat(msg);
  });

  socket.on("log", (entry) => {
    appendChat({ from: "log", name: "•", text: entry.text, kind: "system" });
  });

  socket.on("error-message", ({ message }) => toast(message, true));

  socket.on("action-ack", ({ message }) => toast(message));

  socket.on("night-result", (summary) => {
    if (summary.killed.length === 0) {
      toast(summary.saved ? "درمان موفق بود؛ امشب کسی نمرد." : "امشب کسی کشته نشد.");
    } else {
      toast(
        summary.killed
          .map((victim) => `${victim.name} (${victim.roleName}) کشته شد`)
          .join(" • "),
        true
      );
    }
  });

  socket.on("vote-result", (result) => {
    if (result.tie) toast("آراء مساوی شد؛ کسی اخراج نشد.");
    else if (result.eliminatedName) toast(`${result.eliminatedName} با رأی اکثریت اخراج شد.`, true);
    else toast("رأی معتبری ثبت نشد.");
  });

  socket.on("game-over", (info) => {
    toast(`پایان بازی — برنده: ${info.winnerName || "بدون برنده"}`);
  });

  socket.on("game-roster", (roster) => {
    const lines = roster
      .map((p) => `${p.name}: ${p.roleName ?? "—"}${p.alive ? "" : " (مرده)"}`)
      .join("\n");
    appendChat({
      from: "system",
      name: "نقش‌های نهایی",
      text: lines,
      kind: "system",
    });
  });

  socket.on("kicked", () => {
    toast("شما از اتاق اخراج شدید.", true);
    state.roomCode = null;
    state.room = null;
    state.priv = null;
    show("home");
  });

  socket.on("left-room", () => {
    state.roomCode = null;
    state.room = null;
    state.priv = null;
    show("home");
  });

  socket.on("returned-to-lobby", () => {
    state.phase = null;
    toast("اتاق به لابی برگشت.");
  });
}

// ------------------------------------------------------------ rendering

function renderScenarios() {
  const container = $("scenario-list");
  container.innerHTML = "";

  for (const scenario of state.scenarios) {
    const div = document.createElement("div");
    div.className = "scenario";
    div.innerHTML = `
      <strong>${escapeHtml(scenario.name)}</strong>
      <div class="meta">${escapeHtml(scenario.description)}</div>
      <div class="meta">${scenario.minPlayers} تا ${scenario.maxPlayers} بازیکن</div>
    `;
    container.appendChild(div);
  }
}

function renderRoom() {
  const room = state.room;

  if (!room) return;

  $("room-code").textContent = room.code;
  $("room-scenario").textContent = room.scenarioName
    ? `سناریو: ${room.scenarioName}`
    : "سناریویی انتخاب نشده";

  renderPhase();
  renderPlayers();
  renderOwnerControls();
}

function phaseKey(room, phase) {
  return `${room?.phase}:${phase?.phase ?? ""}:${phase?.roundNumber ?? 0}`;
}

function renderPhase() {
  const room = state.room;
  const badge = $("phase-badge");
  const timer = $("phase-timer");
  const hint = $("phase-hint");
  const progress = $("phase-progress");

  if (!room) return;

  let phaseLabel = "لابی";
  let className = "";

  if (room.phase === "LOBBY") {
    phaseLabel = "لابی";
    hint.textContent = "بازیکنان آماده شوند و سناریو انتخاب شود.";
  } else if (room.game) {
    phaseLabel = room.game.phaseLabel;
    className = room.game.phase.toLowerCase();

    if (room.game.phase === "INTRODUCTION") {
      hint.textContent = "شب معارفه: تیم مافیا هم‌تیمی‌های خود را می‌بیند. اقدامی انجام نمی‌شود.";
    } else if (room.game.phase === "NIGHT") {
      hint.textContent = "شب است. اگر اقدام شبانه دارید، هدف را از فهرست بازیکنان انتخاب کنید.";
    } else if (room.game.phase === "DAY") {
      hint.textContent = "روز است. درباره شب گذشته بحث کنید.";
    } else if (room.game.phase === "VOTE") {
      hint.textContent = "رأی‌گیری: یک بازیکن را انتخاب کنید یا رأی ممتنع بدهید.";
    } else if (room.game.phase === "FINISHED") {
      hint.textContent = room.game.winnerName
        ? `بازی تمام شد؛ برنده ${room.game.winnerName}`
        : "بازی تمام شد.";
      className = "over";
    }

    timer.textContent = fmt(room.game.remainingSeconds);

    const total = room.game.totalSeconds || 1;
    const pct = Math.max(0, Math.min(100, (room.game.remainingSeconds / total) * 100));

    progress.style.width = `${pct}%`;
  } else {
    timer.textContent = "--";
    progress.style.width = "0";
    hint.textContent = "برای شروع، سناریو را انتخاب و بازی را آغاز کنید.";
  }

  badge.textContent = phaseLabel;
  badge.className = `badge ${className}`.trim();

  renderRoomScenarios();
}

function renderRoomScenarios() {
  const room = state.room;
  const priv = state.priv;
  const card = $("scenario-card");
  const container = $("room-scenarios");

  if (!room || !container) return;

  const isOwner = room.ownerId === myPlayerId();
  const open = room.phase === "LOBBY";
  const showCard = isOwner && open;

  card.classList.toggle("hidden", !showCard);

  if (!showCard) return;

  container.innerHTML = "";

  for (const scenario of state.scenarios) {
    const active = room.scenarioId === scenario.id;
    const div = document.createElement("button");
    div.type = "button";
    div.className = "scenario";
    div.dataset.scenario = scenario.id;
    div.style.textAlign = "start";
    div.style.cursor = "pointer";
    div.style.color = "inherit";
    div.style.font = "inherit";
    div.setAttribute("aria-pressed", String(active));

    if (active) {
      div.style.borderColor = "rgba(108,140,255,.75)";
      div.style.background = "rgba(108,140,255,.14)";
    }

    div.innerHTML = `
      <strong>${escapeHtml(scenario.name)}${active ? " ✓" : ""}</strong>
      <div class="meta">${escapeHtml(scenario.description)}</div>
      <div class="meta">${scenario.minPlayers} تا ${scenario.maxPlayers} بازیکن</div>
    `;

    container.appendChild(div);
  }
}

function renderTimer() {
  const room = state.room;

  if (!room?.game) return;

  $("phase-timer").textContent = fmt(state.remaining);

  const total = state.total || room.game.totalSeconds || 1;
  const pct = Math.max(0, Math.min(100, (state.remaining / total) * 100));

  $("phase-progress").style.width = `${pct}%`;
}

function renderPrivate() {
  const priv = state.priv;
  const room = state.room;

  if (!room) return;

  if (!priv) {
    $("role-name").textContent = "—";
    $("role-team").textContent = "—";
    $("role-team").className = "pill";
    $("role-desc").textContent = "";
    $("teammates").classList.add("hidden");
    $("notes").classList.add("hidden");

    return;
  }

  $("role-name").textContent = priv.roleName ?? "تماشاگر";
  $("role-desc").textContent = priv.description ?? "";

  const teamEl = $("role-team");

  if (priv.team) {
    teamEl.textContent = TEAM_NAMES[priv.team] ?? priv.team;
    teamEl.className = `pill ${priv.team.toLowerCase()}`;
  } else {
    teamEl.textContent = "—";
    teamEl.className = "pill";
  }

  const mates = $("teammates");

  if (priv.teammates.length > 0) {
    mates.classList.remove("hidden");
    mates.innerHTML = `<strong>هم‌تیمی‌های شما</strong><ul>${priv.teammates
      .map((mate) => `<li>${escapeHtml(mate.name)} — ${escapeHtml(mate.roleName)}</li>`)
      .join("")}</ul>`;
  } else {
    mates.classList.add("hidden");
  }

  const notes = $("notes");

  if (priv.notes.length > 0) {
    notes.classList.remove("hidden");
    notes.innerHTML = `<strong>یادداشت‌های شما</strong><ul>${priv.notes
      .map((note) => `<li>${escapeHtml(note)}</li>`)
      .join("")}</ul>`;
  } else {
    notes.classList.add("hidden");
  }

  renderActions();
  renderPlayers();
}

function renderPlayers() {
  const room = state.room;
  const priv = state.priv;
  const container = $("players");

  if (!room) return;

  $("players-title").textContent = `بازیکنان (${room.players.length}/${room.maxPlayers})`;

  container.innerHTML = "";

  for (const player of room.players) {
    const div = document.createElement("div");
    const isMe = priv && player.id === myPlayerId();
    div.className = "player";
    div.classList.toggle("dead", !player.alive && room.phase !== "LOBBY");
    div.classList.toggle("me", Boolean(isMe));
    div.classList.toggle("selected", state.selectedTarget === player.id);

    div.innerHTML = `
      <span class="seat">${player.seat ?? "•"}</span>
      <span class="name">${escapeHtml(player.name)}${isMe ? " (شما)" : ""}</span>
      ${player.isBot ? '<span class="tag">بات</span>' : ""}
      ${player.isOwner ? '<span class="tag">مالک</span>' : ""}
      ${room.phase === "LOBBY" ? `<span class="ready-dot ${player.ready ? "on" : ""}"></span>` : ""}
    `;

    div.addEventListener("click", () => {
      if (!player.alive || room.phase === "LOBBY") return;

      state.selectedTarget = state.selectedTarget === player.id ? null : player.id;
      renderPlayers();
      renderActions();
    });

    container.appendChild(div);
  }
}

function renderActions() {
  const room = state.room;
  const priv = state.priv;
  const container = $("actions");
  const hint = $("actions-hint");
  const card = $("actions-card");

  if (!room || !priv) {
    card.classList.add("hidden");

    return;
  }

  container.innerHTML = "";

  if (room.phase === "LOBBY") {
    card.classList.add("hidden");

    return;
  }

  card.classList.remove("hidden");

  const add = (label, className, onClick) => {
    const btn = document.createElement("button");
    btn.className = `btn ${className}`;
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    container.appendChild(btn);
  };

  if (!priv.roleId) {
    hint.textContent = "شما تماشاگر هستید.";
    card.classList.add("hidden");

    return;
  }

  if (room.game?.phase === "INTRODUCTION") {
    hint.textContent =
      priv.team === "MAFIA"
        ? "شب معارفه: هم‌تیمی‌هایتان را در کارت نقش ببینید."
        : "شب معارفه: نقش خود را ببینید. شب اول اقدام شبانه ندارد.";
    card.classList.add("hidden");

    return;
  }

  if (room.game?.phase === "NIGHT") {
    if (priv.actionKind && priv.charges !== 0) {
      if (priv.actedTonight) {
        hint.textContent = "اقدام امشب شما ثبت شده است.";
        add("لغو اقدام", "ghost", () => state.socket.emit("cancel-night-action"));
      } else if (state.selectedTarget) {
        const label =
          priv.actionKind === "SAVE"
            ? "درمان این بازیکن"
            : priv.actionKind === "INVESTIGATE"
              ? "بررسی این بازیکن"
              : "شلیک به این بازیکن";

        hint.textContent = "هدف انتخاب شد.";
        add(label, "primary", () =>
          state.socket.emit("night-action", { targetId: state.selectedTarget })
        );
      } else {
        hint.textContent = "یک هدف را از فهرست بازیکنان انتخاب کنید.";
      }
    } else {
      hint.textContent = "نقش شما اقدام شبانه ندارد یا توان آن تمام شده است.";
    }

    return;
  }

  if (room.game?.phase === "VOTE") {
    if (!priv.canActNow && !priv.roleId) {
      hint.textContent = "شما نمی‌توانید رأی بدهید.";
    } else if (priv.voted) {
      hint.textContent = "رأی شما ثبت شده است.";
    } else if (state.selectedTarget) {
      hint.textContent = "به این بازیکن رأی می‌دهید.";
      add("ثبت رأی", "primary", () =>
        state.socket.emit("vote", { targetId: state.selectedTarget })
      );
      add("رأی ممتنع", "ghost", () => state.socket.emit("vote", { targetId: null }));
    } else {
      hint.textContent = "یک بازیکن را انتخاب کنید یا رأی ممتنع بدهید.";
      add("رأی ممتنع", "ghost", () => state.socket.emit("vote", { targetId: null }));
    }

    return;
  }

  if (room.game?.phase === "DAY") {
    hint.textContent = "در چت درباره شب گذشته صحبت کنید.";
    card.classList.add("hidden");

    return;
  }

  if (room.phase === "FINISHED") {
    hint.textContent = "بازی تمام شده است. منتظر بمانید تا مالک اتاق را به لابی برگرداند.";
  }
}

function renderOwnerControls() {
  const room = state.room;
  const priv = state.priv;
  const card = $("owner-card");
  const kickList = $("kick-list");
  const startBtn = $("btn-start");
  const readyBtn = $("btn-ready");
  const addBotBtn = $("btn-add-bot");
  const lobbyBtn = $("btn-lobby");

  if (!room) return;

  const isOwner = room.ownerId === myPlayerId();
  const isManager = room.managers.includes(myPlayerId());
  const canManage = isOwner || isManager;

  const me = room.players.find((player) => player.id === myPlayerId());
  const inLobby = room.phase === "LOBBY";

  const selfCard = $("self-card");

  selfCard.classList.toggle("hidden", !inLobby || !me);
  readyBtn.classList.toggle("hidden", !inLobby || !me);

  if (me) {
    readyBtn.textContent = me.ready ? "لغو آمادگی" : "آماده‌ام";
    readyBtn.classList.toggle("primary", !me.ready);
  }

  card.classList.toggle("hidden", !canManage);

  if (!canManage) return;

  addBotBtn.classList.toggle("hidden", !isOwner || room.phase !== "LOBBY");
  startBtn.classList.toggle("hidden", room.phase === "FINISHED");
  startBtn.disabled = room.phase !== "LOBBY";
  lobbyBtn.classList.toggle("hidden", !isOwner || room.phase === "LOBBY");

  kickList.innerHTML = "";

  if (room.phase !== "LOBBY" || !isOwner) return;

  for (const player of room.players) {
    if (player.id === myPlayerId()) continue;

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.innerHTML = `${escapeHtml(player.name)} <button title="حذف">×</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      if (player.isBot) {
        state.socket.emit("remove-bot", { playerId: player.id });
      } else {
        state.socket.emit("kick", { playerId: player.id });
      }
    });
    kickList.appendChild(chip);
  }
}

// ------------------------------------------------------------ chat

function appendChat(msg) {
  const chat = $("chat");
  const div = document.createElement("div");
  div.className = `msg ${msg.kind === "system" ? "system" : ""}`;

  if (msg.from === "system" || msg.from === "log") {
    div.innerHTML = `<span class="author">${escapeHtml(msg.name)}</span> ${escapeHtml(msg.text)}`;
  } else {
    div.innerHTML = `<span class="author">${escapeHtml(msg.name)}:</span> ${escapeHtml(msg.text)}`;
  }

  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// ------------------------------------------------------------ wiring

function wire() {
  $("input-name").value = state.name;

  $("btn-enter").addEventListener("click", () => enter($("input-name").value));
  $("input-name").addEventListener("keydown", (event) => {
    if (event.key === "Enter") enter($("input-name").value);
  });

  $("btn-create").addEventListener("click", () => {
    state.socket.emit("create-room", { name: state.name });
  });

  $("btn-join").addEventListener("click", () => {
    const code = $("input-code").value.trim();

    if (!/^\d{6}$/.test(code)) {
      toast("کد اتاق باید ۶ رقم باشد.", true);

      return;
    }

    state.socket.emit("join-room", { code });
  });

  $("input-code").addEventListener("keydown", (event) => {
    if (event.key === "Enter") $("btn-join").click();
  });

  $("chat-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const value = $("chat-input").value.trim();

    if (!value) return;

    state.socket.emit("chat", { text: value });
    $("chat-input").value = "";
  });

  $("btn-ready").addEventListener("click", () => {
    const room = state.room;

    if (!room) return;

    const me = room.players.find((player) => player.id === myPlayerId());

    if (!me) return;

    state.socket.emit("set-ready", { ready: !me.ready });
  });

  $("btn-add-bot").addEventListener("click", () => state.socket.emit("add-bot"));

  $("btn-start").addEventListener("click", () => {
    const room = state.room;

    if (!room) return;

    if (!room.scenarioId) {
      toast("اول سناریو را انتخاب کنید.", true);

      return;
    }

    state.socket.emit("start-game");
  });

  $("btn-leave").addEventListener("click", () => state.socket.emit("leave-room"));

  $("btn-lobby").addEventListener("click", () => state.socket.emit("return-to-lobby"));

  // Owner scenario picker appears once the room snapshot arrives.
  // Scenario cards are rebuilt on every render, so one delegated listener owns them.
  document.addEventListener("click", (event) => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const card = target.closest("[data-scenario]");

    if (!(card instanceof HTMLElement)) return;

    state.socket.emit("set-scenario", { scenarioId: card.dataset.scenario });
  });
}

connect();
wire();
