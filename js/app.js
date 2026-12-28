const SWIPE_W=164;

const DEFAULT_GOAL = 10;
const BASELINE = 20;
const DEFAULT_PACK_PRICE = 0;
const DEFAULT_PACK_SIZE = 20;
const DEFAULT_BASELINE_CIGARETTES = 20;
const MIN_GOAL = 1;
const MAX_GOAL = 40;
const DEFAULT_CONTEXTS = ['食後', '職場', '寝る前', '自宅'];
const DEFAULT_SCHEDULE_CATEGORIES = ['自宅・朝食後', '作業所B・休憩', '自宅・昼食後', '作業所B・昼食後', '自宅・食後', '自宅・帰宅後', '自宅・夕食後', '自宅・寝る前', '外出先・その他', 'その他・その他'];
const DEFAULT_SCHEDULE = [
  ['08:30', '朝食'], ['10:00', '午前'], ['11:00', '作業所B休憩'], ['12:30', '昼食後'], ['14:00', '作業所B休憩'],
  ['15:30', '午後'], ['17:00', '帰宅後'], ['18:30', '夕食後'], ['20:00', '夜'], ['21:30', '夜']
].map(([time, category]) => ({ time, category }));
const SCHEDULE_COUNTS = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40];
const DEFAULT_PLAN = { enabled: false, start: 20, target: 10, weeks: 4, startDate: new Date().toISOString().slice(0, 10) };
/* v3.12.15: ホーム圧縮（バックアップ1行・応援を残数カード内へ・取消を残数直下へ・タイル横長・重複導線と権利表記を整理・改行切れ対策）。基準は不変 */
/* v3.12.16: my-data自動フルバックアップ（非公開repo my-data の backup/smoke/latest.json へ、開いた時に24時間以上たっていたら自動送信。鍵は端末内だけに保存し本体に含めない。復元は通常の復元経路を通す。周期（毎日・3日ごと・毎週・手動のみ）と時刻の設定付き。実動作検査6件追加で件数基準37→43、基準指紋は不変） */
/* v3.12.17: ホームを1画面に（カテゴリ見出し削除・応援1行・タップ案内を残数見出しへ統合・タイル60px/行間1.25/アイコン28px・ヘッダーをカプセル型ボタン＋アクセント色で低く・下タブ圧縮）。下部文字は16px未満にせず行間と余白で詰めた（ルール1・基準指紋は不変、静的検査2件追加で件数基準28→30） */
/* v3.12.18: ホームの「1本取消」より下（タイル7件）を展開式にし、初期は閉じた状態。開閉は端末内（本体データとは別キー）に覚える。監査は閉じた状態と展開した状態の両方を測り、静的1件・機械1画面・実動作2件を追加（件数基準 静的30→31・機械29→30・実動作43→45、基準指紋は不変） */
/* v3.12.19: my-dataバックアップの容量表示（完了表示と設定の最終送信日時＋容量）。静的検査1件追加で件数基準 静的31→32、基準指紋は不変 */
/* v3.12.26: my-data自動バックアップを外した（周期・時刻の設定と自動送信を削除。今すぐバックアップと復元は手動で残す）。監査の実動作3件を自動なしの確認へ差し替え、件数・基準指紋は不変。実機は未確認 */
/* v3.12.22: LINE風の左スワイプ操作を記録履歴（今日・日別詳細）に追加（灰色の時刻と赤の削除の大きなボタン。削除は確認付きのまま）。静的検査1件追加で件数基準33→34、基準指紋は不変。実機の感触は未確認 */
/* v3.12.20: 想定指紋をMY LIFE現行の73c62b80-278へ追随（旧0a640bae-278）。埋め込みの共通基準もMY LIFE現行値へ更新し、件数・Lint基準はsmoke固有のまま。基準を緩める変更ではない */
const APP_VERSION = 'v3.12.30';
var __auditRunning = false, __auditSuppressedDialogs = 0; /* 監査中はトースト・ダイアログを画面に出さない */
const STORAGE_KEY = 'smoke-ticket-state-v2';
const RETENTION_DAYS = 1096; // 約3年分
const PLACES = ['自宅', '作業所B', '外出先', 'その他'];
const TRIGGERS = ['朝食後', '昼食後', '夕食後', '食後', '休憩', '帰宅後', '寝る前', 'その他'];
let chartPeriod = 'week';
let advicePeriod = 'today';
let state = loadState();
state.settings.wakeHour = normalizeHour(state.settings.wakeHour, null, 6, 10);
state.settings.sleepHour = normalizeHour(state.settings.sleepHour, null, 20, 24);
state.settings.contexts = normalizeContexts([...(state.settings.contexts || []), ...(state.settings.schedule?.categories || [])]);
state.settings.workOverrides = normalizeWorkOverrides(state.settings.workOverrides);
state.settings.schedule = normalizeSchedule(state.settings.schedule);
if (state.settings.plan?.enabled) {
  state.settings.goal = planGoalFor(dateKey());
  if (state.settings.schedule.count !== state.settings.goal || state.settings.schedule.items.length !== state.settings.goal) {
    state.settings.schedule.count = state.settings.goal;
    state.settings.schedule.items = generateSchedule(state.settings.goal, new Date());
    state.settings.schedule.generatedDate = dateKey();
  }
  if (state.days[dateKey()]) state.days[dateKey()].goal = state.settings.goal;
} else {
  state.settings.goal = state.settings.schedule.count;
  if (state.days[dateKey()]) state.days[dateKey()].goal = state.settings.schedule.count;
}
let toastTimer;
let pendingContext = null;
let selectedPlace = '';
let selectedTrigger = '';
let currentDayDetailKey = null;

const $ = (selector) => document.querySelector(selector);
const todayLabel = $('#todayLabel');
const goalInput = $('#goalInput');
const remainingCount = $('#remainingCount');
const usedCount = $('#usedCount');
const goalCaption = $('#goalCaption');
const progressRing = $('#progressRing');
const heroLastGap = $('#heroLastGap');
const goalStatus = $('#goalStatus');
const smokeClockElapsed = $('#smokeClockElapsed');
const smokeClockLastGap = $('#smokeClockLastGap');
const smokeClockDay = $('#smokeClockDay');
const smokeClockMessage = $('#smokeClockMessage');
const smokeClockBar = $('#smokeClockBar');
const smokeClockNext = $('#smokeClockNext');
const historyList = $('#historyList');
const historyCount = $('#historyCount');
const undoButton = $('#undoButton');
const chartCard = $('#chartCard');
const weekdayChart = $('#weekdayChart');
const timeChart = $('#timeChart');
const adviceCard = $('#adviceCard');
const achievementCalendar = $('#achievementCalendar');
const streakCount = $('#streakCount');
const placeChoices = $('#placeChoices');
const triggerChoices = $('#triggerChoices');
const recordTimeRow = $('#recordTimeRow');
const recordTime = $('#recordTime');
const contextPicker = $('.context-picker');
const scheduleToggle = $('#scheduleToggle');
const scheduleBody = $('#scheduleBody');
const scheduleCount = $('#scheduleCount');
const scheduleList = $('#scheduleList');
const scheduleHeading = $('#scheduleHeading');
const scheduleSummary = $('#scheduleSummary');
const scheduleSurfaceSummary = $('#scheduleSurfaceSummary');
const todayWorkMode = $('#todayWorkMode');
const todayWorkEnd = $('#todayWorkEnd');
const todayWorkHelp = $('#todayWorkHelp');
const todayWorkCurrent = $('#todayWorkCurrent');
const paceToggle = $('#paceToggle');
const paceBody = $('#paceBody');
const paceHeading = $('#paceHeading');
const paceSurfaceSummary = $('#paceSurfaceSummary');
const actualPackRemaining = $('#actualPackRemaining');
const paceTimeline = $('#paceTimeline');
const scheduleCategoryInput = $('#scheduleCategoryInput');
const scheduleCategoryList = $('#scheduleCategoryList');
const contextEditNotice = $('#contextEditNotice');
const contextModal = $('#contextModal');
const closeContextModalButton = $('#closeContextModal');
const cancelContextModal = $('#cancelContextModal');
const confirmConsume = $('#confirmConsume');
const analysisCard = $('#analysisCard');
const cravingInsight = $('#cravingInsight');
const cravingInsightMain = $('#cravingInsightMain');
const cravingInsightDetail = $('#cravingInsightDetail');
const cravingInsightInterval = $('#cravingInsightInterval');
const abstinenceElapsed = $('#abstinenceElapsed');
const abstinenceMessage = $('#abstinenceMessage');
const abstinenceTimeline = $('#abstinenceTimeline');
const cravingModal = $('#cravingModal');
const cravingTimer = $('#cravingTimer');
const cravingSheet = document.querySelector('.craving-sheet');
const simpleGamePicker = $('#simpleGamePicker');
const simpleGameShell = $('#simpleGameShell');
const simpleGameTitle = $('#simpleGameTitle');
const simpleGameScoreLabel = $('#simpleGameScore');
const simpleGameInstruction = $('#simpleGameInstruction');
const simpleGameBoard = $('#simpleGameBoard');
const arcadeVisual = $('#arcadeVisual');
const gameResource = $('#gameResource');
const othelloOrderChoice = $('#othelloOrderChoice');
const othelloStats = $('#othelloStats');
const othelloLevelChoice = $('#othelloLevelChoice');
const othelloResultActions = $('#othelloResultActions');
const othelloResultSummary = $('#othelloResultSummary');
const othelloNextGame = $('#othelloNextGame');
const othelloQuitGame = $('#othelloQuitGame');
const simpleTarget = $('#simpleTarget');
const colorOptions = $('#colorOptions');
const othelloBoardElement = $('#othelloBoard');
const simpleGameMessage = $('#simpleGameMessage');
const simpleStopGame = $('#simpleStopGame');
const simpleRetryGame = $('#simpleRetryGame');
const moneySaved = $('#moneySaved');
const moneyUnit = $('#moneyUnit');
const moneyDelta = $('#moneyDelta');
const moneyGoal = $('#moneyGoal');
const monthSpent = $('#monthSpent');
const yearSpent = $('#yearSpent');
const monthCount = $('#monthCount');
const yearCount = $('#yearCount');
const lastPurchaseLabel = $('#lastPurchaseLabel');
const weekPurchaseTotal = $('#weekPurchaseTotal');
const monthPurchaseTotal = $('#monthPurchaseTotal');
const quarterPurchaseTotal = $('#quarterPurchaseTotal');
const purchaseRecordCount = $('#purchaseRecordCount');
const personalStats = $('#personalStats');
const savingIdeas = $('#savingIdeas');
const ideasHeading = $('#ideasHeading');
const ideasNote = $('#ideasNote');
const rewardNameInput = $('#rewardName');
const rewardAmountInput = $('#rewardAmount');
const saveRewardButton = $('#saveReward');
const rewardStatus = $('#rewardStatus');
const rewardProgress = $('#rewardProgress');
const rewardProgressName = $('#rewardProgressName');
const rewardProgressPercent = $('#rewardProgressPercent');
const rewardProgressBar = $('#rewardProgressBar');
const rewardSaved = $('#rewardSaved');
const rewardRemaining = $('#rewardRemaining');
const toast = $('#toast');
const dayDetailModal = $('#dayDetailModal');
const dayDetailTitle = $('#dayDetailTitle');
const dayDetailSummary = $('#dayDetailSummary');
const dayDetailList = $('#dayDetailList');
const setupModal = $('#setupModal');
const setupPackPrice = $('#setupPackPrice');
const setupPackSize = $('#setupPackSize');
const setupBaseline = $('#setupBaseline');
const setupStatus = $('#setupStatus');
const wakeHourChoices = $('#wakeHourChoices');
const sleepHourChoices = $('#sleepHourChoices');
const timeSettingsCard = $('#timeSettingsCard');
const timeSettingsStatus = $('#timeSettingsStatus');

function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' }).format(date);
}

function clampGoal(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_GOAL;
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(number)));
}

function clampPositive(value, fallback, max = 100000) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(0, Math.round(number)));
}

function normalizeContexts(value) {
  if (!Array.isArray(value)) return DEFAULT_CONTEXTS.slice();
  const contexts = [...new Set([...DEFAULT_SCHEDULE_CATEGORIES, ...value.map((item) => String(item).trim()).filter(Boolean)])];
  if (!contexts.includes('自宅')) contexts.push('自宅');
  return contexts.slice(0, 30);
}

function normalizeHour(value, fallback, min, max) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}
function hasTimeSettings() {
  return Number.isInteger(state.settings.wakeHour) && Number.isInteger(state.settings.sleepHour);
}
function normalizeScheduleItems(value, categories = DEFAULT_SCHEDULE_CATEGORIES) {
  if (!Array.isArray(value)) return DEFAULT_SCHEDULE.map((item) => ({ ...item }));
  const items = value.map((item) => ({ time: /^\d{2}:(?:00|15|30|45)$/.test(item?.time) ? item.time : '08:30', category: String(item?.category || '').trim() || categories[0] })).slice(0, 40);
  return items.length ? items : DEFAULT_SCHEDULE.map((item) => ({ ...item }));
}
function normalizeScheduleCategories(value) {
  const list = Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
  return [...new Set([...DEFAULT_SCHEDULE_CATEGORIES, ...list])].slice(0, 40);
}
function normalizeSchedule(value) {
  const schedule = value && typeof value === 'object' ? value : {};
  const categories = normalizeScheduleCategories(schedule.categories);
  return { count: clampGoal(schedule.count || 10), items: normalizeScheduleItems(schedule.items, categories), categories, byWeekday: schedule.byWeekday && typeof schedule.byWeekday === 'object' ? schedule.byWeekday : {}, generatedDate: /^\d{4}-\d{2}-\d{2}$/.test(schedule.generatedDate || '') ? schedule.generatedDate : null };
}
function holidayKey(date) {
  return `${date.getMonth() + 1}-${date.getDate()}`;
}
function japaneseHolidayBase(date) {
  const monthDay = holidayKey(date);
  const fixed = new Set(['1-1', '2-11', '2-23', '4-29', '5-3', '5-4', '5-5', '8-11', '11-3', '11-23']);
  if (fixed.has(monthDay)) return true;
  const day = date.getDay();
  const nthMonday = (month, nth) => date.getMonth() === month - 1 && day === 1 && Math.ceil(date.getDate() / 7) === nth;
  if (nthMonday(1, 2) || nthMonday(7, 3) || nthMonday(9, 3) || nthMonday(10, 2)) return true;
  const year = date.getFullYear();
  const vernal = Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  const autumn = Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  if (date.getMonth() === 2 && date.getDate() === vernal) return true;
  if (date.getMonth() === 8 && date.getDate() === autumn) return true;
  return false;
}
function isJapaneseHoliday(date = new Date()) {
  if (japaneseHolidayBase(date)) return true;
  // 日曜の祝日の翌平日は振替休日として扱う（連続祝日も考慮）。
  if (date.getDay() === 1) {
    for (let offset = 1; offset <= 3; offset += 1) {
      const previous = new Date(date);
      previous.setDate(date.getDate() - offset);
      if (previous.getDay() === 0 && japaneseHolidayBase(previous)) return true;
      if (previous.getDay() !== 0) break;
    }
  }
  return false;
}
function normalizeWorkOverrides(value) {
  if (!value || typeof value !== 'object') return {};
  const result = {};
  Object.entries(value).slice(-120).forEach(([key, item]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !item || typeof item !== 'object') return;
    const mode = ['default', 'morning', 'afternoon', 'off'].includes(item.mode) ? item.mode : 'default';
    const end = ['14:00', '15:00'].includes(item.end) ? item.end : '15:00';
    if (mode !== 'default') result[key] = { mode, end };
  });
  return result;
}
function shiftSettings() {
  const shift = state?.settings?.shift || {};
  const parse = (value, fallback) => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : fallback;
  };
  const breaks = Array.isArray(shift.breaks) && shift.breaks.length
    ? shift.breaks.map((b) => parse(b, null)).filter((b) => b !== null)
    : [11 * 60, 13 * 60 + 45];
  return {
    monThuEnd: parse(shift.monThuEnd, 12 * 60 + 30),
    otherEnd: parse(shift.otherEnd, 15 * 60),
    lunchStart: parse(shift.lunchStart, 12 * 60),
    lunchEnd: parse(shift.lunchEnd, 13 * 60),
    breaks: breaks.length ? breaks : [11 * 60, 13 * 60 + 45]
  };
}
function getWorkWindowForDate(date = new Date()) {
  const day = date.getDay();
  if (day === 0 || day === 6 || isJapaneseHoliday(date)) return null;
  const override = state?.settings?.workOverrides?.[dateKey(date)];
  if (override?.mode === 'off') return null;
  if (override?.mode === 'morning') return { start: 10 * 60, end: 12 * 60 + 30 };
  if (override?.mode === 'afternoon') {
    const [hour, minute] = String(override.end || '15:00').split(':').map(Number);
    return { start: 10 * 60, end: hour * 60 + minute };
  }
  const shift = shiftSettings();
  if (day === 1 || day === 4) return { start: 10 * 60, end: shift.monThuEnd };
  return { start: 10 * 60, end: shift.otherEnd };
}
function formatScheduleMinutes(minutes, step = 30) {
  const normalized = Math.max(0, Math.min(24 * 60, Math.round(minutes / step) * step));
  return `${String(Math.floor(normalized / 60) % 24).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}
function scheduleCategoryForTime(minutes, date = new Date()) {
  const wake = Number(state?.settings?.wakeHour);
  const work = getWorkWindowForDate(date);
  if (Number.isFinite(wake) && Math.abs(minutes - (wake * 60 + 30)) <= 15) return '自宅・朝食後';
  if (minutes === 12 * 60 + 30) return work ? '作業所B・昼食後' : '自宅・昼食後';
  if (work && minutes >= work.start && minutes <= work.end) return '作業所B・休憩';
  if (work && minutes > work.end && minutes <= work.end + 90) return '自宅・帰宅後';
  if (minutes >= 18 * 60 && minutes < 20 * 60) return '自宅・夕食後';
  if (minutes >= 20 * 60) return '自宅・寝る前';
  if (minutes < 12 * 60) return '自宅・朝食後';
  return '自宅・食後';
}
function generateSchedule(count, date = new Date()) {
  const safeCount = clampGoal(count);
  const wakeHour = Number(state?.settings?.wakeHour);
  const sleepHour = Number(state?.settings?.sleepHour);
  const hasTimes = Number.isFinite(wakeHour) && Number.isFinite(sleepHour);
  const start = (hasTimes ? wakeHour * 60 : 8 * 60) + 30;
  let end = (hasTimes ? sleepHour * 60 : 22 * 60) - 30;
  if (end <= start) end = start + 60;
  const step = safeCount > Math.floor((end - start) / 30) + 1 ? 15 : 30;
  const minutesList = [];
  for (let index = 0; index < safeCount; index += 1) {
    const raw = safeCount === 1 ? start : start + (end - start) * index / (safeCount - 1);
    let minutes = Math.round(raw / step) * step;
    if (minutesList.length && minutes <= minutesList[minutesList.length - 1]) minutes = minutesList[minutesList.length - 1] + step;
    minutesList.push(Math.min(minutes, 23 * 60 + 45));
  }
  const work = getWorkWindowForDate(date);
  if (work) {
    const breaks = shiftSettings().breaks.filter((b) => b > work.start && b < work.end);
    for (let i = 0; i < minutesList.length; i += 1) {
      const minutes = minutesList[i];
      if (minutes > work.start && minutes < work.end && minutes !== 12 * 60 + 30) {
        minutesList[i] = breaks.reduce((best, b) => Math.abs(b - minutes) < Math.abs(best - minutes) ? b : best, breaks[0]);
      }
    }
    minutesList.sort((a, b) => a - b);
  }
  return minutesList.map((minutes) => ({ time: formatScheduleMinutes(minutes, step), category: scheduleCategoryForTime(minutes % (24 * 60), date) }));
}
function normalizeActualPackRemaining(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : null;
}
function normalizeActualPackCheckedAt(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return null;
  return new Date(value).toISOString();
}
function formatActualPackCheckedAt(value) {
  const checkedAt = normalizeActualPackCheckedAt(value);
  if (!checkedAt) return '';
  const date = new Date(checkedAt);
  return `最終確認：${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
function normalizePlan(value) {
  const plan = value && typeof value === 'object' ? value : {};
  return { enabled: Boolean(plan.enabled), start: clampGoal(plan.start || DEFAULT_PLAN.start), target: clampGoal(plan.target || DEFAULT_PLAN.target), weeks: Math.min(52, Math.max(1, Math.round(Number(plan.weeks) || DEFAULT_PLAN.weeks))), startDate: /^\d{4}-\d{2}-\d{2}$/.test(plan.startDate || '') ? plan.startDate : dateKey() };
}
function normalizeReward(value) {
  const reward = value && typeof value === 'object' ? value : {};
  return { name: String(reward.name || '').trim().slice(0, 40), amount: clampPositive(reward.amount, 0, 10000000) };
}
function normalizePurchaseHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(item?.date || '') ? item.date : '', amount: clampPositive(item?.amount, 0, 100000), packs: Math.min(100, Math.max(0, Math.round(Number(item?.packs) || 0))), timestamp: item?.timestamp && !Number.isNaN(new Date(item.timestamp).getTime()) ? new Date(item.timestamp).toISOString() : null }))
    .filter((item) => item.date && item.amount > 0).slice(-3650);
}
function normalizeGameStats(value) {
  const stats = value && typeof value === 'object' ? value : {};
  const results = Array.isArray(stats.othelloResults) ? stats.othelloResults : [];
  const arcadeResults = Array.isArray(stats.arcadeResults) ? stats.arcadeResults : [];
  const arcadeLevels = stats.arcadeLevels && typeof stats.arcadeLevels === 'object' ? stats.arcadeLevels : {};
  const arcadeWinStreaks = stats.arcadeWinStreaks && typeof stats.arcadeWinStreaks === 'object' ? stats.arcadeWinStreaks : {};
  const arcadeLossStreaks = stats.arcadeLossStreaks && typeof stats.arcadeLossStreaks === 'object' ? stats.arcadeLossStreaks : {};
  const arcadeResources = stats.arcadeResources && typeof stats.arcadeResources === 'object' ? stats.arcadeResources : {};
  return { othelloResults: results.filter((item) => item && ['win', 'loss', 'draw'].includes(item.result) && !Number.isNaN(new Date(item.timestamp).getTime())).map((item) => ({ ...item, perfect: Boolean(item.perfect), perfectAgainst: Boolean(item.perfectAgainst), levelAfter: clampLevel(item.levelAfter || 1) })).slice(-365), othelloLevel: clampLevel(stats.othelloLevel || 1), othelloWinStreak: Math.max(0, Number(stats.othelloWinStreak) || 0), othelloLossStreak: Math.max(0, Number(stats.othelloLossStreak) || 0), arcadeResults: arcadeResults.filter((item) => item && item.game && ['win', 'loss', 'draw'].includes(item.result) && !Number.isNaN(new Date(item.timestamp).getTime())).slice(-1000), arcadeLevels: Object.fromEntries(Object.entries(arcadeLevels).map(([key, value]) => [key, clampLevel(value)])), arcadeWinStreaks: Object.fromEntries(Object.entries(arcadeWinStreaks).map(([key, value]) => [key, Math.max(0, Number(value) || 0)])), arcadeLossStreaks: Object.fromEntries(Object.entries(arcadeLossStreaks).map(([key, value]) => [key, Math.max(0, Number(value) || 0)])), arcadeResources: Object.fromEntries(Object.entries(arcadeResources).map(([key, value]) => [key, Math.max(0, Math.round(Number(value) || 0))])) };
}

function clampLevel(value) { return Math.min(10, Math.max(1, Math.round(Number(value) || 1))); }

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
}

function migratePlaceTrigger(item) {
  let place = PLACES.includes(item?.place) ? item.place : '';
  let trigger = TRIGGERS.includes(item?.trigger) ? item.trigger : '';
  const context = String(item?.context || '').trim();
  if ((!place || !trigger) && context) {
    const parts = context.split('・').map((part) => part.trim());
    parts.forEach((part) => {
      if (!place && PLACES.includes(part)) place = part;
      if (!trigger && TRIGGERS.includes(part)) trigger = part;
    });
    if (!place || !trigger) {
      const map = {
        '朝食': ['', '朝食後'], '朝の食後': ['', '朝食後'], '朝食後': ['', '朝食後'],
        '昼食後': ['', '昼食後'], '夕食後': ['', '夕食後'], '食後': ['', '食後'],
        '作業所B休憩': ['作業所B', '休憩'], '職場': ['作業所B', '休憩'], '休憩': ['', '休憩'],
        '帰宅後': ['自宅', '帰宅後'], '寝る前': ['自宅', '寝る前'], '自宅': ['自宅', ''],
        '外出先': ['外出先', ''], 'その他': ['その他', 'その他']
      };
      const mapped = map[context];
      if (mapped) { place = place || mapped[0]; trigger = trigger || mapped[1]; }
    }
  }
  return { place: place || 'その他', trigger: trigger || 'その他' };
}
function isValidDateKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return false;
  const date = parseKey(key);
  return dateKey(date) === key;
}
function normalizeDays(value, strict = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return strict ? null : {};
  const result = {};
  for (const [key, day] of Object.entries(value)) {
    if (!isValidDateKey(key) || !day || typeof day !== 'object' || Array.isArray(day) || !Array.isArray(day.used)) {
      if (strict) return null;
      continue;
    }
    const used = [];
    for (const item of day.used) {
      const time = new Date(item?.timestamp).getTime();
      if (!item || typeof item !== 'object' || !Number.isFinite(time)) {
        if (strict) return null;
        continue;
      }
      const { place, trigger } = migratePlaceTrigger(item);
      used.push({ id: String(item.id || time), timestamp: new Date(time).toISOString(), place, trigger, context: `${place}・${trigger}` });
    }
    const urges = Array.isArray(day.urges) ? day.urges.filter((urge) => urge && typeof urge === 'object' && Number.isFinite(new Date(urge.timestamp).getTime())).map((urge) => ({ id: String(urge.id || urge.timestamp), timestamp: new Date(urge.timestamp).toISOString(), outcome: urge.outcome === 'smoked' ? 'smoked' : 'resisted', delaySeconds: Math.max(0, Number(urge.delaySeconds) || 0), gameScore: Math.max(0, Number(urge.gameScore) || 0) })) : [];
    result[key] = { goal: clampGoal(day.goal), used, urges, completed: Boolean(day.completed) };
  }
  return result;
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      settings: { goal: clampGoal(saved.settings?.goal), baseline: BASELINE, contexts: normalizeContexts(saved.settings?.contexts), packPrice: clampPositive(saved.settings?.packPrice, DEFAULT_PACK_PRICE), packSize: Math.max(1, clampPositive(saved.settings?.packSize, DEFAULT_PACK_SIZE, 100)), baselineCigarettes: Math.max(1, clampPositive(saved.settings?.baselineCigarettes, DEFAULT_BASELINE_CIGARETTES, 100)), plan: normalizePlan(saved.settings?.plan), reward: normalizeReward(saved.settings?.reward), purchaseHistory: normalizePurchaseHistory(saved.settings?.purchaseHistory), wakeHour: normalizeHour(saved.settings?.wakeHour, null, 6, 10), sleepHour: normalizeHour(saved.settings?.sleepHour, null, 20, 24), workOverrides: normalizeWorkOverrides(saved.settings?.workOverrides), schedule: normalizeSchedule(saved.settings?.schedule), actualPackRemaining: normalizeActualPackRemaining(saved.settings?.actualPackRemaining), actualPackCheckedAt: normalizeActualPackCheckedAt(saved.settings?.actualPackCheckedAt), lastBackupAt: typeof saved.settings?.lastBackupAt === 'string' ? saved.settings.lastBackupAt : null, backupSnoozeUntil: typeof saved.settings?.backupSnoozeUntil === 'string' ? saved.settings.backupSnoozeUntil : null, backupReminder: saved.settings?.backupReminder !== false, lastPlace: typeof saved.settings?.lastPlace === 'string' ? saved.settings.lastPlace : '', lastTrigger: typeof saved.settings?.lastTrigger === 'string' ? saved.settings.lastTrigger : '', fontScale: [1,1.1,1.2,1.3,1.4].includes(saved.settings?.fontScale) ? saved.settings.fontScale : 1, shift: saved.settings?.shift && typeof saved.settings.shift === 'object' ? saved.settings.shift : null },
      days: normalizeDays(saved.days),
      gameStats: normalizeGameStats(saved.gameStats),
      lastOpenedDate: saved.lastOpenedDate || dateKey()
    };
  } catch {
    return { settings: { goal: DEFAULT_GOAL, baseline: BASELINE, contexts: DEFAULT_CONTEXTS.slice(), packPrice: DEFAULT_PACK_PRICE, packSize: DEFAULT_PACK_SIZE, baselineCigarettes: DEFAULT_BASELINE_CIGARETTES, plan: { ...DEFAULT_PLAN }, reward: { name: '', amount: 0 }, purchaseHistory: [], wakeHour: null, sleepHour: null, workOverrides: {}, schedule: normalizeSchedule(), actualPackRemaining: null, actualPackCheckedAt: null }, days: {}, gameStats: { othelloResults: [] }, lastOpenedDate: dateKey() };
  }
}

function saveState() {
  const keys = Object.keys(state.days).sort().slice(-RETENTION_DAYS);
  state.days = Object.fromEntries(keys.map((key) => [key, state.days[key]]));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    try { showToast('保存できませんでした。バックアップを取ってください'); } catch {}
    return false;
  }
}

function hasBasicTobaccoData() {
  return state.settings.packPrice > 0 && state.settings.packSize > 0 && state.settings.baselineCigarettes > 0;
}

