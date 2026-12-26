'use strict';

var DB = window.QUIZ_DATA;
var ALL_Q = DB.questions;
var QMAP = {};
ALL_Q.forEach(function (q) { QMAP[q.id] = q; });
var QUIZ_BY_ID = {};
DB.quizzes.forEach(function (z) { QUIZ_BY_ID[z.id] = z; });

var TYPE_LBL = { single: '单选题', multi: '多选题', judge: '判断题', essay: '简答题' };
var MODE_LBL = { quiz: '随堂练习', random: '随机练习', wrong: '错题练习', fav: '收藏练习', essay: '简答题练习', exam: '模拟考试', recite: '背题模式' };
var STORE_KEY = 'iot_quiz_v1';

var IC_PATHS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  star: '<path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9z"/>',
  starFill: '<path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9z" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  bookOpen: '<path d="M2 4.5h6a4 4 0 0 1 4 4V20a3 3 0 0 0-3-3H2z"/><path d="M22 4.5h-6a4 4 0 0 0-4 4V20a3 3 0 0 1 3-3h7z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-4.9"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
  warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3h.01"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4.5V11h-6.5"/>',
  edit: '<path d="M4 20h4l10.5-10.5-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  searchDoc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'
};

function icon(name, size) {
  var s = size || 18;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC_PATHS[name] || '') + '</svg>';
}

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }

function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  var m = Math.floor(sec / 60), s = sec % 60;
  return pad2(m) + ':' + pad2(s);
}

function fmtDateTime(ts) {
  var d = new Date(ts);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function pct(a, b) { return b > 0 ? Math.round(a / b * 100) : 0; }

function qn(id) {
  var n = parseInt(String(id).replace(/\D/g, ''), 10);
  return isNaN(n) ? 0 : n;
}

function emptyStore() {
  return { wrong: {}, fav: {}, answered: {}, quizPos: {}, theme: 'light' };
}

function loadStore() {
  var d = emptyStore();
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var p = JSON.parse(raw) || {};
      if (p.wrong && typeof p.wrong === 'object') d.wrong = p.wrong;
      if (p.fav && typeof p.fav === 'object') d.fav = p.fav;
      if (p.answered && typeof p.answered === 'object') d.answered = p.answered;
      if (p.quizPos && typeof p.quizPos === 'object') d.quizPos = p.quizPos;
      if (p.theme === 'dark') d.theme = 'dark';
    }
  } catch (e) {}
  return d;
}

var store = loadStore();

function saveStore() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
}

var S = {
  view: 'home',
  session: null,
  overlay: false,
  lastResult: null,
  detailId: null,
  detailFrom: 'library',
  lib: { q: '', type: 'all', topic: 'all', quiz: 'all', favOnly: false },
  timerId: null
};

function applyTheme() {
  document.documentElement.setAttribute('data-theme', store.theme === 'dark' ? 'dark' : 'light');
  var btn = document.getElementById('themeBtn');
  if (btn) btn.title = store.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
}

function toggleTheme() {
  store.theme = store.theme === 'dark' ? 'light' : 'dark';
  saveStore();
  applyTheme();
}

var toastTimer = null;
function showToast(msg) {
  var t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2000);
}

function gradeQ(q, picked) {
  if (!q || q.type === 'essay') return null;
  if (q.type === 'judge') return picked && picked.length ? picked[0] === q.answer : false;
  var mine = (picked || []).slice().sort().join('');
  var cor = String(q.answer || '').split('').sort().join('');
  return mine === cor;
}

function answerText(q, picked) {
  if (!picked || !picked.length) return '未作答';
  if (q.type === 'judge') return picked[0];
  return picked.slice().sort().join('');
}

function applyResult(q, ok) {
  var now = Date.now();
  store.answered[q.id] = { ok: !!ok, ts: now };
  if (ok) {
    delete store.wrong[q.id];
  } else {
    var prev = store.wrong[q.id];
    store.wrong[q.id] = { ts: now, count: (prev && prev.count ? prev.count : 0) + 1 };
  }
}

function resultWrongIds(r) {
  var out = [];
  if (!r) return out;
  r.ids.forEach(function (id) {
    var q = QMAP[id];
    if (!q) return;
    var a = r.answers[id];
    if (q.type === 'essay') {
      if (a && a.ok === false) out.push(id);
    } else if (!a || !a.submitted || !a.ok) {
      out.push(id);
    }
  });
  return out;
}
