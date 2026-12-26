'use strict';

function curQ() {
  var s = S.session;
  if (!s) return null;
  return QMAP[s.ids[s.pos]] || null;
}

function ansOf(qid) {
  var s = S.session;
  if (!s.answers[qid]) s.answers[qid] = { picked: [], text: '', submitted: false, ok: null };
  return s.answers[qid];
}

function isExamLive(s) {
  return !!s && s.mode === 'exam' && !s.reviewing;
}

function persistQuizPos() {
  var s = S.session;
  if (!s || s.reviewing) return;
  if (s.mode !== 'quiz' || !s.quizId) return;
  store.quizPos[s.quizId] = s.pos;
  saveStore();
}

function stopTimer() {
  if (S.timerId) { clearInterval(S.timerId); S.timerId = null; }
}

function tickExamTimer() {
  var s = S.session;
  if (!s || !s.exam || !isExamLive(s)) { stopTimer(); return; }
  var left = Math.max(0, Math.ceil((s.exam.endAt - Date.now()) / 1000));
  s.exam.left = left;
  var el = document.getElementById('timerText');
  var box = document.getElementById('examTimer');
  if (el) el.textContent = fmtClock(left);
  if (box) {
    if (left <= 60) box.classList.add('low'); else box.classList.remove('low');
  }
  if (left <= 0 && !s.exam.finishing) {
    s.exam.finishing = true;
    stopTimer();
    showToast('考试时间到，已自动交卷');
    finishExam(true);
  }
}

function startExamTimer() {
  stopTimer();
  tickExamTimer();
  if (S.session && S.session.exam && !S.session.exam.finishing) {
    S.timerId = setInterval(tickExamTimer, 500);
  }
}

function startSession(opts) {
  stopTimer();
  var now = Date.now();
  var ids = (opts.ids || []).slice();
  if (!ids.length) { showToast('没有可练习的题目'); return; }
  var s = {
    mode: opts.mode || 'random',
    title: opts.title || '练习',
    quizId: opts.quizId || null,
    ids: ids,
    answers: {},
    pos: Math.max(0, Math.min(opts.startPos || 0, ids.length - 1)),
    reviewing: false,
    exam: null,
    createdAt: now
  };
  if (s.mode === 'exam') {
    s.exam = { endAt: now + ids.length * 60000, left: ids.length * 60, finishing: false };
  }
  S.session = s;
  S.view = 'session';
  S.overlay = false;
  persistQuizPos();
  renderView();
  if (s.exam) startExamTimer();
}

function startQuiz(quizId, resume) {
  var z = QUIZ_BY_ID[quizId];
  if (!z || !z.questions.length) return;
  var start = 0;
  if (resume) {
    var sp = store.quizPos[quizId];
    if (typeof sp === 'number' && sp > 0 && sp < z.questions.length) start = sp;
  }
  startSession({ mode: 'quiz', title: z.title, quizId: quizId, ids: z.questions, startPos: start });
}

var RANDOM_PRACTICE_COMPOSE = { single: 40, multi: 20, judge: 40 };
var RANDOM_EXAM_COMPOSE = { single: 40, multi: 20, judge: 40, essay: 4 };
var ESSAY_PRACTICE_TOTAL = 4;

function sumCompose(compose) {
  var n = 0;
  Object.keys(compose).forEach(function (k) { n += compose[k]; });
  return n;
}

var RANDOM_PRACTICE_TOTAL = sumCompose(RANDOM_PRACTICE_COMPOSE);
var RANDOM_EXAM_TOTAL = sumCompose(RANDOM_EXAM_COMPOSE);

function fairSpread(total, keys, capOf) {
  var counts = {};
  keys.forEach(function (k) { counts[k] = 0; });
  for (var n = 0; n < total; n++) {
    var min = Infinity, cands = [];
    keys.forEach(function (k) {
      if (counts[k] >= capOf(k)) return;
      if (counts[k] < min) { min = counts[k]; cands = [k]; }
      else if (counts[k] === min) cands.push(k);
    });
    if (!cands.length) return null;
    counts[cands[Math.floor(Math.random() * cands.length)]]++;
  }
  return counts;
}