function renderTimeChoices() {
  const make = (values, selected, type) => values.map((value) => `<button type="button" class="time-choice ${selected === value ? 'active' : ''}" data-time-type="${type}" data-time-value="${value}" aria-pressed="${selected === value}">${value}</button>`).join('');
  wakeHourChoices.innerHTML = make([6, 7, 8, 9, 10], state.settings.wakeHour, 'wakeHour');
  sleepHourChoices.innerHTML = make([20, 21, 22, 23, 24], state.settings.sleepHour, 'sleepHour');
  const ready = hasTimeSettings();
  timeSettingsCard.classList.toggle('required', !ready);
  timeSettingsStatus.textContent = ready ? `起床 ${state.settings.wakeHour}:00 ／ 就寝 ${state.settings.sleepHour}:00。変更すると目安時刻を自動更新します。` : '最初に起床時間と就寝時間を選択してください。選択するまでホーム画面には戻れません。';
}
function forceTimeSettings() {
  const settingsView = document.getElementById('singleSettingsView');
  const appView = document.querySelector('main.app-shell:not(.subpage-shell)');
  appView.style.display = 'none'; settingsView.classList.add('active');
  history.replaceState(null, '', '#settings');
  renderTimeChoices();
  setTimeout(() => timeSettingsCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
}
function saveTimeSetting(type, value) {
  state.settings[type] = Number(value);
  if (hasTimeSettings()) {
    state.settings.schedule.items = generateSchedule(state.settings.schedule.count || state.settings.goal || DEFAULT_GOAL, new Date());
    state.settings.schedule.generatedDate = dateKey();
    saveState(); renderTimeChoices(); render();
    showToast('起床・就寝時間を保存し、目安を更新しました');
  } else { renderTimeChoices(); }
}
function openInitialSetup() {
  setupPackPrice.value = state.settings.packPrice || '';
  setupPackSize.value = state.settings.packSize || '';
  setupBaseline.value = state.settings.baselineCigarettes || '';
  setupStatus.textContent = '';
  setupModal.hidden = false;
  setTimeout(() => setupPackPrice.focus(), 0);
}

function saveInitialSettings() {
  const price = Number(setupPackPrice.value);
  const size = Number(setupPackSize.value);
  const baseline = Number(setupBaseline.value);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size <= 0 || !Number.isFinite(baseline) || baseline <= 0) {
    setupStatus.textContent = '3項目をすべて入力してください。';
    return;
  }
  state.settings.packPrice = clampPositive(price, DEFAULT_PACK_PRICE);
  state.settings.packSize = Math.min(100, Math.max(1, Math.round(size)));
  state.settings.baselineCigarettes = Math.min(100, Math.max(1, Math.round(baseline)));
  saveState();
  setupModal.hidden = true;
  render();
  showToast('たばこの基本データを保存しました'); if (!hasTimeSettings()) forceTimeSettings();
}

function planGoalFor(key) {
  const plan = normalizePlan(state.settings.plan);
  if (!plan.enabled) return state.settings.goal;
  const elapsed = Math.max(0, Math.floor((parseKey(key) - parseKey(plan.startDate)) / 86400000));
  const week = Math.min(Math.max(0, plan.weeks - 1), Math.floor(elapsed / 7));
  const progress = plan.weeks <= 1 ? 1 : Math.min(1, week / (plan.weeks - 1));
  return clampGoal(Math.round(plan.start + (plan.target - plan.start) * progress));
}

function prepareCurrentDay() {
  const key = dateKey();
  const previous = state.lastOpenedDate;
  if (previous && previous !== key && state.days[previous]) {
    const oldDay = state.days[previous];
    oldDay.completed = oldDay.used.length <= oldDay.goal;
  }
  if (!state.days[key]) {
    state.days[key] = { goal: planGoalFor(key), used: [], urges: [], completed: false };
    if (state.settings.plan?.enabled && state.settings.schedule.count !== state.days[key].goal) {
      state.settings.goal = state.days[key].goal;
      state.settings.schedule.count = state.days[key].goal;
      state.settings.schedule.items = generateSchedule(state.days[key].goal, new Date());
      state.settings.schedule.generatedDate = key;
    }
  }
  state.days[key].goal = clampGoal(state.days[key].goal || state.settings.goal);
  if (!Array.isArray(state.days[key].urges)) state.days[key].urges = [];
  state.lastOpenedDate = key;
  saveState();
  return state.days[key];
}

function getToday() {
  return prepareCurrentDay();
}

function isAchieved(day, key) {
  if (!day) return false;
  const today = dateKey();
  if (key > today) return false;
  if (key === today) return day.used.length <= day.goal && day.used.length > 0;
  return day.completed === true || day.used.length <= day.goal;
}

function render() {
  const today = getToday();
  const used = today.used.length;
  const goal = today.goal;
  const remaining = Math.max(goal - used, 0);
  const date = new Date();

  todayLabel.textContent = formatDate(date);
  goalInput.value = String(goal);
  remainingCount.textContent = remaining;
  const tileRemaining = document.getElementById('tileRemaining');
  if (tileRemaining) tileRemaining.textContent = `残り ${remaining}枚 ／ 今日 ${used}本`;
  usedCount.textContent = used;
  goalCaption.textContent = `/${goal}本`;
  historyCount.textContent = `${used}本`;
  updateConsumeAvailability();
  undoButton.disabled = used === 0;
  const over = Math.max(0, used - goal);
  const heroCard = document.querySelector('.hero-card');
  heroCard.classList.toggle('goal-over', over > 0);
  heroCard.classList.toggle('goal-reached', over === 0 && used >= goal);
  goalStatus.textContent = over > 0 ? `目標${goal}本 ／ 実績${used}本 ／ +${over}本オーバー` : `目標${goal}本 ／ 実績${used}本`;

  const degrees = Math.round((Math.min(used, goal) / goal) * 360);
  const ringColor = over > 0 ? 'var(--red)' : 'var(--blue)';
  progressRing.style.background = `conic-gradient(${ringColor} 0deg ${degrees}deg, var(--fill) ${degrees}deg 360deg)`;
  renderTickets(used, goal);
  renderContextControls();
  renderSchedule();
  renderActualPackPace();
  updateConsumeAvailability();
  renderHistory(today);
  renderMoneySummary(today);
  renderSpendingSummary();
  renderPurchaseSummary();
  renderReward();
  renderPersonalData();
  renderChart();
  renderWeekdayChart();
  renderTimeChart();
  renderAdvice();
  renderAnalysis();
  renderCravingSummary();
  renderWeeklyReview();
  renderBackupBanner();
  renderCravingAdvice();
  renderSmokeClock();
  renderAbstinence();
  renderCalendar();
  saveState();
}

function renderSmokeClock() {
  const records = validSmokingRecords();
  const latest = records[records.length - 1];
  const lastGap = records.length >= 2 ? Math.max(0, Math.round((latest.time - records[records.length - 2].time) / 60000)) : null;
  const lastGapLabel = lastGap === null ? '前回の禁煙時間：—' : `前回の禁煙時間：${formatDuration(lastGap)}`;
  heroLastGap.textContent = lastGap === null ? '前回から —' : `前回から ${formatDuration(lastGap)}`;
  smokeClockLastGap.textContent = lastGapLabel;
  if (!latest) {
    smokeClockElapsed.textContent = '記録待ち';
    smokeClockDay.textContent = '—';
    smokeClockMessage.textContent = '最初のチケット消費を記録すると、24時間カウンターが始まります。';
    smokeClockBar.style.width = '0%';
    smokeClockNext.textContent = '24時間まであと—';
    return;
  }
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - latest.time) / 60000));
  const day = Math.floor(elapsedMinutes / 1440) + 1;
  const withinDay = elapsedMinutes % 1440;
  const remaining = 1440 - withinDay;
  const hours = Math.floor(elapsedMinutes / 60);
  const minutes = elapsedMinutes % 60;
  const remainingLabel = formatDuration(remaining);
  smokeClockElapsed.textContent = hours ? `${hours}時間${minutes ? `${minutes}分` : ''}` : `${minutes}分`;
  smokeClockDay.textContent = `${day}日目`;
  smokeClockMessage.textContent = day <= 3 ? `最初の3日間チャレンジ：${day}日目！\nまずはこの24時間を積み重ねよう。` : `${day}日目。24時間ごとの積み重ねを続けています。`;
  smokeClockBar.style.width = `${Math.min(100, Math.round((withinDay / 1440) * 100))}%`;
  smokeClockNext.textContent = `24時間まであと${remainingLabel}`;
}

function renderAbstinence() {
  const records = Object.values(state.days).flatMap((day) => Array.isArray(day.used) ? day.used : [])
    .map((item) => new Date(item.timestamp)).filter((date) => !Number.isNaN(date.getTime()));
  const latest = records.sort((a, b) => b - a)[0];
  const milestones = [
    { minutes: 30, time: '30分', title: '心拍数が下がり始める目安', message: '次は1時間を目指そう' },
    { minutes: 60, time: '1時間', title: '呼吸をゆっくり整える時間', message: 'ここまで来た。次は2時間' },
    { minutes: 120, time: '2時間', title: 'ニコチンが少しずつ減っていく時間帯', message: '吸いたい波を一つ越えた' },
    { minutes: 240, time: '4時間', title: '禁煙時間をさらに積み重ねています', message: '次は8時間を目指そう' },
    { minutes: 480, time: '8時間', title: '半日に向けて一歩前進', message: 'ここまでの積み重ねを大切に' },
    { minutes: 720, time: '12時間', title: '半日の禁煙時間を達成中', message: '次は18時間を目指そう' },
    { minutes: 1080, time: '18時間', title: '1日達成まであと少し', message: '無理せず次の波も越えよう' },
    { minutes: 1440, time: '24時間', title: '血中ニコチンがゼロになる目安', message: '1日を積み上げよう' },
    { minutes: 2880, time: '48時間', title: '2日間の積み重ね。変化を感じる人もいます', message: '感じ方には個人差があります' },
    { minutes: 4320, time: '3日', title: '味覚・嗅覚が戻り始める人もいる時期', message: '回復に向かう一歩を続けよう' }
  ];
  if (!latest) {
    abstinenceElapsed.textContent = '記録待ち';
    abstinenceMessage.textContent = '1本目を記録すると、吸っていない時間のカウントを始めます。';
    abstinenceTimeline.innerHTML = milestones.map((item) => `<div class="abstinence-step"><strong>${item.time}</strong><span>${item.title}</span></div>`).join('');
    return;
  }
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - latest.getTime()) / 60000));
  const hours = Math.floor(elapsedMinutes / 60); const minutes = elapsedMinutes % 60;
  abstinenceElapsed.textContent = hours ? `${hours}時間${minutes}分` : `${minutes}分`;
  const next = milestones.find((item) => elapsedMinutes < item.minutes);
  abstinenceMessage.textContent = next ? `${next.time}まであと${formatDuration(next.minutes - elapsedMinutes)}。${next.message}` : 'よく頑張っています。次の1本も記録していこう。';
  abstinenceTimeline.innerHTML = milestones.map((item) => `<div class="abstinence-step ${elapsedMinutes >= item.minutes ? 'done' : ''}"><strong>${item.time}</strong><span>${item.title}</span></div>`).join('');
}

function formatDuration(totalMinutes) {
  if (totalMinutes >= 60) return `${Math.floor(totalMinutes / 60)}時間${totalMinutes % 60 ? `${totalMinutes % 60}分` : ''}`;
  return `${totalMinutes}分`;
}

function renderTickets() {}

function updateConsumeAvailability() {
  const today = state.days[dateKey()];
}

function recordLabel(item) {
  const { place, trigger } = migratePlaceTrigger(item);
  return `${place}・${trigger}`;
}
let swipeOpenKey = null;
let swipeStartPos = null;
function swipeStart(ev) { const t = ev.touches && ev.touches[0]; if (t) swipeStartPos = { x: t.clientX, y: t.clientY, at: Date.now(), el: ev.currentTarget, base: ev.currentTarget && ev.currentTarget.classList.contains("swipe-open") ? -SWIPE_W : 0 }; }
function swipeMove(ev) { const st = swipeStartPos, t = ev.touches && ev.touches[0]; if (!st || !t || !st.el) return; const dx = t.clientX - st.x, dy = t.clientY - st.y; if (Math.abs(dx) > 4 && Math.abs(dx) > Math.abs(dy)) { st.el.style.transition = "none"; const raw = (st.base || 0) + dx; const r = raw < -SWIPE_W ? -SWIPE_W + (raw + SWIPE_W) * .35 : raw > 0 ? 0 : raw; st.el.style.transform = "translateX(" + r + "px)"; } }
function swipeEnd(ev, key) { const st = swipeStartPos; swipeStartPos = null; const t = ev.changedTouches && ev.changedTouches[0]; if (!st || !t) return; const dx = t.clientX - st.x, vel = dx / Math.max(1, Date.now() - (st.at || Date.now())); const willOpen = dx < 0 && (Math.abs(dx) >= 40 || vel < -.35) && Math.abs(t.clientY - st.y) < 60; if (st.el) { st.el.style.transition = ""; st.el.style.transform = willOpen ? "translateX(-SWIPE_Wpx)" : ""; } if (willOpen) { swipeOpenKey = key; setTimeout(() => { render(); if (currentDayDetailKey && !dayDetailModal.hidden) openDayDetail(currentDayDetailKey); }, 300); } else { swipeOpenKey = null; if (st.el) setTimeout(() => { if (st.el.isConnected) render(); }, 300); } }
function swipeCancel() { const st = swipeStartPos; swipeStartPos = null; if (st && st.el) { st.el.style.transition = ""; st.el.style.transform = ""; } }
function renderHistory(today) {
  if (!today.used.length) {
    historyList.innerHTML = '<p class="empty-state">まだ記録はありません。最初の1本を記録するとここに表示されます。</p>';
    return;
  }
  const sorted = [...today.used].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  historyList.innerHTML = sorted.map((item, index) => {
    const time = new Date(item.timestamp).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
    const action = `<span class="history-actions"><button class="history-context-edit" type="button" data-day-key="${dateKey()}" data-id="${item.id}">場所</button><button class="history-record-edit" type="button" data-day-key="${dateKey()}" data-id="${item.id}">時刻</button><button class="history-record-delete" type="button" data-day-key="${dateKey()}" data-id="${item.id}">削除</button></span>`;
    const swipeKey = 'hist:' + dateKey() + ':' + item.id;
    return `<div class="swipe-wrap"><div class="swipe-actions"><button class="swipe-act gray history-record-edit" type="button" data-day-key="${dateKey()}" data-id="${item.id}">時刻</button><button class="swipe-act red history-record-delete" type="button" data-day-key="${dateKey()}" data-id="${item.id}">削除</button></div><div class="history-row swipe-front${swipeOpenKey === swipeKey ? ' swipe-open' : ''}" ontouchstart="swipeStart(event)" ontouchmove="swipeMove(event)" ontouchend="swipeEnd(event,'${swipeKey}')" ontouchcancel="swipeCancel()"><span class="history-time">${time}</span><span class="history-label">${escapeHTML(recordLabel(item))} · ${index === 0 ? '最新の記録' : 'チケットを使用'}</span>${action}</div></div>`;
  }).join('');
}

function getSupportMessage(remaining, goal) {
  const used = state.days[dateKey()]?.used?.length || 0;
  if (used > goal) return `目標を${used - goal}本超えています。追加分も記録して、次の1本を少し遅らせてみましょう。`;
  if (remaining === 0) return `${goal}本の目標に到達しました。ここからは追加分として記録できます。`;
  if (remaining <= 2) return 'あと少し。次の1本をゆっくり選ぼう。';
  if (remaining <= Math.ceil(goal / 2)) return '半分以上残っています。いいペースです。';
  return '今日はここから。自分のペースでいこう。';
}

function formatYen(value) { return `${Math.round(value).toLocaleString('ja-JP')}円`; }

function renderMoneySummary(today) {
  const { packPrice, packSize, baselineCigarettes } = state.settings;
  if (!packPrice || !packSize) {
    moneySaved.textContent = '価格未設定';
    moneyUnit.textContent = '設定ページから入力';
    moneyDelta.textContent = `基準${baselineCigarettes}本`;
    moneyGoal.textContent = `目標${today.goal}本の節約額を表示します`;
    return;
  }
  const unit = packPrice / packSize;
  const saved = (baselineCigarettes - today.used.length) * unit;
  moneySaved.textContent = `${saved >= 0 ? '+' : ''}${formatYen(saved)}`;
  moneyUnit.textContent = `1本 ${formatYen(unit)}`;
  moneyDelta.textContent = saved >= 0 ? `基準より${baselineCigarettes - today.used.length}本少ない` : `基準より${today.used.length - baselineCigarettes}本多い`;
  moneyGoal.textContent = `目標${today.goal}本なら1日${formatYen(Math.max(0, baselineCigarettes - today.goal) * unit)}節約の目安`;
}

function renderSpendingSummary() {
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const yearPrefix = String(now.getFullYear());
  const monthTotal = Object.entries(state.days).filter(([key]) => key.startsWith(monthPrefix)).reduce((sum, [, day]) => sum + (day.used?.length || 0), 0);
  const yearTotal = Object.entries(state.days).filter(([key]) => key.startsWith(yearPrefix)).reduce((sum, [, day]) => sum + (day.used?.length || 0), 0);
  const unit = state.settings.packPrice && state.settings.packSize ? state.settings.packPrice / state.settings.packSize : 0;
  monthCount.textContent = `${monthTotal}本`;
  yearCount.textContent = `${yearTotal}本`;
  monthSpent.textContent = unit ? formatYen(monthTotal * unit) : '価格未設定';
  yearSpent.textContent = unit ? formatYen(yearTotal * unit) : '価格未設定';
}
function purchaseDateLabel(value) {
  const today = dateKey();
  const yesterday = dateOffsetKey(-1);
  if (value === today) return '今日';
  if (value === yesterday) return '昨日';
  const parts = value.split('-').map(Number);
  return parts.length === 3 ? `${parts[1]}月${parts[2]}日` : '—';
}
function purchaseTotalWithin(days) {
  const start = dateOffsetKey(-(days - 1));
  const end = dateKey();
  return normalizePurchaseHistory(state.settings.purchaseHistory).filter((item) => item.date >= start && item.date <= end).reduce((sum, item) => sum + item.amount, 0);
}
function renderPurchaseSummary() {
  const records = normalizePurchaseHistory(state.settings.purchaseHistory).sort((a, b) => b.date.localeCompare(a.date) || String(b.timestamp).localeCompare(String(a.timestamp)));
  state.settings.purchaseHistory = records;
  const last = records[0];
  lastPurchaseLabel.textContent = last ? purchaseDateLabel(last.date) : '未記録';
  weekPurchaseTotal.textContent = formatYen(purchaseTotalWithin(7));
  monthPurchaseTotal.textContent = formatYen(purchaseTotalWithin(30));
  quarterPurchaseTotal.textContent = formatYen(purchaseTotalWithin(90));
  purchaseRecordCount.textContent = records.length ? `購入記録 ${records.length}件。設定画面から追加・削除できます。` : '購入記録はまだありません。設定画面から記録できます。';
}
function renderReward() {
  const reward = state.settings.reward || { name: '', amount: 0 };
  if (document.activeElement !== rewardNameInput) rewardNameInput.value = reward.name;
  if (document.activeElement !== rewardAmountInput) rewardAmountInput.value = reward.amount || '';
  rewardStatus.textContent = '';
  if (!reward.name || !reward.amount) {
    rewardProgress.hidden = true;
    document.getElementById('tileRewardText').textContent = '目標を決めよう';
    return;
  }
  const unit = state.settings.packPrice && state.settings.packSize ? state.settings.packPrice / state.settings.packSize : 0;
  const tracked = Object.values(state.days);
  const smoked = tracked.reduce((sum, day) => sum + (day.used?.length || 0), 0);
  const expected = tracked.length * state.settings.baselineCigarettes;
  const saved = unit ? Math.max(0, expected - smoked) * unit : 0;
  const percent = unit ? Math.min(100, Math.round((saved / reward.amount) * 100)) : 0;
  const remaining = Math.max(0, reward.amount - saved);
  rewardProgress.hidden = false;
  rewardProgressName.textContent = reward.name;
  rewardProgressPercent.textContent = `${percent}%`;
  rewardProgressBar.style.width = `${percent}%`;
  rewardSaved.textContent = `節約額 ${formatYen(saved)}`;
  rewardRemaining.textContent = remaining ? `あと ${formatYen(remaining)}` : '目標達成';
  document.getElementById('tileRewardText').textContent = remaining ? `${reward.name}まで あと${formatYen(remaining)}` : `${reward.name} 達成！`;
}
function saveReward() {
  const name = rewardNameInput.value.trim();
  const amount = Number(rewardAmountInput.value);
  if (!name || !Number.isFinite(amount) || amount <= 0) {
    rewardStatus.textContent = '目標名と金額を入力してください。';
    return;
  }
  state.settings.reward = { name: name.slice(0, 40), amount: Math.min(10000000, Math.max(1, Math.round(amount))) };
  saveState();
  renderReward();
  rewardStatus.textContent = '目標を保存しました。';
}

function getTrackedStats(keys) {
  const tracked = keys.filter((key) => state.days[key]);
  const smoked = tracked.reduce((sum, key) => sum + (state.days[key].used?.length || 0), 0);
  const expected = tracked.length * state.settings.baselineCigarettes;
  return { smoked, reduced: Math.max(0, expected - smoked) };
}

function renderPersonalData() {
  const year = String(new Date().getFullYear());
  const periods = [
    { label: '今日', keys: [dateKey()] },
    { label: '7日間', keys: Array.from({ length: 7 }, (_, index) => dateOffsetKey(-index)) },
    { label: '30日間', keys: Array.from({ length: 30 }, (_, index) => dateOffsetKey(-index)) },
    { label: '今年', keys: Object.keys(state.days).filter((key) => key.startsWith(year)) }
  ];
  const unit = state.settings.packPrice && state.settings.packSize ? state.settings.packPrice / state.settings.packSize : 0;
  personalStats.innerHTML = periods.map((period) => {
    const stats = getTrackedStats(period.keys);
    const saving = unit ? formatYen(stats.reduced * unit) : '価格未設定';
    return `<div class="personal-stat"><b>${period.label}</b><strong>${stats.smoked}本</strong><span>吸った本数</span><em>${stats.reduced}本減</em><small>${saving}目安</small></div>`;
  }).join('');
  const ideas = [
    ['牛丼', 500, '杯'], ['ラーメン', 1000, '杯'], ['回転寿司', 2000, '回'], ['ハンバーガーセット', 800, 'セット'],
    ['コンビニ弁当', 600, '個'], ['映画鑑賞', 2000, '回'], ['日帰り温泉', 1500, '回'], ['ゲームソフト', 7000, '本']
  ];
  const monthPrefix = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const monthSmoked = Object.entries(state.days).filter(([key]) => key.startsWith(monthPrefix)).reduce((sum, [, day]) => sum + (day.used?.length || 0), 0);
  const budget = unit ? monthSmoked * unit : 0;
  ideasHeading.textContent = unit ? `月${formatYen(budget)}でできること` : '今月のタバコ代でできること';
  ideasNote.textContent = unit ? `今月${monthSmoked}本の記録から、1本ずつ自動計算しています。` : '設定ページで1箱価格と本数を入力すると自動計算します。';
  savingIdeas.innerHTML = ideas.map(([name, price, suffix]) => {
    const count = unit ? budget / price : 0;
    const rounded = Math.round(count * 10) / 10;
    const amount = unit ? `${Number.isInteger(rounded) ? rounded : `約${rounded}`}${suffix}` : '—';
    return `<div class="idea-row"><span>${name}</span><small>${formatYen(price)}</small><b>${amount}</b></div>`;
  }).join('');
}

