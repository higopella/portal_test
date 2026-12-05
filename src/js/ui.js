// iOS Safariはviewportの拡大禁止を無視するため、ピンチ拡大のジェスチャーを止める（カレンダーはタッチイベントで独自にズーム）
["gesturestart", "gesturechange", "gestureend"].forEach((type) => {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
});

// 認証など画面が変わらない待ち時間に、処理中であることを画面上部に表示する（errorはスピナーなしで数秒後に消す）
let progressIndicatorTimer = null;

function showProgressIndicator(message, type = "") {
  let indicator = document.getElementById("app-progress");
  if (!indicator) {
    indicator = document.createElement("div");
    indicator.id = "app-progress";
    indicator.className = "app-progress";
    indicator.setAttribute("role", "status");
    indicator.setAttribute("aria-live", "polite");
    const spinner = document.createElement("span");
    spinner.className = "app-progress-spinner";
    spinner.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.className = "app-progress-text";
    indicator.append(spinner, text);
    document.body.appendChild(indicator);
  }
  clearTimeout(progressIndicatorTimer);
  const isError = type === "error";
  indicator.classList.toggle("is-error", isError);
  indicator.querySelector(".app-progress-spinner").hidden = isError;
  indicator.querySelector(".app-progress-text").textContent = message;
  indicator.hidden = false;
  if (isError) progressIndicatorTimer = setTimeout(hideProgressIndicator, 5000);
}

function hideProgressIndicator() {
  clearTimeout(progressIndicatorTimer);
  const indicator = document.getElementById("app-progress");
  if (indicator) indicator.hidden = true;
}

function toggleDrawerMenu(isOpen) {
  const drawer = document.getElementById("drawer-menu");
  const overlay = document.getElementById("drawer-overlay");
  if (!drawer || !overlay) return;
  drawer.classList.toggle("active", isOpen);
  overlay.classList.toggle("active", isOpen);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function withButtonLoading(button, asyncCallback, loadingText = "通信中...") {
  if (!button || button.disabled) return;
  const originalText = button.textContent;
  button.disabled = true;
  button.classList.add("is-loading");
  button.textContent = loadingText;
  try {
    await asyncCallback();
  } finally {
    button.disabled = false;
    button.classList.remove("is-loading");
    button.textContent = originalText;
  }
}

function showToast(message, type = "info") {
  let container = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "toast-error" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function initScrollTopButton() {
  const scrollTopBtn = document.getElementById("btn-scroll-top");
  if (!scrollTopBtn) return;

  window.addEventListener("scroll", () => {
    scrollTopBtn.classList.toggle("visible", window.scrollY > 200);
  });
  scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

let appModalOnClose = null;

function showModal(titleText, contentElement, options = {}) {
  closeModal();
  const overlay = document.createElement("div");
  overlay.className = `modal-overlay${options.position === "top" ? " modal-overlay-top" : ""}`;
  overlay.id = "app-modal-overlay";

  const modal = document.createElement("div");
  modal.className = `modal-panel${options.wide ? " modal-panel-wide" : ""}`;

  const header = document.createElement("div");
  header.className = "modal-header";
  const title = document.createElement("span");
  title.className = "modal-title";
  title.textContent = titleText;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn-close";
  closeBtn.setAttribute("aria-label", "閉じる");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", closeModal);
  header.appendChild(title);
  header.appendChild(closeBtn);

  const body = document.createElement("div");
  body.className = "modal-body";
  body.appendChild(contentElement);

  modal.appendChild(header);
  modal.appendChild(body);
  overlay.appendChild(modal);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });

  document.body.appendChild(overlay);
  appModalOnClose = typeof options.onClose === "function" ? options.onClose : null;
}

function closeModal() {
  const existing = document.getElementById("app-modal-overlay");
  if (existing) existing.remove();
  const onClose = appModalOnClose;
  appModalOnClose = null;
  onClose?.();
}

// 確認ダイアログ。confirmFirstで確定ボタンを左に置き、連打での誤操作を防ぐ
function showStepConfirm({ title, message, content, confirmText, cancelText = "キャンセル", confirmClass = "btn-danger", confirmFirst = false, position = "center", delayMs = 800, confirmDisabled = false }) {
  return new Promise((resolve) => {
    const body = document.createElement("div");
    if (message) {
      const text = document.createElement("p");
      text.className = "user-confirm-message";
      text.textContent = message;
      body.appendChild(text);
    }
    if (content) body.appendChild(content);
    const actions = document.createElement("div");
    actions.className = `user-confirm-actions${confirmFirst ? " is-confirm-first" : ""}`;
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = cancelText;
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = `btn ${confirmClass}`;
    okBtn.textContent = confirmText;
    okBtn.disabled = true;
    if (!confirmDisabled) setTimeout(() => { okBtn.disabled = false; }, delayMs);
    if (confirmFirst) actions.append(okBtn, cancelBtn);
    else actions.append(cancelBtn, okBtn);
    body.appendChild(actions);
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(value);
    };
    cancelBtn.addEventListener("click", () => finish(false));
    okBtn.addEventListener("click", () => finish(true));
    showModal(title, body, { position, onClose: () => finish(false) });
  });
}