function allocateByQuiz(compose) {
  var quizzes = DB.quizzes;
  var types = Object.keys(compose);
  var pools = [], avail = [];
  quizzes.forEach(function (z) {
    var byType = {};
    types.forEach(function (t) { byType[t] = []; });
    (z.questions || []).forEach(function (id) {
      var q = QMAP[id];
      if (q && byType[q.type]) byType[q.type].push(id);
    });
    var a = {};
    types.forEach(function (t) { a[t] = byType[t].length; });
    pools.push(byType);
    avail.push(a);
  });
  var quotas = {}, total = 0;
  types.forEach(function (t) {
    var n = 0;
    avail.forEach(function (a) { n += a[t]; });
    quotas[t] = Math.min(compose[t], n);
    total += quotas[t];
  });
  if (!total) return null;
  var activeTypes = types.filter(function (t) { return quotas[t] > 0; });
  var keys = quizzes.map(function (_, i) { return i; });
  var x = [];
  keys.forEach(function (qi) {
    x[qi] = {};
    activeTypes.forEach(function (t) { x[qi][t] = 0; });
  });
  var failed = false;
  activeTypes.forEach(function (t) {
    var eligible = keys.filter(function (qi) { return avail[qi][t] > 0; });
    var dist = fairSpread(quotas[t], eligible, function (qi) { return avail[qi][t]; });
    if (!dist) { failed = true; return; }
    eligible.forEach(function (qi) { x[qi][t] = dist[qi]; });
  });
  if (failed) return null;
  var targets = fairSpread(total, keys, function (qi) {
    var c = 0;
    activeTypes.forEach(function (t) { c += avail[qi][t]; });
    return c;
  });
  if (!targets) return null;
  for (var step = 0; step < total * 2; step++) {
    var over = [], under = [];
    keys.forEach(function (qi) {
      var c = 0;
      activeTypes.forEach(function (t) { c += x[qi][t]; });
      if (c > targets[qi]) over.push(qi);
      else if (c < targets[qi]) under.push(qi);
    });
    if (!over.length || !under.length) break;
    var moves = [];
    over.forEach(function (o) {
      under.forEach(function (u) {
        activeTypes.forEach(function (t) {
          if (x[o][t] > 0 && x[u][t] < avail[u][t]) moves.push([o, u, t]);
        });
      });
    });
    if (!moves.length) return null;
    var mv = moves[Math.floor(Math.random() * moves.length)];
    x[mv[0]][mv[2]]--;
    x[mv[1]][mv[2]]++;
  }
  var balanced = keys.every(function (qi) {
    var c = 0;
    activeTypes.forEach(function (t) { c += x[qi][t]; });
    return c === targets[qi];
  });
  if (!balanced) return null;
  var out = {};
  activeTypes.forEach(function (t) { out[t] = []; });
  keys.forEach(function (qi) {
    activeTypes.forEach(function (t) {
      var k = x[qi][t];
      if (!k) return;
      shuffle(pools[qi][t]).slice(0, k).forEach(function (id) { out[t].push(id); });
    });
  });
  return out;
}

function pickByCompose(compose) {
  var byType = allocateByQuiz(compose);
  if (byType) return byType;
  var out = {};
  Object.keys(compose).forEach(function (t) {
    var pool = ALL_Q.filter(function (q) { return q.type === t; }).map(function (q) { return q.id; });
    out[t] = shuffle(pool).slice(0, compose[t]);
  });
  return out;
}

function buildRandomPracticeIds() {
  var byType = pickByCompose(RANDOM_PRACTICE_COMPOSE);
  var ids = [];
  Object.keys(RANDOM_PRACTICE_COMPOSE).forEach(function (t) {
    ids = ids.concat(byType[t] || []);
  });
  return shuffle(ids);
}

function startRandomPractice() {
  var ids = buildRandomPracticeIds();
  if (!ids.length) { showToast('题库中暂无单选题、多选题或判断题'); return; }
  startSession({ mode: 'random', title: '随机练习 · ' + ids.length + ' 题', ids: ids });
}