function scheduleTimeOptions(selected) {
  return Array.from({ length: 96 }, (_, index) => {
    const hour = String(Math.floor(index / 4)).padStart(2, '0');
    const minute = String((index % 4) * 15).padStart(2, '0');
    const value = `${hour}:${minute}`;
    return `<option value="${value}" ${value === selected ? 'selected' : ''}>${value}</option>`;
  }).join('');
}
function renderTodayWorkOverride() {
  if (!todayWorkMode || !todayWorkEnd || !todayWorkCurrent) return;
  const override = state.settings.workOverrides?.[dateKey()] || { mode: 'default', end: '15:00' };
  todayWorkMode.value = override.mode;
  todayWorkEnd.value = override.end || '15:00';
  todayWorkEnd.hidden = override.mode !== 'afternoon';
  const defaultWindow = getWorkWindowForDate(new Date());
  const currentEnd = override.mode === 'off' ? '定休' : override.mode === 'morning' ? '12:30' : override.mode === 'afternoon' ? (override.end || '15:00') : defaultWindow ? formatScheduleMinutes(defaultWindow.end) : '定休';
  todayWorkCurrent.textContent = currentEnd === '定休' ? '今日の勤務：公休' : `今日の勤務：10:00〜${currentEnd}`;
  const shift = shiftSettings();
  const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const workWindow = getWorkWindowForDate();
  const breakText = workWindow ? shift.breaks.filter((b) => b > workWindow.start && b < workWindow.end).map(fmt).join('・') : '';
  document.getElementById('todayShiftSummary').textContent = currentEnd === '定休'
    ? '土日祝は作業所Bは公休です。'
    : `休憩 ${breakText || 'なし'} ／ 昼休憩 ${fmt(shift.lunchStart)}〜${fmt(shift.lunchEnd)}`;
  const shiftState = state.settings.shift || {};
  document.getElementById('shiftMonThuEnd').value = shiftState.monThuEnd || '12:30';
  document.getElementById('shiftOtherEnd').value = shiftState.otherEnd || '15:00';
  document.getElementById('shiftBreaks').value = (shiftState.breaks || ['11:00', '13:45']).join(', ');
  document.getElementById('shiftLunchStart').value = shiftState.lunchStart || '12:00';
  document.getElementById('shiftLunchEnd').value = shiftState.lunchEnd || '13:00';
  todayWorkHelp.textContent = override.mode === 'default' ? '変更がある日だけ選ぶと、今日の目安に反映されます。' : override.mode === 'morning' ? '今日は午前のみとして、午後の作業所B休憩を目安から外しています。' : override.mode === 'afternoon' ? `今日は${override.end || '15:00'}まで仕事として目安を組み立てています。` : '今日は作業所B休みとして目安を組み立てています。';
}
function saveTodayWorkOverride() {
  const mode = todayWorkMode.value;
  const key = dateKey();
  state.settings.workOverrides = normalizeWorkOverrides(state.settings.workOverrides);
  if (mode === 'default') delete state.settings.workOverrides[key];
  else state.settings.workOverrides[key] = { mode, end: todayWorkEnd.value || '15:00' };
  state.settings.schedule.items = generateSchedule(state.settings.schedule.count || state.settings.goal || DEFAULT_GOAL, new Date());
  state.settings.schedule.generatedDate = key;
  saveState();
  render();
  showToast('今日の勤務予定を目安に反映しました');
}
function renderSchedule() {
  renderTodayWorkOverride();
  const schedule = normalizeSchedule(state.settings.schedule);
  state.settings.schedule = schedule;
  scheduleHeading.textContent = `1日の目安${schedule.count}本`;
  const scheduleOptions = [...new Set([...SCHEDULE_COUNTS, schedule.count])].sort((a, b) => a - b);
  scheduleCount.innerHTML = scheduleOptions.map((count) => `<option value="${count}" ${count === schedule.count ? 'selected' : ''}>${count}本</option>`).join('');
  const items = schedule.items;
  scheduleList.innerHTML = items.map((item, index) => {
    const migrated = migratePlaceTrigger({ context: item.category });
    return `<div class="schedule-row" data-schedule-index="${index}">
    <strong>${index + 1}本目</strong>
    <div><select class="schedule-time" aria-label="${index + 1}本目の時刻">${scheduleTimeOptions(item.time)}</select>
    <select class="schedule-place" aria-label="${index + 1}本目の場所">${PLACES.map((place) => `<option value="${escapeHTML(place)}" ${place === migrated.place ? 'selected' : ''}>${escapeHTML(place)}</option>`).join('')}</select>
    <select class="schedule-trigger" aria-label="${index + 1}本目のきっかけ">${TRIGGERS.map((trigger) => `<option value="${escapeHTML(trigger)}" ${trigger === migrated.trigger ? 'selected' : ''}>${escapeHTML(trigger)}</option>`).join('')}</select></div>
    <button class="schedule-remove" type="button" data-schedule-remove="${index}" aria-label="${index + 1}本目を削除">×</button>
  </div>`;
  }).join('');
  scheduleCategoryList.innerHTML = schedule.categories.map((category, index) => `<div class="schedule-category-row"><span>${escapeHTML(category)}</span><button type="button" class="schedule-category-edit" data-schedule-category-edit="${index}">編集</button><button type="button" class="schedule-category-remove" data-schedule-category-remove="${index}" aria-label="${escapeHTML(category)}を削除">×</button></div>`).join('');
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const next = items.find((item) => { const [hour, minute] = item.time.split(':').map(Number); return hour * 60 + minute >= nowMinutes; });
  if (next) {
    const [hour, minute] = next.time.split(':').map(Number);
    const now = new Date();
    const nextDate = new Date(now); nextDate.setHours(hour, minute, 0, 0);
    const remaining = Math.max(0, Math.ceil((nextDate.getTime() - now.getTime()) / 60000));
    const remainingText = remaining < 60 ? `あと約${remaining}分` : `あと約${Math.floor(remaining / 60)}時間${remaining % 60 ? `${remaining % 60}分` : ''}`;
    scheduleSurfaceSummary.innerHTML = `次の目安　<strong>${next.time}</strong>　${escapeHTML(next.category)}<small>${remainingText}</small>`;
    scheduleSummary.textContent = `次の目安：${next.time} ${next.category}。記録を責めず、間隔を確認するための目安です。`;
  } else {
    const first = items[0];
    const [firstHour, firstMinute] = first.time.split(':').map(Number);
    const now = new Date();
    const nextDate = new Date(now);
    nextDate.setDate(nextDate.getDate() + 1);
    nextDate.setHours(firstHour, firstMinute, 0, 0);
    const remaining = Math.max(0, Math.ceil((nextDate.getTime() - now.getTime()) / 60000));
    const remainingText = remaining < 60 ? `あと約${remaining}分` : `あと約${Math.floor(remaining / 60)}時間${remaining % 60 ? `${remaining % 60}分` : ''}`;
    scheduleSurfaceSummary.innerHTML = `次の目安　<strong>明日 ${first.time}</strong>　${escapeHTML(first.category)}<small>${remainingText}</small>`;
    scheduleSummary.textContent = `次の目安は明日 ${first.time} ${first.category}。記録を責めず、間隔を確認するための目安です。`;
  }
}
function getScheduleEndMinutes() {
  const items = normalizeSchedule(state.settings.schedule).items;
  return Math.max(...items.map((item) => { const [hour, minute] = item.time.split(':').map(Number); return hour * 60 + minute; }), 21 * 60 + 30);
}
function categoryForPaceTime(time) {
  const [hour, minute] = time.split(':').map(Number);
  const target = hour * 60 + minute;
  const schedule = normalizeSchedule(state.settings.schedule);
  return schedule.items.map((item) => {
    const [itemHour, itemMinute] = item.time.split(':').map(Number);
    return { category: item.category, distance: Math.abs((itemHour * 60 + itemMinute) - target) };
  }).sort((a, b) => a.distance - b.distance)[0]?.category || 'その他';
}
function renderActualPackPace() {
  const remaining = normalizeActualPackRemaining(state.settings.actualPackRemaining);
  const checkedLabel = formatActualPackCheckedAt(state.settings.actualPackCheckedAt);
  state.settings.actualPackRemaining = remaining;
  paceHeading.textContent = `実際の残り${remaining === null ? '未設定' : `${remaining}本`}`;
  if (document.activeElement !== actualPackRemaining) actualPackRemaining.value = remaining === null ? '' : String(remaining);
  if (remaining === null) {
    paceSurfaceSummary.innerHTML = '箱の残り本数を入力すると参考ペースを表示します。<small>吸う予定ではなく、実際の箱の残りを時間に置いた参考表示です。</small>';
    paceTimeline.innerHTML = '<p class="pace-warning">例：箱の中に実際に6本残っている場合は「6」と入力します。</p>';
    return;
  }
  if (remaining === 0) {
    paceSurfaceSummary.innerHTML = `実際の箱の残り　<strong>0本</strong><small>${checkedLabel || '箱の中身はありません。'} チケット記録とは別に表示しています。</small>`;
    paceTimeline.innerHTML = '<p class="pace-warning">吸いたくない場合や早く寝る場合は、そのままで大丈夫です。</p>';
    return;
  }
  const now = new Date();
  let nowMinutes = now.getHours() * 60 + now.getMinutes();
  let endMinutes = getScheduleEndMinutes();
  let nextDayReference = false;
  if (nowMinutes >= endMinutes) {
    const scheduleItems = normalizeSchedule(state.settings.schedule).items;
    const firstMinutes = Math.min(...scheduleItems.map((item) => { const [hour, minute] = item.time.split(':').map(Number); return hour * 60 + minute; }));
    nowMinutes = firstMinutes + 24 * 60;
    endMinutes += 24 * 60;
    nextDayReference = true;
  }
  const available = Math.max(0, endMinutes - nowMinutes);
  const interval = available / remaining;
  const points = Array.from({ length: remaining }, (_, index) => {
    const minutes = Math.min(endMinutes, Math.round((nowMinutes + interval * (index + 1)) / 30) * 30);
    const hour = Math.floor(minutes / 60) % 24;
    const minute = minutes % 60;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  });
  const next = points[0];
  const nextCategory = categoryForPaceTime(next);
  const nextDate = new Date(now);
  const [nextHour, nextMinute] = next.split(':').map(Number);
  nextDate.setHours(nextHour, nextMinute, 0, 0);
  if (nextDayReference || nextDate.getTime() <= now.getTime()) nextDate.setDate(nextDate.getDate() + 1);
  const minutesUntilNext = Math.max(0, Math.ceil((nextDate.getTime() - now.getTime()) / 60000));
  const nextRemainingText = minutesUntilNext >= 60 ? `あと約${Math.floor(minutesUntilNext / 60)}時間${minutesUntilNext % 60 ? `${minutesUntilNext % 60}分` : ''}` : `あと約${minutesUntilNext}分`;
  const nextDayPrefix = nextDayReference ? '明日 ' : '';
  paceSurfaceSummary.innerHTML = `次の目安　<strong>${nextDayPrefix}${next}</strong>　${escapeHTML(nextCategory)}<small>${nextRemainingText}${checkedLabel ? `　${checkedLabel}` : ''}</small>`;
  paceTimeline.innerHTML = points.map((time, index) => `<div class="pace-step"><div class="pace-step-count"><b>${index + 1}本</b><small>参考本数</small></div><div class="pace-step-context"><strong>${time}頃</strong><span>${escapeHTML(categoryForPaceTime(time))}</span></div></div>`).join('');
}
function saveActualPackPace() {
  state.settings.actualPackRemaining = normalizeActualPackRemaining(actualPackRemaining.value);
  state.settings.actualPackCheckedAt = state.settings.actualPackRemaining === null ? null : new Date().toISOString();
  saveState();
  renderActualPackPace();
  showToast(state.settings.actualPackRemaining === null ? '箱の残りをクリアしました' : `実際の箱の残りを${state.settings.actualPackRemaining}本で保存しました`);
}
function saveScheduleFromUI() {
  const items = [...scheduleList.querySelectorAll('.schedule-row')].map((row) => ({ time: row.querySelector('.schedule-time').value, category: `${row.querySelector('.schedule-place').value}・${row.querySelector('.schedule-trigger').value}` }));
  state.settings.schedule.items = items;
  state.settings.schedule.count = items.length;
  if (!state.settings.schedule.byWeekday) state.settings.schedule.byWeekday = {};
  state.settings.schedule.byWeekday[new Date().getDay()] = items.map((item) => ({ ...item }));
  saveState();
  renderSchedule();
}
function applyLinkedScheduleCount(count) {
  const linkedCount = clampGoal(count);
  if (state.settings.plan?.enabled) state.settings.plan.enabled = false;
  const today = getToday();
  state.settings.goal = linkedCount;
  today.goal = linkedCount;
  state.settings.schedule.count = linkedCount;
  state.settings.schedule.items = generateSchedule(linkedCount, new Date());
  state.settings.schedule.generatedDate = dateKey();
  saveState();
  render();
  showToast(`目標と目安スケジュールを${linkedCount}本に変更しました`);
}
function addScheduleItem() {
  const items = state.settings.schedule.items;
  if (items.length >= MAX_GOAL) { showToast('目安は40本までです'); return; }
  const last = items[items.length - 1];
  let minutes = last ? Number(last.time.slice(0, 2)) * 60 + Number(last.time.slice(3)) + 30 : 8 * 60 + 30;
  minutes = Math.min(23 * 60 + 30, minutes);
  const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  items.push({ time, category: state.settings.schedule.categories[0] || 'その他' });
  const linkedCount = clampGoal(items.length);
  state.settings.schedule.count = linkedCount;
  state.settings.goal = linkedCount;
  getToday().goal = linkedCount;
  saveState(); render();
}
function addScheduleCategory() {
  const name = scheduleCategoryInput.value.trim();
  if (!name) return;
  const category = name.slice(0, 30);
  if (!state.settings.schedule.categories.includes(category)) state.settings.schedule.categories.push(category);
  scheduleCategoryInput.value = '';
  saveState(); renderSchedule();
}
function lastPlaceTrigger() {
  const savedPlace = PLACES.includes(state.settings.lastPlace) ? state.settings.lastPlace : '';
  const savedTrigger = TRIGGERS.includes(state.settings.lastTrigger) ? state.settings.lastTrigger : '';
  if (savedPlace || savedTrigger) return { place: savedPlace, trigger: savedTrigger };
  const records = validSmokingRecords();
  const latest = records[records.length - 1];
  return latest ? migratePlaceTrigger(latest) : { place: '', trigger: '' };
}
function openConsumeContext() {
  getToday();
  pendingContext = null;
  const last = lastPlaceTrigger();
  selectedPlace = last.place;
  selectedTrigger = last.trigger;
  contextEditNotice.textContent = '';
  recordTimeRow.hidden = true;
  confirmConsume.innerHTML = '<span class="button-icon">＋</span> この場所でチケットを使う';
  renderContextControls();
  contextModal.hidden = false;
}
function closeConsumeContext() {
  contextModal.hidden = true;
  pendingContext = null;
  contextEditNotice.textContent = '';
  recordTimeRow.hidden = true;
}
function adjustPackRemaining(delta) {
  const current = normalizeActualPackRemaining(state.settings.actualPackRemaining);
  if (current === null) return;
  state.settings.actualPackRemaining = Math.max(0, current + delta);
  state.settings.actualPackCheckedAt = new Date().toISOString();
}
function consume() {
  if (!selectedPlace || !selectedTrigger) {
    showToast('場所ときっかけを選んでください');
    return false;
  }
  const context = `${selectedPlace}・${selectedTrigger}`;
  if (pendingContext?.mode === 'edit') {
    const item = state.days[pendingContext.dayKey]?.used?.find((entry) => entry.id === pendingContext.id);
    if (!item) return false;
    item.place = selectedPlace; item.trigger = selectedTrigger; item.context = context;
    saveState(); render();
    if (!dayDetailModal.hidden) openDayDetail(pendingContext.dayKey);
    showToast('場所ときっかけを保存しました');
    return true;
  }
  if (pendingContext?.mode === 'add') {
    const dayKey = pendingContext.dayKey;
    if (!state.days[dayKey]) state.days[dayKey] = { goal: planGoalFor(dayKey), used: [], urges: [], completed: false };
    const [hour, minute] = String(recordTime.value || '12:00').split(':').map(Number);
    const date = parseKey(dayKey); date.setHours(hour || 0, minute || 0, 0, 0);
    if (date.getTime() > Date.now()) { showToast('未来の時刻には記録できません'); return false; }
    state.days[dayKey].used.push({ id: crypto.randomUUID?.() || String(Date.now()), timestamp: date.toISOString(), place: selectedPlace, trigger: selectedTrigger, context });
    saveState(); render();
    if (!dayDetailModal.hidden) openDayDetail(dayKey);
    showToast('記録を追加しました');
    return true;
  }
  const today = getToday();
  today.used.push({ id: crypto.randomUUID?.() || String(Date.now()), timestamp: new Date().toISOString(), place: selectedPlace, trigger: selectedTrigger, context });
  adjustPackRemaining(-1);
  render();
  showToast(today.used.length > today.goal ? '目標超過分を追加記録しました' : 'チケットを1枚使いました');
  return true;
}
function undo() {
  const today = getToday();
  if (!today.used.length) return;
  const latest = [...today.used].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
  today.used = today.used.filter((item) => item.id !== latest.id);
  today.completed = false;
  adjustPackRemaining(1);
  render();
  showToast('直前の記録を取り消しました');
}

function changeGoal(value) {
  applyLinkedScheduleCount(value);
}

function showToast(message) {
  if (__auditRunning) { __auditSuppressedDialogs += 1; return; }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  const toastMs = /取り消し|できません|ください/.test(message) ? 3000 : 1000;
  toastTimer = setTimeout(() => toast.classList.remove('show'), toastMs);
}

function dateOffsetKey(offset) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}

function renderChart() {
  const days = chartPeriod === 'week' ? 7 : 30;
  const entries = Array.from({ length: days }, (_, index) => {
    const offset = index - days + 1;
    const key = dateOffsetKey(offset);
    const day = state.days[key];
    return { key, day, date: parseKey(key) };
  });
  const values = entries.map(({ day }) => day?.used?.length || 0);
  const max = Math.max(BASELINE, ...entries.map(({ day }) => day?.goal || 0), ...values);
  const average = values.reduce((sum, value) => sum + value, 0) / values.filter((value, index) => state.days[entries[index].key]).length || 0;
  const labelEvery = chartPeriod === 'week' ? 1 : 5;
  const bars = entries.map(({ key, day, date }, index) => {
    const value = day?.used?.length || 0;
    const height = value ? Math.max(8, Math.round((value / max) * 100)) : 3;
    const achieved = isAchieved(day, key);
    const label = chartPeriod === 'week' || index % labelEvery === 0 ? `${date.getMonth() + 1}/${date.getDate()}` : '';
    return `<div class="bar-column"><div class="bar-value">${value || ''}</div><div class="bar-track"><div class="bar ${achieved ? 'achieved' : ''}" style="height:${height}%"></div></div><span>${label}</span></div>`;
  }).join('');
  chartCard.innerHTML = `<div class="chart-summary"><span>1日あたり平均 <b>${average.toFixed(1)}本</b></span><span>基準 <b>${BASELINE}本</b></span></div><div class="chart-bars ${chartPeriod === 'month' ? 'month' : ''}">${bars}</div>`;
}

function renderWeekdayChart() {
  const labels = ['日', '月', '火', '水', '木', '金', '土'];
  const counts = Array(7).fill(0);
  allRecords().forEach((item) => { counts[new Date(item.timestamp).getDay()] += 1; });
  const max = Math.max(1, ...counts);
  const busiest = Math.max(...counts);
  const bars = counts.map((count, index) => `<div class="weekday-column"><b>${count || ''}</b><i style="height:${count ? Math.max(8, Math.round((count / max) * 100)) : 3}%"></i><span>${labels[index]}</span></div>`).join('');
  const summary = busiest ? `記録が多い曜日：${labels[counts.indexOf(busiest)]}曜日（${busiest}本）` : '喫煙を記録すると曜日ごとの傾向が表示されます';
  weekdayChart.innerHTML = `<div class="weekday-bars">${bars}</div><p class="weekday-summary">${summary}</p>`;
}

function renderTimeChart() {
  const slots = [{ label: '0–5時', test: (h) => h < 6 }, { label: '6–9時', test: (h) => h >= 6 && h < 10 }, { label: '10–12時', test: (h) => h >= 10 && h < 13 }, { label: '13–17時', test: (h) => h >= 13 && h < 18 }, { label: '18–21時', test: (h) => h >= 18 && h < 22 }, { label: '22–24時', test: (h) => h >= 22 }];
  const counts = Array(slots.length).fill(0);
  allRecords().forEach((item) => { const hour = new Date(item.timestamp).getHours(); const index = slots.findIndex((slot) => slot.test(hour)); if (index >= 0) counts[index] += 1; });
  const max = Math.max(1, ...counts); const busiest = Math.max(...counts);
  const bars = slots.map((slot, index) => `<div class="time-column"><b>${counts[index] || ''}</b><i style="height:${counts[index] ? Math.max(8, Math.round((counts[index] / max) * 100)) : 3}%"></i><span>${slot.label}</span></div>`).join('');
  const summary = busiest ? `記録が多い時間帯：${slots[counts.indexOf(busiest)].label}（${busiest}本）` : '喫煙を記録すると時間帯ごとの傾向が表示されます';
  timeChart.innerHTML = `<div class="time-bars">${bars}</div><p class="time-summary">${summary}</p>`;
}

function getAdviceRecords(period) {
  const now = new Date();
  const today = dateKey(now);
  if (period === 'today') return allRecords().filter((item) => item.dayKey === today);
  if (period === 'month') {
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return allRecords().filter((item) => item.dayKey.startsWith(prefix));
  }
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const startKey = dateKey(monday);
  return allRecords().filter((item) => item.dayKey >= startKey && item.dayKey <= today);
}

function renderAdvice() {
  const labels = { today: '今日', week: '今週', month: '今月' };
  const records = getAdviceRecords(advicePeriod);
  if (!records.length) {
    adviceCard.innerHTML = `<p class="advice-empty">${labels[advicePeriod]}の記録はまだありません。1本ずつ記録すると、曜日・時間帯・場所やきっかけの傾向からアドバイスを表示します。</p>`;
    return;
  }
  const weekdayLabels = ['日', '月', '火', '水', '木', '金', '土'];
  const slots = ['早朝', '午前中', '午後', '夕方', '夜'];
  const slotFor = (hour) => (hour < 6 ? '早朝' : hour < 12 ? '午前中' : hour < 17 ? '午後' : hour < 21 ? '夕方' : '夜');
  const countBy = (values) => values.reduce((counts, value) => { if (value) counts[value] = (counts[value] || 0) + 1; return counts; }, {});
  const weekdayCounts = countBy(records.map((item) => weekdayLabels[new Date(item.timestamp).getDay()]));
  const slotCounts = countBy(records.map((item) => slotFor(new Date(item.timestamp).getHours())));
  const contextCounts = countBy(records.map((item) => item.context));
  const top = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const topWeekday = top(weekdayCounts);
  const topSlot = top(slotCounts);
  const topContext = top(contextCounts);
  const observations = [];
  if (topWeekday && topSlot && topWeekday[1] >= 2 && topSlot[1] >= 2) observations.push(`${topWeekday[0]}曜日の${topSlot[0]}に吸う傾向があります。`);
  else if (topWeekday && topWeekday[1] >= 2) observations.push(`${topWeekday[0]}曜日に喫煙記録が多い傾向があります。`);
  if (topContext && topContext[1] >= 2) observations.push(`${escapeHTML(topContext[0])}でよく吸っていますね。`);
  if (!observations.length) observations.push(`${labels[advicePeriod]}は${records.length}本を記録しています。もう少し記録がたまると、より具体的な傾向が見えてきます。`);
  let action = '次に吸いたくなった時は、まず場所・きっかけを記録してから、3分だけ間を置いてみましょう。';
  if (topContext?.[0]) action = `「${escapeHTML(topContext[0])}」の前後に、水を飲む・深呼吸・短い散歩など別の行動を1つ決めておくと、選択肢を作れます。`;
  if (topSlot?.[0] === '午前中') action = '午前中に吸いたくなったら、最初の1本を10分遅らせるルールを試してみましょう。';
  const nextGuide = getNextScheduleGuide();
  const guideNote = nextGuide ? `<p>目安スケジュールでは、次は<strong>${nextGuide.time} ${escapeHTML(nextGuide.category)}</strong>です。これは参考表示で、実際の喫煙記録や達成判定には影響しません。</p>` : '';
  adviceCard.innerHTML = `<div class="advice-observations"><b>${labels[advicePeriod]}の観察</b>${observations.map((item) => `<p>${item}</p>`).join('')}${guideNote}</div><div class="advice-action"><b>試せそうな対策</b><p>${action}</p></div><button type="button" class="advice-chat-button" id="copyChatGPTAdvice">ChatGPTに相談する文章をコピー</button><small class="advice-footnote">記録データからの参考提案です。ChatGPTに相談する場合も、個人情報は入力せず、無理のない範囲で利用してください。</small>`;
  const copyButton = document.getElementById('copyChatGPTAdvice');
  if (copyButton) copyButton.addEventListener('click', copyChatGPTAdvice);
}
function getNextScheduleGuide() {
  const items = normalizeSchedule(state.settings.schedule).items;
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  return items.find((item) => { const [hour, minute] = item.time.split(':').map(Number); return hour * 60 + minute >= nowMinutes; }) || null;
}
function buildChatGPTAdvicePrompt() {
  const records = getAdviceRecords(advicePeriod);
  const contexts = [...new Set(records.map((item) => item.context).filter(Boolean))];
  const next = getNextScheduleGuide();
  return `節煙の記録データをもとに、責めない口調で短いアドバイスを日本語でください。医療診断はしないでください。\n期間：${advicePeriod === 'today' ? '今日' : advicePeriod === 'week' ? '今週' : '今月'}\nチケットで記録した本数：${records.length}本\n場所・きっかけ：${contexts.join('、') || 'なし'}\n次の目安：${next ? `${next.time} ${next.category}` : 'なし'}\n目安スケジュールは参考情報であり、吸った・吸わないの判定や目標本数とは連動していません。`;
}
async function copyChatGPTAdvice() {
  const text = buildChatGPTAdvicePrompt();
  try { await navigator.clipboard.writeText(text); showToast('ChatGPTに相談する文章をコピーしました'); }
  catch { showToast('コピーできませんでした。安全な通信環境でお試しください'); }
}

function renderCalendar() {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = dateKey(date);
    const day = state.days[key];
    const outside = date.getMonth() !== today.getMonth();
    const achieved = isAchieved(day, key);
    const current = key === dateKey();
    return `<button class="calendar-day ${outside ? 'outside' : ''} ${achieved ? 'achieved' : ''} ${current ? 'current' : ''}" type="button" data-date="${key}" title="${day ? `${day.used.length}本` : '記録なし'}"><span>${date.getDate()}</span>${achieved ? '<i>✓</i>' : ''}</button>`;
  }).join('');
  achievementCalendar.innerHTML = `<div class="calendar-month">${today.getFullYear()}年${today.getMonth() + 1}月</div><div class="weekday-row"><span>日</span><span>月</span><span>火</span><span>水</span><span>木</span><span>金</span><span>土</span></div><div class="calendar-grid">${cells}</div><div class="calendar-legend"><span><i class="legend-dot achieved"></i>目標以内</span><span><i class="legend-dot"></i>記録なし</span></div>`;
  streakCount.textContent = calculateStreak();
}

function openDayDetail(key) {
  currentDayDetailKey = key;
  const day = state.days[key];
  const date = parseKey(key);
  const used = [...(day?.used || [])].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  dayDetailTitle.textContent = formatDate(date);
  dayDetailSummary.textContent = day ? `${used.length}本 ／ 目標 ${day.goal}本` : '記録はありません';
  dayDetailList.innerHTML = used.length
    ? used.map((item, index) => {
      const time = new Date(item.timestamp).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
      const action = `<span class="history-actions"><button class="history-context-edit" type="button" data-day-key="${key}" data-id="${item.id}">場所</button><button class="history-record-edit" type="button" data-day-key="${key}" data-id="${item.id}">時刻</button><button class="history-record-delete" type="button" data-day-key="${key}" data-id="${item.id}">削除</button></span>`;
      const swipeKey = 'hist:' + key + ':' + item.id;
      return `<div class="swipe-wrap"><div class="swipe-actions"><button class="swipe-act gray history-record-edit" type="button" data-day-key="${key}" data-id="${item.id}">時刻</button><button class="swipe-act red history-record-delete" type="button" data-day-key="${key}" data-id="${item.id}">削除</button></div><div class="history-row swipe-front${swipeOpenKey === swipeKey ? ' swipe-open' : ''}" ontouchstart="swipeStart(event)" ontouchmove="swipeMove(event)" ontouchend="swipeEnd(event,'${swipeKey}')" ontouchcancel="swipeCancel()"><span class="history-time">${time}</span><span class="history-label">${escapeHTML(recordLabel(item))} · ${index === 0 ? '最後の記録' : 'チケットを使用'}</span>${action}</div></div>`;
    }).join('')
    : '<p class="empty-state">この日の喫煙記録はありません。</p>';
  dayDetailModal.hidden = false;
}

function closeDayDetail() { dayDetailModal.hidden = true; }

function startContextEdit(dayKey, id) {
  const item = state.days[dayKey]?.used?.find((entry) => entry.id === id);
  if (!item) return;
  pendingContext = { mode: 'edit', dayKey, id };
  const migrated = migratePlaceTrigger(item);
  selectedPlace = migrated.place;
  selectedTrigger = migrated.trigger;
  contextEditNotice.textContent = 'この記録の場所ときっかけを選んでください';
  recordTimeRow.hidden = true;
  confirmConsume.textContent = 'この内容で保存する';
  renderContextControls();
  contextModal.hidden = false;
}
function openAddPastRecord() {
  const dayKey = currentDayDetailKey || dateKey();
  pendingContext = { mode: 'add', dayKey };
  const last = lastPlaceTrigger();
  selectedPlace = last.place;
  selectedTrigger = last.trigger;
  contextEditNotice.textContent = `${formatDate(parseKey(dayKey))}の記録を追加します`;
  recordTimeRow.hidden = false;
  recordTime.value = dayKey === dateKey() ? new Date().toTimeString().slice(0, 5) : '12:00';
  confirmConsume.textContent = 'この日に記録を追加する';
  renderContextControls();
  contextModal.hidden = false;
}
function renderContextControls() {
  const make = (values, selected, type) => values.map((value) => `<button type="button" class="choice-chip ${value === selected ? 'selected' : ''}" data-choice-type="${type}" data-choice-value="${escapeHTML(value)}" aria-pressed="${value === selected}">${escapeHTML(value)}</button>`).join('');
  placeChoices.innerHTML = make(PLACES, selectedPlace, 'place');
  triggerChoices.innerHTML = make(TRIGGERS, selectedTrigger, 'trigger');
}

function allRecords() {
  return Object.entries(state.days).flatMap(([dayKey, day]) => (day.used || []).map((item) => ({ ...item, dayKey })));
}