function showDangerConfirm(title, message, confirmText, confirmFirst) {
  return showStepConfirm({ title, message, confirmText, confirmFirst });
}

// 幹部権限が外れる操作（辞退・権限削除・アカウント削除）の2段階確認
async function confirmKanbuRemoval({ targetLabel, otherKanbu, onSuccessorLink, finalText = "幹部権限を外す", finalNote = "" }) {
  const firstContent = document.createElement("div");
  const firstText = document.createElement("p");
  firstText.className = "user-confirm-message";
  firstText.textContent = `${targetLabel}の幹部権限がなくなります。幹部の特別予約権利・ユーザー管理などの幹部の機能が使えなくなります。後任の幹部を登録しましたか？`;
  const link = document.createElement("button");
  link.type = "button";
  link.className = "kanbu-successor-link";
  link.textContent = "ユーザー管理で後任を登録する";
  link.addEventListener("click", () => {
    closeModal();
    onSuccessorLink();
  });
  firstContent.append(firstText, link);
  const first = await showStepConfirm({
    title: "幹部権限の確認（1/2）",
    content: firstContent,
    confirmText: "次へ",
    confirmClass: "btn-primary",
    delayMs: 0
  });
  if (!first) return false;

  const secondContent = document.createElement("div");
  const listTitle = document.createElement("p");
  listTitle.className = "user-confirm-message";
  const hasOthers = otherKanbu.length > 0;
  listTitle.textContent = hasOthers ? "そのほかの幹部:" : "ほかに幹部がいません。先に後任に幹部権限を付与してください";
  if (!hasOthers) listTitle.classList.add("is-danger");
  secondContent.appendChild(listTitle);
  if (hasOthers) {
    const list = document.createElement("ul");
    list.className = "kanbu-other-list";
    otherKanbu.forEach((name) => {
      const item = document.createElement("li");
      item.textContent = name;
      list.appendChild(item);
    });
    secondContent.appendChild(list);
  }
  if (finalNote) {
    const note = document.createElement("p");
    note.className = "user-confirm-message";
    note.textContent = finalNote;
    secondContent.appendChild(note);
  }
  return showStepConfirm({
    title: "幹部権限の最終確認（2/2）",
    content: secondContent,
    confirmText: finalText,
    confirmFirst: true,
    position: "top",
    delayMs: 1000,
    confirmDisabled: !hasOthers
  });
}