function startEssayPractice() {
  var byType = pickByCompose({ essay: ESSAY_PRACTICE_TOTAL });
  var ids = shuffle(byType.essay || []);
  if (!ids.length) { showToast('题库中暂无简答题'); return; }
  startSession({ mode: 'essay', title: '简答题练习 · ' + ids.length + ' 题', ids: ids });
}

function startWrongPractice() {
  var ids = Object.keys(store.wrong).filter(function (id) { return !!QMAP[id]; })
    .sort(function (a, b) { return (store.wrong[a].ts || 0) - (store.wrong[b].ts || 0); });
  if (!ids.length) { showToast('错题本还是空的，先去练习吧'); return; }
  startSession({ mode: 'wrong', title: '错题本练习 · ' + ids.length + ' 题', ids: ids });
}

function startFavPractice() {
  var ids = Object.keys(store.fav).filter(function (id) { return !!QMAP[id]; })
    .sort(function (a, b) { return (store.fav[a] || 0) - (store.fav[b] || 0); });
  if (!ids.length) { showToast('还没有收藏题目，点击题目旁的星标即可收藏'); return; }
  startSession({ mode: 'fav', title: '收藏练习 · ' + ids.length + ' 题', ids: ids });
}

function startReciteQuiz(quizId) {
  var z = QUIZ_BY_ID[quizId];
  if (!z) return;
  startSession({ mode: 'recite', title: '背题 · ' + z.title, ids: z.questions });
}

function startReciteAll() {
  startSession({ mode: 'recite', title: '全库背题 · ' + ALL_Q.length + ' 题', ids: ALL_Q.map(function (q) { return q.id; }) });
}

function startExamQuiz(quizId) {
  var z = QUIZ_BY_ID[quizId];
  if (!z) return;
  startSession({ mode: 'exam', title: '模拟考试 · ' + z.title, quizId: quizId, ids: z.questions });
}

function startRandomExam() {
  var byType = pickByCompose(RANDOM_EXAM_COMPOSE);
  var ids = [];
  Object.keys(RANDOM_EXAM_COMPOSE).forEach(function (t) {
    ids = ids.concat(shuffle(byType[t] || []));
  });
  if (!ids.length) { showToast('题库中暂无题目'); return; }
  startSession({ mode: 'exam', title: '随机模拟考试 · ' + ids.length + ' 题', ids: ids });
}

function startSinglePractice(qid) {
  var q = QMAP[qid];
  if (!q) return;
  startSession({ mode: 'random', title: '单题练习 · 第 ' + qn(q.id) + ' 题', ids: [qid] });
}

function sortPicked(q, picked) {
  var order = (q.options || []).map(function (o) { return o.key; });
  return picked.slice().sort(function (a, b) {
    var ia = order.indexOf(a), ib = order.indexOf(b);
    if (ia < 0) ia = 99; if (ib < 0) ib = 99;
    return ia - ib;
  });
}

function pickOption(key) {
  var s = S.session;
  if (!s || s.reviewing || s.mode === 'recite') return;
  var q = curQ();
  if (!q || q.type === 'essay') return;
  var a = ansOf(q.id);
  if (isExamLive(s)) {
    if (q.type === 'multi') {
      var i = a.picked.indexOf(key);
      if (i >= 0) a.picked.splice(i, 1); else a.picked.push(key);
      a.picked = sortPicked(q, a.picked);
    } else {
      a.picked = [key];
    }
    render();
    return;
  }
  if (a.submitted) return;
  if (q.type === 'multi') {
    var j = a.picked.indexOf(key);
    if (j >= 0) a.picked.splice(j, 1); else a.picked.push(key);
    a.picked = sortPicked(q, a.picked);
  } else {
    a.picked = [key];
  }
  render();
}

