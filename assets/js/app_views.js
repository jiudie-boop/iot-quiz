'use strict';

function overviewStats() {
  var keys = Object.keys(store.answered);
  var ok = 0;
  keys.forEach(function (k) { if (store.answered[k] && store.answered[k].ok) ok++; });
  return {
    total: ALL_Q.length,
    answered: keys.length,
    accuracy: keys.length ? Math.round(ok / keys.length * 100) : 0,
    wrong: Object.keys(store.wrong).length,
    fav: Object.keys(store.fav).length
  };
}

function statCard(color, ico, value, label) {
  return '<div class="stat-card"><div class="stat-ico ' + color + '">' + ico + '</div><div><b>' + value + '</b><span>' + esc(label) + '</span></div></div>';
}

function quizStat(quiz) {
  var done = 0, ok = 0;
  quiz.questions.forEach(function (id) {
    var a = store.answered[id];
    if (a) { done++; if (a.ok) ok++; }
  });
  var total = quiz.questions.length;
  return { done: done, ok: ok, total: total, pct: total ? Math.round(done / total * 100) : 0 };
}

function renderQuizCard(quiz, idx) {
  var st = quizStat(quiz);
  var saved = store.quizPos[quiz.id];
  var canResume = typeof saved === 'number' && saved > 0 && saved < quiz.questions.length;
  var topics = [];
  quiz.questions.forEach(function (id) {
    var q = QMAP[id];
    if (q && q.topic && topics.indexOf(q.topic) < 0) topics.push(q.topic);
  });
  var topicChips = topics.slice(0, 2).map(function (t) {
    return '<span class="chip topic">' + esc(t) + '</span>';
  }).join('') + (topics.length > 2 ? '<span class="chip topic">+' + (topics.length - 2) + '</span>' : '');
  var rate = st.done ? Math.round(st.ok / st.done * 100) + '%' : '尚未开始';
  return '<div class="quiz-card">' +
    '<div class="accent"></div>' +
    '<div class="quiz-top">' +
      '<div class="quiz-title">' + esc(quiz.title) + '</div>' +
      '<span class="quiz-date' + (quiz.time ? '' : ' no-date') + '">' + esc(quiz.time || ('练习 ' + (idx + 1))) + '</span>' +
    '</div>' +
    '<div class="chips">' +
      '<span class="chip">' + icon('list', 13) + ' ' + quiz.questions.length + ' 题</span>' +
      (quiz.points ? '<span class="chip">' + esc(quiz.points) + ' 分</span>' : '') +
      topicChips +
    '</div>' +
    '<div class="quiz-prog">' +
      '<div class="quiz-prog-top"><span>已练 <b>' + st.done + '</b> / ' + st.total + '</span><span>正确率 ' + rate + '</span></div>' +
      '<div class="progress"><i style="width:' + st.pct + '%"></i></div>' +
    '</div>' +
    '<div class="quiz-actions">' +
      '<button class="btn btn-primary" data-act="start-quiz" data-id="' + quiz.id + '">' + icon('play', 15) + ' 开始练习</button>' +
      '<button class="btn btn-ghost icon" data-act="start-exam-quiz" data-id="' + quiz.id + '" title="模拟考试" aria-label="模拟考试">' + icon('clock', 16) + '</button>' +
      '<button class="btn btn-ghost icon" data-act="start-recite-quiz" data-id="' + quiz.id + '" title="背题模式" aria-label="背题模式">' + icon('bookOpen', 16) + '</button>' +
      '<button class="btn btn-ghost icon" data-act="view-quiz-questions" data-id="' + quiz.id + '" title="查看本套题目" aria-label="查看本套题目">' + icon('searchDoc', 16) + '</button>' +
    '</div>' +
    (canResume ? '<button class="quiz-resume-link" data-act="start-quiz" data-id="' + quiz.id + '" data-resume="1">继续上次：第 ' + (saved + 1) + ' 题（共 ' + quiz.questions.length + ' 题）</button>' : '') +
  '</div>';
}