function validSmokingRecords() {
  const seen = new Set();
  return allRecords().map((item) => ({ ...item, time: new Date(item.timestamp).getTime() }))
    .filter((item) => Number.isFinite(item.time) && item.time > 0 && !seen.has(item.time) && seen.add(item.time))
    .sort((a, b) => a.time - b.time);
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function timeSlot(hour) { return hour < 6 ? '早朝' : hour < 12 ? '午前中' : hour < 17 ? '午後' : hour < 21 ? '夕方' : '夜'; }

function cravingLearning() {
  const records = validSmokingRecords();
  const latest = records[records.length - 1];
  const now = Date.now();
  const elapsedMinutes = latest ? Math.max(0, Math.floor((now - latest.time) / 60000)) : 0;
  const latestDate = latest ? new Date(latest.time) : new Date();
  const contextual = records.filter((item) => item.context && latest?.context && item.context === latest.context && timeSlot(new Date(item.time).getHours()) === timeSlot(latestDate.getHours()));
  const source = contextual.length >= 3 ? contextual : records;
  const gaps = [];
  for (let index = 1; index < source.length; index += 1) {
    const gap = Math.round((source[index].time - source[index - 1].time) / 60000);
    if (gap >= 2 && gap <= 480) gaps.push(gap);
  }
  const usualMinutes = median(gaps);
  const urges = Object.values(state.days).flatMap((day) => day.urges || []).filter((urge) => urge.outcome === 'resisted' && Number.isFinite(Number(urge.delaySeconds)));
  const recentSuccess = urges.slice(-6);
  const bestSuccess = recentSuccess.length ? Math.max(...recentSuccess.map((urge) => Number(urge.delaySeconds))) : 0;
  const stage = bestSuccess >= 600 ? 600 : bestSuccess >= 300 ? 600 : bestSuccess >= 120 ? 300 : bestSuccess >= 60 ? 120 : 60;
  const nextWait = [60, 120, 300, 600].find((value) => value >= stage) || 600;
  return { latest, elapsedMinutes, usualMinutes, nextWait, contextual: contextual.length >= 3, recentSuccess: recentSuccess.length };
}

function selectCravingOption(seconds) {
  const target = String(seconds);
  document.querySelectorAll('#cravingOptions button').forEach((button) => button.classList.toggle('selected', button.dataset.delay === target));
}

function renderCravingAdvice() {
  if (!cravingModal.hidden && (cravingSeconds > 0 || cravingTotalWait > 0)) return;
  const learning = cravingLearning();
  const waitLabel = formatDuration(Math.round(learning.nextWait / 60));
  if (!learning.latest) {
    cravingInsightMain.textContent = 'まずはあと1分だけ待ってみましょう。';
    cravingInsightDetail.textContent = '喫煙記録がたまると、あなたの時間帯・場所ごとの間隔を学習します。';
    cravingInsightInterval.textContent = '';
  } else if (learning.usualMinutes && learning.elapsedMinutes < learning.usualMinutes) {
    cravingInsightMain.textContent = `前回チケット消費から${formatDuration(learning.elapsedMinutes)}経過`;
    cravingInsightDetail.textContent = `${learning.contextual ? 'この時間帯の過去の喫煙記録' : '過去の喫煙記録'}では約${formatDuration(learning.usualMinutes)}おきです`;
    cravingInsightInterval.textContent = `いつもの喫煙間隔まであと約${formatDuration(learning.usualMinutes - learning.elapsedMinutes)}です`;
  } else if (learning.usualMinutes) {
    cravingInsightMain.textContent = `前回チケット消費から${formatDuration(learning.elapsedMinutes)}経過`;
    cravingInsightDetail.textContent = `${learning.contextual ? 'この時間帯の過去の喫煙記録' : '過去の喫煙記録'}では約${formatDuration(learning.usualMinutes)}おきです`;
    cravingInsightInterval.textContent = `いつもの喫煙間隔を超えています。あと${waitLabel}だけ伸ばしてみましょう`;
  } else {
    cravingInsightMain.textContent = `前回チケット消費から${formatDuration(learning.elapsedMinutes)}経過`;
    cravingInsightDetail.textContent = 'まだ間隔の実績が少ないため、直近の我慢できた時間から次の目安を作っています。';
    cravingInsightInterval.textContent = `まずはあと${waitLabel}だけ待ってみましょう`;
  }
  selectCravingOption(learning.nextWait);
}

function renderCravingSummary() {}


function renderWeeklyReview() {
  const grid = document.getElementById('weeklyGrid');
  const note = document.getElementById('weeklyNote');
  if (!grid || !note) return;
  const now = Date.now();
  const records = allRecords();
  const thisWeek = records.filter((item) => now - new Date(item.timestamp).getTime() < 7 * 86400000);
  const lastWeek = records.filter((item) => {
    const age = now - new Date(item.timestamp).getTime();
    return age >= 7 * 86400000 && age < 14 * 86400000;
  });
  const diff = thisWeek.length - lastWeek.length;
  const urges = Object.entries(state.days).flatMap(([dayKey, day]) => (day.urges || []).map((urge) => ({ ...urge, dayKey })));
  const resistedWeek = urges.filter((urge) => urge.outcome === 'resisted' && now - new Date(urge.timestamp || urge.dayKey).getTime() < 7 * 86400000).length;
  const resistedTotal = urges.filter((urge) => urge.outcome === 'resisted').length;
  const counts = {};
  thisWeek.forEach((item) => { if (item.context) counts[item.context] = (counts[item.context] || 0) + 1; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  grid.innerHTML = `<div><strong>${thisWeek.length}本</strong><span>直近7日</span></div>`
    + `<div><strong>${diff === 0 ? '±0' : diff > 0 ? `+${diff}` : diff}本</strong><span>その前の7日と比べて</span></div>`
    + `<div class="resisted-box"><strong>${resistedWeek}回</strong><span>今週 我慢できた<br>合計 ${resistedTotal}回</span></div>`;
  const tileWeek = document.getElementById('tileWeek');
  if (tileWeek) tileWeek.textContent = `直近7日 ${thisWeek.length}本`;
  const tileResisted = document.getElementById('tileResisted');
  if (tileResisted) tileResisted.textContent = `我慢 合計${resistedTotal}回`;
  note.textContent = top
    ? `多いのは「${top[0]}」（${top[1]}回）。そこだけ少し間を置けると大きいです。`
    : '記録が増えると、多い場所・きっかけがここに出ます。';
}

// ---- Gentle encouragement ----
const openGapMinutes = (() => {
  try {
    const last = Number(localStorage.getItem(STORAGE_KEY + '-last-open') || 0);
    localStorage.setItem(STORAGE_KEY + '-last-open', String(Date.now()));
    return last ? (Date.now() - last) / 60000 : null;
  } catch { return null; }
})();
function cheerMessage() {
  const records = validSmokingRecords();
  const latest = records[records.length - 1];
  const elapsedMin = latest ? (Date.now() - new Date(latest.timestamp).getTime()) / 60000 : null;
  const hour = new Date().getHours();
  const pick = (list) => list[Math.floor(Date.now() / 3600000) % list.length];
  if (hour >= 0 && hour < 5 && elapsedMin !== null && elapsedMin < 60) {
    return pick([
      '夜更かしだね。\nそろそろ体を休めてあげよ？',
      '深夜の一本は、明日の朝に響くよ。\nお水飲んで、布団に入ろ？',
      '眠れない夜もあるよね。\n無理に我慢しなくていいけど、少しだけ待ってみよ。'
    ]);
  }
  if (openGapMinutes !== null && openGapMinutes < 5 && elapsedMin !== null && elapsedMin < 30) {
    return pick([
      'また開いたね。吸いたくなってる？\nお水をひと口飲んで、深呼吸してみよ。',
      '気になって開いちゃった？\n大丈夫、5分だけ一緒に待ってみよ。',
      'そわそわしてるね。\n肩の力を抜いて、ゆっくり息を吐いてみて。',
      '開いたってことは、少し迷ってる証拠だね。\nその迷い、大事にしよ。',
      '大丈夫だよ。\n吸いたい気持ちは、波みたいに引いていくからね。'
    ]);
  }
  if (elapsedMin === null) return pick([
    '今日も来てくれたね。\n無理のないペースでいこうね。',
    '記録してくれるだけで、もう一歩だよ。',
    '焦らなくて大丈夫。\n今日の分は、今日のペースでね。'
  ]);
  if (elapsedMin < 15) return pick([
    '吸ったばかりだね。\n次は少しだけ間を空けられたら、それで十分だよ。',
    'お疲れさま。\n次の一本まで、ゆっくり過ごそ。',
    '責めなくて大丈夫。\n記録できたことが大事だよ。',
    '一本吸ったからって、今日が終わるわけじゃないよ。\nここからまた整えていこ。'
  ]);
  if (elapsedMin < 45) return pick([
    '少し空いてきたね。\nこの調子、ゆっくりでいいよ。',
    'いい感じに間が空いてるね。\nそのまま、のんびりいこ。',
    '我慢できてる時間、ちゃんと積み上がってるよ。',
    'そろそろ吸いたくなる頃かな。\nお茶でも飲んで、一息つこ。'
  ]);
  if (elapsedMin < 90) return pick([
    '前回から1時間近く我慢できてるね。\nあと5分、待てるかな？',
    '1時間近く空いたよ。\nここまで来たら、もう少しだけ伸ばしてみよ？',
    'すごいね、ちゃんと待ててる。\n自分を褒めてあげてね。',
    '山場を越えた頃だね。\nこの調子でいこう。'
  ]);
  if (elapsedMin < 180) return pick([
    '2時間近く空いてるよ、すごいね。\n体も喜んでると思うよ。',
    '長く空いてるね。\n肺も少し休めてるはずだよ。',
    'ここまで我慢できたの、本当にえらいよ。',
    'この調子なら、今日の目標も見えてくるね。'
  ]);
  return pick([
    '長く空いてるね、本当に頑張ってる。\nこのまま自分のペースでね。',
    '何時間も空いてるよ。\n自信持っていいと思うな。',
    'ここまで来たら、今日は勝ちだね。\nゆっくり休んでね。',
    '頑張りが数字に出てるよ。\n無理せず、この調子でね。'
  ]);
}
function renderCheer() {
  const banner = document.getElementById('cheerBanner');
  const backup = document.getElementById('backupBanner');
  if (!banner) return;
  const show = !backup || backup.hidden;
  banner.hidden = !show;
  if (show) document.getElementById('cheerText').textContent = cheerMessage();
}

function renderBackupBanner() {
  const banner = document.getElementById('backupBanner');
  if (!banner) return;
  const hasRecords = allRecords().length > 0;
  const last = state.settings.lastBackupAt ? new Date(state.settings.lastBackupAt).getTime() : 0;
  const snooze = state.settings.backupSnoozeUntil ? new Date(state.settings.backupSnoozeUntil).getTime() : 0;
  const due = state.settings.backupReminder !== false && hasRecords && Date.now() > snooze && (!last || Date.now() - last > 30 * 86400000);
  banner.hidden = !due;
  renderCheer();
  if (due && last) {
    document.getElementById('backupBannerText').textContent = '要バックアップ';
  }
}

document.getElementById('tileCraving').addEventListener('click', openCraving);
document.querySelectorAll('[data-scroll-target]').forEach((tile) => {
  tile.addEventListener('click', () => {
    const target = document.querySelector(tile.dataset.scrollTarget);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});


// ---- Dedicated pages: top stays short, each card opens its own page ----
const PAGE_GROUPS = {
  home: ['topbar','date-strip','backup-banner','hero-card','undo-under-tiles','home-menu-toggle','home-tiles'],
  guide: ['topbar','page-bar','schedule-card','pace-card'],
  week: ['topbar','page-bar','weekly-card','smoke-clock-card','abstinence-card'],
  money: ['topbar','page-bar','data-section'],
  analysis: ['topbar','page-bar','data-history-section'],
  calendar: ['topbar','page-bar','achievement-section'],
  audit: ['topbar','page-bar','audit-card'],
};
const PAGE_TITLES = { guide:'目安と箱', week:'今週の振り返り', money:'お金と購入', analysis:'分析と履歴', calendar:'カレンダー', audit:'監査室' };
let currentPage = 'home';
function showPage(page) {
  currentPage = PAGE_GROUPS[page] ? page : 'home';
  const visible = PAGE_GROUPS[currentPage];
  document.querySelectorAll('main.app-shell:not(.subpage-shell) > *').forEach((el) => {
    if (el.classList.contains('modal-backdrop') || el.classList.contains('bottom-nav')) return;
    el.hidden = !visible.some((cls) => el.classList.contains(cls));
  });
  applyHomeMenu();
  const bar = document.getElementById('pageBar');
  bar.hidden = currentPage === 'home';
  document.getElementById('pageTitle').textContent = PAGE_TITLES[currentPage] || '';
  ['dataBody','dataHistoryBody','calendarBody','abstinenceBody'].forEach((id) => {
    const body = document.getElementById(id);
    const toggle = document.querySelector(`.collapse-toggle[data-collapse-target="${id}"]`);
    if (body) body.hidden = false;
    if (toggle) toggle.hidden = true;
  });
  if (currentPage === 'analysis') showAnalysisItem(null);
  if (currentPage === 'money') showItem(null);
  updateBottomNav(currentPage === 'money' ? 'my-data' : currentPage === 'analysis' ? 'analysis-report' : 'home');
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-open-page]').forEach((tile) => {
  tile.addEventListener('click', () => showPage(tile.dataset.openPage));
});

// ---- Home menu below undo: collapsed by default, remembered on this device ----
const HOME_MENU_STORAGE = STORAGE_KEY + '-home-menu-open';
function readHomeMenuOpen() {
  try { return localStorage.getItem(HOME_MENU_STORAGE) === '1'; } catch { return false; }
}
let homeMenuIsOpen = readHomeMenuOpen();
function applyHomeMenu() {
  const toggle = document.getElementById('homeMenuToggle');
  const tiles = document.getElementById('homeTiles');
  if (toggle) toggle.setAttribute('aria-expanded', String(homeMenuIsOpen));
  if (tiles) tiles.hidden = !(currentPage === 'home' && homeMenuIsOpen);
}
function setHomeMenuOpen(open) {
  homeMenuIsOpen = Boolean(open);
  try { localStorage.setItem(HOME_MENU_STORAGE, homeMenuIsOpen ? '1' : '0'); } catch {}
  applyHomeMenu();
}
document.getElementById('homeMenuToggle').addEventListener('click', () => setHomeMenuOpen(!homeMenuIsOpen));
document.getElementById('pageBack').addEventListener('click', () => { if (currentPage === 'analysis' && analysisItem) showAnalysisItem(null); else if (currentPage === 'money' && openItemId) showItem(null); else showPage('home');
showItem(null); });


document.querySelectorAll('[data-scroll-to]').forEach((button) => {
  button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.scrollTo);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});


function syncToggles() {
  const planToggle = document.getElementById('togglePlan');
  const backupToggle = document.getElementById('toggleBackupReminder');
  if (planToggle) planToggle.checked = Boolean(state.settings.plan?.enabled);
  if (backupToggle) backupToggle.checked = state.settings.backupReminder !== false;
}
document.getElementById('togglePlan').addEventListener('change', (event) => {
  state.settings.plan.enabled = event.target.checked;
  if (event.target.checked) {
    const goal = planGoalFor(dateKey());
    state.settings.goal = goal;
    getToday().goal = goal;
    state.settings.schedule.count = goal;
    state.settings.schedule.items = generateSchedule(goal, new Date());
  }
  saveState(); render(); renderSettings(); syncToggles();
});
document.getElementById('toggleBackupReminder').addEventListener('change', (event) => {
  state.settings.backupReminder = event.target.checked;
  saveState(); renderBackupBanner();
});


let analysisItem = null;
function showAnalysisItem(cls) {
  analysisItem = cls;
  document.querySelectorAll('.analysis-item').forEach((el) => { el.hidden = el.dataset.analysisItem !== cls; });
  const menu = document.querySelector('#dataHistoryBody .list-menu');
  if (menu) menu.hidden = Boolean(cls);
  const heading = cls ? document.querySelector(`[data-analysis-item="${cls}"] h2`) : null;
  document.getElementById('pageTitle').textContent = heading ? heading.textContent : PAGE_TITLES.analysis;
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-open-analysis]').forEach((button) => {
  button.addEventListener('click', () => showAnalysisItem(button.dataset.openAnalysis));
});


// ---- Dedicated item pages for list menus (money / settings) ----
let openItemId = null;
function itemSection(id) {
  const heading = document.getElementById(id);
  return heading ? heading.closest('section') : null;
}
function showItem(id) {
  openItemId = id;
  const settingsIds = ['settingsTobacco','settingsPurchase','settingsTime','settingsPlan','settingsBackup'];
  const moneyIds = ['moneyHeading','spendingHeading','rewardHeading','personalStatsHeading','ideasHeading'];
  [...settingsIds, ...moneyIds].forEach((itemId) => {
    const section = itemSection(itemId);
    if (section) section.hidden = itemId !== id;
  });
  const inSettings = Boolean(id && id.startsWith('settings'));
  const settingsMain = document.querySelector('#singleSettingsView main');
  if (settingsMain) {
    settingsMain.querySelectorAll(':scope > section').forEach((section) => {
      if (!settingsIds.some((itemId) => itemSection(itemId) === section)) section.hidden = true;
    });
    const menu = settingsMain.querySelector('.list-menu');
    const toggles = settingsMain.querySelector('.toggle-list');
    const title = settingsMain.querySelector('h1');
    const lead = settingsMain.querySelector('.subpage-lead');
    const eyebrow = settingsMain.querySelector('.subpage-header .eyebrow');
    [menu, toggles, title, lead, eyebrow].forEach((el) => { if (el) el.hidden = inSettings; });
  }
  const moneyMenu = document.querySelector('#dataBody .list-menu');
  if (moneyMenu) moneyMenu.hidden = Boolean(id && !inSettings);
  window.scrollTo(0, 0);
}
document.getElementById('tileReward').addEventListener('click', () => { showPage('money'); showItem('rewardHeading'); });
document.querySelectorAll('[data-open-item]').forEach((button) => {
  button.addEventListener('click', () => showItem(button.dataset.openItem));
});
document.querySelectorAll('[data-single-view="settings"]').forEach((link) => link.addEventListener('click', () => showItem(null)));
document.getElementById('backupBannerLink').addEventListener('click', () => showItem('settingsBackup'));
document.addEventListener('click', (event) => {
  const back = event.target.closest('#singleSettingsView .back-link');
  if (back && openItemId) {
    event.preventDefault();
    event.stopPropagation();
    showItem(null);
  }
}, true);


// ---- Font size, 5 levels ----
const FONT_SCALES = [1, 1.1, 1.2, 1.3, 1.4];
function applyFontScale() {
  const scale = FONT_SCALES.includes(state.settings.fontScale) ? state.settings.fontScale : 1;
  document.body.style.zoom = scale;
  document.querySelectorAll('#fontScaleButtons button').forEach((button) => {
    button.classList.toggle('selected', Number(button.dataset.scale) === scale);
  });
}
document.getElementById('fontScaleButtons').innerHTML = FONT_SCALES.map((scale, index) =>
  `<button type="button" data-scale="${scale}" aria-label="文字の大きさ ${index + 1}" style="font-size:${16 + index * 2}px">あ</button>`).join('');
document.getElementById('fontScaleButtons').addEventListener('click', (event) => {
  const button = event.target.closest('[data-scale]');
  if (!button) return;
  state.settings.fontScale = Number(button.dataset.scale);
  saveState();
  applyFontScale();
});
applyFontScale();

document.getElementById('backupSnooze').addEventListener('click', () => {
  state.settings.backupSnoozeUntil = new Date(Date.now() + 7 * 86400000).toISOString();
  saveState(); renderBackupBanner();
});

function renderAnalysis() {
  const recent = allRecords().filter((item) => (Date.now() - new Date(item.timestamp).getTime()) <= 30 * 86400000);
  const contextCounts = {};
  const hourCounts = {};
  recent.forEach((item) => {
    const hour = new Date(item.timestamp).getHours();
    hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    if (item.context) contextCounts[item.context] = (contextCounts[item.context] || 0) + 1;
  });
  const topContext = Object.entries(contextCounts).sort((a, b) => b[1] - a[1])[0];
  const topHour = Object.entries(hourCounts).sort((a, b) => b[1] - a[1])[0];
  const urges = Object.values(state.days).flatMap((day) => day.urges || []);
  const resisted = urges.filter((urge) => urge.outcome === 'resisted').length;
  const trackedDays = Math.max(1, new Set(allRecords().filter((item) => (Date.now() - new Date(item.timestamp).getTime()) <= 30 * 86400000).map((item) => item.dayKey)).size);
  const reduced = Math.max(0, state.settings.baselineCigarettes * trackedDays - recent.length);
  analysisCard.innerHTML = `<div class="analysis-grid"><div><strong>${recent.length}</strong><span>30日間の本数</span></div><div><strong>${reduced}</strong><span>基準より少ない本数</span></div><div><strong>${resisted}</strong><span>我慢できた回数</span></div></div><p class="pattern-note">${topContext ? `多いきっかけ：<b>${escapeHTML(topContext[0])}</b>（${topContext[1]}回）` : '場所・きっかけを選ぶと傾向が見えます'}${topHour ? ` ／ 多い時間帯：<b>${topHour[0]}時台</b>` : ''}</p><div class="badge-row"><span class="mini-badge ${resisted >= 1 ? 'earned' : ''}">初めて我慢</span><span class="mini-badge ${resisted >= 7 ? 'earned' : ''}">我慢7回</span><span class="mini-badge ${recent.length > 0 && reduced > 0 ? 'earned' : ''}">基準より減少</span><span class="mini-badge ${recent.length === 0 ? '' : 'earned'}">記録を継続</span></div>`;
}

let cravingSeconds = 60;
let cravingStartedAt = 0;
let cravingInterval;
let cravingTotalWait = 0;
let cravingTargetSeconds = 60;
let cravingCompletionHandled = false;
let simpleGameMode = 'othello';
let simpleGameScore = 0;
let simpleGameLevel = 1;
let simpleGameActive = false;
let simpleShape = '';
let reactionReady = false;
let reactionTimeout;
let simpleMotionInterval;
let othelloBoard = [];
let othelloTurn = 'black';
let othelloThinking = false;
let othelloUserColor = 'black';
let othelloMatchRecorded = false;
let othelloLevel = 1;
const OTHELLO_DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];

const simpleGames = {
  reaction: { title: '1タップ反射神経', instruction: '「TAP!」が出るまで待ってからタップ', target: '待って' },
  shape: { title: '同じ形タップ', instruction: '指定された形と同じ形をタップ', target: '' },
  othello: { title: 'オセロ対戦', instruction: '8×8盤面で黒い石を置く', target: '' },
  calculation: { title: '計算早押し', instruction: '計算問題の答えを選択肢からタップ', target: '' },
  matchstick: { title: 'マッチ棒パズル', instruction: '指定された本数を動かして正しい図形にする', target: '' },
  baba: { title: 'ババ抜き', instruction: 'カードを1枚引いて、最後にババを持たないようにする', target: '' },
  blackjack: { title: 'ブラックジャック', instruction: '21に近づけて、コンピューターに勝つ', target: '' },
  pachinko: { title: '禁煙パチンコ', instruction: '玉を打って入賞を目指す。玉はいつでも追加できます', target: '' },
  slot: { title: '禁煙スロット', instruction: 'メダルを使って回し、絵柄をそろえる', target: '' }
};
const SHAPE_CHOICES = [
  { key: 'circle', name: '丸' }, { key: 'square', name: '四角' },
  { key: 'star', name: '星' }, { key: 'triangle', name: '三角' },
  { key: 'diamond', name: 'ひし形' }, { key: 'heart', name: 'ハート' }
];
const ARCADE_MODES = ['calculation'];
let arcadeRound = {};
function isArcadeMode(mode = simpleGameMode) { return ARCADE_MODES.includes(mode); }
function arcadeProfile(mode = simpleGameMode) {
  if (!state.gameStats.arcadeLevels) state.gameStats.arcadeLevels = {};
  if (!state.gameStats.arcadeWinStreaks) state.gameStats.arcadeWinStreaks = {};
  if (!state.gameStats.arcadeLossStreaks) state.gameStats.arcadeLossStreaks = {};
  if (!state.gameStats.arcadeResources) state.gameStats.arcadeResources = {};
  if (!state.gameStats.arcadeLevels[mode]) state.gameStats.arcadeLevels[mode] = 1;
  if (['pachinko', 'slot'].includes(mode) && !state.gameStats.arcadeResources[mode]) state.gameStats.arcadeResources[mode] = 20;
  return { level: clampLevel(state.gameStats.arcadeLevels[mode]), wins: state.gameStats.arcadeWinStreaks[mode] || 0, losses: state.gameStats.arcadeLossStreaks[mode] || 0, resource: state.gameStats.arcadeResources[mode] || 0 };
}
function arcadeResults(mode) { return (state.gameStats.arcadeResults || []).filter((item) => item.game === mode); }
function renderArcadeStats(mode) {
  const results = arcadeResults(mode);
  const today = results.filter((item) => dateKey(new Date(item.timestamp)) === dateKey());
  const weekStart = new Date(); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const week = results.filter((item) => new Date(item.timestamp) >= weekStart);
  const wins = (items) => items.filter((item) => item.result === 'win').length;
  const losses = (items) => items.filter((item) => item.result === 'loss').length;
  const best = Math.max(1, ...results.map((item) => item.levelAfter || 1));
  const profile = arcadeProfile(mode);
  othelloStats.innerHTML = `<div class="othello-stat-card current"><small>現在のレベル</small><strong>Lv${profile.level}</strong><span>${othelloTitle(profile.level)}</span></div><div class="othello-stat-card next"><small>次のレベルまで</small><strong>あと${Math.max(0, 2 - profile.wins)}連勝</strong><span>Lv${Math.min(10, profile.level + 1)}へ</span></div><div class="othello-stat-card"><small>最高レベル</small><span>今回　<strong>Lv${best}</strong></span><span>今日　<strong>Lv${Math.max(profile.level, Math.max(1, ...today.map((item) => item.levelAfter || 1)))}</strong></span></div><div class="othello-stat-card"><small>今日の戦績</small><strong>${wins(today)}勝　${losses(today)}敗</strong><span>${profile.wins}連勝中</span></div><div class="othello-stat-card"><small>今週の戦績</small><strong>${wins(week)}勝　${losses(week)}敗</strong><span>このゲームの記録</span></div>`;
}
function recordArcadeResult(result, detail = '') {
  const mode = simpleGameMode;
  const profile = arcadeProfile(mode);
  if (result === 'win') { profile.wins += 1; profile.losses = 0; }
  if (result === 'loss') { profile.losses += 1; profile.wins = 0; }
  if (profile.wins >= 2) { profile.level = Math.min(10, profile.level + 1); profile.wins = 0; }
  if (profile.losses >= 2) { profile.level = Math.max(1, profile.level - 1); profile.losses = 0; }
  state.gameStats.arcadeLevels[mode] = profile.level; state.gameStats.arcadeWinStreaks[mode] = profile.wins; state.gameStats.arcadeLossStreaks[mode] = profile.losses;
  state.gameStats.arcadeResults.push({ game: mode, result, detail, timestamp: new Date().toISOString(), levelAfter: profile.level });
  state.gameStats.arcadeResults = state.gameStats.arcadeResults.slice(-1000);
  saveState(); renderArcadeStats(mode);
}
function finishArcade(result, message, detail = '') { if (arcadeRound.finished) return; arcadeRound.finished = true; recordArcadeResult(result, detail); simpleGameMessage.textContent = message; othelloResultSummary.innerHTML = `${detail ? `${detail}<br>` : ''}現在：Lv${arcadeProfile().level} ${othelloTitle(arcadeProfile().level)}<br>次のゲームに進みますか？`; othelloResultActions.hidden = false; }
function hasValidCalculationChoices(answer, choices) { return Array.isArray(choices) && choices.length === 4 && new Set(choices).size === 4 && choices.filter((choice) => Number(choice) === Number(answer)).length === 1; }
function calculationChoices(correct) {
  const answer = Number(correct);
  const candidates = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 3, answer - 3, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 20, 24];
  const choices = [answer];
  candidates.forEach((candidate) => {
    if (choices.length < 4 && Number.isInteger(candidate) && candidate !== answer && !choices.includes(candidate)) choices.push(candidate);
  });
  while (choices.length < 4) {
    const fallback = answer + choices.length + 10;
    if (!choices.includes(fallback) && fallback !== answer) choices.push(fallback);
  }
  choices.sort(() => Math.random() - 0.5);
  if (!hasValidCalculationChoices(answer, choices)) return [answer, answer + 1, answer - 1, answer + 2];
  return choices;
}
function makeCalculationRound(level) {
  const difficulty = Math.max(1, Number(level) || 1);
  const operations = difficulty >= 3 ? ['＋', '−', '×', '÷'] : ['＋', '−'];
  const operation = operations[Math.floor(Math.random() * operations.length)];
  let a; let b; let correct;
  if (operation === '＋') { a = 2 + Math.floor(Math.random() * (8 + difficulty * 2)); b = 2 + Math.floor(Math.random() * (8 + difficulty * 2)); correct = a + b; }
  if (operation === '−') { b = 2 + Math.floor(Math.random() * (6 + difficulty)); a = b + 2 + Math.floor(Math.random() * (8 + difficulty * 2)); correct = a - b; }
  if (operation === '×') { a = 2 + Math.floor(Math.random() * (4 + difficulty)); b = 2 + Math.floor(Math.random() * (4 + difficulty)); correct = a * b; }
  if (operation === '÷') { b = 2 + Math.floor(Math.random() * 8); const quotient = 2 + Math.floor(Math.random() * (4 + difficulty)); a = b * quotient; correct = quotient; }
  return { problem: `${a} ${operation} ${b}`, correct, choices: calculationChoices(correct) };
}
function resetArcadeRound(mode) {
  arcadeRound = { finished: false };
  if (mode === 'calculation') {
    const round = makeCalculationRound(simpleGameLevel);
    arcadeRound.problem = round.problem; arcadeRound.correct = round.correct; arcadeRound.choices = round.choices;
  }
  if (mode === 'matchstick') { const correct = Math.min(8, 3 + Math.floor(Math.random() * 4) + Math.floor((simpleGameLevel - 1) / 3)); arcadeRound.correct = correct; arcadeRound.shape = simpleGameLevel >= 4 ? '星' : simpleGameLevel >= 2 ? '四角' : '三角'; }
  if (mode === 'baba') { arcadeRound.cards = ['♠7', '♥3', '♦K', '🃏']; arcadeRound.cards.sort(() => Math.random() - .5); }
  if (mode === 'blackjack') { const draw = () => 2 + Math.floor(Math.random() * 9); arcadeRound.player = [draw(), 2 + Math.floor(Math.random() * 8)]; arcadeRound.dealer = [draw()]; arcadeRound.stood = false; }
}
function renderArcadeGame() {
  const mode = simpleGameMode; const config = simpleGames[mode]; const profile = arcadeProfile(mode);
  simpleGameShell.dataset.mode = mode; simpleGameTitle.textContent = config.title; simpleGameInstruction.textContent = config.instruction; simpleTarget.hidden = true; othelloBoardElement.hidden = true; colorOptions.hidden = false; arcadeVisual.hidden = false; gameResource.hidden = !['pachinko', 'slot'].includes(mode); othelloOrderChoice.hidden = true; simpleGameScoreLabel.textContent = `Lv${profile.level} ・ ${profile.wins}連勝中`; renderArcadeStats(mode);
  if (mode === 'calculation') { simpleGameInstruction.textContent = '答えをすばやくタップ。正解すると次の問題へ'; if (!hasValidCalculationChoices(arcadeRound.correct, arcadeRound.choices)) arcadeRound.choices = calculationChoices(arcadeRound.correct); arcadeVisual.innerHTML = `<div class="arcade-calculation-question" aria-label="計算問題"><small>問題</small><strong>${arcadeRound.problem} ＝？</strong></div>`; colorOptions.innerHTML = arcadeRound.choices.map((choice) => `<button type="button" class="arcade-option" data-arcade-action="calculation" data-value="${choice}">${choice}</button>`).join(''); return; }
  if (mode === 'matchstick') { simpleGameInstruction.textContent = `${arcadeRound.shape}を${arcadeRound.correct}本で作る。正しい本数を選択`; arcadeVisual.innerHTML = `<div class="arcade-match-figure" aria-label="マッチ棒で作った${arcadeRound.shape}">${Array.from({ length: arcadeRound.correct }, () => '<i class="arcade-match-stick"></i>').join('')}</div>`; colorOptions.innerHTML = [arcadeRound.correct - 1, arcadeRound.correct, arcadeRound.correct + 1, arcadeRound.correct + 2].map((n) => `<button type="button" class="arcade-option" data-arcade-action="matchstick" data-value="${n}">${n}本</button>`).join(''); }
  if (mode === 'baba') { simpleGameInstruction.textContent = 'カードを1枚選んで引きます。ババを避けよう'; arcadeVisual.innerHTML = `<div class="arcade-cards" aria-label="トランプのカード"><span class="arcade-card back">?</span><span class="arcade-card back">?</span><span class="arcade-card back">?</span><span class="arcade-card back">?</span></div>`; colorOptions.innerHTML = arcadeRound.cards.map((card, index) => `<button type="button" class="arcade-option" data-arcade-action="baba" data-value="${index}">カード${index + 1}</button>`).join(''); }
  if (mode === 'blackjack') { const total = arcadeRound.player.reduce((a, b) => a + b, 0); simpleGameInstruction.textContent = `あなた：${total}点。21に近づけてスタンド`; arcadeVisual.innerHTML = `<div class="arcade-blackjack-table" aria-label="ブラックジャックのトランプ"><span class="arcade-card">${arcadeRound.player[0]}</span><span class="arcade-card">${arcadeRound.player[1]}</span><span class="arcade-card back">?</span></div>`; colorOptions.innerHTML = '<button type="button" class="arcade-option" data-arcade-action="blackjack-hit">ヒット</button><button type="button" class="arcade-option" data-arcade-action="blackjack-stand">スタンド</button>'; }
  if (mode === 'pachinko') { gameResource.textContent = `残り玉：${profile.resource}玉`; arcadeVisual.innerHTML = '<div class="arcade-pachinko" aria-label="パチンコ台のイラスト"></div>'; colorOptions.innerHTML = '<button type="button" class="arcade-option" data-arcade-action="pachinko-shot">玉を打つ</button><button type="button" class="arcade-option" data-arcade-action="pachinko-add">玉を追加＋20</button>'; }
  if (mode === 'slot') { gameResource.textContent = `残りメダル：${profile.resource}枚`; arcadeVisual.innerHTML = '<div class="arcade-slot" aria-label="スロット台のイラスト"><span class="arcade-reel">7</span><span class="arcade-reel">★</span><span class="arcade-reel">BAR</span></div>'; colorOptions.innerHTML = '<button type="button" class="arcade-option" data-arcade-action="slot-spin">スロットを回す</button><button type="button" class="arcade-option" data-arcade-action="slot-add">メダルを追加＋20</button>'; }
}