function submitCurrent() {
  var s = S.session;
  if (!s || s.reviewing || s.mode === 'recite' || isExamLive(s)) return;
  var q = curQ();
  if (!q) return;
  if (q.type === 'essay') { revealEssay(); return; }
  var a = ansOf(q.id);
  if (a.submitted) return;
  if (!a.picked.length) { showToast('请先选择答案'); return; }
  a.submitted = true;
  a.ok = gradeQ(q, a.picked);
  applyResult(q, a.ok);
  saveStore();
  render();
}

function revealEssay() {
  var s = S.session;
  if (!s || s.reviewing || s.mode === 'recite' || isExamLive(s)) return;
  var q = curQ();
  if (!q || q.type !== 'essay') return;
  var a = ansOf(q.id);
  if (a.submitted) return;
  var ta = document.getElementById('essayInput');
  if (ta) a.text = ta.value;
  a.submitted = true;
  a.ok = null;
  render();
}

function markEssay(ok) {
  var s = S.session;
  if (!s || s.reviewing || s.mode === 'recite' || isExamLive(s)) return;
  var q = curQ();
  if (!q || q.type !== 'essay') return;
  var a = ansOf(q.id);
  if (!a.submitted || a.ok === true || a.ok === false) return;
  a.ok = !!ok;
  applyResult(q, a.ok);
  saveStore();
  render();
}

function goTo(i) {
  var s = S.session;
  if (!s) return;
  i = parseInt(i, 10);
  if (isNaN(i)) return;
  s.pos = Math.max(0, Math.min(s.ids.length - 1, i));
  S.overlay = false;
  persistQuizPos();
  renderView();
}

function prevQ() {
  var s = S.session;
  if (!s || s.pos <= 0) return;
  s.pos -= 1;
  persistQuizPos();
  renderView();
}

function nextQ() {
  var s = S.session;
  if (!s) return;
  if (s.pos < s.ids.length - 1) {
    s.pos += 1;
    persistQuizPos();
    renderView();
    return;
  }
  if (s.reviewing) { backToResult(); return; }
  if (s.mode === 'recite') { finishRecite(); return; }
  if (isExamLive(s)) { showToast('已经是最后一题，请检查后交卷'); return; }
  var q = curQ();
  var a = q ? s.answers[q.id] : null;
  var done = q && a && (q.type === 'essay' ? (a.ok === true || a.ok === false) : !!a.submitted);
  if (!done) { showToast('请先完成当前题目，或点击右上角“结束练习”'); return; }
  finishPractice();
}

function finishRecite() {
  stopTimer();
  S.session = null;
  S.overlay = false;
  S.view = 'home';
  renderView();
  showToast('背题完成');
}

function buildResult(s, isExam) {
  var correct = 0, wrong = 0, unanswered = 0, essayCount = 0, essayCorrect = 0, essayWrong = 0, objectiveTotal = 0;
  s.ids.forEach(function (id) {
    var q = QMAP[id];
    if (!q) return;
    var a = s.answers[id];
    if (q.type === 'essay') {
      essayCount++;
      if (a && a.ok === true) essayCorrect++;
      else if (a && a.ok === false) essayWrong++;
      return;
    }
    objectiveTotal++;
    if (a && a.submitted && a.picked && a.picked.length) {
      if (a.ok) correct++; else wrong++;
    } else {
      unanswered++;
    }
  });
  var score = objectiveTotal ? Math.round(correct / objectiveTotal * 100)
    : (essayCount ? Math.round(essayCorrect / essayCount * 100) : 0);
  return {
    mode: s.mode, quizId: s.quizId, title: s.title, ids: s.ids.slice(),
    answers: JSON.parse(JSON.stringify(s.answers)),
    correct: correct, wrong: wrong, unanswered: unanswered,
    essayCount: essayCount, essayCorrect: essayCorrect, essayWrong: essayWrong,
    objectiveTotal: objectiveTotal, score: score, ts: Date.now(), exam: !!isExam
  };
}

function finishPractice() {
  var s = S.session;
  if (!s || s.reviewing || s.mode === 'exam' || s.mode === 'recite') return;
  stopTimer();
  var r = buildResult(s, false);
  if (s.mode === 'quiz' && s.quizId) {
    delete store.quizPos[s.quizId];
    saveStore();
  }
  S.lastResult = r;
  S.session = null;
  S.overlay = false;
  S.view = 'result';
  renderView();
}