function renderToolCards(st) {
  var essayCount = 0;
  ALL_Q.forEach(function (q) { if (q.type === 'essay') essayCount++; });
  var items = [
    {
      ico: 'target',
      title: '随机练习',
      desc: '从 ' + DB.quizzes.length + ' 套随堂练习中平均抽取单选 ' + RANDOM_PRACTICE_COMPOSE.single + ' 道、多选 ' + RANDOM_PRACTICE_COMPOSE.multi + ' 道、判断 ' + RANDOM_PRACTICE_COMPOSE.judge + ' 道，共 ' + RANDOM_PRACTICE_TOTAL + ' 道客观题（不含简答题），提交后即时判分。',
      chips: ['单选 ' + RANDOM_PRACTICE_COMPOSE.single, '多选 ' + RANDOM_PRACTICE_COMPOSE.multi, '判断 ' + RANDOM_PRACTICE_COMPOSE.judge, '每套 ' + Math.floor(RANDOM_PRACTICE_TOTAL / DB.quizzes.length) + '–' + Math.ceil(RANDOM_PRACTICE_TOTAL / DB.quizzes.length) + ' 题'],
      btn: '<button class="btn btn-primary" data-act="start-random">' + icon('play', 15) + ' 开始练习</button>'
    },
    {
      ico: 'edit',
      title: '简答题练习',
      desc: '从全部 ' + essayCount + ' 道简答题中按随堂练习平均随机抽取 ' + Math.min(ESSAY_PRACTICE_TOTAL, essayCount) + ' 道：先写下答题要点，再对照参考答案自评。',
      chips: ['随机 ' + Math.min(ESSAY_PRACTICE_TOTAL, essayCount) + ' 题', '自评'],
      btn: '<button class="btn btn-primary" data-act="start-essay">' + icon('edit', 15) + ' 开始练习</button>'
    },
    {
      ico: 'refresh',
      title: '错题本练习',
      desc: '做错的题自动收录，重做答对后自动移出错题本。',
      chips: [st.wrong + ' 题'],
      btn: '<button class="btn ' + (st.wrong ? 'btn-primary' : 'btn-ghost') + '" data-act="start-wrong">' + icon('refresh', 15) + ' ' + (st.wrong ? '开始练习' : '暂无错题') + '</button>'
    },
    {
      ico: 'star',
      title: '收藏练习',
      desc: '把重点、易混的题目加入收藏夹，集中练习巩固记忆。',
      chips: [st.fav + ' 题'],
      btn: '<button class="btn ' + (st.fav ? 'btn-primary' : 'btn-ghost') + '" data-act="start-fav">' + icon('star', 15) + ' ' + (st.fav ? '开始练习' : '暂无收藏') + '</button>'
    },
    {
      ico: 'bookOpen',
      title: '全库背题',
      desc: '直接显示答案与解析，按顺序浏览全部题目，适合考前快速记忆。',
      chips: [ALL_Q.length + ' 题'],
      btn: '<button class="btn btn-ghost" data-act="start-recite-all">' + icon('bookOpen', 15) + ' 开始背题</button>'
    }
  ];
  return '<div class="tool-grid">' + items.map(function (it) {
    return '<div class="quiz-card">' +
      '<div class="accent"></div>' +
      '<div class="quiz-top"><div class="quiz-title" style="display:flex;align-items:center;gap:8px"><span style="color:var(--primary);display:inline-flex">' + icon(it.ico, 18) + '</span>' + esc(it.title) + '</div></div>' +
      '<p class="quiz-desc">' + esc(it.desc) + '</p>' +
      '<div class="chips">' + it.chips.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="quiz-actions">' + it.btn + '</div>' +
    '</div>';
  }).join('') + '</div>';
}