// GASの任期計算と同じく、月末を超える日は月末に丸める
function addMonthsToTermDate(value, months) {
  const [year, month, day] = String(value).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

// カレンダー表示の共通規格（Home・予約ページで共有）
// 1時間あたりの高さ（ズームで可変・初期値は初期化時に画面サイズから設定）
let schedulePixelsPerMinute = 2;
const SCHEDULE_DAY_START_MINUTES = 7 * 60;
const SCHEDULE_DAY_END_MINUTES = 21 * 60;
const SCHEDULE_TOTAL_HOURS = (SCHEDULE_DAY_END_MINUTES - SCHEDULE_DAY_START_MINUTES) / 60;
const SCHEDULE_MOBILE_VISIBLE_HOURS = 9;
let scheduleMinPixelsPerMinute = 36 / 60;
const SCHEDULE_MAX_PIXELS_PER_MINUTE = 160 / 60;
const SCHEDULE_LANE_LABEL_WIDTH = 34;
// 練習場所の名前・色・並び順はGASの定義（予定データと部屋設定に同梱）を使う
let scheduleRooms = [];

function setScheduleRooms(rooms) {
  if (Array.isArray(rooms) && rooms.length > 0) scheduleRooms = rooms;
}

function getScheduleRoom(key) {
  return scheduleRooms.find((room) => room.key === key) || null;
}

function getScheduleRoomLabel(key) {
  return getScheduleRoom(key)?.label || key;
}

// 予約できる場所は「①部室」、メインは「メイン」と表示する
function getScheduleRoomDisplayName(key) {
  const room = getScheduleRoom(key);
  if (!room) return key;
  return room.bookable ? `${room.key}${room.label}` : room.label;
}

function getBookableRoomKeys() {
  return scheduleRooms.filter((room) => room.bookable).map((room) => room.key);
}

function getScheduleRoomSubRooms(key) {
  const subRooms = getScheduleRoom(key)?.subRooms;
  return Array.isArray(subRooms) ? subRooms : [];
}

function getScheduleRoomMaxDuration(key) {
  return getScheduleRoom(key)?.maxDuration || 120;
}

// 一般予約は「③教室 C205」、部屋名の必要な場所で未設定の旧予約は「部屋名未登録」と表示する
function getScheduleEventSubRoomText(event) {
  if (event.subRoom) return event.subRoom;
  return !event.adminBooking && !event.isAllDay && getScheduleRoomSubRooms(event.room).length > 0 ? "部屋名未登録" : "";
}

function getScheduleEventPlaceName(event) {
  const subRoom = getScheduleEventSubRoomText(event);
  return `${getScheduleRoomDisplayName(event.room)}${subRoom ? ` ${subRoom}` : ""}`;
}

function getScheduleEventBlockedPlaces(event) {
  return (event.blocksRooms || []).map((room) => {
    const listed = event.blockedSubRooms?.[room];
    const all = getScheduleRoom(room)?.allSubRoomsLabel;
    if (Array.isArray(listed) && listed.length > 0) return `${getScheduleRoomDisplayName(room)}（${listed.join("・")}）`;
    return `${getScheduleRoomDisplayName(room)}${all ? `（${all}）` : ""}`;
  }).join("、");
}

function applyScheduleRoomColor(element, key) {
  const room = getScheduleRoom(key);
  if (!room) return;
  element.style.setProperty("--room-border", room.border);
  element.style.setProperty("--room-bg", room.background);
}

function getScheduleMinutesFromTime(value) {
  const parts = String(value).split(":").map(Number);
  return parts[0] * 60 + parts[1];
}

function getScheduleRoomPriority(room) {
  const index = scheduleRooms.findIndex((item) => item.key === room);
  return index === -1 ? 99 : index;
}

// 部屋名のある場所は同じ時間に複数予約が入るため、場所＋部屋名ごとにレーンを分ける
function getScheduleLaneKey(event) {
  return `${event.room}\u0000${event.subRoom || (getScheduleRoomSubRooms(event.room).length > 0 ? `#${event.id}` : "")}`;
}

function compareScheduleLanes(a, b) {
  const [roomA, subA] = a.split("\u0000");
  const [roomB, subB] = b.split("\u0000");
  if (roomA !== roomB) return getScheduleRoomPriority(roomA) - getScheduleRoomPriority(roomB);
  const subRooms = getScheduleRoomSubRooms(roomA);
  const indexA = subRooms.indexOf(subA);
  const indexB = subRooms.indexOf(subB);
  return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB) || subA.localeCompare(subB);
}

/* 有効高さから初期値・下限を計算 */
function computeScheduleHeightLimits(container) {
  if (!container) return { defaultPixels: 2, minPixels: 36 / 60 };
  const headerHeight = container.querySelector('.schedule-day-title')?.offsetHeight || 44;
  const isMobile = window.matchMedia('(max-width: 760px)').matches;
  const tabsHeight = isMobile ? (document.querySelector('.schedule-view-tabs')?.offsetHeight || 52) + 12 : 0;
  const availableHeight = Math.max(container.clientHeight - headerHeight - tabsHeight, 100);
  const defaultHourHeight = availableHeight / (isMobile ? SCHEDULE_MOBILE_VISIBLE_HOURS : SCHEDULE_TOTAL_HOURS);
  const minHourHeight = availableHeight / SCHEDULE_TOTAL_HOURS;
  return { defaultPixels: defaultHourHeight / 60, minPixels: minHourHeight / 60 };
}