function finishExam(auto) {
  var s = S.session;
  if (!s || s.mode !== 'exam' || s.reviewing || !s.exam) return;
  if (s.exam.finishing && !auto) return;
  s.exam.finishing = true;
  stopTimer();
  var now = Date.now();
  s.ids.forEach(function (id) {
    var q = QMAP[id];
    if (!q) return;
    var a = ansOf(id);
    if (q.type === 'essay') {
      a.submitted = true;
      return;
    }
    a.submitted = true;
    if (a.picked && a.picked.length) {
      a.ok = gradeQ(q, a.picked);
    } else {
      a.ok = false;
    }
    applyResult(q, a.ok);
  });
  saveStore();
  var r = buildResult(s, true);
  r.duration = Math.round((now - s.createdAt) / 1000);
  S.lastResult = r;
  S.session = null;
  S.overlay = false;
  S.view = 'result';
  renderView();
}

function requestFinish() {
  var s = S.session;
  if (!s || s.reviewing) return;
  if (s.mode === 'recite') {
    if (!confirm('确定结束背题吗？')) return;
    finishRecite();
    return;
  }
  if (isExamLive(s)) {
    var left = 0;
    s.ids.forEach(function (id) {
      var q = QMAP[id], a = s.answers[id];
      if (!q) return;
      if (q.type === 'essay') {
        if (!a || !a.text || !String(a.text).trim()) left++;
      } else if (!a || !a.picked || !a.picked.length) {
        left++;
      }
    });
    var msg = left > 0 ? '还有 ' + left + ' 题未作答，未作答的客观题将计为错误。确定交卷吗？' : '确定交卷并查看成绩吗？';
    if (!confirm(msg)) return;
    finishExam(false);
    return;
  }
  var un = 0, total = s.ids.length, done = 0;
  s.ids.forEach(function (id) {
    var q = QMAP[id], a = s.answers[id];
    if (!q) return;
    if (a && (a.submitted || (a.picked && a.picked.length))) done++; else un++;
  });
  var msg2 = done === 0
    ? '还没有作答，确定结束本次练习吗？'
    : '已作答 ' + done + ' / ' + total + ' 题' + (un ? '，还有 ' + un + ' 题未完成（未作答不会加入错题本）' : '') + '。确定结束并查看结果吗？';
  if (!confirm(msg2)) return;
  finishPractice();
}

function hasSessionWork(s) {
  if (!s) return false;
  return Object.keys(s.answers).some(function (k) {
    var a = s.answers[k];
    return a && ((a.picked && a.picked.length) || a.submitted || (a.text && String(a.text).trim()));
  });
}

function exitSession() {
  var s = S.session;
  if (!s) { navTo('home'); return; }
  if (s.reviewing) { backToResult(); return; }
  if (hasSessionWork(s)) {
    var tip = s.mode === 'exam' ? '确定退出模拟考试吗？本次作答不会保存。'
      : (s.mode === 'quiz' ? '确定退出本次练习吗？随堂练习会保留当前题号。' : '确定退出本次练习吗？本次未完成的作答不会保存。');
    if (!confirm(tip)) return;
  }
  stopTimer();
  S.session = null;
  S.overlay = false;
  S.view = 'home';
  renderView();
}

function navTo(view) {
  if (S.view === 'session' && S.session && !S.session.reviewing && hasSessionWork(S.session)) {
    var tip = S.session.mode === 'exam' ? '确定离开模拟考试吗？本次作答不会保存。'
      : (S.session.mode === 'quiz' ? '确定离开当前练习吗？随堂练习会保留当前题号。' : '确定离开当前练习吗？未完成的作答不会保存。');
    if (!confirm(tip)) return;
  }
  stopTimer();
  S.session = null;
  S.overlay = false;
  S.view = view;
  renderView();
}