function renderHome() {
  var st = overviewStats();
  var p = st.total ? st.answered / st.total : 0;
  var C = 2 * Math.PI * 58;
  var ring = '<div class="hero-ring">' +
    '<svg viewBox="0 0 138 138" width="100%" height="100%" aria-hidden="true">' +
      '<circle cx="69" cy="69" r="58" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="10"/>' +
      '<circle cx="69" cy="69" r="58" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p)).toFixed(1) + '"/>' +
    '</svg>' +
    '<div class="ring-txt"><b>' + Math.round(p * 100) + '%</b><span>刷题进度</span></div>' +
  '</div>';

  var hero = '<section class="hero">' +
    '<div class="hero-main">' +
      '<div class="hero-kicker">' + icon('target', 14) + ' ' + esc(DB.course) + ' · 随堂练习</div>' +
      '<h1>刷题，让每一次练习都有迹可循</h1>' +
      '<p>共收录 ' + st.total + ' 道题、' + DB.quizzes.length + ' 套随堂练习，支持顺序练习、随机 ' + RANDOM_PRACTICE_TOTAL + ' 题（按随堂练习平均抽取单选 ' + RANDOM_PRACTICE_COMPOSE.single + ' / 多选 ' + RANDOM_PRACTICE_COMPOSE.multi + ' / 判断 ' + RANDOM_PRACTICE_COMPOSE.judge + '）、简答题专项（随机 ' + ESSAY_PRACTICE_TOTAL + ' 题）、模拟考试（' + RANDOM_EXAM_TOTAL + ' 题，含简答 ' + RANDOM_EXAM_COMPOSE.essay + ' 题）、错题本、收藏夹与背题模式。学习记录保存在本机浏览器中。</p>' +
      '<div class="hero-actions">' +
        '<button class="btn btn-lg btn-white" data-act="start-random" title="单选 ' + RANDOM_PRACTICE_COMPOSE.single + ' + 多选 ' + RANDOM_PRACTICE_COMPOSE.multi + ' + 判断 ' + RANDOM_PRACTICE_COMPOSE.judge + '，按随堂练习平均抽取">' + icon('play', 16) + ' 开始随机练习</button>' +
        '<button class="btn btn-lg btn-outline" data-act="start-exam-random" title="单选 ' + RANDOM_EXAM_COMPOSE.single + ' + 多选 ' + RANDOM_EXAM_COMPOSE.multi + ' + 判断 ' + RANDOM_EXAM_COMPOSE.judge + ' + 简答 ' + RANDOM_EXAM_COMPOSE.essay + '，按随堂练习平均抽取">' + icon('clock', 16) + ' 随机模拟考试</button>' +
        '<button class="btn btn-lg btn-outline" data-act="start-recite-all">' + icon('bookOpen', 16) + ' 全库背题</button>' +
      '</div>' +
    '</div>' + ring +
  '</section>';

  var cards = '<div class="stat-grid">' +
    statCard('c1', icon('bookOpen', 20), st.total, '题库总量') +
    statCard('c2', icon('checkCircle', 20), st.answered, '已练题目') +
    statCard('c3', icon('xCircle', 20), st.wrong, '错题本') +
    statCard('c4', icon('star', 20), st.fav, '收藏夹') +
  '</div>';

  return hero + cards +
    '<div class="section-head"><h2>' + icon('target', 19) + ' 快捷模式</h2><span class="hint">按需选择练习方式</span></div>' +
    renderToolCards(st) +
    '<div class="section-head"><h2>' + icon('bookOpen', 19) + ' 随堂练习 <em>' + DB.quizzes.length + ' 套 · ' + st.total + ' 题</em></h2><span class="hint">开始练习，或选择考试 / 背题</span></div>' +
    '<div class="quiz-grid">' + DB.quizzes.map(renderQuizCard).join('') + '</div>';
}

function filteredLib() {
  var f = S.lib;
  var tokens = String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return ALL_Q.filter(function (q) {
    if (f.type !== 'all' && q.type !== f.type) return false;
    if (f.topic !== 'all' && q.topic !== f.topic) return false;
    if (f.quiz !== 'all' && q.quiz !== f.quiz) return false;
    if (f.favOnly && !store.fav[q.id]) return false;
    if (tokens.length) {
      var hay = q.stem + ' ' + (q.answer || '') + ' ' + q.id;
      (q.options || []).forEach(function (o) { hay += ' ' + o.text; });
      hay = hay.toLowerCase();
      for (var i = 0; i < tokens.length; i++) {
        if (hay.indexOf(tokens[i]) < 0) return false;
      }
    }
    return true;
  });
}