function applyScheduleHeightLimits(container, setDefault) {
  const limits = computeScheduleHeightLimits(container);
  scheduleMinPixelsPerMinute = limits.minPixels;
  if (setDefault) {
    schedulePixelsPerMinute = limits.defaultPixels;
  } else if (schedulePixelsPerMinute < scheduleMinPixelsPerMinute) {
    schedulePixelsPerMinute = scheduleMinPixelsPerMinute;
  }
}

// 時間帯ごとの重なりだけでレーンを決め、空いている時間帯は予約枠を広げる
function layoutScheduleTimedEvents(events, timeline, createEventElement) {
  const timedEvents = events.filter((event) => !event.isAllDay);
  timedEvents.forEach((event) => {
    const start = getScheduleMinutesFromTime(event.startTime);
    const end = getScheduleMinutesFromTime(event.endTime);
    const overlappingLanes = [...new Set(timedEvents
      .filter((candidate) => {
        const candidateStart = getScheduleMinutesFromTime(candidate.startTime);
        const candidateEnd = getScheduleMinutesFromTime(candidate.endTime);
        return candidateEnd > start && end > candidateStart;
      })
      .map(getScheduleLaneKey))]
      .sort(compareScheduleLanes);
    const laneIndex = overlappingLanes.indexOf(getScheduleLaneKey(event));
    const laneCount = Math.max(overlappingLanes.length, 1);
    const element = createEventElement(event, false);
    element.dataset.startTime = event.startTime;
    element.dataset.endTime = event.endTime;
    element.style.top = `${(start - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute}px`;
    element.style.height = `${Math.max((end - start) * schedulePixelsPerMinute, 20)}px`;
    element.style.left = `${(laneIndex / laneCount) * 100}%`;
    element.style.width = `calc(${100 / laneCount}% - 2px)`;
    timeline.appendChild(element);
  });
}

function buildScheduleTimeline(className, hourLineClassName, date, showLabels = false) {
  const timeline = document.createElement("div");
  timeline.className = className;
  timeline.style.height = `${(SCHEDULE_DAY_END_MINUTES - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute}px`;
  for (let minutes = SCHEDULE_DAY_START_MINUTES; minutes < SCHEDULE_DAY_END_MINUTES; minutes += 60) {
    const hourLine = document.createElement("div");
    hourLine.className = hourLineClassName;
    hourLine.style.height = `${60 * schedulePixelsPerMinute}px`;
    if (showLabels) hourLine.textContent = String(Math.floor(minutes / 60));
    timeline.appendChild(hourLine);
  }
  if (showLabels) {
    const endHour = document.createElement("div");
    endHour.className = `${hourLineClassName} schedule-time-axis-end-hour`;
    endHour.textContent = String(SCHEDULE_DAY_END_MINUTES / 60);
    timeline.appendChild(endHour);
  }
  if (date && isScheduleToday(date)) {
    const indicator = document.createElement("div");
    indicator.className = "schedule-current-time-line";
    indicator.setAttribute("aria-hidden", "true");
    timeline.appendChild(indicator);
  }
  return timeline;
}

function buildScheduleTimeAxis(className) {
  const axis = document.createElement("div");
  axis.className = `${className}-time-axis`;
  const header = document.createElement("div");
  header.className = `${className}-time-axis-header`;
  axis.appendChild(header);
  axis.appendChild(buildScheduleTimeline(`${className}-time-axis-timeline`, `${className}-time-axis-hour-line`, null, true));
  return axis;
}

function isScheduleToday(date) {
  const today = new Date();
  return date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
}