function reviewFromResult(pos) {
  var r = S.lastResult;
  if (!r) return;
  stopTimer();
  S.session = {
    mode: r.mode, title: r.title, quizId: r.quizId,
    ids: r.ids.slice(), answers: JSON.parse(JSON.stringify(r.answers)),
    pos: Math.max(0, Math.min(r.ids.length - 1, pos || 0)),
    reviewing: true, exam: null, createdAt: r.ts
  };
  S.overlay = false;
  S.view = 'session';
  renderView();
}

function backToResult() {
  S.session = null;
  S.overlay = false;
  if (S.lastResult) { S.view = 'result'; renderView(); } else navTo('home');
}

function retryLast() {
  var r = S.lastResult;
  if (!r) return;
  if (r.mode === 'exam') {
    startSession({ mode: 'exam', title: r.title, quizId: r.quizId, ids: r.ids });
  } else {
    startSession({ mode: r.mode, title: r.title, quizId: r.mode === 'quiz' ? r.quizId : null, ids: r.ids });
  }
}

function retryWrongFromResult() {
  var r = S.lastResult;
  if (!r) return;
  var ids = resultWrongIds(r);
  if (!ids.length) { showToast('没有需要重练的错题'); return; }
  startSession({ mode: 'wrong', title: '错题重练 · ' + ids.length + ' 题', ids: ids });
}

function toggleFav(qid) {
  if (!QMAP[qid]) return;
  var added = false;
  if (store.fav[qid]) {
    delete store.fav[qid];
    showToast('已取消收藏');
  } else {
    store.fav[qid] = Date.now();
    added = true;
    showToast('已加入收藏');
  }
  saveStore();
  if (S.view === 'library') {
    updateLibList();
    var fb = document.querySelector('[data-act="lib-fav-toggle"]');
    if (fb) {
      fb.className = 'btn btn-sm ' + (S.lib.favOnly ? 'btn-soft' : 'btn-ghost');
      fb.innerHTML = icon('star', 15) + ' 仅看收藏' + (S.lib.favOnly ? '（' + Object.keys(store.fav).length + '）' : '');
    }
  } else {
    render();
  }
  return added;
}

function openDetail(qid) {
  if (!QMAP[qid]) return;
  S.detailId = qid;
  S.detailFrom = (S.view === 'library') ? 'library' : (S.detailFrom || 'library');
  S.view = 'detail';
  renderView();
}

function detailBack() {
  S.view = S.detailFrom || 'library';
  renderView();
}

function goLibraryQuiz(quizId) {
  S.lib = { q: '', type: 'all', topic: 'all', quiz: quizId, favOnly: false };
  S.view = 'library';
  renderView();
}

function resetData() {
  if (!confirm('确定清空全部学习记录吗？错题本、收藏夹、答题记录与练习进度将被清除，且无法恢复。')) return;
  var theme = store.theme;
  store = emptyStore();
  store.theme = theme;
  saveStore();
  showToast('学习记录已清空');
  renderView();
}

function openOverlay() {
  if (!S.session) return;
  S.overlay = true;
  renderOverlay();
}

function closeOverlay() {
  S.overlay = false;
  renderOverlay();
}