function updateSimpleLevel() {
  simpleGameLevel = Math.floor(simpleGameScore / 5) + 1;
}
function randomPosition() {
  simpleTarget.style.left = `${18 + Math.random() * 64}%`;
  simpleTarget.style.top = `${20 + Math.random() * 60}%`;
}
function renderSimpleGame() {
  const config = simpleGames[simpleGameMode];
  simpleGameShell.dataset.mode = simpleGameMode;
  simpleGameTitle.textContent = config.title;
  simpleGameInstruction.textContent = config.instruction;
  simpleGameScoreLabel.textContent = `スコア ${simpleGameScore} ・ LEVEL ${simpleGameLevel}`;
  if (isArcadeMode()) { renderArcadeGame(); return; }
  colorOptions.hidden = simpleGameMode !== 'shape';
  arcadeVisual.hidden = true;
  othelloBoardElement.hidden = simpleGameMode !== 'othello';
  simpleTarget.hidden = simpleGameMode === 'shape' || simpleGameMode === 'othello';
  simpleTarget.classList.toggle('balloon', simpleGameMode === 'balloon');
  if (simpleGameMode === 'othello') {
    simpleGameInstruction.textContent = `あなたは${othelloUserColor === 'black' ? '黒' : '白'}。黄色い印のマスに置いてください`;
    gameResource.hidden = true;
    othelloOrderChoice.hidden = false;
    renderOthello();
    return;
  }
  if (simpleGameMode !== 'color') {
    simpleTarget.textContent = config.target;
  simpleTarget.classList.toggle('reaction-waiting', simpleGameMode === 'reaction' && !reactionReady);
  simpleTarget.classList.toggle('reaction-ready', simpleGameMode === 'reaction' && reactionReady);
    if (simpleGameMode === 'reaction') simpleTarget.textContent = reactionReady ? 'TAP!' : config.target;
    randomPosition();
  } else {
    const shapes = SHAPE_CHOICES.slice(0, simpleGameLevel >= 3 ? 6 : simpleGameLevel >= 2 ? 5 : 4);
    const target = shapes[Math.floor(Math.random() * shapes.length)];
    simpleShape = target.key;
    simpleGameInstruction.innerHTML = `この形 <i class="shape-icon shape-${target.key}">${target.key === 'star' ? '★' : target.key === 'heart' ? '♥' : '●'}</i><b>${target.name}</b> と同じ形をタップ`;
    colorOptions.innerHTML = shapes.sort(() => Math.random() - 0.5).map((shape) => `<button type="button" class="shape-choice shape-${shape.key}" data-shape="${shape.key}" aria-label="${shape.name}" title="${shape.name}"><span>${shape.key === 'star' ? '★' : shape.key === 'heart' ? '♥' : shape.key === 'circle' ? '●' : shape.key === 'square' ? '■' : shape.key === 'triangle' ? '▲' : '◆'} ${shape.name}</span></button>`).join('');
  }
}
function othelloMoves(board, player) {
  const opponent = player === 'black' ? 'white' : 'black';
  const moves = [];
  for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) {
    if (board[r][c]) continue;
    const flips = [];
    OTHELLO_DIRS.forEach(([dr, dc]) => {
      const line = []; let nr = r + dr; let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === opponent) { line.push([nr, nc]); nr += dr; nc += dc; }
      if (line.length && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === player) flips.push(...line);
    });
    if (flips.length) moves.push({ r, c, flips });
  }
  return moves;
}
function countOthello() {
  return othelloBoard.flat().reduce((count, cell) => { count[cell || 'empty'] += 1; return count; }, { black: 0, white: 0, empty: 0 });
}
function getOthelloStats() {
  const results = [...(state.gameStats?.othelloResults || [])].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const todayKey = dateKey();
  const weekStart = new Date(); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const summarize = (items) => {
    const wins = items.filter((item) => item.result === 'win').length;
    const losses = items.filter((item) => item.result === 'loss').length;
    const perfectWins = items.filter((item) => item.result === 'win' && item.perfect).length;
    const perfectLosses = items.filter((item) => item.result === 'loss' && item.perfectAgainst).length;
    const highestLevel = Math.max(1, ...items.map((item) => item.levelAfter || 1));
    let streak = 0;
    for (let index = items.length - 1; index >= 0 && items[index].result === 'win'; index -= 1) streak += 1;
    return { wins, losses, perfectWins, perfectLosses, highestLevel, streak };
  };
  const currentLevel = clampLevel(state.gameStats?.othelloLevel || othelloLevel);
  return {
    today: summarize(results.filter((item) => dateKey(new Date(item.timestamp)) === todayKey)),
    week: summarize(results.filter((item) => new Date(item.timestamp) >= weekStart && dateKey(new Date(item.timestamp)) <= todayKey)),
    month: summarize(results.filter((item) => dateKey(new Date(item.timestamp)).slice(0, 7) === todayKey.slice(0, 7))),
    currentLevel
  };
}
function othelloTitle(level) {
  return ({ 1: 'ルーキー', 2: '見習い', 3: '挑戦者', 4: '盤面士', 5: '名人候補', 6: '名人', 7: '鬼レベル', 8: '鬼神', 9: '神レベル', 10: '盤上の神' })[clampLevel(level)] || '盤上の神';
}
function othelloWinsToLevelUp(level) { return level <= 1 ? 2 : level <= 3 ? 3 : level <= 5 ? 4 : 5; }
function renderOthelloStats() {
  if (!othelloStats) return;
  const stats = getOthelloStats();
  const streak = state.gameStats?.othelloWinStreak || 0;
  const target = othelloWinsToLevelUp(stats.currentLevel);
  othelloStats.innerHTML = `<div class="othello-stat-card current"><small>現在のレベル</small><strong>Lv${stats.currentLevel}</strong><span>${othelloTitle(stats.currentLevel)}</span></div><div class="othello-stat-card next"><small>次のレベルまで</small><strong>あと${Math.max(0, target - streak)}連勝</strong><span>Lv${Math.min(10, stats.currentLevel + 1)}へ</span></div><div class="othello-stat-card"><small>最高レベル</small><span>今日　<strong>Lv${Math.max(stats.currentLevel, stats.today.highestLevel)}</strong></span><span>今週　<strong>Lv${Math.max(stats.currentLevel, stats.week.highestLevel)}</strong></span><span>今月　<strong>Lv${Math.max(stats.currentLevel, stats.month.highestLevel)}</strong></span></div><div class="othello-stat-card"><small>今日の戦績</small><strong>${stats.today.streak}連勝中</strong><span>${stats.today.wins}勝　${stats.today.losses}敗</span></div><div class="othello-stat-card"><small>今週の戦績</small><strong>${stats.week.streak}連勝中</strong><span>${stats.week.wins}勝　${stats.week.losses}敗</span></div><div class="othello-stat-card perfect"><small>完全勝利</small><strong>今日 ${stats.today.perfectWins}回</strong><span>今週 ${stats.week.perfectWins}回</span></div>`;
}
function recordOthelloResult(result, perfect = false, perfectAgainst = false) {
  if (othelloMatchRecorded) return;
  othelloMatchRecorded = true;
  if (!state.gameStats) state.gameStats = { othelloResults: [] };
  const before = clampLevel(state.gameStats.othelloLevel || othelloLevel);
  if (result === 'win') { state.gameStats.othelloWinStreak = (state.gameStats.othelloWinStreak || 0) + 1; state.gameStats.othelloLossStreak = 0; }
  if (result === 'loss') { state.gameStats.othelloLossStreak = (state.gameStats.othelloLossStreak || 0) + 1; state.gameStats.othelloWinStreak = 0; }
  if (result === 'draw') { state.gameStats.othelloWinStreak = 0; state.gameStats.othelloLossStreak = 0; }
  const ups = othelloWinsToLevelUp(before);
  if (result === 'win' && state.gameStats.othelloWinStreak >= ups) { othelloLevel = Math.min(10, before + 1); state.gameStats.othelloWinStreak = 0; }
  if (result === 'loss' && state.gameStats.othelloLossStreak >= 2) { othelloLevel = Math.max(1, before - 1); state.gameStats.othelloLossStreak = 0; }
  state.gameStats.othelloLevel = othelloLevel;
  state.gameStats.othelloResults.push({ timestamp: new Date().toISOString(), result, perfect, perfectAgainst, levelBefore: before, levelAfter: othelloLevel });
  state.gameStats.othelloResults = state.gameStats.othelloResults.slice(-365);
  saveState();
  renderOthelloStats();
}
function renderOthello() {
  const moves = othelloTurn === othelloUserColor && !othelloThinking ? othelloMoves(othelloBoard, othelloUserColor) : [];
  const legal = new Set(moves.map((move) => `${move.r}-${move.c}`));
  const counts = countOthello();
  simpleGameScoreLabel.textContent = `黒 ${counts.black} ・ 白 ${counts.white}`;
  othelloBoardElement.innerHTML = othelloBoard.map((row, r) => row.map((cell, c) => `<button type="button" class="othello-cell ${cell || ''} ${legal.has(`${r}-${c}`) ? 'legal' : ''}" data-row="${r}" data-col="${c}" aria-label="${r + 1}行${c + 1}列"></button>`).join('')).join('');
}
function initOthello() {
  othelloBoard = Array.from({ length: 8 }, () => Array(8).fill(''));
  othelloBoard[3][3] = 'white'; othelloBoard[3][4] = 'black'; othelloBoard[4][3] = 'black'; othelloBoard[4][4] = 'white';
  othelloTurn = 'black'; othelloThinking = othelloUserColor === 'white'; othelloMatchRecorded = false;
  simpleGameShell.dataset.mode = 'othello';
  simpleGameTitle.textContent = 'オセロ対戦';
  simpleGameInstruction.textContent = `あなたは${othelloUserColor === 'black' ? '黒' : '白'}。黄色い印のマスに置いてください`;
  simpleTarget.hidden = true;
  colorOptions.hidden = true;
  othelloBoardElement.hidden = false;
  simpleRetryGame.hidden = true;
  othelloResultActions.hidden = true;
  othelloOrderChoice.hidden = false;
  othelloLevelChoice.querySelectorAll('[data-othello-level]').forEach((button) => button.classList.toggle('selected', Number(button.dataset.othelloLevel) === othelloLevel));
  renderOthelloStats();
  renderOthello();
  if (othelloUserColor === 'white') {
    simpleGameMessage.textContent = 'コンピューターが先手です…';
    setTimeout(computerOthelloMove, 320);
  }
}
function applyOthelloMove(move, player) {
  othelloBoard[move.r][move.c] = player;
  move.flips.forEach(([r, c]) => { othelloBoard[r][c] = player; });
}
function finishOthelloIfNeeded() {
  const blackMoves = othelloMoves(othelloBoard, 'black'); const whiteMoves = othelloMoves(othelloBoard, 'white');
  if (!blackMoves.length && !whiteMoves.length) {
    const counts = countOthello();
    othelloThinking = true;
    const userCount = counts[othelloUserColor];
    const computerCount = counts[othelloUserColor === 'black' ? 'white' : 'black'];
    const perfect = computerCount === 0;
    const perfectAgainst = userCount === 0;
    if (userCount > computerCount) {
      recordOthelloResult('win', perfect, false);
      simpleGameMessage.textContent = perfect ? 'パーフェクト勝利！' : '勝ちました！';
      othelloResultSummary.innerHTML = `黒 ${counts.black} ・ 白 ${counts.white}<br>${perfect ? '相手の石0枚で完全勝利です。<br>' : ''}現在：Lv${othelloLevel} ${othelloTitle(othelloLevel)}<br>次のゲームに進みますか？`;
    } else {
      const result = userCount === computerCount ? 'draw' : 'loss';
      recordOthelloResult(result, false, perfectAgainst);
      simpleGameMessage.textContent = result === 'draw' ? '引き分けでした' : (perfectAgainst ? 'パーフェクトで負けました' : '負けました');
      othelloResultSummary.innerHTML = `黒 ${counts.black} ・ 白 ${counts.white}<br>${perfectAgainst ? '自分の石0枚で完敗でした。<br>' : ''}現在：Lv${othelloLevel} ${othelloTitle(othelloLevel)}<br>次のゲームに進みますか？`;
    }
    othelloResultActions.hidden = false;
    renderOthello();
    return true;
  }
  return false;
}
function continueOthelloTurn() {
  const currentMoves = othelloMoves(othelloBoard, othelloTurn);
  const otherColor = othelloTurn === 'black' ? 'white' : 'black';
  const otherMoves = othelloMoves(othelloBoard, otherColor);
  if (!currentMoves.length) {
    if (!otherMoves.length) return finishOthelloIfNeeded();
    othelloTurn = otherColor;
    if (othelloTurn === othelloUserColor) {
      othelloThinking = false;
      simpleGameMessage.textContent = 'コンピューターがパス。あなたの番です';
      renderOthello();
    } else {
      othelloThinking = true;
      simpleGameMessage.textContent = 'あなたがパス。コンピューターの番です';
      renderOthello();
      setTimeout(computerOthelloMove, 320);
    }
    return true;
  }
  if (othelloTurn === othelloUserColor) {
    othelloThinking = false;
    simpleGameMessage.textContent = 'あなたの番です';
    renderOthello();
  } else {
    othelloThinking = true;
    simpleGameMessage.textContent = 'コンピューターが考え中…';
    renderOthello();
    setTimeout(computerOthelloMove, 320);
  }
  return false;
}
function computerOthelloMove() {
  if (!simpleGameActive || simpleGameMode !== 'othello' || othelloTurn === othelloUserColor) return;
  const computerColor = othelloUserColor === 'black' ? 'white' : 'black';
  const moves = othelloMoves(othelloBoard, computerColor);
  if (moves.length) applyOthelloMove(chooseComputerMove(moves, computerColor), computerColor);
  othelloTurn = othelloUserColor;
  othelloThinking = false;
  if (!finishOthelloIfNeeded()) continueOthelloTurn();
}
function hitOthello(row, col) {
  if (!simpleGameActive || othelloTurn !== othelloUserColor || othelloThinking) return;
  const move = othelloMoves(othelloBoard, othelloUserColor).find((item) => item.r === row && item.c === col);
  if (!move) { simpleGameMessage.textContent = 'そこには置けません'; return; }
  applyOthelloMove(move, othelloUserColor); othelloTurn = othelloUserColor === 'black' ? 'white' : 'black'; othelloThinking = true; simpleGameMessage.textContent = 'コンピューターが考え中…'; renderOthello();
  if (!finishOthelloIfNeeded()) continueOthelloTurn();
}
function scheduleReaction() {
  clearTimeout(reactionTimeout);
  reactionReady = false;
  renderSimpleGame();
  const delay = Math.max(280, 1100 - (simpleGameLevel - 1) * 120);
  reactionTimeout = setTimeout(() => {
    if (!simpleGameActive || simpleGameMode !== 'reaction') return;
    reactionReady = true;
    simpleTarget.textContent = 'TAP!';
    simpleGameMessage.textContent = '今！';
    renderSimpleGame();
  }, delay + Math.random() * 450);
}
function startBalloonMotion() {
  clearInterval(simpleMotionInterval);
  const move = () => { if (simpleGameActive && simpleGameMode === 'balloon') randomPosition(); };
  simpleMotionInterval = setInterval(move, Math.max(280, 950 - (simpleGameLevel - 1) * 90));
}
function chooseComputerMove(moves, player) {
  const weights = [[120,-25,20,5,5,20,-25,120],[-25,-45,-5,-5,-5,-5,-45,-25],[20,-5,15,3,3,15,-5,20],[5,-5,3,3,3,3,-5,5],[5,-5,3,3,3,3,-5,5],[20,-5,15,3,3,15,-5,20],[-25,-45,-5,-5,-5,-5,-45,-25],[120,-25,20,5,5,20,-25,120]];
  const opponent = player === 'black' ? 'white' : 'black';
  if (othelloLevel <= 2 && Math.random() < (othelloLevel === 1 ? .7 : .35)) return moves[Math.floor(Math.random() * moves.length)];
  const scored = moves.map((move) => {
    const board = othelloBoard.map((row) => row.slice());
    board[move.r][move.c] = player; move.flips.forEach(([r, c]) => { board[r][c] = player; });
    const mobility = othelloMoves(board, player).length - othelloMoves(board, opponent).length;
    return { move, score: weights[move.r][move.c] + move.flips.length * (othelloLevel >= 5 ? 2 : 1) + mobility * (othelloLevel >= 4 ? 3 : 1) + Math.random() * (othelloLevel <= 3 ? 12 : 2) };
  }).sort((a, b) => b.score - a.score);
  return scored[0].move;
}
function startSimpleGame() {
  clearTimeout(reactionTimeout);
  clearInterval(simpleMotionInterval);
  simpleGameActive = true;
  simpleGameScore = 0;
  simpleGameLevel = isArcadeMode() ? arcadeProfile(simpleGameMode).level : 1;
  reactionReady = false;
  simpleTarget.disabled = false;
  simpleTarget.classList.remove('pop');
  simpleTarget.style.opacity = '';
  simpleTarget.style.transform = '';
  simpleGameMessage.textContent = 'タップしてスタート';
  othelloResultActions.hidden = true;
  simpleRetryGame.hidden = true;
  if (simpleGameMode === 'othello') { othelloLevel = clampLevel(state.gameStats?.othelloLevel || othelloLevel || 1); initOthello(); return; }
  if (isArcadeMode()) { resetArcadeRound(simpleGameMode); renderSimpleGame(); return; }
  renderSimpleGame();
  if (simpleGameMode === 'reaction') scheduleReaction();
  if (simpleGameMode === 'balloon') startBalloonMotion();
}
function hitSimpleTarget(shape = '') {
  if (!simpleGameActive) return;
  if (simpleGameMode === 'othello') return;
  if (isArcadeMode()) return;
  if (simpleGameMode === 'reaction' && !reactionReady) {
    simpleGameScore = Math.max(0, simpleGameScore - 1);
    updateSimpleLevel();
    simpleGameMessage.textContent = '早すぎ！合図を待ってね';
    scheduleReaction();
    return;
  }
  if (simpleGameMode === 'shape' && shape !== simpleShape) {
    simpleGameMessage.textContent = '違う色。もう一度！';
    simpleGameScore = Math.max(0, simpleGameScore - 1);
  } else {
    simpleGameScore += simpleGameMode === 'shape' ? 10 : 1;
    updateSimpleLevel();
    simpleGameMessage.textContent = simpleGameMode === 'reaction' ? 'ナイス！' : '正解！';
  }
  if (simpleGameMode === 'balloon') {
    simpleTarget.disabled = true;
    simpleTarget.classList.remove('pop');
    void simpleTarget.offsetWidth;
    simpleTarget.classList.add('pop');
    setTimeout(() => { simpleTarget.disabled = false; if (simpleGameActive && simpleGameMode === 'balloon') { renderSimpleGame(); startBalloonMotion(); } }, 220);
    return;
  }
  renderSimpleGame();
  if (simpleGameMode === 'reaction') scheduleReaction();
  if (simpleGameMode === 'balloon') startBalloonMotion();
}
function handleArcadeAction(action, value) {
  if (!simpleGameActive || !isArcadeMode() || arcadeRound.finished) return;
  const profile = arcadeProfile();
  if (action === 'calculation') { const selected = Number(value); const correct = selected === Number(arcadeRound.correct) && hasValidCalculationChoices(arcadeRound.correct, arcadeRound.choices); finishArcade(correct ? 'win' : 'loss', correct ? '正解！' : '不正解', correct ? `${arcadeRound.problem} ＝ ${arcadeRound.correct}` : `正解は${arcadeRound.correct}でした`); return; }
  if (action === 'matchstick') { const correct = Number(value) === arcadeRound.correct; finishArcade(correct ? 'win' : 'loss', correct ? '正解！' : '不正解', correct ? '図形が完成しました' : `正解は${arcadeRound.correct}本でした`); return; }
  if (action === 'baba') { const card = arcadeRound.cards[Number(value)]; finishArcade(card === '🃏' ? 'loss' : 'win', card === '🃏' ? 'ババを引きました' : '勝ちました！', card === '🃏' ? '次のゲームでリトライできます' : `${card}を引きました`); return; }
  if (action === 'blackjack-hit') { arcadeRound.player.push(2 + Math.floor(Math.random() * 9)); const total = arcadeRound.player.reduce((a, b) => a + b, 0); if (total > 21) finishArcade('loss', 'バースト。負けました', `合計${total}でした`); else renderArcadeGame(); return; }
  if (action === 'blackjack-stand') { const player = arcadeRound.player.reduce((a, b) => a + b, 0); const dealer = arcadeRound.dealer[0] + 2 + Math.floor(Math.random() * 9); const result = player >= dealer ? 'win' : 'loss'; finishArcade(result === 'win' ? '勝ちました！' : '負けました', `あなた${player} ／ ディーラー${dealer}`, result); return; }
  if (action === 'pachinko-add' || action === 'slot-add') { const mode = simpleGameMode; state.gameStats.arcadeResources[mode] = (state.gameStats.arcadeResources[mode] || 0) + 20; saveState(); renderArcadeGame(); simpleGameMessage.textContent = mode === 'pachinko' ? '玉を20個追加しました' : 'メダルを20枚追加しました'; return; }
  if (action === 'pachinko-shot') { if (profile.resource <= 0) { simpleGameMessage.textContent = '玉がありません。追加ボタンで補充できます'; return; } state.gameStats.arcadeResources.pachinko = profile.resource - 1 + (Math.random() < .18 ? 3 : 0); const hit = Math.random() < (.22 + simpleGameLevel * .02); saveState(); renderArcadeGame(); simpleGameMessage.textContent = hit ? '入賞！玉が戻りました' : 'もう一度狙ってみましょう'; if (hit && Math.random() < .2) finishArcade('win', '大当たり！', 'win'); return; }
  if (action === 'slot-spin') { if (profile.resource <= 0) { simpleGameMessage.textContent = 'メダルがありません。追加ボタンで補充できます'; return; } const symbols = ['7', 'BAR', '★', '●']; const reels = [0, 1, 2].map(() => symbols[Math.floor(Math.random() * symbols.length)]); const win = reels.every((symbol) => symbol === reels[0]); state.gameStats.arcadeResources.slot = profile.resource - 1 + (win ? 8 : 0); saveState(); renderArcadeGame(); simpleGameMessage.textContent = `${reels.join(' ｜ ')} ${win ? '当たり！' : 'もう一度！'}`; if (win) finishArcade('win', 'スロットで勝ちました', 'win'); }
}
function stopSimpleGame() {
  clearTimeout(reactionTimeout);
  clearInterval(simpleMotionInterval);
  othelloThinking = false;
  simpleGameActive = false;
  simpleGameMessage.textContent = 'ゲームを停止しました';
}
function formatTimer(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }

function applyTimeBonus() {
  if (simpleGameActive) {
    simpleGameScore += 100;
    updateSimpleLevel();
    simpleGameMessage.textContent = `${formatDuration(Math.round(cravingTargetSeconds / 60))}達成！ボーナス +100。次も続けられます`;
    renderSimpleGame();
  }
  cravingInsightMain.textContent = `${formatDuration(Math.round(cravingTargetSeconds / 60))}達成。ここで終わっても成功です。`;
  cravingInsightDetail.textContent = `合計${formatDuration(Math.round(cravingTotalWait / 60))}待てました。もう少しなら、下のボタンから追加できます。`;
}
function startCravingCountdown(duration = 300) {
  clearInterval(cravingInterval);
  cravingTargetSeconds = Math.max(1, Number(duration) || 60);
  const startingTotalWait = cravingTotalWait;
  cravingCompletionHandled = false;
  cravingSeconds = cravingTargetSeconds;
  cravingStartedAt = Date.now();
  cravingTimer.textContent = formatTimer(cravingSeconds);
  cravingInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - cravingStartedAt) / 1000);
    cravingSeconds = Math.max(0, cravingTargetSeconds - elapsed);
    cravingTotalWait = startingTotalWait + elapsed;
    if (elapsed < cravingTargetSeconds) {
      cravingTimer.textContent = formatTimer(cravingSeconds);
      return;
    }
    if (!cravingCompletionHandled) {
      cravingCompletionHandled = true;
      applyTimeBonus();
      showToast('我慢時間達成。タイマーは継続中です');
    }
    cravingTimer.textContent = `達成 +${formatTimer(elapsed - cravingTargetSeconds)}`;
    cravingInsightDetail.textContent = `合計${formatDuration(Math.round(cravingTotalWait / 60))}待てています。タイマーは継続中です。`;
  }, 500);
}

// ---- Breathing game ----
let breathingTimer = null;
let breathingCycles = 0;
function stopBreathing() {
  clearTimeout(breathingTimer);
  breathingTimer = null;
  document.getElementById('breathingPanel').hidden = true;
}
function breathingPhase(inhale) {
  const circle = document.getElementById('breathingCircle');
  const label = document.getElementById('breathingLabel');
  circle.style.transform = inhale ? 'scale(1.15)' : 'scale(.55)';
  label.textContent = inhale ? '吸って' : '吐いて';
  setTimeout(() => { circle.classList.remove('peak', 'trough'); circle.classList.add(inhale ? 'peak' : 'trough'); }, 4600);
  if (!inhale) {
    breathingCycles += 1;
    document.getElementById('breathingFace').textContent =
      breathingCycles >= 18 ? '🥰' : breathingCycles >= 12 ? '😊' : breathingCycles >= 6 ? '☺️' : '🙂';
    document.getElementById('breathingCount').textContent =
      breathingCycles >= 18 ? '3セット達成だね。山場を越えたよ、本当にえらい。'
      : breathingCycles >= 12 ? '2セット目まで来たね。波、だいぶ引いてきたはずだよ。'
      : breathingCycles >= 6 ? '1セットできたね。あと少し、一緒に待とう。'
      : `${breathingCycles}回目`;
  }
  breathingTimer = setTimeout(() => breathingPhase(!inhale), 5000);
}
document.getElementById('breathingChoice').addEventListener('click', () => {
  document.querySelectorAll('.simple-game-choice').forEach((b) => b.classList.toggle('selected', b.id === 'breathingChoice'));
  document.getElementById('simpleGameShell').hidden = true;
  document.getElementById('othelloOrderChoice').hidden = true;
  document.getElementById('othelloLevelChoice').hidden = true;
  document.getElementById('breathingPanel').hidden = false;
  breathingCycles = 0;
  document.getElementById('breathingCount').textContent = '';
  document.getElementById('breathingFace').textContent = '🙂';
  const circle = document.getElementById('breathingCircle');
  circle.style.transition = 'none';
  circle.style.transform = 'scale(.55)';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    circle.style.transition = 'transform 5s ease-in-out, border-color .4s ease, box-shadow .4s ease';
    breathingPhase(true);
  }));
});
document.querySelectorAll('[data-simple-game]').forEach((button) => button.addEventListener('click', () => {
  stopBreathing();
  document.getElementById('simpleGameShell').hidden = false;
}));

function openCraving() { cravingModal.hidden = false; document.body.classList.add('game-lock'); cravingTotalWait = 0; renderCravingAdvice(); selectCravingOption(60); startSimpleGame(); startCravingCountdown(60); }
function closeCraving() { stopBreathing(); document.getElementById('simpleGameShell').hidden = false; cravingModal.hidden = true; cravingModal.classList.remove('game-maximized-backdrop'); document.body.classList.remove('game-lock'); cravingSheet?.classList.remove('game-maximized'); try { screen.orientation?.unlock?.(); } catch {} clearInterval(cravingInterval); cravingTotalWait = 0; stopSimpleGame(); }
function logUrge(outcome) { const today = getToday(); today.urges.push({ id: crypto.randomUUID?.() || String(Date.now()), timestamp: new Date().toISOString(), outcome, delaySeconds: cravingTotalWait, gameScore: simpleGameScore }); saveState(); render(); }
function resisted() { logUrge('resisted'); closeCraving(); showToast('我慢できた記録を残しました'); }
function smokedAfterCraving() { logUrge('smoked'); closeCraving(); openConsumeContext(); }

function editRecord(dayKey, id) { const item = state.days[dayKey]?.used?.find((entry) => entry.id === id); if (!item) return; const current = new Date(item.timestamp).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }); if (__auditRunning) { __auditSuppressedDialogs += 1; return; } const value = window.prompt('記録時刻をHH:MMで入力してください', current); if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return; const [hour, minute] = value.split(':').map(Number); const date = parseKey(dayKey); date.setHours(hour, minute, 0, 0); item.timestamp = date.toISOString(); saveState(); render(); if (!dayDetailModal.hidden) openDayDetail(dayKey); showToast('時刻を変更しました'); }
function deleteRecord(dayKey, id) { const day = state.days[dayKey]; if (!day || !smokeConfirm('この記録を削除しますか？')) return; day.used = day.used.filter((item) => item.id !== id); day.completed = false; if (dayKey === dateKey()) adjustPackRemaining(1); saveState(); render(); if (!dayDetailModal.hidden) openDayDetail(dayKey); showToast('記録を削除しました'); }

function calculateStreak() {
  let streak = 0;
  for (let offset = 0; offset < RETENTION_DAYS; offset += 1) {
    const key = dateOffsetKey(-offset);
    const day = state.days[key];
    if (!isAchieved(day, key)) break;
    streak += 1;
  }
  return streak;
}


