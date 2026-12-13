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

  // Turn order drives the per-player spotlight during speaking and voting.
  socket.on("turn", (info) => {
    if (state.room?.game) {
      state.room.game.turn = {
        order: info.order,
        currentPlayerId: info.currentPlayerId,
        turnEndsAt: Date.now() + (info.seconds ?? 0) * 1000,
      };
    }

    if (state.priv) {
      state.priv.isMyTurn = info.currentPlayerId === myPlayerId();
    }

    renderPlayers();
    renderActions();
    renderPhase();
  });

  socket.on("chat", (msg) => {
    appendChat(msg);
  });

  socket.on("log", (entry) => {
    appendChat({ from: "log", name: "•", text: entry.text, kind: "system" });
  });

  socket.on("error-message", ({ message }) => toast(message, true));

  socket.on("action-ack", ({ message }) => {
    toast(message);

    // A recorded vote clears the target so another pick can be made.
    if (state.priv && state.room?.game?.phase === "VOTE") {
      state.selectedTarget = null;
      renderPlayers();
      renderActions();
    }
  });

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

    if (room.game.phase === "ROLE_REVEAL") {
      hint.textContent = "نقش شما پخش شد. کارت نقش را با دقت بخوانید.";
    } else if (room.game.phase === "MEETING_DAY") {
      hint.textContent =
        "روز معارفه: هر بازیکن به نوبت خودش را معرفی می‌کند. نوبت شما با رنگ روشن مشخص می‌شود.";
    } else if (room.game.phase === "MEETING_NIGHT") {
      hint.textContent =
        state.priv?.team === "MAFIA"
          ? "شب معارفه: هم‌تیمی‌های خود را در کارت نقش ببینید. اقدامی انجام نمی‌شود و رأی‌گیری هم نیست."
          : "شب معارفه: مافیا چشم باز می‌کند. شما چشم‌ها را بسته نگه دارید.";
    } else if (room.game.phase === "NIGHT") {
      hint.textContent =
        "شب است. اگر اقدام شبانه دارید، هدف را از فهرست بازیکنان انتخاب کنید.";
    } else if (room.game.phase === "DAY") {
      hint.textContent =
        "روز است. به نوبت صحبت کنید؛ ترتیب هر روز دوباره شافل می‌شود.";
    } else if (room.game.phase === "VOTE") {
      hint.textContent = state.priv?.multiVote
        ? "رأی‌گیری: در این سناریو می‌توانید به چند نفر رأی بدهید. رأی‌ها به نوبت ثبت می‌شوند."
        : "رأی‌گیری: یک بازیکن را انتخاب کنید. رأی‌ها به نوبت ثبت می‌شوند.";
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
    const isTurn = room.game?.turn?.currentPlayerId === player.id;
    const votedThem = (priv?.votedFor ?? []).includes(player.id);

    div.className = "player";
    div.classList.toggle("dead", !player.alive && room.phase !== "LOBBY");
    div.classList.toggle("me", Boolean(isMe));
    div.classList.toggle("selected", state.selectedTarget === player.id);
    div.classList.toggle("speaking", isTurn);
    div.classList.toggle("voted", votedThem);

    div.innerHTML = `
      <span class="seat">${player.seat ?? "•"}</span>
      <span class="name">${escapeHtml(player.name)}${isMe ? " (شما)" : ""}</span>
      ${player.isBot ? '<span class="tag">بات</span>' : ""}
      ${player.isOwner ? '<span class="tag">مالک</span>' : ""}
      ${isTurn ? '<span class="tag turn-tag">نوبت</span>' : ""}
      ${votedThem ? '<span class="tag voted-tag">رأی شما</span>' : ""}
      ${room.phase === "LOBBY" ? `<span class="ready-dot ${player.ready ? "on" : ""}"></span>` : ""}
    `;

    div.addEventListener("click", () => {
      if (!player.alive || room.phase === "LOBBY") return;

      // In the lobby-free phases only night actions and votes target a player.
      const phase = room.game?.phase;
      const targetable =
        phase === "NIGHT" || phase === "VOTE" || phase === "DAY";

      if (!targetable) return;
      if (isMe) return;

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

  if (room.game?.phase === "ROLE_REVEAL") {
    hint.textContent = "کارت نقش شما بالاست. چند ثانیه دیگر بازی شروع می‌شود.";
    card.classList.add("hidden");

    return;
  }

  if (room.game?.phase === "MEETING_DAY") {
    const currentName = turnPlayerName();

    hint.textContent = state.priv?.isMyTurn
      ? "نوبت شماست: خودتان را به بقیه معرفی کنید."
      : currentName
        ? `نوبت ${currentName} است.`
        : "معرفی‌ها تمام شد.";
    card.classList.add("hidden");

    return;
  }

  if (room.game?.phase === "MEETING_NIGHT") {
    hint.textContent =
      priv.team === "MAFIA"
        ? "هم‌تیمی‌های شما در کارت نقش مشخص‌اند."
        : "این فاز شبانه است؛ اقدامی انجام نمی‌شود.";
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
    const currentName = turnPlayerName();
    const votedFor = priv.votedFor ?? [];
    const names = votedFor
      .map((id) => room.players.find((player) => player.id === id)?.name)
      .filter(Boolean)
      .join("، ");
    const selected = state.selectedTarget;
    const selectedAlready = selected ? votedFor.includes(selected) : false;
    const canAddMore = priv.multiVote || votedFor.length === 0;

    // Who holds the floor right now.
    const turnNote = currentName
      ? `نوبت ${currentName} است.`
      : "رأی‌گیری آزاد است.";

    if (!canAddMore) {
      hint.textContent = `رأی شما ثبت شد: ${names}`;

      return;
    }

    if (selected && !selectedAlready) {
      const target = room.players.find((p) => p.id === selected);

      hint.textContent = `به ${target?.name ?? "این بازیکن"} رأی می‌دهید.${
        votedFor.length > 0 ? ` رأی‌های فعلی: ${names}` : ""
      }`;
      add("ثبت این رأی", "primary", () =>
        state.socket.emit("vote", { targetId: selected })
      );

      return;
    }

    if (selected && selectedAlready) {
      hint.textContent = `قبلاً به این بازیکن رأی داده‌اید. رأی‌های شما: ${names}`;
    } else {
      hint.textContent = votedFor.length > 0
        ? `${turnNote} رأی‌های شما: ${names}`
        : `${turnNote} یک بازیکن را برای رأی انتخاب کنید.`;
    }

    if (votedFor.length > 0) {
      add("لغو همه رأی‌ها", "ghost", () => state.socket.emit("cancel-vote", {}));
    }

    return;
  }

  if (room.game?.phase === "DAY") {
    const currentName = turnPlayerName();

    hint.textContent = state.priv?.isMyTurn
      ? "نوبت شماست: صحبت کنید."
      : currentName
        ? `نوبت ${currentName} است.`
        : "همه صحبت کردند. رأی‌گیری به‌زودی آغاز می‌شود.";
    card.classList.add("hidden");

    return;
  }

  if (room.phase === "FINISHED") {
    hint.textContent = "بازی تمام شده است. منتظر بمانید تا مالک اتاق را به لابی برگرداند.";
  }
}

/** Name of whoever holds the current speaking/voting turn. */
function turnPlayerName() {
  const room = state.room;
  const currentId = room?.game?.turn?.currentPlayerId;

  if (!room || !currentId) return null;

  return room.players.find((player) => player.id === currentId)?.name ?? null;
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