function renderSession() {
  var s = S.session;
  if (!s) return renderHome();
  var q = curQ();
  if (!q) return renderHome();
  var n = s.ids.length;
  var a = s.answers[q.id] || { picked: [], text: '', submitted: false, ok: null };
  var isRecite = s.mode === 'recite';
  var examLive = isExamLive(s);
  var practice = !isRecite && !examLive && !s.reviewing;
  var showAns = isRecite || s.reviewing || (practice && a.submitted === true);
  var favOn = !!store.fav[q.id];

  var subLabel = s.reviewing ? '试卷回顾 · 共 ' + n + ' 题' : MODE_LBL[s.mode] + ' · 共 ' + n + ' 题';
  var tools = '';
  if (examLive && s.exam) {
    var left = Math.max(0, Math.ceil((s.exam.endAt - Date.now()) / 1000));
    tools += '<span class="timer' + (left <= 60 ? ' low' : '') + '" id="examTimer" title="本场考试剩余时间（每题约 1 分钟）">' + icon('clock', 15) + ' <span id="timerText">' + fmtClock(left) + '</span></span>';
  }
  tools += '<button type="button" class="btn btn-ghost btn-sm" data-act="open-card">' + icon('grid', 15) + ' 答题卡</button>';
  if (!s.reviewing) {
    tools += '<button type="button" class="btn btn-soft btn-sm" data-act="finish-session">' + icon(examLive ? 'flag' : 'check', 15) + ' ' + (examLive ? '交卷' : (isRecite ? '结束背题' : '结束练习')) + '</button>';
  }
  var bar = '<div class="session-bar">' +
    '<button type="button" class="back-btn" data-act="exit-session">' + icon('arrowLeft', 16) + ' 返回</button>' +
    '<div class="session-title"><b>' + esc(s.title) + '</b><span>' + esc(subLabel) + '</span></div>' +
    '<div class="session-tools">' + tools + '</div>' +
  '</div>';

  var prog = Math.round((s.pos + 1) / n * 100);
  var line = '<div class="prog-line"><div class="progress"><i style="width:' + prog + '%"></i></div><span class="frac">' + (s.pos + 1) + ' / ' + n + '</span></div>';

  var reviewState = '';
  if (s.reviewing) {
    if (q.type === 'essay') {
      reviewState = a.ok === true ? '自评答对' : (a.ok === false ? '自评答错' : '简答题');
    } else if (!a.picked || !a.picked.length) {
      reviewState = '未作答';
    } else {
      reviewState = a.ok ? '答对' : '答错';
    }
  }
  var badges = '<div class="q-badges">' +
    '<span class="badge ' + q.type + '">' + TYPE_LBL[q.type] + '</span>' +
    '<span class="badge topic">' + esc(q.topic) + '</span>' +
    '<span class="badge num">第 ' + (s.pos + 1) + ' / ' + n + ' 题</span>' +
    (q.truncated ? '<span class="badge warn" title="原始截图右侧有裁切或遮挡，题干或选项可能存在缺字">' + icon('warn', 13) + ' 原题局部截断</span>' : '') +
    (q.inferred ? '<span class="badge warn" title="该题答案根据上下文与题目语义推断">答案为推断</span>' : '') +
    (reviewState ? '<span class="badge ' + (reviewState === '答对' || reviewState === '自评答对' ? 'ok' : (reviewState === '未作答' || reviewState === '简答题' ? 'warn' : 'bad')) + '">' + reviewState + '</span>' : '') +
  '</div>';

  var body = '';
  if (q.type === 'essay') {
    if (showAns) {
      body = essayAnswerHtml(q, a, s.mode !== 'recite');
      if (practice || s.reviewing) body += feedbackHtml(q, a, '');
    } else {
      var hintTxt = examLive ? '简答题不自动判分：交卷后可对照参考答案查看作答，不计入客观题得分。' : '简答题不自动判分：点击“查看参考答案”后对照自评，答对答错都会记录。';
      body = essayInputHtml(q, a, hintTxt);
    }
  } else if (q.type === 'judge') {
    body = judgeHtml(q, a.picked, showAns, isRecite);
    if (showAns && (practice || s.reviewing)) body += feedbackHtml(q, a, '');
  } else {
    body = optsHtml(q, a.picked, showAns, isRecite);
    if (showAns && (practice || s.reviewing)) body += feedbackHtml(q, a, '');
  }

  var leftBtns = '<button type="button" class="btn btn-ghost btn-sm" data-act="prev-q"' + (s.pos === 0 ? ' disabled' : '') + '>' + icon('arrowLeft', 16) + ' 上一题</button>' +
    '<button type="button" class="btn btn-sm ' + (favOn ? 'btn-soft' : 'btn-ghost') + '" data-act="toggle-fav" data-id="' + q.id + '">' + icon(favOn ? 'starFill' : 'star', 16) + ' ' + (favOn ? '已收藏' : '收藏') + '</button>';

  var rightBtns = '';
  if (s.reviewing) {
    rightBtns += '<button type="button" class="btn btn-ghost" data-act="back-to-result">返回成绩</button>';
    if (s.pos < n - 1) rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">下一题 ' + icon('arrowRight', 16) + '</button>';
  } else if (isRecite) {
    if (s.pos < n - 1) rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">下一题 ' + icon('arrowRight', 16) + '</button>';
    else rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">' + icon('check', 16) + ' 完成背题</button>';
  } else if (examLive) {
    if (s.pos < n - 1) rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">下一题 ' + icon('arrowRight', 16) + '</button>';
    else rightBtns += '<button type="button" class="btn btn-primary" data-act="finish-session">' + icon('flag', 16) + ' 交卷</button>';
  } else if (q.type === 'essay') {
    if (!a.submitted) {
      rightBtns += '<button type="button" class="btn btn-primary" data-act="submit-answer">' + icon('edit', 16) + ' 查看参考答案</button>';
    } else if (a.ok !== true && a.ok !== false) {
      rightBtns += '<button type="button" class="btn btn-ok-soft" data-act="mark-essay" data-ok="1">' + icon('check', 16) + ' 我答对了</button>' +
        '<button type="button" class="btn btn-danger-soft" data-act="mark-essay" data-ok="0">' + icon('x', 16) + ' 没答对</button>';
    } else {
      rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">' + (s.pos < n - 1 ? '下一题 ' + icon('arrowRight', 16) : icon('check', 16) + ' 完成练习') + '</button>';
    }
  } else {
    if (!a.submitted) {
      rightBtns += '<button type="button" class="btn btn-primary" data-act="submit-answer"' + (a.picked && a.picked.length ? '' : ' disabled') + '>' + icon('check', 16) + ' 提交答案</button>';
    } else {
      rightBtns += '<button type="button" class="btn btn-primary" data-act="next-q">' + (s.pos < n - 1 ? '下一题 ' + icon('arrowRight', 16) : icon('check', 16) + ' 完成练习') + '</button>';
    }
  }
  var actions = '<div class="actions-row">' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + leftBtns + '</div>' +
    '<div class="right">' + rightBtns + '</div>' +
  '</div>';

  var hint;
  if (isRecite) hint = '背题模式：直接显示答案　<kbd>←</kbd> <kbd>→</kbd> 切题　<kbd>Enter</kbd> 下一题';
  else if (s.reviewing) hint = '解析回顾：<kbd>←</kbd> <kbd>→</kbd> 切题　<kbd>Enter</kbd> 下一题　<kbd>Esc</kbd> 关闭答题卡';
  else if (examLive) hint = '考试中不显示答案　<kbd>←</kbd> <kbd>→</kbd> 切题　<kbd>1</kbd>/<kbd>2</kbd> 或 <kbd>A</kbd>/<kbd>B</kbd> 判断　<kbd>Esc</kbd> 关闭答题卡';
  else if (q.type === 'judge') hint = '快捷键：<kbd>1</kbd>/<kbd>2</kbd> 或 <kbd>A</kbd>/<kbd>B</kbd> 选择　<kbd>Enter</kbd> 提交 / 下一题　<kbd>←</kbd> <kbd>→</kbd> 切题';
  else if (q.type === 'multi') hint = '多选题：选出全部正确选项后提交　<kbd>A</kbd>–<kbd>J</kbd> 选择　<kbd>Enter</kbd> 提交 / 下一题　<kbd>←</kbd> <kbd>→</kbd> 切题';
  else if (q.type === 'essay') hint = '简答题：写出要点后查看参考答案并自评　<kbd>←</kbd> <kbd>→</kbd> 切题';
  else hint = '快捷键：<kbd>A</kbd>–<kbd>J</kbd> 选择　<kbd>Enter</kbd> 提交 / 下一题　<kbd>←</kbd> <kbd>→</kbd> 切题';

  return '<div class="session-wrap">' + bar + line +
    '<div class="qcard">' + badges +
      '<h2 class="q-stem"><span class="q-no">' + (s.pos + 1) + '.</span>' + esc(q.stem) + '</h2>' +
      body + actions +
    '</div>' +
    '<div class="kbd-hint">' + hint + '</div>' +
  '</div>';
}