undoButton.addEventListener('click', undo);
goalInput.addEventListener('change', (event) => {
  const goal = clampGoal(event.target.value);
  event.target.value = String(goal);
  changeGoal(goal);
});
achievementCalendar.addEventListener('click', (event) => {
  const day = event.target.closest('.calendar-day');
  if (day) openDayDetail(day.dataset.date);
});
[placeChoices, triggerChoices].forEach((container) => container.addEventListener('click', (event) => {
  const button = event.target.closest('[data-choice-type]');
  if (!button) return;
  if (button.dataset.choiceType === 'place') selectedPlace = button.dataset.choiceValue;
  else selectedTrigger = button.dataset.choiceValue;
  state.settings.lastPlace = selectedPlace;
  state.settings.lastTrigger = selectedTrigger;
  saveState();
  renderContextControls();
}));
document.getElementById('heroCard').addEventListener('click', openConsumeContext);
document.getElementById('heroCard').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openConsumeContext(); } });
document.getElementById('addPastRecord').addEventListener('click', openAddPastRecord);
historyList.addEventListener('click', (event) => {
  const button = event.target.closest('.history-context-edit');
  if (button) startContextEdit(button.dataset.dayKey, button.dataset.id);
  const edit = event.target.closest('.history-record-edit');
  if (edit) editRecord(edit.dataset.dayKey, edit.dataset.id);
  const remove = event.target.closest('.history-record-delete');
  if (remove) deleteRecord(remove.dataset.dayKey, remove.dataset.id);
});
dayDetailList.addEventListener('click', (event) => {
  const button = event.target.closest('.history-context-edit');
  if (button) startContextEdit(button.dataset.dayKey, button.dataset.id);
  const edit = event.target.closest('.history-record-edit');
  if (edit) editRecord(edit.dataset.dayKey, edit.dataset.id);
  const remove = event.target.closest('.history-record-delete');
  if (remove) deleteRecord(remove.dataset.dayKey, remove.dataset.id);
});
document.querySelectorAll('.period-tab').forEach((button) => button.addEventListener('click', () => {
  chartPeriod = button.dataset.period;
  document.querySelectorAll('.period-tab').forEach((tab) => tab.classList.toggle('active', tab === button));
  renderChart();
}));
document.querySelectorAll('.advice-period').forEach((button) => button.addEventListener('click', () => {
  advicePeriod = button.dataset.advicePeriod;
  document.querySelectorAll('.advice-period').forEach((tab) => tab.classList.toggle('active', tab === button));
  renderAdvice();
}));
document.querySelectorAll('.collapse-toggle[data-collapse-target]').forEach((button) => button.addEventListener('click', () => {
  const body = document.getElementById(button.dataset.collapseTarget);
  if (!body) return;
  const isOpen = button.getAttribute('aria-expanded') === 'true';
  body.hidden = isOpen;
  button.setAttribute('aria-expanded', String(!isOpen));
  button.textContent = isOpen ? '開く' : '閉じる';
}));
function openDataPanel(target, updateHash = true) {
  const body = document.getElementById(target);
  if (!body) return false;
  body.hidden = false;
  const toggle = document.querySelector(`.collapse-toggle[data-collapse-target="${target}"]`);
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'true');
    toggle.textContent = '閉じる';
  }
  body.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (updateHash) history.replaceState(null, '', target === 'dataBody' ? '#my-data' : '#analysis-report');
  return true;
}
document.querySelectorAll('[data-open-panel]').forEach((button) => button.addEventListener('click', () => {
  const target = button.dataset.openPanel;
  openDataPanel(target);
  updateBottomNav(target === 'dataBody' ? 'my-data' : 'analysis-report');
}));
function updateBottomNav(target) {
  document.querySelectorAll('.bottom-nav a[data-nav-target]').forEach((link) => link.classList.toggle('active', link.dataset.navTarget === target));
}
document.querySelectorAll('.bottom-nav a[data-nav-target]').forEach((link) => link.addEventListener('click', (event) => {
  const target = link.dataset.navTarget;
  event.preventDefault();
  history.replaceState(null, '', target === 'home' ? '#home' : target === 'my-data' ? '#my-data' : '#analysis-report');
  showPage(target === 'home' ? 'home' : target === 'my-data' ? 'money' : 'analysis');
}));
function openHashDestination() {
  if (location.hash === '#my-data') showPage('money');
  else if (location.hash === '#analysis-report') showPage('analysis');
  else if (currentPage !== 'home') showPage('home');
}
window.addEventListener('hashchange', openHashDestination);
$('#saveInitialSettings').addEventListener('click', saveInitialSettings);
setupModal.addEventListener('keydown', (event) => { if (event.key === 'Enter') saveInitialSettings(); });
saveRewardButton.addEventListener('click', saveReward);
$('#closeDayDetail').addEventListener('click', closeDayDetail);
$('#doneDayDetail').addEventListener('click', closeDayDetail);
dayDetailModal.addEventListener('click', (event) => { if (event.target === dayDetailModal) closeDayDetail(); });
$('#closeCraving').addEventListener('click', closeCraving);
document.getElementById('cravingBack').addEventListener('click', closeCraving);
$('#resistedButton').addEventListener('click', resisted);
$('#smokedAfterCravingButton').addEventListener('click', smokedAfterCraving);
simpleGamePicker.querySelectorAll('.simple-game-choice').forEach((button) => button.addEventListener('click', (event) => {
  event.preventDefault();
  simpleGameMode = button.dataset.simpleGame;
  simpleGamePicker.querySelectorAll('.simple-game-choice').forEach((item) => item.classList.toggle('selected', item === button));
  startSimpleGame();
}));
simpleTarget.addEventListener('click', () => hitSimpleTarget());
colorOptions.addEventListener('click', (event) => { const button = event.target.closest('[data-shape], [data-arcade-action]'); if (!button) return; if (button.dataset.arcadeAction) handleArcadeAction(button.dataset.arcadeAction, button.dataset.value); else hitSimpleTarget(button.dataset.shape); });
othelloBoardElement.addEventListener('click', (event) => { const cell = event.target.closest('.othello-cell'); if (cell) hitOthello(Number(cell.dataset.row), Number(cell.dataset.col)); });
othelloOrderChoice.addEventListener('click', (event) => {
  const button = event.target.closest('[data-othello-order]');
  if (!button) return;
  othelloUserColor = button.dataset.othelloOrder === 'second' ? 'white' : 'black';
  othelloOrderChoice.querySelectorAll('[data-othello-order]').forEach((item) => item.classList.toggle('selected', item === button));
  if (simpleGameActive && simpleGameMode === 'othello') initOthello();
});
othelloLevelChoice.addEventListener('click', (event) => {
  const button = event.target.closest('[data-othello-level]');
  if (!button) return;
  othelloLevel = clampLevel(button.dataset.othelloLevel);
  state.gameStats.othelloLevel = othelloLevel;
  state.gameStats.othelloWinStreak = 0;
  state.gameStats.othelloLossStreak = 0;
  saveState();
  othelloLevelChoice.querySelectorAll('[data-othello-level]').forEach((item) => item.classList.toggle('selected', item === button));
  renderOthelloStats();
  if (simpleGameActive && simpleGameMode === 'othello') initOthello();
});
simpleStopGame.addEventListener('click', closeCraving);
simpleRetryGame.addEventListener('click', () => { if (simpleGameMode === 'othello') { simpleGameActive = true; initOthello(); simpleGameMessage.textContent = othelloUserColor === 'black' ? 'リトライ。あなたの番です' : 'リトライ。コンピューターが先手です'; } else if (isArcadeMode()) startSimpleGame(); });
othelloNextGame.addEventListener('click', () => { if (simpleGameMode === 'othello') { simpleGameActive = true; initOthello(); simpleGameMessage.textContent = othelloUserColor === 'black' ? '次のゲーム。あなたの番です' : 'コンピューターが先手です'; } else if (isArcadeMode()) startSimpleGame(); });
othelloQuitGame.addEventListener('click', closeCraving);
cravingModal.addEventListener('click', (event) => { if (event.target === cravingModal) closeCraving(); });
document.querySelectorAll('#cravingOptions button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('#cravingOptions button').forEach((item) => item.classList.toggle('selected', item === button));
  if (cravingModal.hidden) return;
  startCravingCountdown(Number(button.dataset.delay));
  cravingInsightMain.textContent = `あと${formatDuration(Math.round(Number(button.dataset.delay) / 60))}待つタイマーを開始しました。`;
  cravingInsightDetail.textContent = `これまでの合計待機時間：${formatDuration(Math.round(cravingTotalWait / 60))}。終わったら、さらに続けるか選べます。`;
  cravingInsightInterval.textContent = '';
}));
confirmConsume.addEventListener('click', () => { if (consume()) closeConsumeContext(); });
closeContextModalButton.addEventListener('click', closeConsumeContext);
cancelContextModal.addEventListener('click', closeConsumeContext);
contextModal.addEventListener('click', (event) => { if (event.target === contextModal) closeConsumeContext(); });
document.addEventListener('dblclick', (event) => { if (!cravingModal.hidden) event.preventDefault(); }, { passive: false });
paceToggle.addEventListener('click', () => {
  if (!hasTimeSettings()) { forceTimeSettings(); return; }
  const opening = paceBody.hidden;
  paceBody.hidden = !opening;
  paceToggle.setAttribute('aria-expanded', String(opening));
  paceToggle.textContent = opening ? '閉じる' : '開く';
});
document.getElementById('saveActualPackRemaining').addEventListener('click', () => { if (!hasTimeSettings()) return forceTimeSettings(); saveActualPackPace(); });
actualPackRemaining.addEventListener('input', (event) => { const value = normalizeActualPackRemaining(event.target.value); paceHeading.textContent = `実際の残り${value === null ? '未設定' : `${value}本`}`; });
actualPackRemaining.addEventListener('keydown', (event) => { if (event.key === 'Enter') saveActualPackPace(); });
scheduleToggle.addEventListener('click', () => {
  if (!hasTimeSettings()) { forceTimeSettings(); return; }
  const opening = scheduleBody.hidden;
  scheduleBody.hidden = !opening;
  scheduleToggle.setAttribute('aria-expanded', String(opening));
  scheduleToggle.textContent = opening ? '閉じる' : '開く';
});

document.getElementById('saveShift').addEventListener('click', () => {
  const breaks = document.getElementById('shiftBreaks').value.split(/[,、\s]+/).map((v) => v.trim()).filter((v) => /^\d{1,2}:\d{2}$/.test(v));
  state.settings.shift = {
    monThuEnd: document.getElementById('shiftMonThuEnd').value || '12:30',
    otherEnd: document.getElementById('shiftOtherEnd').value || '15:00',
    breaks: breaks.length ? breaks : ['11:00', '13:45'],
    lunchStart: document.getElementById('shiftLunchStart').value || '12:00',
    lunchEnd: document.getElementById('shiftLunchEnd').value || '13:00'
  };
  saveState();
  state.settings.schedule.items = generateSchedule(state.settings.schedule.count || state.settings.goal || DEFAULT_GOAL, new Date());
  saveState();
  render();
  showToast('シフトを保存しました');
});

todayWorkMode.addEventListener('change', () => {
  todayWorkEnd.hidden = todayWorkMode.value !== 'afternoon';
  saveTodayWorkOverride();
});
todayWorkEnd.addEventListener('change', saveTodayWorkOverride);
scheduleCount.addEventListener('change', () => applyLinkedScheduleCount(Number(scheduleCount.value)));
document.getElementById('resetSchedule').addEventListener('click', () => applyLinkedScheduleCount(Number(scheduleCount.value)));
document.getElementById('addScheduleItem').addEventListener('click', addScheduleItem);
scheduleList.addEventListener('change', (event) => { if (event.target.matches('select')) { saveScheduleFromUI(); showToast('保存しました'); } });
document.getElementById('saveSchedule').addEventListener('click', () => { saveScheduleFromUI(); showToast('時間ときっかけを保存しました'); });
scheduleList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-schedule-remove]');
  if (!button) return;
  state.settings.schedule.items.splice(Number(button.dataset.scheduleRemove), 1);
  const linkedCount = clampGoal(state.settings.schedule.items.length);
  state.settings.schedule.count = linkedCount;
  state.settings.goal = linkedCount;
  getToday().goal = linkedCount;
  saveState(); render();
});
document.getElementById('addScheduleCategory').addEventListener('click', addScheduleCategory);
scheduleCategoryInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') addScheduleCategory(); });
scheduleCategoryList.addEventListener('click', (event) => {
  const edit = event.target.closest('[data-schedule-category-edit]');
  const remove = event.target.closest('[data-schedule-category-remove]');
  const categories = state.settings.schedule.categories;
  if (edit) {
    const index = Number(edit.dataset.scheduleCategoryEdit);
    const next = window.prompt('カテゴリ名を編集', categories[index]);
    if (next && next.trim()) { const old = categories[index]; categories[index] = next.trim().slice(0, 30); state.settings.schedule.items.forEach((item) => { if (item.category === old) item.category = categories[index]; }); saveState(); renderSchedule(); }
  } else if (remove) {
    if (categories.length <= 1) return showToast('カテゴリは1つ以上必要です');
    const index = Number(remove.dataset.scheduleCategoryRemove);
    const old = categories[index];
    if (smokeConfirm(`「${old}」を削除しますか？`)) { categories.splice(index, 1); state.settings.schedule.items.forEach((item) => { if (item.category === old) item.category = categories[0]; }); saveState(); renderSchedule(); }
  }
});

[wakeHourChoices, sleepHourChoices].forEach((container) => container.addEventListener('click', (event) => {
  const button = event.target.closest('[data-time-type]');
  if (button) saveTimeSetting(button.dataset.timeType, button.dataset.timeValue);
}));

document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
window.addEventListener('smoke-state-updated', () => { state = loadState(); render(); });
setInterval(() => { if (dateKey() !== state.lastOpenedDate) render(); else { renderAbstinence(); renderSmokeClock(); if (!scheduleBody.contains(document.activeElement)) renderSchedule(); renderActualPackPace(); if (cravingModal.hidden) renderCravingAdvice(); } }, 30000);

// ---- Settings (same state as home; no stale copy) ----
const packPriceInput = $('#packPrice');
const packSizeInput = $('#packSize');
const baselineInput = $('#baselineCigarettes');
const settingsStatus = $('#settingsStatus');
const planStartInput = $('#planStart');
const planTargetInput = $('#planTarget');
const planWeeksInput = $('#planWeeks');
const planStatus = $('#planStatus');
const purchaseDateInput = $('#purchaseDate');
const purchaseAmountInput = $('#purchaseAmount');
const purchasePacksInput = $('#purchasePacks');
const purchaseList = $('#purchaseList');
const purchaseStatus = $('#purchaseStatus');
const backupStatus = $('#backupStatus');
const storageStatus = $('#storageStatus');
function renderSettingsPreview() {}
function renderPurchaseLog() {
  const records = normalizePurchaseHistory(state.settings.purchaseHistory).sort((a, b) => b.date.localeCompare(a.date) || String(b.timestamp).localeCompare(String(a.timestamp)));
  state.settings.purchaseHistory = records;
  if (!purchaseDateInput.value) purchaseDateInput.value = dateKey();
  purchaseList.innerHTML = records.length ? records.map((item, index) => `<div class="purchase-row"><span>${item.date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日')}${item.packs ? `（${item.packs}箱）` : ''}</span><strong>${formatYen(item.amount)}</strong><button type="button" data-purchase-remove="${index}">削除</button></div>`).join('') : '<p class="purchase-empty">購入記録はまだありません。</p>';
}
function renderSettings() {
  packPriceInput.value = state.settings.packPrice || '';
  packSizeInput.value = state.settings.packSize;
  baselineInput.value = state.settings.baselineCigarettes;
  planStartInput.value = state.settings.plan.start;
  planTargetInput.value = state.settings.plan.target;
  planWeeksInput.value = state.settings.plan.weeks;
  syncToggles();
  planStatus.textContent = state.settings.plan.enabled ? `段階目標が有効です。今日の目標は${planGoalFor(dateKey())}本です。` : '';
  const recordCount = Object.values(state.days).reduce((sum, day) => sum + day.used.length, 0);
  storageStatus.textContent = `保存中の記録：${Object.keys(state.days).length}日分・${recordCount}本（3年分まで）`;
  renderCloudBackupStatus();
  renderPurchaseLog();
  renderSettingsPreview();
  renderTimeChoices();
}
function saveSettings() {
  state.settings.packPrice = clampPositive(packPriceInput.value, 0);
  state.settings.packSize = Math.max(1, clampPositive(packSizeInput.value, 20, 100));
  state.settings.baselineCigarettes = Math.max(1, clampPositive(baselineInput.value, 20, 100));
  if (!saveState()) { settingsStatus.textContent = '保存できませんでした。'; return; }
  render(); renderSettings();
  settingsStatus.textContent = '保存しました。トップ画面の節約メモに反映されます。';
}
function addPurchase() {
  const date = purchaseDateInput.value || dateKey();
  const amount = clampPositive(purchaseAmountInput.value, 0);
  const packs = Math.min(100, Math.max(1, Math.round(Number(purchasePacksInput.value) || 1)));
  if (!isValidDateKey(date) || amount <= 0) { purchaseStatus.textContent = '購入日と金額を入力してください。'; return; }
  if (date > dateKey()) { purchaseStatus.textContent = '未来の日付には記録できません。'; return; }
  state.settings.purchaseHistory = normalizePurchaseHistory([...state.settings.purchaseHistory, { date, amount, packs, timestamp: new Date().toISOString() }]);
  const currentPack = normalizeActualPackRemaining(state.settings.actualPackRemaining);
  if (currentPack !== null) {
    state.settings.actualPackRemaining = currentPack + packs * state.settings.packSize;
    state.settings.actualPackCheckedAt = new Date().toISOString();
  }
  if (!saveState()) { purchaseStatus.textContent = '保存できませんでした。'; return; }
  purchaseAmountInput.value = '';
  purchaseStatus.textContent = currentPack !== null ? `購入記録を保存し、箱の残りに${packs * state.settings.packSize}本足しました。` : '購入記録を保存しました。';
  render(); renderSettings();
}
function removePurchase(index) {
  const records = normalizePurchaseHistory(state.settings.purchaseHistory).sort((a, b) => b.date.localeCompare(a.date) || String(b.timestamp).localeCompare(String(a.timestamp)));
  if (!records[index]) return;
  if (!smokeConfirm(`${records[index].date}の購入記録を削除しますか？`)) return;
  records.splice(index, 1);
  state.settings.purchaseHistory = records;
  saveState();
  purchaseStatus.textContent = '購入記録を削除しました。';
  render(); renderSettings();
}
function savePlan() {
  const start = clampGoal(planStartInput.value);
  const target = clampGoal(planTargetInput.value);
  const weeks = Math.min(52, Math.max(1, Math.round(Number(planWeeksInput.value) || 4)));
  state.settings.plan = { enabled: true, start, target, weeks, startDate: dateKey() };
  const goal = planGoalFor(dateKey());
  state.settings.goal = goal;
  getToday().goal = goal;
  state.settings.schedule.count = goal;
  state.settings.schedule.items = generateSchedule(goal, new Date());
  state.settings.schedule.generatedDate = dateKey();
  if (!saveState()) { planStatus.textContent = '保存できませんでした。'; return; }
  render(); renderSettings();
  planStatus.textContent = `段階目標を開始しました。今日の目標は${goal}本、最終目標は${target}本です。`;
  showToast('段階目標を開始しました');
}
function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
function showBackupNotice(title, message) {
  if (__auditRunning) { __auditSuppressedDialogs += 1; return; }
  const notice = $('#backupNotice');
  $('#backupNoticeTitle').textContent = title;
  $('#backupNoticeMessage').textContent = message;
  const close = $('#closeBackupNotice');
  close.textContent = '閉じる';
  close.onclick = () => {
    notice.hidden = true;
    if (title === '保存しました' || title === '復元しました') {
      showItem(null);
      const homeLink = document.querySelector('.bottom-nav [data-single-view="home"]');
      if (homeLink) homeLink.click();
      showPage('home');
    }
  };
  notice.hidden = false;
}
async function saveFileChoosingPlace(filename, content, type) {
  const file = new File([content], filename, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file] });
    return 'share';
  }
  if (window.showSaveFilePicker) {
    const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: filename, accept: { [type]: ['.' + filename.split('.').pop()] } }] });
    const writable = await handle.createWritable();
    await writable.write(content); await writable.close();
    return 'picker';
  }
  downloadFile(filename, content, type);
  return 'download';
}
async function exportJson() {
  saveState();
  const filename = `smoke-ticket-backup-${dateKey()}.json`;
  const content = JSON.stringify({ ...state, app: 'smoke-ticket', backupFormat: 1, exportedAt: new Date().toISOString() }, null, 2);
  try {
    const how = await saveFileChoosingPlace(filename, content, 'application/json');
    state.settings.lastBackupAt = new Date().toISOString();
    state.settings.backupSnoozeUntil = null;
    saveState(); renderBackupBanner();
    backupStatus.textContent = `JSONバックアップを保存しました（${filename}）。`;
    showBackupNotice('保存しました', how === 'download'
      ? `${filename} をダウンロードしました。ファイルアプリのダウンロードを確認してください。`
      : `${filename} を、選んだ保存先へ保存しました。`);
  } catch (error) {
    if (error?.name === 'AbortError') {
      backupStatus.textContent = '保存をキャンセルしました。';
    } else {
      backupStatus.textContent = '保存を完了できませんでした。もう一度お試しください。';
      showBackupNotice('保存できませんでした', '保存を完了できませんでした。もう一度お試しください。');
    }
  }
}
async function importBackup(event) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!imported || typeof imported !== 'object' || Array.isArray(imported)) {
      throw new Error('invalid backup');
    }
    // 別アプリ（MY LIFE / 買い物メモ等）のバックアップは受け付けない。
    // 新しいSMOKEバックアップには app:'smoke-ticket' が入る。マーカーの無い
    // 古いSMOKEバックアップは、SMOKE固有の設定キーの組み合わせで見分ける。
    const marker = imported.app || imported.format;
    if (marker && marker !== 'smoke-ticket') throw new Error('wrong app backup');
    if (!imported.settings || typeof imported.settings !== 'object' || Array.isArray(imported.settings)
      || !imported.days || typeof imported.days !== 'object' || Array.isArray(imported.days)) {
      throw new Error(marker === 'smoke-ticket' ? 'invalid backup' : 'wrong app backup');
    }
    if (marker !== 'smoke-ticket') {
      const s = imported.settings;
      const smokeKeys = ['goal', 'contexts', 'packPrice', 'packSize', 'baselineCigarettes', 'purchaseHistory', 'plan']
        .filter((key) => Object.prototype.hasOwnProperty.call(s, key)).length;
      if (!Object.prototype.hasOwnProperty.call(s, 'goal') || smokeKeys < 3) {
        throw new Error('wrong app backup');
      }
    }
    const days = normalizeDays(imported.days, true);
    if (!days) throw new Error('invalid backup days');
    const previous = state;
    const candidate = {
      settings: { ...previous.settings, ...imported.settings },
      days,
      gameStats: normalizeGameStats(imported.gameStats),
      lastOpenedDate: isValidDateKey(imported.lastOpenedDate) ? imported.lastOpenedDate : dateKey()
    };
    // Re-normalize settings through the same path as a fresh load.
    localStorage.setItem(STORAGE_KEY + '-import-check', JSON.stringify(candidate));
    const savedText = localStorage.getItem(STORAGE_KEY + '-import-check');
    localStorage.removeItem(STORAGE_KEY + '-import-check');
    const parsed = JSON.parse(savedText);
    state = {
      settings: { goal: clampGoal(parsed.settings?.goal), baseline: BASELINE, contexts: normalizeContexts(parsed.settings?.contexts), packPrice: clampPositive(parsed.settings?.packPrice, 0), packSize: Math.max(1, clampPositive(parsed.settings?.packSize, 20, 100)), baselineCigarettes: Math.max(1, clampPositive(parsed.settings?.baselineCigarettes, 20, 100)), plan: normalizePlan(parsed.settings?.plan), reward: normalizeReward(parsed.settings?.reward), purchaseHistory: normalizePurchaseHistory(parsed.settings?.purchaseHistory), wakeHour: normalizeHour(parsed.settings?.wakeHour, null, 6, 10), sleepHour: normalizeHour(parsed.settings?.sleepHour, null, 20, 24), workOverrides: normalizeWorkOverrides(parsed.settings?.workOverrides), schedule: normalizeSchedule(parsed.settings?.schedule), actualPackRemaining: normalizeActualPackRemaining(parsed.settings?.actualPackRemaining), actualPackCheckedAt: normalizeActualPackCheckedAt(parsed.settings?.actualPackCheckedAt), lastBackupAt: typeof parsed.settings?.lastBackupAt === 'string' ? parsed.settings.lastBackupAt : null, backupSnoozeUntil: typeof parsed.settings?.backupSnoozeUntil === 'string' ? parsed.settings.backupSnoozeUntil : null, backupReminder: parsed.settings?.backupReminder !== false, lastPlace: typeof parsed.settings?.lastPlace === 'string' ? parsed.settings.lastPlace : '', lastTrigger: typeof parsed.settings?.lastTrigger === 'string' ? parsed.settings.lastTrigger : '', fontScale: [1,1.1,1.2,1.3,1.4].includes(parsed.settings?.fontScale) ? parsed.settings.fontScale : 1, shift: parsed.settings?.shift && typeof parsed.settings.shift === 'object' ? parsed.settings.shift : null },
      days,
      gameStats: candidate.gameStats,
      lastOpenedDate: candidate.lastOpenedDate
    };
    if (!saveState()) { state = previous; throw new Error('save failed'); }
    backupStatus.textContent = 'バックアップを復元しました。';
    render(); renderSettings();
    showBackupNotice('復元しました', 'バックアップを復元しました。');
  } catch (error) {
    if (error?.message === 'wrong app backup') {
      backupStatus.textContent = 'これはSMOKE TICKETのファイルではありません。今の記録はそのままです。';
      showBackupNotice('復元できませんでした', 'これはSMOKE TICKETのファイルではありません。今の記録はそのままです。SMOKE TICKETのバックアップファイルを選んでください。');
    } else {
      backupStatus.textContent = 'バックアップを復元できませんでした。今の記録はそのままです。JSONファイルを確認してください。';
      showBackupNotice('復元できませんでした', '今の記録はそのままです。JSONファイルを確認して、もう一度お試しください。');
    }
  }
  input.value = '';
}
$('#saveSettings').addEventListener('click', saveSettings);
$('#addPurchase').addEventListener('click', addPurchase);
purchaseAmountInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') addPurchase(); });
purchaseList.addEventListener('click', (event) => { const button = event.target.closest('[data-purchase-remove]'); if (button) removePurchase(Number(button.dataset.purchaseRemove)); });
[packPriceInput, packSizeInput, baselineInput].forEach((input) => input.addEventListener('input', renderSettingsPreview));
$('#savePlan').addEventListener('click', savePlan);
$('#exportJson').addEventListener('click', exportJson);
$('#importBackup').addEventListener('change', importBackup);

/* my-data自動フルバックアップ: 非公開repo my-data の backup/smoke/latest.json へ上書き保存する。
   過去分はGitHub側の履歴に残る。鍵は本体データとは別のキーで端末内だけに保存し、
   バックアップ本体には含めない。開いた時に前回送信から24時間以上たっていたら自動で送る。
   失敗しても本体データは壊さない。 */
const CLOUD_BACKUP_PATH = 'backup/smoke/latest.json';
const CLOUD_KEY_STORAGE = STORAGE_KEY + '-backup-key';
const CLOUD_AT_STORAGE = STORAGE_KEY + '-cloud-backup-at';
const CLOUD_SIZE_STORAGE = STORAGE_KEY + '-cloud-backup-bytes';
function cloudBackupBytes(text) { try { return new TextEncoder().encode(text).length; } catch { return unescape(encodeURIComponent(text)).length; } }
function cloudBackupSizeLabel(bytes) { const n = Number(bytes); if (!isFinite(n) || n <= 0) return ''; if (n < 1024) return Math.round(n) + 'B'; if (n < 1024 * 1024) return '約' + Math.round(n / 1024) + 'KB'; return '約' + (n / 1024 / 1024).toFixed(1) + 'MB'; }
let _cloudBackupBusy = false;
function cloudBackupKey() { try { return (localStorage.getItem(CLOUD_KEY_STORAGE) || '').trim(); } catch { return ''; } }
function cloudB64Enc(t) { return btoa(unescape(encodeURIComponent(t))); }
function cloudB64Dec(t) { return decodeURIComponent(escape(atob(String(t || '').replace(/\n/g, '')))); }
function cloudBackupText() { return JSON.stringify({ ...state, app: 'smoke-ticket', backupFormat: 1, exportedAt: new Date().toISOString() }, null, 2); }
async function cloudGh(method, obj) {
  const key = cloudBackupKey();
  if (!key) return null;
  const r = await fetch('https://api.github.com/repos/mylifefreenow-web/my-data/contents/' + CLOUD_BACKUP_PATH, { method, headers: { Authorization: 'Bearer ' + key, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: obj ? JSON.stringify(obj) : undefined });
  if (r.status === 404) return { missing: true };
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || r.status);
  return j;
}
function renderCloudBackupStatus() {
  try {
    const input = document.getElementById('cloudBackupKey');
    const status = document.getElementById('cloudBackupStatus');
    if (!input || !status) return;
    if (document.activeElement !== input) input.value = cloudBackupKey();
    const at = localStorage.getItem(CLOUD_AT_STORAGE);
    const sizeLabel = cloudBackupSizeLabel(localStorage.getItem(CLOUD_SIZE_STORAGE));
    status.textContent = 'my-data最終送信：' + (at ? new Date(at).toLocaleString('ja-JP') : 'まだありません') + (sizeLabel ? '（' + sizeLabel + '）' : '');
  } catch {}
}
function saveCloudKey() {
  const input = document.getElementById('cloudBackupKey');
  const status = document.getElementById('cloudBackupStatus');
  if (!input) return;
  const value = input.value.trim();
  const current = cloudBackupKey();
  if (current && value && value !== current) { if (status) status.textContent = '保存済みの鍵は上書きできません。空にして保存で消してから入れてください。'; renderCloudBackupStatus(); return; }
  try { if (value) localStorage.setItem(CLOUD_KEY_STORAGE, value); else localStorage.removeItem(CLOUD_KEY_STORAGE); } catch {}
  if (status) status.textContent = value ? '鍵を保存しました。' : '鍵を消しました。';
  renderCloudBackupStatus();
}
async function cloudBackupNow(manual) {
  if (_cloudBackupBusy) return false;
  const key = cloudBackupKey();
  const status = document.getElementById('cloudBackupStatus');
  if (!key) { if (manual && status) status.textContent = '連携の鍵がありません。先に鍵を保存してください。'; return false; }
  _cloudBackupBusy = true;
  try {
    saveState();
    const text = cloudBackupText(); const bytes = cloudBackupBytes(text);
    if (text.includes(key)) throw new Error('鍵が含まれているため中止しました');
    const put = async () => { const cur = await cloudGh('GET'); const body = { message: 'SMOKE backup ' + new Date().toISOString(), content: cloudB64Enc(text) }; if (cur && !cur.missing && cur.sha) body.sha = cur.sha; return cloudGh('PUT', body); };
    try { await put(); } catch (e) { await put(); } /* sha競合などの時は取り直して1回だけ再試行 */
    const at = new Date().toISOString();
    try { localStorage.setItem(CLOUD_AT_STORAGE, at); localStorage.setItem(CLOUD_SIZE_STORAGE, String(bytes)); } catch {}
    state.settings.lastBackupAt = at;
    state.settings.backupSnoozeUntil = null;
    saveState(); renderBackupBanner(); renderCloudBackupStatus();
    showToast('my-dataへバックアップしました（' + cloudBackupSizeLabel(bytes) + '）');
    if (manual && status) status.textContent = 'my-dataへバックアップしました（' + cloudBackupSizeLabel(bytes) + '）。';
    return true;
  } catch (e) {
    if (manual && status) status.textContent = 'バックアップできませんでした。今の記録はそのままです。';
    return false;
  } finally { _cloudBackupBusy = false; }
}
async function cloudRestore() {
  if (_cloudBackupBusy) return;
  const status = document.getElementById('cloudBackupStatus');
  if (!cloudBackupKey()) { if (status) status.textContent = '連携の鍵がありません。先に鍵を保存してください。'; return; }
  _cloudBackupBusy = true;
  try {
    const j = await cloudGh('GET');
    if (!j || j.missing) { if (status) status.textContent = 'my-dataにバックアップがありません。'; return; }
    const text = cloudB64Dec(j.content);
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!parsed || parsed.app !== 'smoke-ticket') { if (status) status.textContent = 'これはSMOKE TICKETのバックアップではありません。今の記録はそのままです。'; return; }
    if (!smokeConfirm('my-dataのバックアップで復元します。今の記録と置き換えます。よろしいですか？')) return;
    _cloudBackupBusy = false;
    await importBackup({ target: { files: [{ text: async () => text }], value: '' } }); /* 検証は通常の復元経路を通す */
  } catch (e) {
    if (status) status.textContent = '復元できませんでした。今の記録はそのままです。';
  } finally { _cloudBackupBusy = false; }
}
document.getElementById('saveCloudKey').addEventListener('click', saveCloudKey);
document.getElementById('cloudBackupNow').addEventListener('click', () => cloudBackupNow(true));
document.getElementById('cloudRestore').addEventListener('click', cloudRestore);

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-single-view="settings"]');
  if (link) renderSettings();
});


// ---- Update button (same as MY LIFE) ----
const UPDATE_PENDING_KEY = STORAGE_KEY + '-update-pending';
const LAST_VERSION_KEY = STORAGE_KEY + '-last-version';
function showUpdatePopup(title, msg, waiting) {
  if (__auditRunning) { __auditSuppressedDialogs += 1; return; }
  let wrap = document.getElementById('updatePopup');
  if (!wrap) { wrap = document.createElement('div'); wrap.id = 'updatePopup'; document.body.appendChild(wrap); }
  const versionOnly = !waiting && !msg;
  wrap.innerHTML = `<div class="update-popup-wrap" role="alertdialog" aria-label="${escapeHTML(title)}"><div class="update-popup${versionOnly ? ' version-only' : ''}">${waiting ? '<span class="update-spin" aria-hidden="true">⟳</span>' : ''}<b>${escapeHTML(title)}</b>${msg ? `<p>${escapeHTML(msg)}</p>` : ''}${waiting || versionOnly ? '' : '<button type="button" id="closeUpdatePopup">OK</button>'}</div></div>`;
  const close = document.getElementById('closeUpdatePopup');
  if (close) close.addEventListener('click', () => { wrap.innerHTML = ''; });
  if (versionOnly) setTimeout(() => { wrap.innerHTML = ''; }, 2000);
}
function reloadFresh(btn) {
  if (typeof __reloadStub !== 'undefined' && __reloadStub) { __reloadCount += 1; snapshotDraft(); return; }
  if (btn) { btn.disabled = true; btn.textContent = '更新中…'; }
  __updateReloading = true;
  saveState();
  snapshotDraft();
  try { sessionStorage.setItem(UPDATE_PENDING_KEY, JSON.stringify({ from: APP_VERSION, at: Date.now() })); } catch {}
  try { localStorage.setItem(UPDATE_PENDING_KEY, JSON.stringify({ from: APP_VERSION, at: Date.now() })); } catch {}
  showUpdatePopup('アップデート中です', 'しばらくお待ちください…', true);
  setTimeout(() => {
    try {
      const url = new URL(location.href);
      url.searchParams.set('r', String(Date.now()));
      location.replace(url.toString());
    } catch { location.reload(); }
  }, 450);
}
function checkUpdateResult() {
  let pending = null; let last = null;
  try { pending = JSON.parse(sessionStorage.getItem(UPDATE_PENDING_KEY) || 'null'); } catch {}
  if (!pending) { try { pending = JSON.parse(localStorage.getItem(UPDATE_PENDING_KEY) || 'null'); } catch {} }
  try { sessionStorage.removeItem(UPDATE_PENDING_KEY); } catch {}
  try { localStorage.removeItem(UPDATE_PENDING_KEY); } catch {}
  try { last = localStorage.getItem(LAST_VERSION_KEY); } catch {}
  try { localStorage.setItem(LAST_VERSION_KEY, APP_VERSION); } catch {}
  if (last && last !== APP_VERSION) {
    showUpdatePopup('更新完了\nVer ' + APP_VERSION.replace(/^v/, ''), '', false);
  } else if (pending && Date.now() - (Number(pending.at) || 0) < 10 * 60 * 1000) {
    showUpdatePopup('更新完了\nVer ' + APP_VERSION.replace(/^v/, '') + '\n最新版です', '', false);
  }
}
document.getElementById('refreshButton').addEventListener('click', (e) => reloadFresh(e.currentTarget));