function renderLibrary() {
  var f = S.lib;
  var topics = DB.meta.topics || [];
  var typeOpts = [['all', '全部题型'], ['single', '单选题'], ['multi', '多选题'], ['judge', '判断题'], ['essay', '简答题']];
  var html = '<div class="page-head"><h1>题库浏览</h1><p>共 ' + ALL_Q.length + ' 道题 · 支持按题型、知识点、来源筛选，也可直接搜索题干或选项关键词。</p></div>' +
    '<div class="lib-controls">' +
      '<div class="search-box">' + icon('search', 17) +
        '<input id="libSearch" type="search" placeholder="搜索题干、选项关键词…" value="' + esc(f.q) + '" autocomplete="off" aria-label="搜索题目">' +
      '</div>' +
      '<select id="libType" class="select" aria-label="按题型筛选">' +
        typeOpts.map(function (o) { return '<option value="' + o[0] + '"' + (f.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select>' +
      '<select id="libTopic" class="select" aria-label="按知识点筛选">' +
        '<option value="all"' + (f.topic === 'all' ? ' selected' : '') + '>全部知识点</option>' +
        topics.map(function (t) { return '<option value="' + esc(t) + '"' + (f.topic === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') +
      '</select>' +
      '<select id="libQuiz" class="select" aria-label="按来源练习筛选">' +
        '<option value="all"' + (f.quiz === 'all' ? ' selected' : '') + '>全部来源练习</option>' +
        DB.quizzes.map(function (z, i) { return '<option value="' + z.id + '"' + (f.quiz === z.id ? ' selected' : '') + '>第 ' + (i + 1) + ' 套 · ' + esc(z.title) + '</option>'; }).join('') +
      '</select>' +
      '<button class="btn btn-sm ' + (f.favOnly ? 'btn-soft' : 'btn-ghost') + '" data-act="lib-fav-toggle">' + icon('star', 15) + ' 仅看收藏' + (f.favOnly ? '（' + Object.keys(store.fav).length + '）' : '') + '</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="lib-reset">' + icon('refresh', 15) + ' 重置</button>' +
    '</div>' +
    '<div class="lib-meta" id="libMeta"></div>' +
    '<div class="lib-list" id="libList"></div>';
  document.getElementById('app').innerHTML = html;
  updateLibList();
}

function updateLibList() {
  var metaEl = document.getElementById('libMeta');
  var listEl = document.getElementById('libList');
  if (!metaEl || !listEl) return;
  var list = filteredLib();
  metaEl.innerHTML = '<span>共筛选出 <b>' + list.length + '</b> 道题' + (S.lib.favOnly ? '（仅看收藏）' : '') + '</span><span>点击题目查看答案与解析</span>';
  if (!list.length) {
    listEl.innerHTML = '<div class="lib-empty">没有找到符合条件的题目，换个关键词或筛选条件试试。</div>';
    return;
  }
  listEl.innerHTML = list.map(function (q) {
    var favOn = !!store.fav[q.id];
    var ans = store.answered[q.id];
    var ansChip = ans ? (ans.ok ? '<span class="chip" style="color:var(--ok);background:var(--ok-soft);border-color:transparent">已答对</span>' : '<span class="chip" style="color:var(--bad);background:var(--bad-soft);border-color:transparent">曾答错</span>') : '';
    var zi = QUIZ_BY_ID[q.quiz];
    var quizNo = zi ? DB.quizzes.indexOf(zi) + 1 : 0;
    var chips = '<span class="badge ' + q.type + '">' + TYPE_LBL[q.type] + '</span>' +
      '<span class="chip topic">' + esc(q.topic) + '</span>' +
      (quizNo ? '<span class="chip">第 ' + quizNo + ' 套</span>' : '') +
      ansChip +
      (q.truncated ? '<span class="chip" style="color:var(--warn);background:var(--warn-soft);border-color:transparent">原题局部截断</span>' : '') +
      (q.inferred ? '<span class="chip" style="color:var(--warn);background:var(--warn-soft);border-color:transparent">答案为推断</span>' : '');
    return '<div class="lib-item" role="button" tabindex="0" data-act="open-q" data-id="' + q.id + '" aria-label="查看题目详情">' +
      '<div class="li-main">' +
        '<div class="li-stem">' + esc(q.stem) + '</div>' +
        '<div class="li-meta">' + chips + '</div>' +
      '</div>' +
      '<button type="button" class="li-star' + (favOn ? ' on' : '') + '" data-act="toggle-fav" data-id="' + q.id + '" title="' + (favOn ? '取消收藏' : '收藏') + '" aria-label="' + (favOn ? '取消收藏' : '收藏') + '">' + icon(favOn ? 'starFill' : 'star', 20) + '</button>' +
    '</div>';
  }).join('');
}

function barRow(label, done, total, tip) {
  var w = total ? Math.round(done / total * 100) : 0;
  return '<div class="bar-row" title="' + esc(tip || '') + '">' +
    '<div class="lbl">' + esc(label) + '</div>' +
    '<div class="bar-track"><i style="width:' + w + '%"></i></div>' +
    '<div class="val">' + done + ' / ' + total + '</div>' +
  '</div>';
}

function renderStats() {
  var st = overviewStats();
  var cards = '<div class="stat-grid">' +
    statCard('c1', icon('checkCircle', 20), st.answered, '已练题目') +
    statCard('c2', icon('target', 20), st.accuracy + '%', '累计正确率') +
    statCard('c3', icon('xCircle', 20), st.wrong, '错题本') +
    statCard('c4', icon('star', 20), st.fav, '收藏夹') +
  '</div>';

  var typeBars = ['single', 'multi', 'judge', 'essay'].map(function (t) {
    var qs = ALL_Q.filter(function (q) { return q.type === t; });
    var done = 0, ok = 0;
    qs.forEach(function (q) { var a = store.answered[q.id]; if (a) { done++; if (a.ok) ok++; } });
    return barRow(TYPE_LBL[t], done, qs.length, '正确率 ' + pct(ok, done) + '%');
  }).join('');

  var topics = DB.meta.topics || [];
  var topicBars = topics.map(function (t) {
    var qs = ALL_Q.filter(function (q) { return q.topic === t; });
    var done = 0, ok = 0;
    qs.forEach(function (q) { var a = store.answered[q.id]; if (a) { done++; if (a.ok) ok++; } });
    return barRow(t, done, qs.length, '正确率 ' + pct(ok, done) + '%');
  }).join('');

  var rows = DB.quizzes.map(function (z, i) {
    var s = quizStat(z);
    return '<div class="quiz-progress-row">' +
      '<div class="qp-title">第 ' + (i + 1) + ' 套 · ' + esc(z.title) + '</div>' +
      '<div class="progress"><i style="width:' + s.pct + '%"></i></div>' +
      '<div class="qp-val">' + s.done + ' / ' + s.total + '</div>' +
    '</div>';
  }).join('');

  return '<div class="page-head"><h1>学习统计</h1><p>数据来自本机浏览器保存的学习记录，正确率按已练题目统计，悬停进度条可查看各分类正确率。</p></div>' +
    cards +
    '<div class="stats-two">' +
      '<div class="panel"><h3>' + icon('checkCircle', 18) + ' 按题型掌握</h3>' + typeBars + '</div>' +
      '<div class="panel"><h3>' + icon('target', 18) + ' 按知识点掌握</h3>' + topicBars + '</div>' +
    '</div>' +
    '<div class="panel" style="margin-top:16px"><h3>' + icon('bookOpen', 18) + ' 各套随堂练习进度</h3>' + rows + '</div>' +
    '<div class="danger-zone"><p>学习记录仅保存在当前浏览器中。清空后错题本、收藏夹、答题记录与练习进度将无法恢复。</p>' +
      '<button class="btn btn-danger-soft btn-sm" data-act="reset-data">' + icon('trash', 15) + ' 清空学习记录</button></div>';
}
