/* ==========================================================================
   OSCP Arena — game logic (vanilla JS, offline, localStorage persistence)
   ========================================================================== */
(function () {
  'use strict';

  const QUESTIONS = Array.isArray(window.OSCP_QUESTIONS) ? window.OSCP_QUESTIONS : [];
  const CATEGORIES = Array.isArray(window.OSCP_CATEGORIES) ? window.OSCP_CATEGORIES : [];

  const STORAGE_KEY = 'oscpArena.v2';
  const EXAM_COUNT = 100;
  const EXAM_SECONDS = 90 * 60;
  const EXAM_TARGET_PCT = 80; // knowledge-sprint benchmark, NOT an official pass mark
  const STAGE_PASS_PCT = 60;
  const LETTERS = ['A', 'B', 'C', 'D'];

  // 100-question hands-on knowledge sprint using the Arena's unofficial 2026 practice blueprint:
  // 92 practical-domain questions + 8 exam essentials/reporting questions.
  // These weightings are not published official percentages; the 80% target is only a practice benchmark.
  const EXAM_BLUEPRINT = [
    { id: 'reporting', count: 8 },
    { id: 'ad', count: 26 },
    { id: 'linux', count: 12 },
    { id: 'windows', count: 12 },
    { id: 'web', count: 11 },
    { id: 'recon', count: 7 },
    { id: 'sqli', count: 7 },
    { id: 'password', count: 6 },
    { id: 'pivot', count: 6 },
    { id: 'tooling', count: 5 },
  ];

  const RANKS = [
    { min: 0, name: 'Recon Rookie' },
    { min: 100, name: 'Port Whisperer' },
    { min: 300, name: 'Shell Scout' },
    { min: 700, name: 'PrivEsc Operator' },
    { min: 1300, name: 'Domain Striker' },
    { min: 2200, name: 'Path Finder' },
    { min: 3500, name: 'Red Team Ace' },
    { min: 5500, name: 'Arena Legend' },
    { min: 8000, name: 'Arena Myth' },
  ];

  const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
  const CATEGORY_BY_ID = new Map(CATEGORIES.map((c, i) => [c.id, Object.assign({}, c, { index: i })]));
  const QUESTIONS_BY_CAT = new Map(CATEGORIES.map((c) => [c.id, QUESTIONS.filter((q) => q.category === c.id)]));

  let state;
  let run = null;
  let lastResult = null;
  let modalOpen = false;
  let lastFocusedBeforeModal = null;
  let audioCtx = null;

  // ------------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------------

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function cap(text) {
    return String(text || '').charAt(0).toUpperCase() + String(text || '').slice(1);
  }

  function formatTime(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    return `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
  }

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
    return s ? `${m}m ${s}s` : `${m}m`;
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function xpFor(question) {
    if (question.difficulty === 'hard') return 20;
    if (question.difficulty === 'medium') return 15;
    return 10;
  }

  function questionsForCategory(catId) {
    return (QUESTIONS_BY_CAT.get(catId) || []).slice();
  }

  function categoryTotal(catId) {
    return (QUESTIONS_BY_CAT.get(catId) || []).length;
  }

  function getCategoryStats(catId) {
    const list = QUESTIONS_BY_CAT.get(catId) || [];
    let explored = 0;
    let mastered = 0;
    list.forEach((q) => {
      const p = state.progress[q.id];
      if (p) {
        explored += 1;
        if (p.correct > 0) mastered += 1;
      }
    });
    return {
      total: list.length,
      explored,
      mastered,
      masteryPct: list.length ? Math.round((mastered / list.length) * 100) : 0,
    };
  }

  function getRank(xp) {
    let index = 0;
    for (let i = 0; i < RANKS.length; i += 1) {
      if (xp >= RANKS[i].min) index = i;
    }
    const current = RANKS[index];
    const next = RANKS[index + 1] || null;
    let progress = 100;
    if (next) {
      progress = Math.max(0, Math.min(100, ((xp - current.min) / (next.min - current.min)) * 100));
    }
    return { index, level: index + 1, current, next, progress };
  }

  function isStageUnlocked(index) {
    if (index === 0) return true;
    const prev = CATEGORIES[index - 1];
    const cur = CATEGORIES[index];
    return Boolean((prev && state.stages[prev.id] && state.stages[prev.id].cleared) ||
      (cur && state.stages[cur.id] && state.stages[cur.id].cleared));
  }

  // ------------------------------------------------------------------------
  // Persistent state
  // ------------------------------------------------------------------------

  function defaultState() {
    const stages = {};
    CATEGORIES.forEach((c) => {
      stages[c.id] = { bestScore: 0, attempts: 0, cleared: false };
    });
    return {
      version: 2,
      xp: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      bestStreak: 0,
      progress: {},
      wrongIds: [],
      stages,
      history: [],
      sound: true,
    };
  }

  function loadState() {
    const fresh = defaultState();
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return fresh;
    }
    if (!raw) return fresh;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fresh;
      fresh.xp = Number(parsed.xp) || 0;
      fresh.totalAnswered = Number(parsed.totalAnswered) || 0;
      fresh.totalCorrect = Number(parsed.totalCorrect) || 0;
      fresh.bestStreak = Number(parsed.bestStreak) || 0;
      fresh.sound = typeof parsed.sound === 'boolean' ? parsed.sound : true;
      if (parsed.progress && typeof parsed.progress === 'object') {
        Object.keys(parsed.progress).forEach((id) => {
          const p = parsed.progress[id];
          if (QUESTION_BY_ID.has(id) && p && typeof p === 'object') {
            fresh.progress[id] = {
              attempts: Math.max(0, Number(p.attempts) || 0),
              correct: Math.max(0, Number(p.correct) || 0),
              last: Boolean(p.last),
            };
          }
        });
      }
      if (Array.isArray(parsed.wrongIds)) {
        const seen = new Set();
        parsed.wrongIds.forEach((id) => {
          if (QUESTION_BY_ID.has(id) && !seen.has(id)) {
            seen.add(id);
            fresh.wrongIds.push(id);
          }
        });
      }
      if (parsed.stages && typeof parsed.stages === 'object') {
        CATEGORIES.forEach((c) => {
          const s = parsed.stages[c.id];
          if (s && typeof s === 'object') {
            fresh.stages[c.id] = {
              bestScore: Math.max(0, Math.min(categoryTotal(c.id), Number(s.bestScore) || 0)),
              attempts: Math.max(0, Number(s.attempts) || 0),
              cleared: Boolean(s.cleared),
            };
          }
        });
      }
      if (Array.isArray(parsed.history)) {
        fresh.history = parsed.history.filter((h) => h && typeof h === 'object').slice(0, 8);
      }
      return fresh;
    } catch (e) {
      return fresh;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage can be unavailable (private mode / file:// restrictions) */
    }
  }

  function addWrong(questionId) {
    if (!state.wrongIds.includes(questionId)) state.wrongIds.push(questionId);
  }

  function removeWrong(questionId) {
    state.wrongIds = state.wrongIds.filter((id) => id !== questionId);
  }

  function applyResult(question, correct) {
    state.totalAnswered += 1;
    const p = state.progress[question.id] || { attempts: 0, correct: 0, last: false };
    p.attempts += 1;
    if (correct) {
      state.totalCorrect += 1;
      state.xp += xpFor(question);
      p.correct += 1;
      removeWrong(question.id);
    } else {
      addWrong(question.id);
    }
    p.last = Boolean(correct);
    state.progress[question.id] = p;
  }

  // ------------------------------------------------------------------------
  // Sound effects (Web Audio, no assets)
  // ------------------------------------------------------------------------

  function getAudio() {
    if (!state.sound) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playTones(tones, wave = 'sine') {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    tones.forEach(([freq, start, dur, vol = 0.045]) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.04);
      } catch (e) {
        /* ignore audio errors */
      }
    });
  }

  const sfx = {
    click() { playTones([[430, 0, 0.045, 0.018]], 'triangle'); },
    correct() { playTones([[660, 0, 0.11, 0.04], [880, 0.085, 0.16, 0.04]]); },
    wrong() { playTones([[190, 0, 0.16, 0.045], [145, 0.1, 0.2, 0.04]], 'triangle'); },
    finish(passed) {
      if (passed) playTones([[523, 0, 0.12, 0.04], [659, 0.1, 0.12, 0.04], [784, 0.2, 0.22, 0.045]]);
      else playTones([[330, 0, 0.15, 0.04], [262, 0.12, 0.24, 0.04]], 'triangle');
    },
  };

  function updateSoundButton() {
    const btn = $('#soundBtn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(Boolean(state.sound)));
    const label = $('#soundLabel');
    if (label) label.textContent = state.sound ? 'SFX ON' : 'SFX OFF';
  }

  function toggleSound() {
    state.sound = !state.sound;
    saveState();
    updateSoundButton();
    if (state.sound) sfx.click();
    showToast(state.sound ? 'Sound effects on.' : 'Sound effects muted.');
  }

  // ------------------------------------------------------------------------
  // Toast + modal infrastructure
  // ------------------------------------------------------------------------

  function showToast(message, type = 'info') {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `toast ${type === 'warn' ? 'warn' : type === 'error' ? 'error' : ''}`.trim();
    el.textContent = message;
    wrap.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('leaving');
      window.setTimeout(() => el.remove(), 240);
    }, 3200);
  }

  function openModal(html, onMount) {
    const backdrop = $('#modalBackdrop');
    const body = $('#modalBody');
    if (!backdrop || !body) return;
    lastFocusedBeforeModal = document.activeElement;
    body.innerHTML = html;
    backdrop.hidden = false;
    modalOpen = true;
    document.body.style.overflow = 'hidden';
    if (typeof onMount === 'function') onMount(body);
    const focusTarget = body.querySelector('.btn, button') || $('#modalBox');
    if (focusTarget) {
      window.setTimeout(() => {
        try { focusTarget.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }, 0);
    }
  }

  function closeModal() {
    if (!modalOpen) return;
    const backdrop = $('#modalBackdrop');
    const body = $('#modalBody');
    if (backdrop) backdrop.hidden = true;
    if (body) body.innerHTML = '';
    modalOpen = false;
    document.body.style.overflow = '';
    if (lastFocusedBeforeModal && lastFocusedBeforeModal.isConnected) {
      try { lastFocusedBeforeModal.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocusedBeforeModal = null;
  }

  function trapFocus(event) {
    const box = $('#modalBox');
    if (!box) return;
    const focusables = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', box)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openConfirmModal({ kicker, title, html, confirmLabel, cancelLabel = 'Cancel', confirmClass = 'btn-primary', onConfirm }) {
    const markup = `
      <span class="modal-kicker">${escapeHtml(kicker || 'CONFIRM')}</span>
      <h2 id="modalTitle">${escapeHtml(title)}</h2>
      <div class="modal-copy">${html || ''}</div>
      <div class="modal-actions">
        <button class="btn btn-secondary" id="modalCancel" type="button">${escapeHtml(cancelLabel)}</button>
        <button class="btn ${confirmClass}" id="modalConfirm" type="button">${escapeHtml(confirmLabel)}</button>
      </div>`;
    openModal(markup, (body) => {
      body.querySelector('#modalCancel').addEventListener('click', closeModal);
      body.querySelector('#modalConfirm').addEventListener('click', () => {
        closeModal();
        onConfirm();
      });
    });
  }

  // ------------------------------------------------------------------------
  // Screen switching + top bar state
  // ------------------------------------------------------------------------

  function setTopActionsEnabled(enabled) {
    const help = $('#helpBtn');
    const reset = $('#resetBtn');
    if (help) {
      help.disabled = !enabled;
      help.title = enabled ? '' : 'Finish or exit the current run first';
    }
    if (reset) {
      reset.disabled = !enabled;
      reset.title = enabled ? 'Reset progress' : 'Finish or exit the current run first';
    }
  }

  function showScreen(id) {
    $$('.screen').forEach((screen) => {
      const active = screen.id === id;
      screen.classList.toggle('active', active);
      screen.hidden = !active;
    });
    setTopActionsEnabled(id !== 'screen-quiz');
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------------------
  // Home rendering
  // ------------------------------------------------------------------------

  function renderHome() {
    updateSoundButton();
    renderOperatorCard();
    renderStages();
    renderHistory();
    updateReviewBadges();
  }

  function renderOperatorCard() {
    const rank = getRank(state.xp);
    const explored = Object.keys(state.progress).length;
    const accuracy = state.totalAnswered ? Math.round((state.totalCorrect / state.totalAnswered) * 100) : 0;
    const total = QUESTIONS.length || 532;

    $('#rankBadge').textContent = pad2(rank.level);
    $('#rankName').textContent = rank.current.name;
    $('#operatorLevelChip').textContent = `LVL ${rank.level}`;
    $('#xpValue').textContent = state.xp.toLocaleString();
    $('#xpBar').style.width = `${rank.progress}%`;
    $('#xpProgress').setAttribute('aria-valuenow', String(Math.round(rank.progress)));
    $('#xpProgress').setAttribute('aria-valuetext', `${Math.round(rank.progress)}% to next rank`);
    if (rank.next) {
      $('#rankNext').textContent = `Next rank at ${rank.next.min.toLocaleString()} XP`;
      $('#rankNextName').textContent = `Next: ${rank.next.name}`;
    } else {
      $('#rankNext').textContent = 'Maximum rank reached';
      $('#rankNextName').textContent = 'Legend status';
    }
    $('#statExplored').textContent = String(explored);
    $('#statAccuracy').textContent = `${accuracy}%`;
    $('#statStreak').textContent = String(state.bestStreak);
    $('#coverageText').textContent = `${explored} / ${total}`;
    $('#coverageBar').style.width = `${total ? Math.round((explored / total) * 100) : 0}%`;
  }

  function updateReviewBadges() {
    const count = state.wrongIds.length;
    const ids = ['#reviewCountBadge', '#reviewCountInline'];
    ids.forEach((selector) => {
      const el = $(selector);
      if (el) el.textContent = String(count);
    });
  }

  function renderStages() {
    const grid = $('#stageGrid');
    if (!grid) return;
    grid.innerHTML = '';
    CATEGORIES.forEach((cat, idx) => {
      const st = state.stages[cat.id] || { bestScore: 0, attempts: 0, cleared: false };
      const unlocked = isStageUnlocked(idx);
      const locked = !unlocked && !st.cleared;
      const stats = getCategoryStats(cat.id);
      const status = st.cleared ? 'CLEARED' : unlocked ? 'READY' : 'LOCKED';
      const statusClass = st.cleared ? 'status-cleared' : unlocked ? 'status-ready' : 'status-locked';
      let foot;
      if (st.cleared) {
        foot = `Cleared &middot; Best ${st.bestScore}/${stats.total}`;
      } else if (unlocked) {
        foot = `${stats.total} questions &middot; 60% to clear`;
      } else {
        foot = `Clear Stage ${pad2(idx)} with 60%+ to unlock`;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stage-card${st.cleared ? ' cleared' : ''}${locked ? ' locked' : ''}`;
      btn.dataset.category = cat.id;
      btn.setAttribute('aria-label', `Stage ${pad2(idx + 1)}: ${cat.name}. ${cap(status.toLowerCase())}. Open details and drill options.`);
      btn.innerHTML = `
        <span class="stage-top">
          <span class="stage-num">STAGE ${pad2(idx + 1)}</span>
          <span class="stage-status ${statusClass}">${status}</span>
        </span>
        <span class="stage-name">${escapeHtml(cat.name)}</span>
        <span class="stage-blurb">${escapeHtml(cat.blurb)}</span>
        <span class="stage-progress-row">
          <span>Mastery <b>${stats.masteryPct}%</b></span>
          <span>Explored <b>${stats.explored}/${stats.total}</b></span>
          <span>Best <b>${st.attempts ? `${st.bestScore}/${stats.total}` : '&mdash;'}</b></span>
        </span>
        <span class="mastery-bar"><span style="width:${stats.masteryPct}%"></span></span>
        <span class="stage-foot">
          <span class="stage-lock">${foot}</span>
          <span class="stage-cta">Open <span aria-hidden="true">&rarr;</span></span>
        </span>`;
      btn.addEventListener('click', () => openStageModal(cat.id));
      grid.appendChild(btn);
    });
  }

  function renderHistory() {
    const section = $('#historySection');
    const list = $('#historyList');
    if (!section || !list) return;
    const rows = state.history.slice(0, 6);
    if (!rows.length) {
      section.hidden = true;
      list.innerHTML = '';
      return;
    }
    section.hidden = false;
    list.innerHTML = rows.map((item) => {
      const mode = escapeHtml(item.modeLabel || 'RUN');
      const title = escapeHtml(item.title || 'Practice run');
      const score = `${Number(item.score) || 0}/${Number(item.total) || 0}`;
      const pct = Number(item.pct) || 0;
      const date = escapeHtml(formatDateTime(item.date));
      return `
        <div class="history-row">
          <span class="history-mode">${mode}</span>
          <span class="history-title">${title}</span>
          <span class="history-score">${score} &middot; ${pct}%</span>
          <span class="history-date">${date}</span>
        </div>`;
    }).join('');
  }

  // ------------------------------------------------------------------------
  // Run lifecycle + timer
  // ------------------------------------------------------------------------

  function stopRunTimer(r) {
    if (r && r.timerId != null) {
      window.clearInterval(r.timerId);
      r.timerId = null;
    }
  }

  function currentElapsed(r) {
    if (!r || !r.startedAt) return 0;
    const raw = Math.max(0, Math.floor((Date.now() - r.startedAt) / 1000));
    return r.durationSec != null ? Math.min(r.durationSec, raw) : raw;
  }

  function updateTimerDisplay() {
    const el = $('#quizTimer');
    if (!el || !run) return;
    if (run.durationSec != null) {
      const remaining = Math.max(0, Math.ceil((run.deadline - Date.now()) / 1000));
      el.textContent = formatTime(remaining);
      el.className = 'quiz-timer' + (remaining <= 60 ? ' timer-danger' : remaining <= 300 ? ' timer-warn' : '');
      el.setAttribute('aria-label', `Time remaining ${formatTime(remaining)}`);
    } else {
      const elapsed = currentElapsed(run);
      el.textContent = formatTime(elapsed);
      el.className = 'quiz-timer';
      el.setAttribute('aria-label', `Elapsed time ${formatTime(elapsed)}`);
    }
  }

  function startRunTimer(r) {
    stopRunTimer(r);
    r.startedAt = Date.now();
    r.elapsed = 0;
    r.deadline = r.durationSec != null ? r.startedAt + r.durationSec * 1000 : null;
    updateTimerDisplay();
    const tick = () => {
      if (!run || run !== r || r.finished) return;
      if (r.durationSec != null) {
        const remaining = Math.max(0, Math.ceil((r.deadline - Date.now()) / 1000));
        updateTimerDisplay();
        if (remaining <= 0) finishRun({ timedOut: true });
      } else {
        updateTimerDisplay();
      }
    };
    r.timerId = window.setInterval(tick, r.durationSec != null ? 250 : 500);
  }

  function startRun(config) {
    if (run) stopRunTimer(run);
    const qs = Array.isArray(config.questions) ? config.questions.slice() : [];
    if (!qs.length) {
      showToast('No questions available for that run.', 'warn');
      return;
    }
    run = {
      mode: config.mode,
      modeLabel: config.modeLabel,
      title: config.title,
      questions: qs,
      answers: new Array(qs.length).fill(null),
      revealed: new Array(qs.length).fill(false),
      marked: new Set(),
      index: 0,
      timerId: null,
      startedAt: Date.now(),
      deadline: null,
      durationSec: config.durationSec == null ? null : config.durationSec,
      elapsed: 0,
      streak: 0,
      bestStreak: 0,
      correctCount: 0,
      answeredCount: 0,
      xpEarned: 0,
      immediateFeedback: config.immediateFeedback !== false,
      passPct: config.passPct == null ? null : config.passPct,
      categoryId: config.categoryId || null,
      stageIndex: config.stageIndex == null ? null : config.stageIndex,
      drillCount: config.drillCount || null,
      finished: false,
      timeExpired: false,
    };

    $('#quizModeChip').textContent = run.modeLabel;
    $('#quizTitle').textContent = run.title;
    $('#paletteCard').hidden = run.mode !== 'exam';
    $('#quizAsideNote').textContent = run.mode === 'exam'
      ? `No feedback until submit. ${EXAM_TARGET_PCT}%+ is a practice benchmark; official OSCP+ uses scaled scoring (400/500) with no fixed raw pass mark.`
      : 'Pick an answer to lock it in. Keyboard: 1–4 or A–D.';

    if (run.mode === 'exam') {
      $('#liveTelemetry').innerHTML = `
        <div><strong id="liveAnswered">0</strong><span>Answered</span></div>
        <div><strong id="liveMarked">0</strong><span>Marked</span></div>
        <div><strong id="liveUnanswered">${qs.length}</strong><span>Unanswered</span></div>
        <div><strong>${EXAM_TARGET_PCT}%+</strong><span>Benchmark</span></div>`;
      buildPalette(qs.length);
    } else {
      $('#liveTelemetry').innerHTML = `
        <div><strong id="liveScore">0/0</strong><span>Score</span></div>
        <div><strong id="liveStreak">0</strong><span>Streak</span></div>
        <div><strong id="liveXp">+0</strong><span>XP</span></div>
        <div><strong id="liveAccuracy">&mdash;</strong><span>Accuracy</span></div>`;
      $('#paletteGrid').innerHTML = '';
    }

    hideFeedback();
    $('#quizMain').classList.remove('shake');
    lastResult = null;
    showScreen('screen-quiz');
    renderQuestion();
    updateLiveTelemetry();
    startRunTimer(run);
    updateProgressBar();
  }

  function buildPalette(count) {
    const grid = $('#paletteGrid');
    if (!grid) return;
    grid.innerHTML = '';
    for (let i = 0; i < count; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.textContent = String(i + 1);
      btn.setAttribute('aria-label', `Go to question ${i + 1}`);
      btn.addEventListener('click', () => goToQuestion(i));
      grid.appendChild(btn);
    }
  }

  function updateProgressBar() {
    if (!run) return;
    const total = run.questions.length;
    const pct = total ? ((run.index + 1) / total) * 100 : 0;
    const bar = $('#quizProgressBar');
    if (bar) bar.style.width = `${pct}%`;
    const text = $('#quizProgressText');
    if (text) text.textContent = `Question ${run.index + 1} / ${total}`;
  }

  function updateLiveTelemetry() {
    if (!run) return;
    if (run.mode === 'exam') {
      const answered = run.answers.filter((a) => a !== null).length;
      const set = (id, value) => {
        const el = $(id);
        if (el) el.textContent = String(value);
      };
      set('#liveAnswered', answered);
      set('#liveMarked', run.marked.size);
      set('#liveUnanswered', run.questions.length - answered);
    } else {
      const set = (id, value) => {
        const el = $(id);
        if (el) el.textContent = String(value);
      };
      set('#liveScore', `${run.correctCount}/${run.answeredCount}`);
      set('#liveStreak', run.streak);
      set('#liveXp', `+${run.xpEarned}`);
      const acc = run.answeredCount ? Math.round((run.correctCount / run.answeredCount) * 100) : null;
      set('#liveAccuracy', acc === null ? '—' : `${acc}%`);
    }
  }

  function updatePalette() {
    if (!run || run.mode !== 'exam') return;
    const buttons = $$('#paletteGrid .palette-btn');
    let answered = 0;
    buttons.forEach((btn, i) => {
      const isAnswered = run.answers[i] !== null;
      if (isAnswered) answered += 1;
      btn.classList.toggle('answered', isAnswered);
      btn.classList.toggle('marked', run.marked.has(i));
      btn.classList.toggle('current', i === run.index);
      if (i === run.index) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
    const progress = $('#paletteProgress');
    if (progress) progress.textContent = `${answered} / ${run.questions.length} answered`;
  }

  function updateMarkBtn() {
    const btn = $('#markBtn');
    if (!btn) return;
    if (!run || run.mode !== 'exam') {
      btn.hidden = true;
      return;
    }
    const marked = run.marked.has(run.index);
    btn.hidden = false;
    btn.classList.toggle('marked', marked);
    btn.setAttribute('aria-pressed', String(marked));
    btn.textContent = marked ? '★ Marked' : '☆ Mark for review';
  }

  function nextButtonLabel() {
    if (!run) return 'Next <span aria-hidden="true">&rarr;</span>';
    const last = run.index === run.questions.length - 1;
    if (run.mode === 'exam') {
      return last ? 'Submit exam <span aria-hidden="true">&rarr;</span>' : 'Next <span aria-hidden="true">&rarr;</span>';
    }
    return last ? 'Finish run <span aria-hidden="true">&#10003;</span>' : 'Next <span aria-hidden="true">&rarr;</span>';
  }

  // ------------------------------------------------------------------------
  // Question rendering
  // ------------------------------------------------------------------------

  function renderQuestion() {
    if (!run) return;
    const q = run.questions[run.index];
    const idx = run.index;
    const revealed = run.revealed[idx];

    $('#qCategoryChip').textContent = q.categoryName;
    const diffEl = $('#qDiffChip');
    diffEl.textContent = q.difficulty.toUpperCase();
    diffEl.className = `chip diff-chip diff-${q.difficulty}`;
    $('#qTypeChip').textContent = q.type === 'scenario' ? 'SCENARIO' : 'CONCEPT';
    $('#qIndex').textContent = `Q${pad2(idx + 1)} / ${run.questions.length}`;
    $('#questionText').textContent = q.question;

    renderOptions();
    if (revealed) renderFeedback(q, run.answers[idx]);
    else hideFeedback();

    const prev = $('#prevBtn');
    prev.hidden = idx === 0;
    prev.disabled = idx === 0;

    const clear = $('#clearBtn');
    clear.hidden = !(run.mode === 'exam' && run.answers[idx] !== null);

    const next = $('#nextBtn');
    next.disabled = run.immediateFeedback ? !revealed : false;
    next.innerHTML = nextButtonLabel();

    updateMarkBtn();
    updateProgressBar();
    updateLiveTelemetry();
    if (run.mode === 'exam') updatePalette();
  }

  function renderOptions() {
    const list = $('#optionsList');
    if (!list || !run) return;
    const q = run.questions[run.index];
    const idx = run.index;
    const selected = run.answers[idx];
    const revealed = run.revealed[idx];
    list.innerHTML = '';

    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option';
      btn.dataset.index = String(i);

      const key = document.createElement('span');
      key.className = 'option-key';
      key.textContent = LETTERS[i];
      const text = document.createElement('span');
      text.className = 'option-text';
      text.textContent = opt;
      const mark = document.createElement('span');
      mark.className = 'option-mark';
      mark.setAttribute('aria-hidden', 'true');
      btn.append(key, text, mark);

      if (revealed) {
        btn.disabled = true;
        let stateLabel = 'not selected';
        if (i === q.answer) {
          btn.classList.add('correct');
          mark.textContent = '✓';
          stateLabel = 'correct answer';
        } else if (i === selected) {
          btn.classList.add('wrong');
          mark.textContent = '✕';
          stateLabel = 'your answer, incorrect';
        } else {
          btn.classList.add('dimmed');
        }
        btn.setAttribute('aria-label', `${LETTERS[i]}: ${opt}. ${stateLabel}.`);
      } else {
        if (i === selected) {
          btn.classList.add('selected');
          btn.setAttribute('aria-pressed', 'true');
        } else {
          btn.setAttribute('aria-pressed', 'false');
        }
        btn.setAttribute('aria-label', `${LETTERS[i]}: ${opt}`);
        btn.addEventListener('click', () => selectOption(i));
      }
      list.appendChild(btn);
    });
  }

  function renderFeedback(question, selected) {
    const correct = selected === question.answer;
    const panel = $('#feedbackPanel');
    panel.hidden = false;
    panel.className = `feedback ${correct ? 'correct' : 'wrong'}`;
    $('#feedbackIcon').textContent = correct ? '✓' : '✕';
    $('#feedbackTitle').textContent = correct ? 'Correct' : 'Not quite';
    $('#feedbackSub').textContent = correct
      ? `+${xpFor(question)} XP · ${cap(question.difficulty)} · ${question.type === 'scenario' ? 'Scenario' : 'Concept'}`
      : `Correct answer: ${LETTERS[question.answer]} — ${question.options[question.answer]}`;
    $('#feedbackExplanation').textContent = question.explanation;
  }

  function hideFeedback() {
    const panel = $('#feedbackPanel');
    panel.hidden = true;
    panel.className = 'feedback';
    $('#feedbackSub').textContent = '';
    $('#feedbackExplanation').textContent = '';
  }

  // ------------------------------------------------------------------------
  // Answering + navigation
  // ------------------------------------------------------------------------

  function selectOption(optionIndex) {
    if (!run || run.finished) return;
    const q = run.questions[run.index];
    const idx = run.index;
    if (optionIndex < 0 || optionIndex >= q.options.length) return;

    if (run.immediateFeedback) {
      if (run.revealed[idx]) return;
      run.answers[idx] = optionIndex;
      run.revealed[idx] = true;
      run.answeredCount += 1;
      const correct = optionIndex === q.answer;
      if (correct) {
        run.correctCount += 1;
        run.streak += 1;
        run.bestStreak = Math.max(run.bestStreak, run.streak);
        run.xpEarned += xpFor(q);
        state.bestStreak = Math.max(state.bestStreak, run.streak);
        applyResult(q, true);
        sfx.correct();
      } else {
        run.streak = 0;
        applyResult(q, false);
        sfx.wrong();
        const main = $('#quizMain');
        main.classList.remove('shake');
        void main.offsetWidth;
        main.classList.add('shake');
        window.setTimeout(() => main.classList.remove('shake'), 330);
      }
      saveState();
      renderOptions();
      renderFeedback(q, optionIndex);
      updateLiveTelemetry();
      updateProgressBar();
      const next = $('#nextBtn');
      next.disabled = false;
      next.innerHTML = nextButtonLabel();
      $('#clearBtn').hidden = true;
      $('#prevBtn').hidden = idx === 0;
      next.focus({ preventScroll: true });
    } else {
      run.answers[idx] = optionIndex;
      renderOptions();
      $('#clearBtn').hidden = false;
      updateLiveTelemetry();
      updatePalette();
      sfx.click();
    }
  }

  function scrollQuizTop() {
    const wrap = $('#screen-quiz .quiz-wrap');
    if (!wrap) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = wrap.getBoundingClientRect().top + window.scrollY - 78;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }

  function goToQuestion(index) {
    if (!run || run.finished || run.mode !== 'exam') return;
    if (index < 0 || index >= run.questions.length || index === run.index) return;
    run.index = index;
    renderQuestion();
    scrollQuizTop();
    sfx.click();
  }

  function handleNext() {
    if (!run || run.finished) return;
    if (run.immediateFeedback && !run.revealed[run.index]) return;
    if (run.mode === 'exam' && run.index === run.questions.length - 1) {
      requestExamSubmit();
      return;
    }
    if (run.index < run.questions.length - 1) {
      if (run.mode === 'exam') sfx.click();
      run.index += 1;
      renderQuestion();
      scrollQuizTop();
    } else if (run.immediateFeedback) {
      finishRun({ timedOut: false });
    }
  }

  function handlePrev() {
    if (!run || run.finished || run.index <= 0) return;
    run.index -= 1;
    renderQuestion();
    scrollQuizTop();
    sfx.click();
  }

  function toggleMark() {
    if (!run || run.finished || run.mode !== 'exam') return;
    if (run.marked.has(run.index)) run.marked.delete(run.index);
    else run.marked.add(run.index);
    updateMarkBtn();
    updatePalette();
    updateLiveTelemetry();
    sfx.click();
  }

  function clearAnswer() {
    if (!run || run.finished || run.mode !== 'exam') return;
    if (run.answers[run.index] === null) return;
    run.answers[run.index] = null;
    renderOptions();
    const clearBtn = $('#clearBtn');
    if (clearBtn) clearBtn.hidden = true;
    updateLiveTelemetry();
    updatePalette();
    sfx.click();
  }

  function requestExamSubmit() {
    if (!run || run.finished || run.mode !== 'exam') return;
    const total = run.questions.length;
    const answered = run.answers.filter((a) => a !== null).length;
    const unanswered = total - answered;
    const note = unanswered > 0
      ? `<p><strong style="color:#fde68a">${unanswered} question${unanswered === 1 ? '' : 's'} still unanswered.</strong> Unanswered questions are marked wrong.</p><p>Once you submit, answers lock and your score is shown immediately.</p>`
      : '<p>All questions answered. Once you submit, answers lock and your score is shown immediately.</p>';
    openConfirmModal({
      kicker: 'EXAM SPRINT',
      title: 'Submit your exam?',
      html: note,
      confirmLabel: 'Submit exam',
      cancelLabel: 'Keep working',
      onConfirm: () => finishRun({ timedOut: false }),
    });
  }

  // ------------------------------------------------------------------------
  // Finishing a run
  // ------------------------------------------------------------------------

  function finishRun(options) {
    if (!run || run.finished) return;
    const timedOut = Boolean(options && options.timedOut);
    run.finished = true;
    run.timeExpired = timedOut;
    run.elapsed = currentElapsed(run);
    stopRunTimer(run);
    if (modalOpen) closeModal();

    if (run.mode === 'exam') {
      let streak = 0;
      run.answeredCount = 0;
      run.correctCount = 0;
      run.xpEarned = 0;
      run.bestStreak = 0;
      run.questions.forEach((q, i) => {
        const selected = run.answers[i];
        const correct = selected !== null && selected === q.answer;
        if (selected !== null) run.answeredCount += 1;
        if (correct) {
          run.correctCount += 1;
          run.xpEarned += xpFor(q);
          streak += 1;
          if (streak > run.bestStreak) run.bestStreak = streak;
          applyResult(q, true);
        } else {
          streak = 0;
          applyResult(q, false);
        }
      });
      state.bestStreak = Math.max(state.bestStreak, run.bestStreak);
    }

    const total = run.questions.length;
    const pct = total ? Math.round((run.correctCount / total) * 100) : 0;
    const rawPct = total ? (run.correctCount / total) * 100 : 0;
    let passed = null;
    let newlyUnlocked = null;

    if (run.mode === 'campaign' && run.categoryId) {
      const stage = state.stages[run.categoryId];
      const wasCleared = stage.cleared;
      stage.attempts += 1;
      if (run.correctCount > stage.bestScore) stage.bestScore = run.correctCount;
      passed = rawPct >= STAGE_PASS_PCT;
      if (passed) {
        stage.cleared = true;
        const nextIndex = (run.stageIndex == null ? 0 : run.stageIndex) + 1;
        if (!wasCleared && nextIndex < CATEGORIES.length) newlyUnlocked = CATEGORIES[nextIndex];
      }
    } else if (run.mode === 'exam') {
      passed = null; // practice sprint has no official pass/fail under scaled scoring
    }

    state.history.unshift({
      date: Date.now(),
      mode: run.mode,
      modeLabel: run.modeLabel,
      title: run.title,
      score: run.correctCount,
      total,
      pct,
      xp: run.xpEarned,
      timeSec: run.elapsed,
    });
    state.history = state.history.slice(0, 8);
    saveState();

    lastResult = {
      correct: run.correctCount,
      total,
      pct,
      rawPct,
      passed,
      newlyUnlocked,
      timedOut: run.timeExpired,
      elapsed: run.elapsed,
      questions: run.questions,
      answers: run.answers.slice(),
      mode: run.mode,
      modeLabel: run.modeLabel,
      title: run.title,
      xpEarned: run.xpEarned,
      bestStreak: run.bestStreak,
      categoryId: run.categoryId,
      drillCount: run.drillCount,
      stageIndex: run.stageIndex,
      benchmarkPct: run.mode === 'exam' ? EXAM_TARGET_PCT : null,
    };

    renderResult();
    showScreen('screen-result');
    if (run.mode === 'campaign') sfx.finish(Boolean(passed));
    else if (run.mode === 'exam') sfx.finish(rawPct >= EXAM_TARGET_PCT);
    else sfx.finish(pct >= 60);
  }

  // ------------------------------------------------------------------------
  // Result screen
  // ------------------------------------------------------------------------

  function renderResult() {
    if (!lastResult) return;
    const res = lastResult;
    const total = res.total;
    const correct = res.correct;
    const pct = res.pct;
    const mode = res.mode;
    const timeText = formatDuration(res.elapsed);
    const passPct = mode === 'campaign' ? STAGE_PASS_PCT : null;
    const failed = mode === 'campaign' && res.passed === false;

    const hero = $('#screen-result .result-hero');
    hero.classList.toggle('result-fail', failed || (mode !== 'exam' && res.passed === null && pct < 50) || (mode === 'exam' && pct < 50));

    const ring = $('#screen-result .score-ring-wrap');
    ring.classList.remove('pass', 'fail', 'amber');
    if (res.passed === true) ring.classList.add('pass');
    else if (failed) ring.classList.add('fail');
    else if (mode === 'exam') {
      if (pct >= EXAM_TARGET_PCT) ring.classList.add('pass');
      else if (pct >= 60) ring.classList.add('amber');
      else ring.classList.add('fail');
    } else if (pct >= 80) ring.classList.add('pass');
    else if (pct >= 60) ring.classList.add('amber');
    else ring.classList.add('fail');

    const meter = $('#scoreMeter');
    const circumference = 2 * Math.PI * 84;
    meter.style.strokeDasharray = String(circumference);
    meter.style.transition = 'none';
    meter.style.strokeDashoffset = String(circumference);
    void meter.getBoundingClientRect();
    meter.style.transition = '';
    window.requestAnimationFrame(() => {
      meter.style.strokeDashoffset = String(circumference * (1 - pct / 100));
    });

    $('#resultPercent').textContent = `${pct}%`;
    $('#resultScore').textContent = `${correct} / ${total}`;

    let kicker = res.modeLabel || 'RUN COMPLETE';
    let title = '';
    let subtitle = '';
    const missedCount = total - correct;
    const missedWord = `${missedCount} missed question${missedCount === 1 ? '' : 's'}`;

    if (mode === 'exam') {
      kicker = `EXAM SPRINT · ${res.timedOut ? 'TIME EXPIRED' : 'SUBMITTED'} · KNOWLEDGE BENCHMARK`;
      if (pct >= 90) title = 'Exam-ready knowledge range.';
      else if (pct >= EXAM_TARGET_PCT) title = 'Practice benchmark cleared.';
      else if (pct >= 70) title = 'Close — keep drilling.';
      else if (pct >= 55) title = 'Foundations are forming.';
      else title = 'More reps before exam day.';
      const timedNote = res.timedOut ? 'Time expired; unanswered questions counted as wrong. ' : '';
      const benchNote = pct >= EXAM_TARGET_PCT
        ? `You cleared the ${EXAM_TARGET_PCT}%+ practice benchmark.`
        : `Aim for ${EXAM_TARGET_PCT}%+ on this knowledge sprint before exam day.`;
      subtitle = `${timedNote}You scored ${correct}/${total} (${pct}%) in ${timeText}. ${benchNote} Official OSCP+ uses equated scaled scoring (100–500, 400 passes) with no fixed raw-point cutoff, so this sprint is an unofficial knowledge check — not a score prediction.`;
    } else if (mode === 'campaign') {
      const idx = res.stageIndex == null ? 0 : res.stageIndex;
      kicker = `CAMPAIGN · STAGE ${pad2(idx + 1)}`;
      if (res.passed) {
        title = 'Stage cleared.';
        if (res.newlyUnlocked) {
          const nextIndex = CATEGORIES.findIndex((c) => c.id === res.newlyUnlocked.id);
          subtitle = `You scored ${correct}/${total} (${pct}%) and cleared Stage ${pad2(idx + 1)}. ${res.newlyUnlocked.name} is unlocked — next stop: Stage ${pad2(nextIndex + 1)}.`;
        } else if (idx === CATEGORIES.length - 1) {
          subtitle = `You scored ${correct}/${total} (${pct}%) and cleared the final stage. All 10 stages are cleared — campaign complete.`;
        } else {
          subtitle = `You scored ${correct}/${total} (${pct}%). Stage ${pad2(idx + 1)} remains cleared; push your best score higher or drill a weak domain.`;
        }
      } else {
        title = 'Stage not cleared.';
        subtitle = `You scored ${correct}/${total} (${pct}%). Score ${STAGE_PASS_PCT}% (${Math.ceil((total * STAGE_PASS_PCT) / 100)}/${total}) or higher to clear Stage ${pad2(idx + 1)}. Missed questions are waiting in Review Mistakes.`;
      }
    } else if (mode === 'review') {
      kicker = 'REVIEW · SESSION COMPLETE';
      title = state.wrongIds.length === 0 ? 'Queue cleared.' : 'Review complete.';
      const remaining = state.wrongIds.length;
      subtitle = `You answered ${correct}/${total} (${pct}%) correctly in ${timeText}. ` + (remaining === 0
        ? 'Your mistake queue is empty — go earn some new ones.'
        : `${remaining} question${remaining === 1 ? '' : 's'} still in your mistake queue.`);
    } else {
      kicker = `${res.modeLabel || 'PRACTICE'} · RUN COMPLETE`;
      if (pct >= 90) title = 'Dominating.';
      else if (pct >= 75) title = 'Strong run.';
      else if (pct >= 60) title = 'Solid run.';
      else if (pct >= 40) title = 'Getting warmer.';
      else title = 'More reps needed.';
      subtitle = `You answered ${correct}/${total} (${pct}%) correctly in ${timeText}. ` + (correct === total
        ? 'Flawless — every answer landed.'
        : `${missedWord} added to your review queue.`);
    }

    $('#resultKicker').textContent = kicker;
    $('#resultTitle').textContent = title;
    $('#resultSubtitle').textContent = subtitle;

    const chips = [];
    chips.push(`<span class="chip">${escapeHtml(res.title)}</span>`);
    chips.push(`<span class="chip">TIME ${escapeHtml(timeText)}</span>`);
    if (mode === 'exam') {
      if (pct >= EXAM_TARGET_PCT) {
        chips.push(`<span class="chip chip-cyan">PRACTICE BENCHMARK MET &middot; ${EXAM_TARGET_PCT}%+</span>`);
      } else {
        chips.push(`<span class="chip" style="color:#fde68a;border-color:rgba(251,191,36,.35);background:rgba(251,191,36,.08)">BELOW ${EXAM_TARGET_PCT}% BENCHMARK</span>`);
      }
      chips.push('<span class="chip">OFFICIAL OSCP+: SCALED 400/500</span>');
    } else if (passPct != null) {
      if (res.passed) {
        chips.push(`<span class="chip chip-cyan">PASS &middot; ${passPct}% MARK</span>`);
      } else {
        chips.push('<span class="chip" style="color:#fecdd3;border-color:rgba(251,113,133,.35);background:rgba(251,113,133,.08)">FAIL &middot; ' + passPct + '% MARK</span>');
      }
    }
    if (res.newlyUnlocked) {
      const nextIndex = CATEGORIES.findIndex((c) => c.id === res.newlyUnlocked.id);
      chips.push(`<span class="chip chip-cyan">UNLOCKED &middot; STAGE ${pad2(nextIndex + 1)}</span>`);
    }
    if (res.timedOut) {
      chips.push('<span class="chip" style="color:#fde68a;border-color:rgba(251,191,36,.35);background:rgba(251,191,36,.08)">TIME EXPIRED</span>');
    }
    if (res.bestStreak >= 3) chips.push(`<span class="chip">BEST STREAK ${res.bestStreak}</span>`);
    $('#resultChips').innerHTML = chips.join('');

    $('#resultStats').innerHTML = `
      <div class="res-stat accent-green"><span>Correct</span><strong>${correct}<small>/ ${total}</small></strong></div>
      <div class="res-stat"><span>Accuracy</span><strong>${pct}%</strong></div>
      <div class="res-stat"><span>Time</span><strong>${escapeHtml(timeText)}</strong></div>
      <div class="res-stat accent-cyan"><span>XP earned</span><strong>+${res.xpEarned}</strong></div>
      <div class="res-stat accent-amber"><span>Best streak</span><strong>${res.bestStreak}</strong></div>`;

    const byCat = new Map();
    res.questions.forEach((q, i) => {
      const entry = byCat.get(q.category) || { name: q.categoryName, total: 0, correct: 0 };
      entry.total += 1;
      if (res.answers[i] === q.answer) entry.correct += 1;
      byCat.set(q.category, entry);
    });
    $('#resultBreakdown').innerHTML = CATEGORIES.filter((c) => byCat.has(c.id)).map((c) => {
      const entry = byCat.get(c.id);
      const p = entry.total ? Math.round((entry.correct / entry.total) * 100) : 0;
      return `
        <div class="break-row${p < 60 ? ' low' : ''}">
          <div class="break-head"><span>${escapeHtml(c.name)}</span><span>${entry.correct}/${entry.total} &middot; ${p}%</span></div>
          <div class="break-bar"><span style="width:${p}%"></span></div>
        </div>`;
    }).join('');

    const missed = [];
    res.questions.forEach((q, i) => {
      if (res.answers[i] !== q.answer) missed.push({ q, selected: res.answers[i] });
    });
    const missedEl = $('#missedList');
    $('#missedCount').textContent = missed.length ? `${missed.length} to review` : 'Flawless run';
    if (!missed.length) {
      missedEl.innerHTML = '<div class="empty-state"><b>&#10003; NOTHING MISSED</b>Every question in this run was answered correctly. Keep the streak alive.</div>';
    } else {
      missedEl.innerHTML = missed.map(({ q, selected }) => {
        const skipped = selected === null;
        const yourAnswer = skipped ? 'Unanswered' : `${LETTERS[selected]} — ${q.options[selected]}`;
        const rightAnswer = `${LETTERS[q.answer]} — ${q.options[q.answer]}`;
        return `
          <details class="missed-item">
            <summary>
              <span class="miss-q">${escapeHtml(q.question)}</span>
              <span class="miss-badge${skipped ? ' skipped' : ''}">${skipped ? 'SKIPPED' : 'WRONG'}</span>
            </summary>
            <div class="miss-body">
              <p class="miss-answer bad"><strong>Your answer:</strong> ${escapeHtml(yourAnswer)}</p>
              <p class="miss-answer good"><strong>Correct answer:</strong> ${escapeHtml(rightAnswer)}</p>
              <p class="miss-explain">${escapeHtml(q.explanation)}</p>
            </div>
          </details>`;
      }).join('');
    }

    const againBtn = $('#resultAgainBtn');
    if (mode === 'campaign') againBtn.textContent = res.passed ? 'Replay stage' : 'Retry stage';
    else if (mode === 'exam') againBtn.textContent = 'New Exam Sprint';
    else if (mode === 'review') againBtn.textContent = 'Review next batch';
    else if (mode === 'category') againBtn.textContent = `New ${res.drillCount || ''}Q drill`;
    else againBtn.textContent = 'Play again';

    const reviewBtn = $('#resultReviewBtn');
    const wrongCount = state.wrongIds.length;
    $('#resultReviewCount').textContent = String(wrongCount);
    reviewBtn.disabled = wrongCount === 0;
  }

  // ------------------------------------------------------------------------
  // Starting runs
  // ------------------------------------------------------------------------

  function startQuick() {
    startRun({
      mode: 'quick',
      modeLabel: 'QUICK PLAY',
      title: 'Quick Play',
      questions: shuffle(QUESTIONS).slice(0, 20),
      immediateFeedback: true,
      durationSec: null,
      passPct: null,
    });
  }

  function startExam() {
    let picked = [];
    EXAM_BLUEPRINT.forEach((slot) => {
      picked.push(...shuffle(questionsForCategory(slot.id)).slice(0, slot.count));
    });
    if (picked.length < EXAM_COUNT) {
      const used = new Set(picked.map((q) => q.id));
      const rest = shuffle(QUESTIONS.filter((q) => !used.has(q.id)));
      picked.push(...rest.slice(0, EXAM_COUNT - picked.length));
    }
    picked = shuffle(picked).slice(0, EXAM_COUNT);
    startRun({
      mode: 'exam',
      modeLabel: 'EXAM SPRINT',
      title: `Exam Sprint — ${picked.length} Q · 2026 blueprint`,
      questions: picked,
      immediateFeedback: false,
      durationSec: EXAM_SECONDS,
      passPct: EXAM_TARGET_PCT,
    });
  }

  function startCampaign(catId) {
    const cat = CATEGORY_BY_ID.get(catId);
    if (!cat) return;
    const idx = cat.index;
    if (!isStageUnlocked(idx)) {
      showToast(`Stage ${pad2(idx + 1)} is locked — clear the previous stage with ${STAGE_PASS_PCT}%+ first.`, 'warn');
      return;
    }
    startRun({
      mode: 'campaign',
      modeLabel: `STAGE ${pad2(idx + 1)}`,
      title: `${cat.name} — Stage ${pad2(idx + 1)}`,
      questions: shuffle(questionsForCategory(catId)),
      immediateFeedback: true,
      durationSec: null,
      passPct: STAGE_PASS_PCT,
      categoryId: catId,
      stageIndex: idx,
    });
  }

  function startCategoryDrill(catId, count) {
    const cat = CATEGORY_BY_ID.get(catId);
    if (!cat) return;
    const pool = questionsForCategory(catId);
    const n = Math.max(1, Math.min(Number(count) || 10, pool.length));
    startRun({
      mode: 'category',
      modeLabel: 'DOMAIN DRILL',
      title: `${cat.name} — Drill ${n} Q`,
      questions: shuffle(pool).slice(0, n),
      immediateFeedback: true,
      durationSec: null,
      passPct: null,
      categoryId: catId,
      drillCount: n,
    });
  }

  function startReview() {
    const ids = state.wrongIds.filter((id) => QUESTION_BY_ID.has(id));
    if (!ids.length) {
      showToast('No mistakes queued yet — miss a question and it will land here.', 'warn');
      return;
    }
    startRun({
      mode: 'review',
      modeLabel: 'REVIEW',
      title: 'Review Mistakes',
      questions: shuffle(ids.map((id) => QUESTION_BY_ID.get(id))),
      immediateFeedback: true,
      durationSec: null,
      passPct: null,
    });
  }

  // ------------------------------------------------------------------------
  // Home modals + run exit helpers
  // ------------------------------------------------------------------------

  function openStageModal(catId) {
    const cat = CATEGORY_BY_ID.get(catId);
    if (!cat) return;
    const idx = cat.index;
    const st = state.stages[catId] || { bestScore: 0, attempts: 0, cleared: false };
    const unlocked = isStageUnlocked(idx);
    const stats = getCategoryStats(catId);
    const prevCat = idx > 0 ? CATEGORIES[idx - 1] : null;
    const total = stats.total || categoryTotal(catId);
    const passNeeded = Math.ceil((total * STAGE_PASS_PCT) / 100);
    const drill25Count = Math.min(25, total);
    const drillMarkup = [
      `<button class="btn btn-secondary" id="drill10Btn" type="button">10 Q warm-up</button>`,
      total > 25 ? `<button class="btn btn-secondary" id="drill25Btn" type="button">25 Q drill</button>` : '',
      `<button class="btn btn-secondary" id="drillAllBtn" type="button">All ${total} Q</button>`,
    ].join('');

    let note;
    if (!unlocked && !st.cleared) {
      note = `<div class="modal-lock-note"><b>LOCKED</b><span>Clear ${prevCat ? escapeHtml(prevCat.name) : 'the previous stage'} with ${STAGE_PASS_PCT}% or higher to unlock Stage ${pad2(idx + 1)}. You can still run a free drill below.</span></div>`;
    } else if (st.cleared) {
      note = `<div class="modal-lock-note" style="border-color:rgba(52,211,153,.3);background:rgba(52,211,153,.055);color:#bbf7d0"><b>CLEARED</b><span>Best score ${st.bestScore}/${total} across ${st.attempts} attempt${st.attempts === 1 ? '' : 's'}. Replay for a higher score or drill the domain.</span></div>`;
    } else {
      note = `<div class="modal-lock-note" style="border-color:rgba(34,211,238,.28);background:rgba(34,211,238,.05);color:#cffafe"><b>READY</b><span>Score ${STAGE_PASS_PCT}% (${passNeeded}/${total}) or higher to clear this stage and unlock the next one.</span></div>`;
    }

    const startLabel = st.cleared ? `Replay Stage ${pad2(idx + 1)} — ${total} Q` : `Start Stage ${pad2(idx + 1)} — ${total} Q`;
    const markup = `
      <span class="modal-kicker">CAMPAIGN STAGE ${pad2(idx + 1)} / ${CATEGORIES.length}</span>
      <div class="modal-cat-head">
        <span class="modal-cat-num" aria-hidden="true">${pad2(idx + 1)}</span>
        <div>
          <h2 id="modalTitle">${escapeHtml(cat.name)}</h2>
          <p>${escapeHtml(cat.blurb)}</p>
        </div>
      </div>
      <div class="modal-stats">
        <div class="modal-stat"><strong>${total}</strong><span>Questions</span></div>
        <div class="modal-stat"><strong>${st.attempts ? `${st.bestScore}/${total}` : '&mdash;'}</strong><span>Best score</span></div>
        <div class="modal-stat"><strong>${stats.masteryPct}%</strong><span>Mastery</span></div>
        <div class="modal-stat"><strong>${stats.explored}/${total}</strong><span>Explored</span></div>
      </div>
      ${note}
      <div class="modal-actions" style="justify-content:flex-start;margin-top:18px">
        <button class="btn btn-primary" id="stageStartBtn" type="button"${unlocked || st.cleared ? '' : ' disabled'}>${escapeHtml(startLabel)} <span aria-hidden="true">&rarr;</span></button>
      </div>
      <div class="modal-section">
        <span class="modal-kicker">FREE DRILL &middot; NO UNLOCK REQUIRED</span>
        <p>Practice a shorter set from this domain at any time. Drill results do not change campaign best scores.</p>
        <div class="drill-row">
          ${drillMarkup}
        </div>
      </div>`;

    openModal(markup, (body) => {
      const startBtn = body.querySelector('#stageStartBtn');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          if (startBtn.disabled) return;
          closeModal();
          startCampaign(catId);
        });
      }
      body.querySelector('#drill10Btn').addEventListener('click', () => { closeModal(); startCategoryDrill(catId, 10); });
      const drill25Btn = body.querySelector('#drill25Btn');
      if (drill25Btn) {
        drill25Btn.addEventListener('click', () => { closeModal(); startCategoryDrill(catId, drill25Count); });
      }
      body.querySelector('#drillAllBtn').addEventListener('click', () => { closeModal(); startCategoryDrill(catId, total); });
    });
  }

  function openHelpModal() {
    const markup = `
      <span class="modal-kicker">FIELD MANUAL &middot; 2026 EDITION</span>
      <h2 id="modalTitle">How to play</h2>
      <p>OSCP Arena is an <b>unofficial</b>, offline scenario trainer aligned to the current OSCP+ exam scope. It contains <b>532 scenario-based practice questions</b> across 10 exam-facing domains, written for this trainer. It contains no real exam questions and is not affiliated with OffSec.</p>

      <h3>2026 OSCP+ exam snapshot</h3>
      <ul class="how-list">
        <li><b>Time:</b> 23 hours 45 minutes for the hands-on exam, then a 24-hour documentation window that starts at your scheduled exam end time.</li>
        <li><b>Structure:</b> 3 standalone machines (20 raw points each: 10 initial access + 10 privilege escalation) plus one 3-machine Active Directory set (40 raw points: 10 / 10 / 20, starting with provided credentials in an assumed-breach scenario). Maximum 100 raw points.</li>
        <li><b>Scaled scoring:</b> for exams starting on or after 1 December 2026, 08:00 GMT, OffSec uses equated scaled scoring on a 100–500 scale, with <b>400 as the passing score</b>. There is no fixed raw cutoff; the raw points needed for 400 vary by exam set and are not published. The old 70 raw pass mark applied only before that date.</li>
        <li><b>Reality check:</b> documentation and proof handling carry major weight. You can lose points for undocumented steps, missing proof screenshots, or rule violations even after rooting a box.</li>
      </ul>

      <h3>Modes</h3>
      <ul class="how-list">
        <li><b>Quick Play</b> — 20 random scenario questions with instant feedback and explanations. No timer.</li>
        <li><b>Exam Sprint</b> — 100 questions weighted to the Arena's unofficial 2026 hands-on blueprint: 8 exam essentials/reporting, 26 AD, 12 Linux, 12 Windows, 11 web, 7 recon, 7 SQLi, 6 password, 6 pivoting, 5 tooling. That means 92 of 100 questions target practical domains, with a 90-minute countdown and no feedback until submit. Unanswered questions count as wrong. Treat 80%+ as a <b>practice benchmark</b>; this sprint is not the 23h45m practical, does not use official exam weightings, and cannot predict your official scaled score.</li>
        <li><b>Campaign</b> — 10 stages matching the 10 domains, with 16–90 questions per stage. Score 60%+ to clear a stage and unlock the next. Locked stages can still be drilled freely; short categories show 10-question and full-domain drills.</li>
        <li><b>Review Mistakes</b> — every missed question enters your error queue. Answer it correctly in any mode to remove it.</li>
      </ul>

      <h3>Scope &amp; exclusions</h3>
      <ul class="how-list">
        <li>Questions emphasize practical hands-on decisions: enumeration workflows, web exploitation, manual SQLi, cracking modes, Linux/Windows privilege escalation, AD attack paths, pivoting, public exploit modification, and the essential proof/report steps.</li>
        <li>Excluded as not part of the current OSCP+ exam scope: <b>ADCS / Active Directory Certificate Services (certificate template / ESC attacks)</b>, <b>buffer overflows / legacy stack BOF</b>, cloud and AWS, client-side and phishing/social engineering, and spoofing or poisoning attacks.</li>
        <li>Anything in the current PEN-200 syllabus and not explicitly prohibited can still appear on the exam — for example, pivoting may be required in the AD set. Always confirm current rules in the official OffSec exam guide and FAQ.</li>
      </ul>

      <h3>Exam rules to remember</h3>
      <ul class="how-list">
        <li><b>Metasploit:</b> Auxiliary, Exploit, and Post modules plus Meterpreter are limited to <b>one target machine</b>. Using a module or check locks the choice; a failed attempt cannot be moved to another box. Metasploit cannot be used for pivoting. msfvenom and multi/handler are allowed against all targets, but Meterpreter payloads are still limited to one target.</li>
        <li><b>Prohibited tools &amp; conduct:</b> automatic exploitation tools (SQLmap, SQLninja, db_autopwn, browser_autopwn), mass vulnerability scanners (Nessus, Nexpose, OpenVAS, Canvas, Core Impact, SAINT), commercial tools such as Metasploit Pro and Burp Pro, and AI chatbots/LLMs during the exam or reporting. You may search Discord for existing information, but discussing the exam or seeking/receiving help from other people is prohibited.</li>
        <li><b>Allowed examples:</b> Nmap with NSE, Nikto, Burp Free, DirBuster, Responder without poisoning/spoofing, and manual use of AD tools such as BloodHound Legacy/Community, SharpHound, PowerView, Rubeus, Mimikatz, Impacket, evil-winrm, and CrackMapExec.</li>
        <li><b>No spoofing or poisoning:</b> IP, ARP, DNS, NBNS, LLMNR, and similar spoofing/poisoning is banned, including Responder poisoning.</li>
        <li><b>Shell context:</b> a PowerShell PSSession / PowerShell Core session counts as an interactive shell and is allowed.</li>
      </ul>

      <h3>Proofs &amp; report</h3>
      <ul class="how-list">
        <li>Read <b>local.txt</b> (initial access) and <b>proof.txt</b> (root/Administrator-level access) with cat or type from their original location in an interactive shell, and show the target IP in the same screenshot. Web shells do not count. Submit both file contents in the Exam Control Panel before the exam ends.</li>
        <li>Document every step, command, and console output so another competent reader can reproduce the attack. For an unmodified exploit, cite only the URL. For a modified exploit, include the modified code, original URL, shellcode generation command, highlighted changes, and why you changed it.</li>
        <li>Submit a PDF report named <b>OSCP-OS-XXXXX-Exam-Report.pdf</b> (your OSID) inside a passwordless <b>.7z</b> archive (same base name, max 200 MB, only the PDF inside) at upload.offsec.com within 24 hours of your scheduled exam end, and verify the MD5 before submitting.</li>
      </ul>

      <h3>Scoring &amp; progress</h3>
      <ul class="how-list">
        <li>Correct answers earn <b>XP</b>: easy +10, medium +15, hard +20. XP unlocks ranks.</li>
        <li>Progress, XP, stage bests, mistake queue, history, and sound setting are saved in this browser's <b>localStorage</b> (key oscpArena.v2). Nothing leaves your machine.</li>
        <li>Keyboard during a run: <b>1–4</b> or <b>A–D</b> to answer, <b>Enter</b> for next/submit, <b>←/→</b> to navigate in Exam Sprint, and <b>M</b> to flag a question.</li>
      </ul>
      <p>OSCP+ is a hands-on practical exam. This trainer keeps only 16 questions for exam essentials and reporting, and puts the rest into practical domains and tool/command workflows. Keep doing boxes, AD labs, and full report practice alongside it. <b>Unofficial practice tool; verify all current rules with OffSec.</b></p>
      <div class="modal-actions">
        <button class="btn btn-ghost" id="modalHelpReset" type="button">Reset progress</button>
        <button class="btn btn-primary" id="modalHelpClose" type="button">Got it</button>
      </div>`;
    openModal(markup, (body) => {
      body.querySelector('#modalHelpClose').addEventListener('click', closeModal);
      body.querySelector('#modalHelpReset').addEventListener('click', () => {
        closeModal();
        openResetModal();
      });
    });
  }

  function openResetModal() {
    openConfirmModal({
      kicker: 'DANGER ZONE',
      title: 'Reset all progress?',
      html: '<p>This clears XP, rank, explored/mastery progress, cleared campaign stages, the mistake queue, and recent run history.</p><p>It cannot be undone.</p>',
      confirmLabel: 'Reset everything',
      cancelLabel: 'Keep progress',
      confirmClass: 'btn-danger',
      onConfirm: resetAllProgress,
    });
  }

  function resetAllProgress() {
    if (run) stopRunTimer(run);
    run = null;
    lastResult = null;
    state = defaultState();
    saveState();
    closeModal();
    renderHome();
    showScreen('screen-home');
    showToast('All progress reset. Fresh start ready.');
  }

  function openExitConfirm() {
    if (!run) return;
    const practice = run.immediateFeedback;
    const html = practice
      ? '<p>Answers you already submitted stay in your stats, but this run will not be scored and will not update campaign stages.</p>'
      : '<p>This Exam Sprint is in progress. If you leave now, the attempt is lost and none of your answers are recorded.</p>';
    openConfirmModal({
      kicker: 'ABANDON RUN',
      title: 'Leave this run?',
      html,
      confirmLabel: 'Leave run',
      cancelLabel: 'Stay',
      confirmClass: 'btn-danger',
      onConfirm: () => abandonRun(false),
    });
  }

  function abandonRun(showNotice = true) {
    if (run) stopRunTimer(run);
    const wasPractice = run ? run.immediateFeedback : false;
    run = null;
    lastResult = null;
    if (modalOpen) closeModal();
    renderHome();
    showScreen('screen-home');
    if (showNotice) {
      showToast(wasPractice
        ? 'Run abandoned. Practice answers already submitted remain in your stats.'
        : 'Exam Sprint abandoned. No answers were recorded.', 'warn');
    }
  }

  function goHome() {
    if (run && !run.finished) stopRunTimer(run);
    run = null;
    lastResult = null;
    if (modalOpen) closeModal();
    renderHome();
    showScreen('screen-home');
  }

  function handleQuit() {
    if (!run || run.finished) {
      goHome();
      return;
    }
    if (!run.answers.some((a) => a !== null)) {
      abandonRun(false);
      return;
    }
    openExitConfirm();
  }

  function handleBrand() {
    const quizActive = $('#screen-quiz').classList.contains('active');
    if (quizActive && run && !run.finished) {
      handleQuit();
      return;
    }
    goHome();
  }

  function playAgain() {
    if (!lastResult) return;
    const r = lastResult;
    if (r.mode === 'quick') startQuick();
    else if (r.mode === 'exam') startExam();
    else if (r.mode === 'campaign' && r.categoryId) startCampaign(r.categoryId);
    else if (r.mode === 'category' && r.categoryId) startCategoryDrill(r.categoryId, r.drillCount || 10);
    else if (r.mode === 'review') startReview();
  }

  // ------------------------------------------------------------------------
  // Events + keyboard
  // ------------------------------------------------------------------------

  function handleGlobalKeydown(event) {
    if (modalOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
      } else if (event.key === 'Tab') {
        trapFocus(event);
      }
      return;
    }
    if (!run || run.finished) return;
    const quizScreen = $('#screen-quiz');
    if (!quizScreen || !quizScreen.classList.contains('active')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const target = event.target;
    const tag = target && target.tagName ? target.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;

    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      handleQuit();
      return;
    }

    let optionIndex = -1;
    if (key >= '1' && key <= '4') optionIndex = Number(key) - 1;
    else {
      const lower = key.toLowerCase();
      if (lower.length === 1 && lower >= 'a' && lower <= 'd') optionIndex = lower.charCodeAt(0) - 97;
    }
    if (optionIndex >= 0) {
      const q = run.questions[run.index];
      if (optionIndex < q.options.length) {
        if (run.mode === 'exam' || !run.revealed[run.index]) {
          event.preventDefault();
          if (!event.repeat) selectOption(optionIndex);
        }
        return;
      }
    }

    if (key === 'Enter') {
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      if (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A') return;
      event.preventDefault();
      if (run.immediateFeedback) {
        if (run.revealed[run.index] && !$('#nextBtn').disabled) handleNext();
      } else {
        handleNext();
      }
      return;
    }

    if (run.mode === 'exam') {
      if (key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      } else if (key === 'ArrowRight') {
        event.preventDefault();
        if (run.index < run.questions.length - 1) handleNext();
      } else if (key === 'm' || key === 'M') {
        event.preventDefault();
        if (!event.repeat) toggleMark();
      }
    }
  }

  function bindEvents() {
    $('#brandBtn').addEventListener('click', handleBrand);
    $('#soundBtn').addEventListener('click', toggleSound);
    $('#helpBtn').addEventListener('click', openHelpModal);
    $('#resetBtn').addEventListener('click', openResetModal);

    $('#heroQuickBtn').addEventListener('click', startQuick);
    $('#heroExamBtn').addEventListener('click', startExam);
    $('#quickModeBtn').addEventListener('click', startQuick);
    $('#examModeBtn').addEventListener('click', startExam);
    $('#reviewModeBtn').addEventListener('click', startReview);

    $('#quitQuizBtn').addEventListener('click', handleQuit);
    $('#prevBtn').addEventListener('click', handlePrev);
    $('#nextBtn').addEventListener('click', handleNext);
    $('#markBtn').addEventListener('click', toggleMark);
    $('#clearBtn').addEventListener('click', clearAnswer);

    $('#resultAgainBtn').addEventListener('click', playAgain);
    $('#resultReviewBtn').addEventListener('click', () => {
      if (state.wrongIds.length) startReview();
    });
    $('#resultHomeBtn').addEventListener('click', goHome);

    $('#modalClose').addEventListener('click', closeModal);
    $('#modalBackdrop').addEventListener('mousedown', (event) => {
      if (event.target === event.currentTarget) closeModal();
    });

    document.addEventListener('keydown', handleGlobalKeydown);
  }

  function init() {
    state = loadState();
    bindEvents();
    updateSoundButton();
    if (!QUESTIONS.length || !CATEGORIES.length) {
      showToast('Question bank failed to load. Run tools/generate_questions.py and reload.', 'error');
      return;
    }
    renderHome();
    showScreen('screen-home');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