// ---- Floating back button ----
function updateBackFab() {
  const fab = document.getElementById('backFab');
  const settingsOpen = document.querySelector('#singleSettingsView').classList.contains('active');
  fab.hidden = !settingsOpen && currentPage === 'home';
}
document.getElementById('backFab').addEventListener('click', () => {
  const settingsOpen = document.querySelector('#singleSettingsView').classList.contains('active');
  if (settingsOpen) {
    const itemVisible = openItemId && itemSection(openItemId) && !itemSection(openItemId).hidden;
    if (itemVisible) { showItem(null); return; }
    showItem(null);
    document.querySelector('#singleSettingsView').classList.remove('active');
    document.querySelector('main.app-shell:not(.subpage-shell)').style.display = 'block';
    history.replaceState(null, '', '#home');
    showPage('home');
    updateBackFab();
    return;
  }
  document.getElementById('pageBack').click();
});
setInterval(updateBackFab, 400);
updateBackFab();

(() => {
  const weekdayItems = state.settings.schedule.byWeekday?.[new Date().getDay()];
  if (Array.isArray(weekdayItems) && weekdayItems.length && state.settings.schedule.generatedDate !== dateKey()) {
    state.settings.schedule.items = weekdayItems.map((item) => ({ ...item }));
    state.settings.schedule.count = weekdayItems.length;
    state.settings.schedule.generatedDate = dateKey();
    saveState();
  }
})();

/* ===== v3.12.9 監査室＋自動更新（MY LIFE v10.40.352と共通基準） =====
   基準指紋はMY LIFEのAUDIT_CRITERIAをそのまま埋め込み、想定指紋と照合する。
   件数・Lint基準はアプリ固有のためSMOKE側で別に持つ（MY LIFEの お金10等の件数は
   このアプリに無い機能の件数なので流用しない。共通部分 contrast/tap/font/cardGap は同一値）。 */
const AUDIT_CRITERIA=Object.freeze({contrastText:4.5,contrastLarge:3,contrastIcon:3,tapMin:44,fontMin:16,cardGapMin:7.5,cardGapMax:32,lint:Object.freeze({cssColor:98,important:54,inline:34,zIndex:47,fixedAbsolute:49}),counts:Object.freeze({money:10,real:53,mechScreens:114,tutorial:21,realPatterns:264})});
const AUDIT_CRITERIA_FINGERPRINT_EXPECTED="fe0b4eb8-277"; /* MY LIFE現行指紋へ追随（旧73c62b80-278）。埋め込み基準はMY LIFE現行値（Lint98/54/34/47/49・機械114画面・現実264件）で、緩める変更ではない。件数・Lint基準はアプリ固有のまま */
function auditCriteriaFingerprint(c){const t=JSON.stringify(c||AUDIT_CRITERIA);let h=0x811c9dc5;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,"0")+"-"+t.length}
const SMOKE_AUDIT_LINT=Object.freeze({important:25,inline:9,cssColor:159});
const SMOKE_AUDIT_COUNTS=Object.freeze({real:45,mechScreens:30,static:34}); /* v3.12.16: my-data検査6件追加で37→43。v3.12.17: ホーム1画面・ヘッダーカプセル検査2件追加で静的28→30。v3.12.18: ホーム展開式の検査で静的30→31・機械29→30・実動作43→45。v3.12.19: バックアップ容量表示の静的検査1件追加で静的31→32 */
const AUDIT_EXCEPTIONS=[
 "オセロ盤のマス: 8x8盤のため44px未満になり得る（盤全体がタップ面。WARNとして数える）",
 "トグルのスイッチ入力: 行全体（44px以上）がタップ面のため入力自体は対象外",
 "初回設定シート: 基本データ未入力の間だけ表示する必須入力のため出口なし（WARNとして数える）"
];
let __auditLastText="",__confirmOpen=false;
function smokeConfirm(msg){if(__auditRunning){__auditSuppressedDialogs+=1;return false}__confirmOpen=true;try{return window.confirm(msg)}finally{__confirmOpen=false;if(typeof __newVer!=="undefined"&&__newVer)setTimeout(maybeAutoUpdate,0)}}