function updateScheduleCurrentTimeIndicators() {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const isVisible = currentMinutes >= SCHEDULE_DAY_START_MINUTES && currentMinutes <= SCHEDULE_DAY_END_MINUTES;
  document.querySelectorAll(".schedule-current-time-line").forEach((indicator) => {
    indicator.style.top = `${(currentMinutes - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute}px`;
    indicator.hidden = !isVisible;
  });
}

function scrollScheduleToCurrentTime(container) {
  if (!container || !document.querySelector(".schedule-current-time-line:not([hidden])")) return;
  const indicator = document.querySelector(".schedule-current-time-line:not([hidden])");
  const target = indicator.offsetTop - 8;
  container.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
}

function scrollScheduleToToday(container, className) {
  if (!container || container.dataset.scheduleView !== "week") return;
  const todayColumn = container.querySelector(`.${className}-day.is-today`);
  if (!todayColumn) return;
  const containerRect = container.getBoundingClientRect();
  const columnRect = todayColumn.getBoundingClientRect();
  const target = container.scrollLeft + columnRect.left - containerRect.left -
    (container.clientWidth - todayColumn.clientWidth) / 2;
  container.scrollLeft = Math.max(0, target);
}

function startScheduleCurrentTimeUpdates() {
  updateScheduleCurrentTimeIndicators();
  updateScheduleKeyOverdueBadges();
  if (window.scheduleCurrentTimeTimer) clearInterval(window.scheduleCurrentTimeTimer);
  window.scheduleCurrentTimeTimer = setInterval(() => {
    updateScheduleCurrentTimeIndicators();
    updateScheduleKeyOverdueBadges();
  }, 60 * 1000);
}

// 端末の時計のずれで未返却の表示が端末ごとに変わらないよう、GASの時刻を基準にする
let scheduleServerTimeOffsetMs = 0;
const SCHEDULE_KEY_OVERDUE_GRACE_MS = 30 * 60 * 1000;

function setScheduleServerTime(serverTime) {
  if (Number.isFinite(serverTime)) scheduleServerTimeOffsetMs = serverTime - Date.now();
}

function getScheduleNowMs() {
  return Date.now() + scheduleServerTimeOffsetMs;
}

function parseScheduleEventTime(value) {
  return new Date(String(value).replace(/-/g, "/").replace("T", " ")).getTime();
}

function isScheduleEventStarted(event) {
  return parseScheduleEventTime(event.start) <= getScheduleNowMs();
}

function isScheduleKeyOverdue(event) {
  return Boolean(event.requiresKey) && !event.keyStatus &&
    getScheduleNowMs() >= parseScheduleEventTime(event.end) + SCHEDULE_KEY_OVERDUE_GRACE_MS;
}

function updateScheduleKeyOverdueBadges() {
  const now = getScheduleNowMs();
  document.querySelectorAll("[data-key-due]").forEach((badge) => {
    badge.hidden = now < Number(badge.dataset.keyDue);
  });
}

function getScheduleKeyStatusText(event) {
  const at = event.keyAt ? ` ${event.keyAt.slice(5).replace("-", "/")}` : "";
  if (event.keyStatus === "returned") return `返却済み（${event.keyName}${at}）`;
  if (event.keyStatus === "entrusted") return `${event.keyName}さんに委託（${at.trim()}）`;
  return isScheduleKeyOverdue(event) ? "🔑未返却" : "未登録";
}

/* ---------- 縦軸ズーム（ピンチ・Ctrl+ホイール） ---------- */

function scheduleRelayoutZoom(container) {
  const timelines = container.querySelectorAll('.schedule-timeline, .schedule-time-axis-timeline');
  timelines.forEach((timeline) => {
    timeline.style.height = `${(SCHEDULE_DAY_END_MINUTES - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute}px`;
    timeline.querySelectorAll(':scope > div[class*="hour-line"]').forEach((line) => {
      if (line.classList.contains('schedule-time-axis-end-hour')) return;
      line.style.height = `${60 * schedulePixelsPerMinute}px`;
    });
    timeline.querySelectorAll('.schedule-event').forEach((eventEl) => {
      const start = getScheduleMinutesFromTime(eventEl.dataset.startTime);
      const end = getScheduleMinutesFromTime(eventEl.dataset.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end)) return;
      eventEl.style.top = `${(start - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute}px`;
      eventEl.style.height = `${Math.max((end - start) * schedulePixelsPerMinute, 20)}px`;
    });
  });
  updateScheduleCurrentTimeIndicators();
}

function scheduleZoomAt(container, ratio, clientX, clientY) {
  const next = Math.min(SCHEDULE_MAX_PIXELS_PER_MINUTE, Math.max(scheduleMinPixelsPerMinute, schedulePixelsPerMinute * ratio));
  if (next === schedulePixelsPerMinute) return;
  // ズーム中心の時刻を記録
  const rect = container.getBoundingClientRect();
  const anchorY = clientY - rect.top;
  const beforeMinutes = SCHEDULE_DAY_START_MINUTES + (container.scrollTop + anchorY) / schedulePixelsPerMinute;
  schedulePixelsPerMinute = next;
  scheduleRelayoutZoom(container);
  // 同じ時刻が同じ画面位置に来るようスクロール補正
  const afterY = (beforeMinutes - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute;
  container.scrollTop = Math.max(0, afterY - anchorY);
}

function initScheduleZoom(container) {
  if (!container || container.dataset.scheduleZoomInit) return;
  container.dataset.scheduleZoomInit = '1';
  // スクロールはカレンダー内部のコンテナに限定し、外枠は動かさない
  const scrollContainer = container.querySelector('[data-schedule-container]') || container;

  let pinchStartDistance = 0;
  let pinchStartPixels = 0;

  scrollContainer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchStartDistance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      pinchStartPixels = schedulePixelsPerMinute;
    }
  }, { passive: true });

  scrollContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchStartDistance > 0) {
      e.preventDefault();
      const [a, b] = e.touches;
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const ratio = distance / pinchStartDistance;
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      const next = Math.min(SCHEDULE_MAX_PIXELS_PER_MINUTE, Math.max(scheduleMinPixelsPerMinute, pinchStartPixels * ratio));
      if (next !== schedulePixelsPerMinute) {
        const rect = scrollContainer.getBoundingClientRect();
        const anchorY = midY - rect.top;
        const beforeMinutes = SCHEDULE_DAY_START_MINUTES + (scrollContainer.scrollTop + anchorY) / schedulePixelsPerMinute;
        schedulePixelsPerMinute = next;
        scheduleRelayoutZoom(scrollContainer);
        const afterY = (beforeMinutes - SCHEDULE_DAY_START_MINUTES) * schedulePixelsPerMinute;
        scrollContainer.scrollTop = Math.max(0, afterY - anchorY);
      }
    }
  }, { passive: false });

  scrollContainer.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) pinchStartDistance = 0;
  }, { passive: true });

  scrollContainer.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const ratio = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    scheduleZoomAt(scrollContainer, ratio, e.clientX, e.clientY);
  }, { passive: false });

  // リサイズ時に下限を下回らないよう補正
  window.addEventListener('resize', () => {
    syncScheduleTitleHeights(scrollContainer);
    applyScheduleHeightLimits(scrollContainer, false);
    scheduleRelayoutZoom(scrollContainer);
  });
}

function getScheduleCalendarDates(view, anchorDate) {
  const anchor = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  if (view === "month") {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const firstDay = first.getDay();
    const start = new Date(first);
    start.setDate(start.getDate() - firstDay);
    const dates = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      dates.push(date);
    }
    return dates;
  }
  if (view === "day") return [anchor];
  if (view === "3day") {
    return Array.from({ length: 3 }, (_, index) => new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + index));
  }
  const start = new Date(anchor);
  start.setDate(start.getDate() - start.getDay());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function formatScheduleDate(date, includeYear = false) {
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  const year = includeYear ? `${date.getFullYear()}/` : "";
  return `${year}${date.getMonth() + 1}/${date.getDate()} (${weekdays[date.getDay()]})`;
}

function formatSchedulePeriod(view, dates) {
  if (view === "month") {
    return `${dates[14].getFullYear()}年${dates[14].getMonth() + 1}月`;
  }
  if (view === "day") return formatScheduleDate(dates[0], true);
  const last = dates[dates.length - 1];
  return `${dates[0].getMonth() + 1}/${dates[0].getDate()}-${last.getMonth() + 1}/${last.getDate()}`;
}