/* ---- 自動更新: 準備できたら可能な限り早く。入力中・シート表示中・監査中・確認中・画面非表示では止め、終わったら1秒ごとの再判定ですぐ更新。更新ボタンは残す ---- */
let __newVer="",__updateReloading=false,__updateRetryTimer=null,__reloadCount=0,__reloadStub=false;
const DRAFT_KEY=STORAGE_KEY+"-draft-before-update";
function snapshotDraft(){
 try{
  const fields={};
  document.querySelectorAll("input[id],textarea[id],select[id]").forEach(el=>{
   if(el.type==="file")return;
   fields[el.id]={v:el.value,c:!!el.checked};
  });
  const settingsOpen=document.getElementById("singleSettingsView").classList.contains("active");
  sessionStorage.setItem(DRAFT_KEY,JSON.stringify({fields,page:currentPage,settingsOpen,openItemId,scrollY:window.scrollY||0,at:Date.now()}));
  return true;
 }catch(e){return false}
}
function restoreDraft(){
 try{
  const raw=sessionStorage.getItem(DRAFT_KEY);if(!raw)return false;
  sessionStorage.removeItem(DRAFT_KEY);
  const d=JSON.parse(raw);if(!d||Date.now()-(d.at||0)>30*60000)return false;
  Object.entries(d.fields||{}).forEach(([id,f])=>{const el=document.getElementById(id);if(!el||el.type==="file")return;if(el.type==="checkbox"||el.type==="radio")el.checked=!!f.c;else el.value=f.v});
  if(d.settingsOpen){document.querySelector("main.app-shell:not(.subpage-shell)").style.display="none";document.getElementById("singleSettingsView").classList.add("active");if(d.openItemId)showItem(d.openItemId)}
  else if(d.page&&d.page!=="home")showPage(d.page);
  if(d.scrollY)window.scrollTo(0,d.scrollY);
  return true;
 }catch(e){return false}
}
function updateInputFocused(){try{const a=document.activeElement;return !!(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName||"")))}catch(e){return false}}
function updateReloadBlockedReason(){
 if(__auditRunning)return "監査中";
 if(__updateReloading)return "更新中";
 if(__confirmOpen)return "確認中";
 try{if(document.hidden)return "画面非表示"}catch(e){}
 if(updateInputFocused())return "入力中";
 const sheets=document.querySelectorAll(".modal-backdrop:not([hidden]),#backupNotice:not([hidden])");
 if(sheets.length)return "シート表示中";
 const pop=document.getElementById("updatePopup");
 if(pop&&pop.querySelector("button"))return "確認表示中";
 return "";
}
function showUpdatePending(){
 const b=document.getElementById("refreshButton");
 if(b&&__newVer){b.textContent="更新してください";b.setAttribute("aria-label","新しい版があります。更新してください")}
}
function scheduleAutoUpdateRetry(){
 if(__updateRetryTimer)return;
 __updateRetryTimer=setTimeout(()=>{__updateRetryTimer=null;maybeAutoUpdate()},1000);
}
function maybeAutoUpdate(){
 if(!__newVer||__updateReloading)return false;
 showUpdatePending();
 if(updateReloadBlockedReason()){scheduleAutoUpdateRetry();return false}
 if(__updateRetryTimer){clearTimeout(__updateRetryTimer);__updateRetryTimer=null}
 reloadFresh();return true;
}
function onNewVersionFound(v){
 if(!v||v===APP_VERSION)return false;
 __newVer=v;showUpdatePending();maybeAutoUpdate();return true;
}
let __verCheckBusy=false,__verSig="",__verHeadSig=null;
function verSigOf(r){try{const h=r&&r.headers;if(!h||!h.get)return "";return [h.get("etag")||"",h.get("last-modified")||"",h.get("content-length")||""].join("|")}catch(e){return ""}}
function checkNewVersion(){
 if(__newVer){maybeAutoUpdate();return}
 if(__verCheckBusy||typeof fetch!=="function")return;
 __verCheckBusy=true;
 const done=()=>{__verCheckBusy=false};
 const fetchBody=()=>fetch(location.pathname+"?vcheck="+Date.now(),{cache:"no-store"}).then(r=>{const sig=verSigOf(r);if(sig)__verSig=sig;return r.text()}).then(t=>{const m=t.match(/APP_VERSION\s*=\s*['"](v[0-9.]+)['"]/);if(m)onNewVersionFound(m[1])});
 try{
  if(!__verSig){fetchBody().catch(()=>{}).then(done,done);return}
  fetch(location.pathname,{method:"HEAD",cache:"no-store"}).then(r=>{
   const sig=verSigOf(r);
   if(!sig)return fetchBody();
   const prev=__verHeadSig;__verHeadSig=sig;
   if(prev===null){if(sig!==__verSig)return fetchBody();return null}
   if(sig!==prev)return fetchBody();
   return null;
  }).catch(()=>{}).then(done,done);
 }catch(e){done()}
}

/* ---- 監査 ---- */
function auditHash(text){let h=0x811c9dc5;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,"0")+"-"+text.length}
function auditParseColor(c){
 const m=String(c||"").match(/rgba?\(([^)]+)\)/);if(!m)return null;
 const p=m[1].split(",").map(x=>parseFloat(x));
 return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};
}
function auditLuminance(c){
 const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};
 return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b);
}
function auditContrast(fg,bg){
 const l1=auditLuminance(fg),l2=auditLuminance(bg);
 return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
}
function auditEffectiveBg(el){
 let node=el,acc=null;
 while(node&&node!==document.documentElement){
  const cs=getComputedStyle(node);
  const c=auditParseColor(cs.backgroundColor);
  if(c&&c.a>0){
   if(!acc)acc={...c};
   else{acc={r:c.r*(1-acc.a)+acc.r*acc.a,g:c.g*(1-acc.a)+acc.g*acc.a,b:c.b*(1-acc.a)+acc.b*acc.a,a:acc.a+c.a*(1-acc.a)}}
   if(acc.a>=0.99)return acc;
  }
  node=node.parentElement;
 }
 const base={r:246,g:243,b:236,a:1};
 if(!acc)return base;
 return {r:base.r*(1-acc.a)+acc.r*acc.a,g:base.g*(1-acc.a)+acc.g*acc.a,b:base.b*(1-acc.a)+acc.b*acc.a,a:1};
}
function auditVisible(el){
 let node=el;
 while(node&&node!==document.documentElement){
  if(node.hidden)return false;
  const cs=getComputedStyle(node);
  if(cs.display==="none"||cs.visibility==="hidden")return false;
  node=node.parentElement;
 }
 return true;
}
function auditLabel(el){
 const t=(el.textContent||"").trim().replace(/\s+/g," ").slice(0,24);
 return (el.tagName.toLowerCase()+(el.id?"#"+el.id:"")+(el.className&&typeof el.className==="string"?"."+el.className.trim().split(/\s+/).join("."):"")+"「"+t+"」").slice(0,90);
}
function auditShortLabelWrap(el,t,fs,r){
 /* 折り返し判定是正: 要素の高さはタップ44px・主ボタン50px等の高さ確保で大きくなるため、
    高さだけでは横書き1行のボタン（例 64x48）まで折り返しと誤検知する。
    短いラベル1つの行数（Rangeの行矩形）で判定し、2行以上に折れる場合と縦書きだけをFAILにする。
    アイコン＋ラベルの縦積みはラベルごとに1行なら対象外。許容範囲の拡大ではなく判定精度の是正。 */
 if(!(t.length>0&&t.length<=8))return null;
 const cs=getComputedStyle(el);
 if(cs.writingMode&&cs.writingMode.indexOf("vertical")===0)return "縦書き";
 const nodes=[];
 try{
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  let node;
  while((node=walker.nextNode())){if(node.textContent.trim())nodes.push(node)}
 }catch(e){}
 let measured=false;
 for(const node of nodes){
  const label=node.textContent.trim().replace(/\s+/g,"");
  if(!label||label.length>8)continue;
  const tops=[];
  try{
   const range=document.createRange();
   range.selectNodeContents(node);
   const list=range.getClientRects?range.getClientRects():[];
   for(let i=0;i<list.length;i++){const rect=list[i];if(rect&&rect.width>0&&rect.height>0)tops.push(rect.top)}
  }catch(e){}
  if(!tops.length)continue;
  measured=true;
  tops.sort((a,b)=>a-b);
  let lines=1;
  for(let i=1;i<tops.length;i++){if(tops[i]-tops[i-1]>fs*0.5)lines++}
  if(lines>1)return lines+"行に折り返し";
 }
 if(measured)return null;
 /* Rangeの行矩形が取れない環境だけ寸法で切り分ける: 単一ラベルで幅が高さより狭く、
    1行分の文字幅にも満たない場合だけ縦折れとする。横書き1行（幅が高さ以上）は対象外。 */
 if(nodes.length===1&&r.height>fs*2.6&&r.width<r.height&&r.width<(t.length+1)*fs)return "縦折れ（幅"+Math.round(r.width)+"x高さ"+Math.round(r.height)+"）";
 return null;
}
function auditCheckScreen(name,results,warns){
 const fails=[];
 const root=document.body;
 const textEls=[...root.querySelectorAll("h1,h2,h3,p,span,small,b,strong,label,li,button,a,summary,td,th,div,pre")].filter(el=>{
  if(!auditVisible(el))return false;
  const direct=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  return direct;
 });
 let contrastChecked=0;
 for(const el of textEls){
  const cs=getComputedStyle(el);
  const size=parseFloat(cs.fontSize)||0;
  const weight=parseInt(cs.fontWeight,10)||400;
  if(size<AUDIT_CRITERIA.fontMin)fails.push("文字"+size+"px "+auditLabel(el));
  if(![400,600,700].includes(weight))fails.push("太さ"+weight+" "+auditLabel(el));
  const text=(el.textContent||"").trim();
  const hasWord=/[0-9A-Za-z\u3040-\u30ff\u3400-\u9fff]/.test(text);
  if(hasWord&&!el.disabled){
   const fg=auditParseColor(cs.color);
   if(fg){
    const bg=auditEffectiveBg(el);
    const ratio=auditContrast(fg,bg);
    const large=size>=24||(size>=18.66&&weight>=700);
    const need=large?AUDIT_CRITERIA.contrastLarge:AUDIT_CRITERIA.contrastText;
    contrastChecked++;
    if(ratio<need)fails.push("コントラスト"+ratio.toFixed(2)+"<"+need+" "+auditLabel(el));
   }
  }
 }
 const tapEls=[...root.querySelectorAll("button,a,input,select,textarea,summary,[role='button'],label.file-button,label.toggle-row")].filter(el=>auditVisible(el));
 let tapChecked=0,exceptions=0;
 for(const el of tapEls){
  if(el.classList&&el.classList.contains("othello-cell")){exceptions++;continue}
  if(el.closest&&el.closest(".switch")){exceptions++;continue}
  if(el.type==="file"||el.type==="hidden")continue;
  const cs=getComputedStyle(el);
  const rect=el.getBoundingClientRect?el.getBoundingClientRect():{width:0,height:0};
  const h=rect.height>0?rect.height:(parseFloat(cs.minHeight)||parseFloat(cs.height)||0);
  const w=rect.width>0?rect.width:(parseFloat(cs.minWidth)||parseFloat(cs.width)||0);
  tapChecked++;
  if(h<AUDIT_CRITERIA.tapMin)fails.push("タップ高さ"+Math.round(h)+"px "+auditLabel(el));
  if(w>0&&w<AUDIT_CRITERIA.tapMin)fails.push("タップ幅"+Math.round(w)+"px "+auditLabel(el));
 }
 if(exceptions)warns.push(name+": 例外タップ"+exceptions+"件（オセロ盤/トグル行）");
 /* 折り返し・縦書き・被り・横はみ出し（実寸が取れる実機でのみ判定） */
 for(const el of root.querySelectorAll(".head-btn,.backup-banner a,.backup-banner button,.bottom-nav small,h1")){
  if(!auditVisible(el))continue;
  if(getComputedStyle(el).whiteSpace!=="nowrap")fails.push("折り返し防止なし（nowrapでない） "+auditLabel(el));
 }
 for(const el of root.querySelectorAll("button,a,h1,h2,.tile b")){
  if(!auditVisible(el))continue;
  const r=el.getBoundingClientRect?el.getBoundingClientRect():{width:0,height:0};
  if(!(r.width>0&&r.height>0))continue;
  const t=(el.textContent||"").trim().replace(/\s+/g,"");
  const fs=parseFloat(getComputedStyle(el).fontSize)||16;
  const wrapReason=auditShortLabelWrap(el,t,fs,r);
  if(wrapReason)fails.push("短い文字の折り返し/縦書き（"+wrapReason+"） "+Math.round(r.width)+"x"+Math.round(r.height)+" "+auditLabel(el));
  if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).overflowX!=="auto")fails.push("横にはみ出し "+auditLabel(el));
 }
 const nav=root.querySelector(".bottom-nav");
 if(nav&&auditVisible(nav)){
  const nr=nav.getBoundingClientRect();
  if(nr.height>104)fails.push("下タブが高すぎる "+Math.round(nr.height)+"px");
  const shell=root.querySelector(".app-shell");
  if(shell&&nr.height>0&&parseFloat(getComputedStyle(shell).paddingBottom)<nr.height)fails.push("下タブがコンテンツを隠す（余白不足）");
 }
 const head=root.querySelector(".apphead");
 if(head&&auditVisible(head)){
  const hr=head.getBoundingClientRect();
  if(hr.height>150)fails.push("ヘッダーが縦に伸びている "+Math.round(hr.height)+"px");
 }
 if(name.startsWith("ホーム")&&window.innerHeight>=850){
  const reward=root.querySelector(".tile-reward");
  if(reward&&nav&&auditVisible(reward)&&auditVisible(nav)){
   const rr=reward.getBoundingClientRect(),nr2=nav.getBoundingClientRect();
   if(rr.height>0&&nr2.height>0&&rr.bottom>nr2.top+1)fails.push("ホームが1画面に収まらない ご褒美下端"+Math.round(rr.bottom)+">下タブ上端"+Math.round(nr2.top));
  }
 }
 if(document.documentElement.scrollWidth>window.innerWidth+1&&window.innerWidth>0)fails.push("画面が横にはみ出している "+document.documentElement.scrollWidth+">"+window.innerWidth);
 results.push({name,ok:fails.length===0,detail:"文字"+textEls.length+"件・コントラスト"+contrastChecked+"件・タップ"+tapChecked+"件"+(fails.length?" / "+fails.slice(0,12).join(" ; "):"")});
 return fails.length;
}
function setAuditProgress(pct){
 const wrap=document.getElementById("auditProgress"),bar=document.getElementById("auditProgressBar");
 if(!wrap||!bar)return;
 wrap.hidden=false;
 const p=Math.max(0,Math.min(100,pct));
 bar.style.width=p+"%";
 wrap.setAttribute("aria-valuenow",String(Math.round(p)));
}
async function runSmokeAudit(){
 if(__auditRunning)return __auditLastText;
 __auditRunning=true;
 const status=document.getElementById("auditStatus");
 const resultEl=document.getElementById("auditResult");
 const runBtn=document.getElementById("auditRunButton");
 if(runBtn)runBtn.disabled=true;
 try{const t0=document.getElementById("toast");if(t0)t0.classList.remove("show");const p0=document.getElementById("updatePopup");if(p0)p0.innerHTML=""}catch(e){}
 if(status)status.textContent="監査中…";
 let __progPct=5;setAuditProgress(__progPct);
 const __progTimer=setInterval(()=>{if(__progPct<95){__progPct=Math.min(95,__progPct+1);setAuditProgress(__progPct)}},300);
 const sections=[];const warns=[];
 const realState=state;
 const realRaw=(()=>{try{return localStorage.getItem(STORAGE_KEY)}catch(e){return null}})();
 const realHash=auditHash(JSON.stringify(realState));
 const prevPage=currentPage,prevItem=openItemId;
 const prevSettings=document.getElementById("singleSettingsView").classList.contains("active");
 const prevConfirm=window.confirm,prevAlert=window.alert,prevPrompt=window.prompt;
 const suppressedBefore=__auditSuppressedDialogs;
 window.confirm=()=>{__auditSuppressedDialogs+=1;return false};
 window.alert=()=>{__auditSuppressedDialogs+=1};
 window.prompt=()=>{__auditSuppressedDialogs+=1;return null};
 try{
  /* 静的検査 */
  const stat=[];
  const sadd=(name,ok,detail)=>stat.push({name,ok:!!ok,detail:detail||""});
  let source="",sourceNote="";
  try{
   const parts=[];for(const u of [location.pathname,"css/base.css","js/app.js"]){const r=await fetch(u+"?audit="+Date.now(),{cache:"no-store"});parts.push(await r.text())}source=parts.join("\n");window.__smokeCss=parts[1]||"";sourceNote="取得版から検査（index+css+js）";
  }catch(e){source="";sourceNote="取得失敗: "+(e&&e.message||e)}
  sadd("公開ファイル取得",source.length>10000,sourceNote+" "+source.length+"文字");
  const styleText=window.__smokeCss||"";
  const smallFonts=[...styleText.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].filter(m=>parseFloat(m[1])<AUDIT_CRITERIA.fontMin);
  const smallShort=[...styleText.matchAll(/font:\s*\d{3}\s+(\d+(?:\.\d+)?)px/g)].filter(m=>parseFloat(m[1])<AUDIT_CRITERIA.fontMin);
  sadd("静的 文字16px未満なし",smallFonts.length+smallShort.length===0,(smallFonts.length+smallShort.length)+"件");
  const heavy=[...styleText.matchAll(/font-weight:\s*(\d+)/g)].filter(m=>![400,600,700].includes(parseInt(m[1],10)));
  sadd("静的 太さ400/600/700のみ",heavy.length===0,heavy.length+"件");
  const important=(source.match(/!important/g)||[]).length;
  const inline=(source.match(/\sstyle="/g)||[]).length;
  const cssColor=(styleText.match(/#[0-9a-fA-F]{3,8}\b/g)||[]).length;
  sadd("静的 Lint上限（smoke基準）",important<=SMOKE_AUDIT_LINT.important&&inline<=SMOKE_AUDIT_LINT.inline&&cssColor<=SMOKE_AUDIT_LINT.cssColor,
    "important "+important+"/"+SMOKE_AUDIT_LINT.important+" inline "+inline+"/"+SMOKE_AUDIT_LINT.inline+" 直書きカラー "+cssColor+"/"+SMOKE_AUDIT_LINT.cssColor);
  sadd("基準指紋がMY LIFE想定と一致",auditCriteriaFingerprint()===AUDIT_CRITERIA_FINGERPRINT_EXPECTED,auditCriteriaFingerprint()+"（想定 "+AUDIT_CRITERIA_FINGERPRINT_EXPECTED+"）");
  const broken=JSON.parse(JSON.stringify(AUDIT_CRITERIA));broken.contrastText=3;broken.tapMin=32;broken.fontMin=12;
  sadd("緩めた基準を指紋で検出",auditCriteriaFingerprint(broken)!==AUDIT_CRITERIA_FINGERPRINT_EXPECTED,auditCriteriaFingerprint(broken));
  sadd("iPhone1 文字階層",/h1[^{]*\{[^}]*font-weight:\s*700/.test(styleText)&&styleText.includes(".tile b"),"h1/h2 700・タイル見出し17px");
  sadd("iPhone2 余白リズム",styleText.includes("gap: 12px"),"タイル/リスト間隔12px（基準"+AUDIT_CRITERIA.cardGapMin+"〜"+AUDIT_CRITERIA.cardGapMax+"）");
  sadd("iPhone3 区切り線",/border-bottom:\s*1px solid var\(--line\)/.test(styleText),"リスト行に1px区切り線");
  sadd("iPhone4 押した感触",(styleText.match(/:active/g)||[]).length>=10,(styleText.match(/:active/g)||[]).length+"件の:active");
  sadd("iPhone5 セーフエリア",(source.match(/safe-area-inset/g)||[]).length>=5&&source.includes("viewport-fit=cover"),(source.match(/safe-area-inset/g)||[]).length+"件・viewport-fitあり");
  sadd("iPhone6 ダークモード",styleText.includes("prefers-color-scheme: dark")&&styleText.includes("color-scheme: light dark"),"prefers-color-scheme対応");
  const darkPairs=[["#ffffff","#000000"],["#ffffff","#1c1c1e"],["#aeaeb2","#1c1c1e"],["#aeaeb2","#2c2c2e"],["#409cff","#1c1c1e"],["#409cff","#000000"],["#ff6961","#1c1c1e"],["#ff9f0a","#1c1c1e"],["#ffd60a","#1c1c1e"],["#ffffff","#0062cc"]];
  const hex=c=>({r:parseInt(c.slice(1,3),16),g:parseInt(c.slice(3,5),16),b:parseInt(c.slice(5,7),16),a:1});
  const darkMin=Math.min(...darkPairs.map(([f,b])=>auditContrast(hex(f),hex(b))));
  sadd("ダーク配色コントラスト",darkMin>=AUDIT_CRITERIA.contrastText,"最小"+darkMin.toFixed(2));
  const ids=[...document.querySelectorAll("[id]")].map(e=>e.id);
  const dup=ids.filter((v,i)=>ids.indexOf(v)!==i);
  sadd("重複IDなし",dup.length===0,[...new Set(dup)].join(",")||"なし");
  const exitLabels=[...document.querySelectorAll(".page-back,.back-link,.back-fab,.close-button,.craving-back")].map(e=>e.textContent.trim());
  sadd("出口文言（‹ 戻る/閉じる）",exitLabels.every(t=>t==="‹ 戻る"||t==="閉じる"),exitLabels.join(" / "));
  const closePos=[...document.querySelectorAll(".close-button")].every(e=>{const cs=getComputedStyle(e);return cs.left!=="auto"&&(cs.right==="auto"||parseFloat(cs.left)<parseFloat(cs.right))});
  sadd("シート出口は左上",closePos,"close-button left指定");
  sadd("更新ボタン残置",!!document.getElementById("refreshButton"),"refreshButtonあり");
  const headBtns=["refreshButton","headerAuditButton"].map(id=>document.getElementById(id));
  sadd("ヘッダー監査ボタン",headBtns.every(Boolean)&&headBtns.every(el=>getComputedStyle(el).whiteSpace==="nowrap")&&!!document.querySelector(".apphead .gear-btn"),
    "更新・設定・監査がヘッダーにありnowrap");
  sadd("下タブと余白",styleText.includes("calc(48px + env(safe-area-inset-bottom))")&&styleText.includes("border-top: 1px solid var(--line)")&&styleText.includes("padding: 2px 16px calc(0px + env(safe-area-inset-bottom))"),
    "タブバー約46px+セーフエリア（アイコン20px+文字16px行高1.1、タップ44px以上）・コンテンツ下余白48px+セーフエリアで最後の項目を隠さない");
  sadd("監査中トースト抑止",source.includes("__auditSuppressedDialogs"),"showToast/通知/更新ポップアップ/確認を監査中は出さない");
  const occ=t=>source.split(t).length-1;
  sadd("共通 配色（背景・カード・青・赤・緑）",["--paper: #f2f2f7","--paper-2: #ffffff","--paper: #000000","--paper-2: #1c1c1e","--blue: #0062cc","--blue: #409cff","--red: #d70015","--red: #ff6961","--green: #34c759","--green: #30d158"].every(t=>styleText.includes(t)),"薄グレー/白・夜黒/#1c1c1e・青/赤/緑の昼夜値");
  const cardSels=[".hero-card",".tile",".audit-card",".weekly-card",".subpage-card",".history-card",".schedule-card",".pace-card"];
  const cardRadius=cardSels.map(sel=>{const el=document.querySelector(sel);return el?getComputedStyle(el).borderTopLeftRadius:"なし"});
  sadd("共通 カード角丸16px",cardRadius.every(v=>v==="16px"),cardSels.map((sel,i)=>sel+"="+cardRadius[i]).join(" "));
  const h1El=document.querySelector(".apphead h1"),h1Cs=h1El?getComputedStyle(h1El):null,headEl=document.querySelector(".apphead");
  sadd("共通 ヘッダー題28px太字・折り返しなし",!!h1Cs&&h1Cs.fontSize==="28px"&&h1Cs.fontWeight==="700"&&h1Cs.whiteSpace==="nowrap"&&!!headEl&&getComputedStyle(headEl).flexWrap==="nowrap","h1 "+(h1Cs?h1Cs.fontSize+"/"+h1Cs.fontWeight+"/"+h1Cs.whiteSpace:"なし")+" header flex-wrap="+(headEl?getComputedStyle(headEl).flexWrap:"なし"));
  const headBtnAll=[...document.querySelectorAll(".apphead .head-btn")];
  const headCapsule=document.querySelector(".apphead .apphead-btns");
  sadd("共通 ヘッダーボタン分離白ピル・44px・nowrap",headBtnAll.length===3&&headBtnAll.every(el=>{const cs=getComputedStyle(el);return cs.whiteSpace==="nowrap"&&cs.fontSize==="16px"&&parseFloat(cs.height)>=44&&parseFloat(cs.borderTopLeftRadius)>=22&&cs.backgroundColor!=="transparent"&&cs.backgroundColor!=="rgba(0, 0, 0, 0)"})&&!!headCapsule&&getComputedStyle(headCapsule).columnGap==="8px",headBtnAll.map(el=>{const cs=getComputedStyle(el);return el.textContent.trim()+" 高さ"+cs.height+" 文字"+cs.fontSize+" 角丸"+cs.borderTopLeftRadius}).join(" / ")+" "+headBtnAll.length+"件・分離gap"+(headCapsule?getComputedStyle(headCapsule).columnGap:"なし"));
  sadd("ヘッダーボタン分離カプセル・アクセント",!!headCapsule&&styleText.includes(".apphead-btns { display: flex; gap: 8px;")&&styleText.includes(".head-btn { flex: none; height: 45px; min-height: 45px; padding: 0 12px; border: 0; border-radius: 999px; background: var(--paper-2);")&&!styleText.includes(".apphead-btns .head-btn + .head-btn { border-left")&&!!document.querySelector(".apphead .title-accent"),"ボタンごとに白ピル分離、題の-appは青アクセント");
  const tileB=document.querySelector(".tile b"),tileSmall=document.querySelector(".tile small");
  sadd("ホーム1画面コンパクト",!document.querySelector(".tile-category")&&styleText.includes(".home-tiles .tile { flex-direction: row; align-items: center; gap: 8px; min-height: 60px; padding: 7px 12px")&&styleText.includes(".cheer-banner p { overflow: hidden;")&&styleText.includes("white-space: nowrap; text-overflow: ellipsis; }")&&!!tileB&&getComputedStyle(tileB).fontSize==="16px"&&!!tileSmall&&getComputedStyle(tileSmall).fontSize==="16px","カテゴリ見出しなし・タイル60px・応援1行・下部文字は16pxのまま行間1.25で圧縮");
  sadd("ホーム メニューは展開式・初期は閉じる",(()=>{const hp=source.slice(0,source.indexOf("<script"));return hp.includes('id="homeMenuToggle" aria-expanded="false" aria-controls="homeTiles"')&&hp.includes('id="homeTiles" aria-label="トップメニュー" hidden')})()&&styleText.includes(".home-tiles[hidden] { display: none; }")&&styleText.includes(".home-menu-toggle { display: flex; align-items: center; width: 100%; min-height: 44px;")&&source.includes("HOME_MENU_STORAGE"),"1本取消の下はメニュー行だけ、タイルは初期非表示・開閉を端末内に覚える");
  sadd("共通 シェブロン統一28px青太字",styleText.includes(".list-menu .list-chev { margin-left: auto; color: var(--blue); font-size: 28px; font-weight: 700; line-height: 1; flex: none; }")&&styleText.includes(".home-menu-chev { margin-left: auto; color: var(--blue); font-size: 28px; font-weight: 700;"),"MY LIFE・買い物メモと共通");
  sadd("共通 主ボタン薄グレー＋青文字・シート掴みバー",styleText.includes("background: var(--fill); color: var(--blue)")&&styleText.includes(".install-sheet::before")&&styleText.includes("border-radius: 20px 20px 0 0"),"primary fill/blue・sheet角丸20+掴みバー");
  sadd("共通 更新表示文言",occ("アップデート中です")>=2&&occ("更新完了")>=3,"開始/完了の文言が実コードにある");
  sadd("共通 トースト黒ピル・完了1秒/取り消し3秒",styleText.includes("border-radius: 999px; background: var(--deep-2); color: var(--toast-ink)")&&occ("? 3000 : 1000")>=2,"タブバーの上・黒ピル・時間分岐あり");
  sadd("共通 監査進み具合バー",!!document.getElementById("auditProgress")&&!!document.getElementById("auditProgressBar")&&occ("setAuditProgress")>=5,"検査中に進み具合を表示");
  sadd("my-dataバックアップ容量表示",source.includes("CLOUD_SIZE_STORAGE")&&source.includes("cloudBackupSizeLabel(bytes)")&&source.includes("my-data最終送信："),"完了表示と設定の最終送信日時に容量を出す");
  sadd("共通 左スワイプ操作（灰色/赤ボタン）",styleText.includes(".swipe-act.red { background: var(--red); }")&&styleText.includes(".swipe-act.gray { background: var(--sage); }")&&source.includes("swipeOpenKey"),"MY LIFE・買い物メモと共通、削除は確認付き");
  sections.push({title:"静的検査",rows:stat});
  __progPct=Math.max(__progPct,25);setAuditProgress(__progPct);

  /* 機械チェック（全画面＋シート） */
  const mech=[];
  const hideSheets=()=>{["contextModal","dayDetailModal","cravingModal","setupModal","backupNotice"].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.classList.remove("game-lock")};
  const showSettingsView=on=>{
   document.querySelector("main.app-shell:not(.subpage-shell)").style.display=on?"none":"block";
   document.getElementById("singleSettingsView").classList.toggle("active",on);
  };
  const screens=[
   ["ホーム",()=>{showSettingsView(false);hideSheets();showPage("home")}],
   ["ホーム メニュー展開",()=>{showSettingsView(false);hideSheets();showPage("home");document.getElementById("homeTiles").hidden=false;document.getElementById("homeMenuToggle").setAttribute("aria-expanded","true")}],
   ["目安と箱",()=>{showSettingsView(false);hideSheets();showPage("guide")}],
   ["今週の振り返り",()=>{showSettingsView(false);hideSheets();showPage("week")}],
   ["お金と購入",()=>{showSettingsView(false);hideSheets();showPage("money")}],
   ["お金 今日の節約メモ",()=>{showPage("money");showItem("moneyHeading")}],
   ["お金 実際に使ったタバコ代",()=>{showPage("money");showItem("spendingHeading")}],
   ["お金 ご褒美",()=>{showPage("money");showItem("rewardHeading")}],
   ["お金 吸った本数",()=>{showPage("money");showItem("personalStatsHeading")}],
   ["お金 使い道の案",()=>{showPage("money");showItem("ideasHeading")}],
   ["分析と履歴",()=>{showSettingsView(false);hideSheets();showPage("analysis")}],
   ["分析 曜日",()=>{showPage("analysis");showAnalysisItem("weekday-section")}],
   ["分析 時間帯",()=>{showPage("analysis");showAnalysisItem("time-section")}],
   ["分析 アドバイス",()=>{showPage("analysis");showAnalysisItem("advice-section")}],
   ["分析 履歴",()=>{showPage("analysis");showAnalysisItem("history-section")}],
   ["分析 インサイト",()=>{showPage("analysis");showAnalysisItem("insight-section")}],
   ["分析 分析",()=>{showPage("analysis");showAnalysisItem("analysis-section")}],
   ["カレンダー",()=>{showSettingsView(false);hideSheets();showPage("calendar")}],
   ["設定",()=>{hideSheets();showSettingsView(true);showItem(null);renderSettings()}],
   ["設定 たばこの情報",()=>{showSettingsView(true);showItem("settingsTobacco")}],
   ["設定 買った日・金額",()=>{showSettingsView(true);showItem("settingsPurchase")}],
   ["設定 起床・就寝",()=>{showSettingsView(true);showItem("settingsTime")}],
   ["設定 段階的な目標",()=>{showSettingsView(true);showItem("settingsPlan")}],
   ["設定 データ管理",()=>{showSettingsView(true);showItem("settingsBackup")}],
   ["監査室",()=>{showSettingsView(false);hideSheets();showPage("audit")}],
   ["シート 場所ときっかけ",()=>{showSettingsView(false);showPage("home");openConsumeContext()}],
   ["シート 日別履歴",()=>{hideSheets();openDayDetail(dateKey())}],
   ["シート 吸いたい時",()=>{hideSheets();cravingModal.hidden=false;renderCravingAdvice()}],
   ["シート 初回設定",()=>{hideSheets();setupModal.hidden=false}],
   ["ダイアログ バックアップ通知（監査中は抑止）",()=>{hideSheets();showBackupNotice("保存しました","バックアップが完了しました。");if(!document.getElementById("backupNotice").hidden)throw new Error("監査中にダイアログが出た")}]
  ];
  let __mechIdx=0;
  for(const [name,setup] of screens){
   __mechIdx++;__progPct=Math.max(__progPct,25+Math.round(45*__mechIdx/screens.length));setAuditProgress(__progPct);
   try{setup();auditCheckScreen(name,mech,warns)}
   catch(e){mech.push({name,ok:false,detail:"実行エラー "+(e&&e.message||e)})}
   hideSheets();
  }
  warns.push("初回設定シートは必須入力のため出口なし（例外）");
  sections.push({title:"機械チェック（全画面＋シート）",rows:mech});
  __progPct=Math.max(__progPct,75);setAuditProgress(__progPct);

  /* 実動作チェック（テスト用データで実行し、本物は復元する） */
  const real=[];
  const add=(name,ok,detail)=>real.push({name,ok:!!ok,detail:detail||""});
  const today=dateKey();
  const test=JSON.parse(JSON.stringify(realState));
  test.settings={...test.settings,goal:10,packPrice:600,packSize:20,baselineCigarettes:20,wakeHour:7,sleepHour:23,
   plan:{enabled:false,start:20,target:10,weeks:4,startDate:today},actualPackRemaining:15,actualPackCheckedAt:null,
   purchaseHistory:[],reward:{name:"",amount:0},lastPlace:"",lastTrigger:""};
  test.days={[today]:{goal:10,used:[],urges:[],completed:false}};
  state=test;saveState();render();renderSettings();
  selectedPlace="";selectedTrigger="";pendingContext=null;
  add("チケット 未選択では消費しない",consume()===false&&getToday().used.length===0,"used="+getToday().used.length);
  selectedPlace="自宅";selectedTrigger="食後";
  add("チケット消費で1本・箱-1",consume()===true&&getToday().used.length===1&&state.settings.actualPackRemaining===14,
    "used="+getToday().used.length+" 箱="+state.settings.actualPackRemaining+" 残り表示="+remainingCount.textContent);
  add("チケット消費2本目",consume()===true&&getToday().used.length===2,"used="+getToday().used.length);
  undo();
  add("取り消しで1本・箱+1",getToday().used.length===1&&state.settings.actualPackRemaining===14,"used="+getToday().used.length+" 箱="+state.settings.actualPackRemaining);
  undo();undo();
  add("取り消し 空でも壊れない",getToday().used.length===0&&state.settings.actualPackRemaining===15,"used=0 箱="+state.settings.actualPackRemaining);
  changeGoal(8);
  add("目標変更が今日と目安に反映",getToday().goal===8&&state.settings.schedule.count===8&&state.settings.schedule.items.length===8,"goal="+getToday().goal);
  changeGoal(0);add("目標0は1に丸める",getToday().goal===1,"goal="+getToday().goal);
  changeGoal(999);add("目標999は40に丸める",getToday().goal===40,"goal="+getToday().goal);
  changeGoal("abc");add("目標 不正入力は10",getToday().goal===10,"goal="+getToday().goal);
  changeGoal(10);
  add("clampGoal 小数・負数・null",clampGoal(7.6)===8&&clampGoal(-3)===1&&clampGoal(null)===1&&clampGoal(undefined)===10,"");
  add("clampPositive 異常入力",clampPositive(-100,0)===0&&clampPositive("x",5)===5&&clampPositive(999999,0)===100000,"");
  add("日付キー妥当性",isValidDateKey("2024-02-29")===true&&isValidDateKey("2026-02-29")===false&&isValidDateKey("2026-13-01")===false&&isValidDateKey("x")===false,"うるう年含む");
  add("normalizeDays 不正日は除外",Object.keys(normalizeDays({"2026-02-30":{goal:10,used:[]},[today]:{goal:10,used:[]}})).length===1,"");
  add("normalizeDays strictは不正でnull",normalizeDays({[today]:{goal:10,used:[{timestamp:"x"}]}},true)===null,"");
  add("購入履歴 異常入力を除外",normalizePurchaseHistory([{date:"2026-01-01",amount:600,packs:1},{date:"x",amount:600},{date:"2026-01-02",amount:-5},null]).length===1,"");
  add("段階目標 開始週と最終週",(()=>{state.settings.plan={enabled:true,start:20,target:10,weeks:4,startDate:today};const a=planGoalFor(today);const b=planGoalFor(dateOffsetKey(21));state.settings.plan.enabled=false;return a===20&&b===10})(),"");
  /* 購入・ご褒美 */
  purchaseDateInput.value=today;purchaseAmountInput.value="600";document.getElementById("purchasePacks").value="1";
  addPurchase();
  add("購入記録で履歴+箱補充",state.settings.purchaseHistory.length===1&&state.settings.actualPackRemaining===35,
    "履歴="+state.settings.purchaseHistory.length+" 箱="+state.settings.actualPackRemaining);
  purchaseDateInput.value=dateOffsetKey(1);purchaseAmountInput.value="600";addPurchase();
  add("購入 未来日は記録しない",state.settings.purchaseHistory.length===1,"履歴="+state.settings.purchaseHistory.length);
  purchaseDateInput.value=today;purchaseAmountInput.value="-100";addPurchase();
  add("購入 負金額は記録しない",state.settings.purchaseHistory.length===1,"履歴="+state.settings.purchaseHistory.length);
  removePurchase(0);
  add("購入削除 確認キャンセルで消えない",state.settings.purchaseHistory.length===1,"confirm=false固定");
  rewardNameInput.value="テストご褒美";rewardAmountInput.value="3000";saveReward();
  add("ご褒美保存",state.settings.reward.name==="テストご褒美"&&state.settings.reward.amount===3000,"");
  rewardNameInput.value="";rewardAmountInput.value="-1";saveReward();
  add("ご褒美 異常入力で上書きしない",state.settings.reward.amount===3000,"");
  /* 我慢記録 */
  const urgesBefore=getToday().urges.length;
  logUrge("resisted");
  add("我慢できた記録",getToday().urges.length===urgesBefore+1&&getToday().urges[getToday().urges.length-1].outcome==="resisted","");
  /* 過去記録追加・未来拒否 */
  pendingContext={mode:"add",dayKey:today};selectedPlace="自宅";selectedTrigger="休憩";recordTime.value="23:59";
  const usedBefore=getToday().used.length;
  const futureResult=new Date().getHours()>=23&&new Date().getMinutes()>=59?null:consume();
  add("過去追加 未来時刻は拒否",futureResult===null||(futureResult===false&&getToday().used.length===usedBefore),futureResult===null?"23:59のため未測定":"used="+getToday().used.length);
  pendingContext=null;
  /* バックアップ復元 */
  const fakeFile=text=>({target:{files:[{text:async()=>text}],value:""}});
  const beforeWrong=JSON.stringify(state.days);
  await importBackup(fakeFile(JSON.stringify({app:"my-life",settings:{},days:{}})));
  add("復元 別アプリは拒否し不変",JSON.stringify(state.days)===beforeWrong,document.getElementById("backupStatus").textContent);
  await importBackup(fakeFile("{broken json"));
  add("復元 壊れたJSONは拒否し不変",JSON.stringify(state.days)===beforeWrong,"");
  await importBackup(fakeFile(JSON.stringify({app:"smoke-ticket",settings:{goal:9,packPrice:500,packSize:20,baselineCigarettes:15},days:{[today]:{goal:9,used:[{id:"a1",timestamp:new Date().toISOString(),place:"自宅",trigger:"食後"}],urges:[],completed:false}}})));
  add("復元 正常バックアップ反映",state.settings.goal===9&&state.days[today].used.length===1,"goal="+state.settings.goal+" used="+(state.days[today]||{}).used.length);
  const beforeBadDays=JSON.stringify(state.days);
  await importBackup(fakeFile(JSON.stringify({app:"smoke-ticket",settings:{goal:5},days:{[today]:{goal:5,used:[{timestamp:"x"}]}}})));
  add("復元 不正な記録は拒否し不変",JSON.stringify(state.days)===beforeBadDays,"");

  /* my-data手動バックアップ: fetch差し替えで送信内容・失敗時・自動なし・復元拒否を確認（実送信はしない） */
  {
   const __origFetch=window.fetch;
   const __prevKey=localStorage.getItem(CLOUD_KEY_STORAGE),__prevAt=localStorage.getItem(CLOUD_AT_STORAGE),__prevSize=localStorage.getItem(CLOUD_SIZE_STORAGE);
   localStorage.setItem(CLOUD_KEY_STORAGE,"audit-cloud-key");localStorage.removeItem(CLOUD_AT_STORAGE);localStorage.removeItem(CLOUD_SIZE_STORAGE);
   const __calls=[];
   window.fetch=async(url,opts)=>{__calls.push({url:String(url),opts});return opts&&opts.method==="PUT"?{ok:true,status:200,json:async()=>({content:{sha:"x"}})}:{ok:false,status:404,json:async()=>({})}};
   const __okSend=await cloudBackupNow(false);
   const __put=__calls.find(c=>c.opts&&c.opts.method==="PUT");
   const __sent=__put?cloudB64Dec(JSON.parse(__put.opts.body).content):"";
   renderCloudBackupStatus();
   add("my-dataへフルバックアップを送り鍵を含めず容量を記録する",__okSend&&__put&&__put.url.includes("my-data/contents/backup/smoke/latest.json")&&__sent.includes("smoke-ticket")&&!__sent.includes("audit-cloud-key")&&Number(localStorage.getItem(CLOUD_SIZE_STORAGE))===cloudBackupBytes(__sent)&&cloudBackupBytes(__sent)>0&&document.getElementById("cloudBackupStatus").textContent.includes("（"+cloudBackupSizeLabel(cloudBackupBytes(__sent))+"）")&&cloudBackupSizeLabel(512)==="512B"&&cloudBackupSizeLabel(36*1024)==="約36KB"&&cloudBackupSizeLabel(2*1024*1024)==="約2.0MB",__put?__put.url+" 容量="+cloudBackupSizeLabel(cloudBackupBytes(__sent)):"");
   const __beforeFail=JSON.stringify(state.days);const __atBefore=localStorage.getItem(CLOUD_AT_STORAGE);const __sizeBefore=localStorage.getItem(CLOUD_SIZE_STORAGE);
   window.fetch=async()=>{throw new Error("audit offline")};
   const __okFail=await cloudBackupNow(false);
   add("my-data送信失敗でも記録と最終送信日時・容量が壊れない",__okFail===false&&JSON.stringify(state.days)===__beforeFail&&localStorage.getItem(CLOUD_AT_STORAGE)===__atBefore&&localStorage.getItem(CLOUD_SIZE_STORAGE)===__sizeBefore,"");
   add("my-data自動バックアップの周期設定はない",!document.getElementById("cloudBackupCycle"),"手動のみ");
   add("my-data自動バックアップの時刻設定はない",!document.getElementById("cloudBackupHour"),"手動のみ");
   add("my-data自動送信の期限判定はない",typeof cloudBackupDue==="undefined","自動では送らない");
   const __beforeRestore=JSON.stringify(state.days);
   window.fetch=async()=>({ok:true,status:200,json:async()=>({content:cloudB64Enc(JSON.stringify({app:"my-life",settings:{},days:{}})),sha:"y"})});
   await cloudRestore();
   add("my-data復元で別アプリの内容は止まり記録が変わらない",JSON.stringify(state.days)===__beforeRestore,document.getElementById("cloudBackupStatus").textContent);
   window.fetch=__origFetch;
   if(__prevKey===null)localStorage.removeItem(CLOUD_KEY_STORAGE);else localStorage.setItem(CLOUD_KEY_STORAGE,__prevKey);
   if(__prevAt===null)localStorage.removeItem(CLOUD_AT_STORAGE);else localStorage.setItem(CLOUD_AT_STORAGE,__prevAt);
   if(__prevSize===null)localStorage.removeItem(CLOUD_SIZE_STORAGE);else localStorage.setItem(CLOUD_SIZE_STORAGE,__prevSize);
  }
  hideSheets();
  /* ホーム展開式: 初期は閉じる・開閉を覚える（監査前の状態へ戻す） */
  {
   const __prevMenu=(()=>{try{return localStorage.getItem(HOME_MENU_STORAGE)}catch(e){return null}})();
   showSettingsView(false);showPage("home");
   try{localStorage.removeItem(HOME_MENU_STORAGE)}catch(e){}
   homeMenuIsOpen=readHomeMenuOpen();applyHomeMenu();
   const __toggle=document.getElementById("homeMenuToggle"),__tiles=document.getElementById("homeTiles");
   add("ホーム メニューは初期は閉じている",__tiles.hidden===true&&__toggle.getAttribute("aria-expanded")==="false","");
   __toggle.click();
   const __opened=!__tiles.hidden&&__toggle.getAttribute("aria-expanded")==="true"&&localStorage.getItem(HOME_MENU_STORAGE)==="1";
   __toggle.click();
   add("ホーム メニューの開閉を覚える",__opened&&__tiles.hidden===true&&__toggle.getAttribute("aria-expanded")==="false"&&localStorage.getItem(HOME_MENU_STORAGE)==="0","");
   try{if(__prevMenu===null)localStorage.removeItem(HOME_MENU_STORAGE);else localStorage.setItem(HOME_MENU_STORAGE,__prevMenu)}catch(e){}
   homeMenuIsOpen=readHomeMenuOpen();applyHomeMenu();
  }
  /* 自動更新 */
  const savedNewVer=__newVer,savedStub=__reloadStub,savedCount=__reloadCount;
  __reloadStub=true;__reloadCount=0;__newVer="v9.9.9";
  hideSheets();showSettingsView(false);showPage("home");
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  add("自動更新 監査中はしない",maybeAutoUpdate()===false&&__reloadCount===0,updateReloadBlockedReason());
  __auditRunning=false;
  contextModal.hidden=false;
  add("自動更新 シート表示中はしない",maybeAutoUpdate()===false&&__reloadCount===0,updateReloadBlockedReason());
  contextModal.hidden=true;
  __confirmOpen=true;
  add("自動更新 確認中はしない",maybeAutoUpdate()===false&&__reloadCount===0,updateReloadBlockedReason());
  __confirmOpen=false;
  const goalEl=document.getElementById("goalInput");goalEl.focus();
  add("自動更新 入力中はしない",maybeAutoUpdate()===false&&__reloadCount===0,updateReloadBlockedReason());
  goalEl.blur();
  const hiddenDesc=Object.getOwnPropertyDescriptor(Document.prototype,"hidden");
  try{Object.defineProperty(document,"hidden",{configurable:true,get:()=>true})}catch(e){}
  add("自動更新 画面非表示ではしない",maybeAutoUpdate()===false&&__reloadCount===0,updateReloadBlockedReason());
  try{delete document.hidden}catch(e){}
  add("自動更新 安全になったらすぐ更新",maybeAutoUpdate()===true&&__reloadCount===1,"reload="+__reloadCount);
  add("自動更新 同じ版では更新しない",onNewVersionFound(APP_VERSION)===false,"");
  /* 下書き保持 */
  const rewardEl=document.getElementById("rewardName");
  rewardEl.value="下書きテスト";
  const snapOk=snapshotDraft();
  rewardEl.value="";
  const restoreOk=restoreDraft();
  add("下書き 入力途中が更新後も残る",snapOk&&restoreOk&&rewardEl.value==="下書きテスト","value="+rewardEl.value);
  __newVer=savedNewVer;__reloadStub=savedStub;__reloadCount=savedCount;
  __auditRunning=true;
  const refreshBtn=document.getElementById("refreshButton");
  if(refreshBtn&&!__newVer)refreshBtn.textContent="更新";
  sections.push({title:"実動作チェック",rows:real});
 }catch(e){
  sections.push({title:"実行エラー",rows:[{name:"監査実行",ok:false,detail:String(e&&e.message||e)}]});
 }finally{
  clearInterval(__progTimer);
  window.confirm=prevConfirm;window.alert=prevAlert;window.prompt=prevPrompt;
  try{const t=document.getElementById("toast");if(t)t.classList.remove("show");clearTimeout(toastTimer)}catch(e){}
  state=realState;
  try{if(realRaw===null)localStorage.removeItem(STORAGE_KEY);else localStorage.setItem(STORAGE_KEY,realRaw)}catch(e){}
  try{render();renderSettings()}catch(e){}
  ["contextModal","dayDetailModal","cravingModal","setupModal","backupNotice"].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});
  document.body.classList.remove("game-lock");
  document.querySelector("main.app-shell:not(.subpage-shell)").style.display=prevSettings?"none":"block";
  document.getElementById("singleSettingsView").classList.toggle("active",prevSettings);
  if(!prevSettings)showPage(prevPage==="audit"?"audit":prevPage);
  if(prevItem)showItem(prevItem);
  __auditRunning=false;
  if(runBtn)runBtn.disabled=false;
 }
 const hashAfter=auditHash(JSON.stringify(state));
 const dataRow={name:"本物データ不変",ok:hashAfter===realHash&&state===realState,detail:"hash "+realHash+" -> "+hashAfter};
 const realSection=sections.find(s=>s.title==="実動作チェック");
 if(realSection)realSection.rows.push(dataRow);else sections.push({title:"実動作チェック",rows:[dataRow]});
 /* ダイアログ残存 */
 const toastEl=document.getElementById("toast");
 const popEl=document.getElementById("updatePopup");
 const residual=[];
 if(toastEl&&toastEl.classList.contains("show"))residual.push("トースト表示中");
 const bn=document.getElementById("backupNotice");
 if(bn&&!bn.hidden)residual.push("バックアップ通知表示中");
 if(popEl&&popEl.innerHTML.trim())residual.push("更新ポップアップ残存");
 sections.push({title:"ダイアログ残存",rows:[{name:"監査中に止めたダイアログ・終了後に残存なし",
  ok:residual.length===0,
  detail:"止めた件数"+(__auditSuppressedDialogs-suppressedBefore)+"件"+(residual.length?" / 残存: "+residual.join("、"):"、残存なし")}]});
 /* 件数基準 */
 const countRows=[];
 const mechCount=(sections.find(s=>s.title.startsWith("機械"))||{rows:[]}).rows.length;
 const realCount=realSection?realSection.rows.length:0;
 const staticCount=(sections.find(s=>s.title==="静的検査")||{rows:[]}).rows.length;
 countRows.push({name:"件数基準（smoke固有）",ok:mechCount>=SMOKE_AUDIT_COUNTS.mechScreens&&realCount>=SMOKE_AUDIT_COUNTS.real&&staticCount>=SMOKE_AUDIT_COUNTS.static,
  detail:"機械"+mechCount+"/"+SMOKE_AUDIT_COUNTS.mechScreens+"画面 実動作"+realCount+"/"+SMOKE_AUDIT_COUNTS.real+" 静的"+staticCount+"/"+SMOKE_AUDIT_COUNTS.static});
 sections.push({title:"件数",rows:countRows});
 let pass=0,fail=0;const failLines=[];
 for(const s of sections)for(const r of s.rows){if(r.ok)pass++;else{fail++;failLines.push("["+s.title+"] "+r.name+" "+r.detail)}}
 const prevFp=(()=>{try{return localStorage.getItem(STORAGE_KEY+"-audit-criteria-fingerprint")}catch(e){return null}})();
 const fpNow=auditCriteriaFingerprint();
 try{localStorage.setItem(STORAGE_KEY+"-audit-criteria-fingerprint",fpNow)}catch(e){}
 const lines=[
  "自動監査結果（SMOKE TICKET）",
  "検査日時："+new Date().toLocaleString("ja-JP"),
  "バージョン："+APP_VERSION,
  "監査基準指紋："+fpNow+"（想定 "+AUDIT_CRITERIA_FINGERPRINT_EXPECTED+"）"+(prevFp&&prevFp!==fpNow?" ※基準が変わった（前回 "+prevFp+" → 今回 "+fpNow+"）":""),
  "監査基準：コントラスト"+AUDIT_CRITERIA.contrastText+"/"+AUDIT_CRITERIA.contrastLarge+"・タップ"+AUDIT_CRITERIA.tapMin+"px・文字"+AUDIT_CRITERIA.fontMin+"px・カード間隔"+AUDIT_CRITERIA.cardGapMin+"〜"+AUDIT_CRITERIA.cardGapMax+"px（MY LIFE共通）",
  "件数・Lint基準はsmoke-app固有に別持ち（MY LIFEの件数は他アプリの機能件数のため）",
  "折り返し判定是正：短い文字は要素の高さ（タップ44px・主ボタン50px等）では判定せず、短いラベル1つの行数で判定する（Rangeの行矩形、取れない環境では幅と高さの比）。横書き1行は高さが大きくてもFAILにせず、短いラベルが2行以上に折れる場合と縦書きだけFAILにする。許容範囲の拡大ではなく判定精度の是正で、基準指紋は不変",
  "結果：合格"+pass+"件 / FAIL"+fail+"件 / WARN"+warns.length+"件",
  ...(failLines.length?["","FAIL一覧",...failLines]:[]),
  ...(warns.length?["","WARN一覧",...[...new Set(warns)]]:[]),
  "","例外（理由付き）",...AUDIT_EXCEPTIONS.map(x=>"・"+x)
 ];
 for(const s of sections){
  lines.push("","【"+s.title+"】");
  for(const r of s.rows)lines.push((r.ok?"OK ":"FAIL ")+r.name+(r.detail?" — "+r.detail:""));
 }
 __auditLastText=lines.join("\n");
 try{localStorage.setItem(STORAGE_KEY+"-audit-last-text",__auditLastText)}catch(e){}
 if(resultEl)resultEl.textContent=__auditLastText;
 setAuditProgress(100);
 if(status)status.textContent="合格"+pass+"件 / FAIL"+fail+"件";
 if(__newVer)setTimeout(maybeAutoUpdate,0);
 return __auditLastText;
}
function auditCopyResult(){
 const text=__auditLastText||(()=>{try{return localStorage.getItem(STORAGE_KEY+"-audit-last-text")||""}catch(e){return ""}})();
 const status=document.getElementById("auditStatus");
 if(!text){if(status)status.textContent="先に自動監査フル開始を押してください";return false}
 const done=()=>{if(status)status.textContent="結果をコピーしました"};
 if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(done,()=>{fallbackCopy()})}
 else fallbackCopy();
 function fallbackCopy(){
  const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();
  try{document.execCommand("copy");done()}catch(e){if(status)status.textContent="コピーできませんでした。結果を長押しで選んでください"}
  ta.remove();
 }
 return true;
}
document.getElementById("auditRunButton").addEventListener("click",()=>{runSmokeAudit()});
document.getElementById("auditCopyButton").addEventListener("click",auditCopyResult);
document.getElementById("auditCriteriaLine").textContent="基準指紋 "+auditCriteriaFingerprint()+"（想定 "+AUDIT_CRITERIA_FINGERPRINT_EXPECTED+"・MY LIFE共通）";
try{const last=localStorage.getItem(STORAGE_KEY+"-audit-last-text");if(last){__auditLastText=last;document.getElementById("auditResult").textContent=last}}catch(e){}
setTimeout(checkNewVersion,1500);setInterval(checkNewVersion,15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkNewVersion()});
document.addEventListener("focusout",()=>{if(__newVer)setTimeout(maybeAutoUpdate,0)});
window.SmokeAudit={runSmokeAudit,auditCriteriaFingerprint,maybeAutoUpdate,onNewVersionFound,updateReloadBlockedReason,snapshotDraft,restoreDraft,APP_VERSION};

render();
renderSettings();
showPage('home');
checkUpdateResult();
restoreDraft();
if (!hasBasicTobaccoData()) openInitialSetup();
else if (!hasTimeSettings()) forceTimeSettings();
else openHashDestination();