function createScheduleMonthEvent(event, createEventElement) {
  const element = createEventElement(event, true);
  element.classList.add("schedule-month-event");
  element.style.position = "static";
  element.style.width = "100%";
  element.style.height = "auto";
  element.style.left = "auto";
  element.style.top = "auto";
  return element;
}

function renderScheduleCalendar(container, events, dates, view, createEventElement, className) {
  const eventsByDate = {};
  events.forEach((event) => {
    const date = String(event.start || "").slice(0, 10);
    if (!eventsByDate[date]) eventsByDate[date] = [];
    eventsByDate[date].push(event);
  });
  container.textContent = "";
  container.dataset.scheduleView = view;
  const grid = document.createElement("div");
  grid.className = `${className}-grid schedule-grid`;

  if (view === "month") {
    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
    const weekdayRow = document.createElement("div");
    weekdayRow.className = `${className}-weekday-row schedule-weekday-row`;
    weekdays.forEach((weekday) => {
      const weekdayCell = document.createElement("div");
      weekdayCell.className = `${className}-weekday-cell schedule-weekday-cell`;
      weekdayCell.textContent = weekday;
      weekdayRow.appendChild(weekdayCell);
    });
    container.appendChild(weekdayRow);
    dates.forEach((date) => {
      const cell = document.createElement("section");
      cell.className = `${className}-month-day schedule-month-day${isScheduleToday(date) ? " is-today" : ""}`;
      if (date.getMonth() !== dates[14].getMonth()) cell.classList.add("is-outside-month");
      const heading = document.createElement("div");
      heading.className = `${className}-month-day-title schedule-month-day-title`;
      heading.textContent = String(date.getDate());
      cell.appendChild(heading);
      (eventsByDate[getScheduleDateString(date)] || []).forEach((event) => {
        cell.appendChild(createScheduleMonthEvent(event, createEventElement));
      });
      grid.appendChild(cell);
    });
    container.appendChild(grid);
    return;
  }

  const scrollLayout = document.createElement("div");
  scrollLayout.className = `${className}-scroll-layout schedule-scroll-layout`;
  const timeAxis = buildScheduleTimeAxis(className);
  scrollLayout.appendChild(timeAxis);
  dates.forEach((date) => {
    const day = document.createElement("section");
    day.className = `${className}-day schedule-day${isScheduleToday(date) ? " is-today" : ""}`;
    const heading = document.createElement("div");
    heading.className = `${className}-day-title schedule-day-title`;
    const dateLabel = document.createElement("span");
    dateLabel.className = `${className}-day-title-date schedule-day-title-date`;
    dateLabel.textContent = view === "week"
      ? `${date.getDate()}(${["日", "月", "火", "水", "木", "金", "土"][date.getDay()]})`
      : formatScheduleDate(date);
    heading.appendChild(dateLabel);
    const dayEvents = eventsByDate[getScheduleDateString(date)] || [];
    const allDayEvents = dayEvents.filter((event) => event.isAllDay);
    if (allDayEvents.length > 0) {
      const chips = document.createElement("div");
      chips.className = `${className}-allday-chips schedule-allday-chips`;
      allDayEvents.forEach((event) => {
        const chip = document.createElement("span");
        chip.className = `${className}-allday-chip schedule-allday-chip`;
        chip.textContent = event.title || "終日";
        chip.addEventListener("click", (e) => {
          e.stopPropagation();
          showScheduleEventDetail(event);
        });
        chips.appendChild(chip);
      });
      heading.appendChild(chips);
    }
    day.appendChild(heading);
    const timeline = buildScheduleTimeline(`${className}-timeline schedule-timeline`, `${className}-hour-line schedule-hour-line`, date);
    layoutScheduleTimedEvents(dayEvents, timeline, createEventElement);
    if (dayEvents.length === 0) {
      const empty = document.createElement("div");
      empty.className = `${className}-empty`;
      empty.textContent = "予約なし";
      timeline.appendChild(empty);
    }
    day.appendChild(timeline);
    grid.appendChild(day);
  });
  scrollLayout.appendChild(grid);
  container.appendChild(scrollLayout);
  syncScheduleTitleHeights(container);
  startScheduleCurrentTimeUpdates();
  initScheduleZoom(container);
  applyScheduleHeightLimits(container, true);
  scheduleRelayoutZoom(container);
  requestAnimationFrame(() => {
    scrollScheduleToToday(container, className);
    scrollScheduleToCurrentTime(container);
  });
}

// 終日予定の数で曜日行の高さが列ごとに変わるため、最も高い列に全列と時間軸をそろえる
function syncScheduleTitleHeights(container) {
  const titles = container.querySelectorAll(".schedule-day-title");
  if (titles.length === 0) return;
  container.style.removeProperty("--schedule-title-height");
  const maxHeight = Math.max(44, ...Array.from(titles, (title) => Math.ceil(title.getBoundingClientRect().height)));
  container.style.setProperty("--schedule-title-height", `${maxHeight}px`);
}

function getScheduleDateString(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function showScheduleEventDetail(event, options = {}) {
  const body = document.createElement("div");
  const rows = [
    ["時間", event.isAllDay ? "終日" : `${event.startTime} - ${event.endTime}`],
    ["練習場所", getScheduleEventPlaceName(event)],
    ["バンド名", event.title || "-"],
    ["代表者", event.repName || "-"],
    ["譲ります", event.transferStatus || "なし"]
  ];
  if (event.transferredFrom) rows.push(["譲渡元", event.transferredFrom]);
  if (event.transferredTo) rows.push(["譲渡先", event.transferredTo]);
  if (event.adminBooking) rows.push(["予約不可の場所", getScheduleEventBlockedPlaces(event) || "なし（割り込み可）"]);
  rows.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "modal-row";
    const labelEl = document.createElement("span");
    labelEl.className = "modal-row-label";
    labelEl.textContent = label;
    const valueEl = document.createElement("span");
    valueEl.className = "modal-row-value";
    valueEl.textContent = value;
    row.appendChild(labelEl);
    if (label === "譲ります" && typeof options.onTransfer === "function") {
      const line = document.createElement("div");
      line.className = "modal-row-line";
      const transferBtn = document.createElement("button");
      transferBtn.type = "button";
      transferBtn.className = "btn btn-primary modal-inline-btn";
      transferBtn.dataset.action = "transfer";
      transferBtn.textContent = "譲る";
      transferBtn.addEventListener("click", () => options.onTransfer(event));
      line.append(valueEl, transferBtn);
      row.appendChild(line);
    } else {
      row.appendChild(valueEl);
    }
    body.appendChild(row);
  });
  if (event.requiresKey) {
    const row = document.createElement("div");
    row.className = "modal-row";
    row.dataset.row = "key";
    const labelEl = document.createElement("span");
    labelEl.className = "modal-row-label";
    labelEl.textContent = "鍵の状態";
    const line = document.createElement("div");
    line.className = "modal-row-line";
    const valueEl = document.createElement("span");
    valueEl.className = `modal-row-value${isScheduleKeyOverdue(event) ? " is-key-overdue" : ""}`;
    valueEl.textContent = getScheduleKeyStatusText(event);
    line.appendChild(valueEl);
    if (typeof options.onKeyReturn === "function" && isScheduleEventStarted(event)) {
      const keyBtn = document.createElement("button");
      keyBtn.type = "button";
      keyBtn.className = "btn btn-primary modal-inline-btn";
      keyBtn.textContent = event.keyStatus ? "修正" : "返却";
      keyBtn.addEventListener("click", () => options.onKeyReturn(event));
      line.appendChild(keyBtn);
    }
    row.append(labelEl, line);
    body.appendChild(row);
  }
  if (typeof options.onDelete === "function") {
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "modal-text-danger-btn";
    deleteBtn.textContent = "この予約を削除";
    deleteBtn.addEventListener("click", () => options.onDelete(event, deleteBtn));
    body.appendChild(deleteBtn);
  }
  showModal("予約の詳細", body);
  if (typeof options.onEdit === "function") {
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "modal-edit-btn";
    editBtn.title = "予定を編集";
    editBtn.setAttribute("aria-label", "予定を編集");
    editBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
    editBtn.addEventListener("click", () => {
      closeModal();
      options.onEdit(event);
    });
    document.querySelector("#app-modal-overlay .modal-title")?.after(editBtn);
  }
}