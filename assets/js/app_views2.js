'use strict';

function optsHtml(q, picked, showAns, plainOk) {
  picked = picked || [];
  var ansStr = String(q.answer || '');
  var html = '<div class="opts">';
  (q.options || []).forEach(function (o) {
    var isPicked = picked.indexOf(o.key) >= 0;
    var isCor = ansStr.indexOf(o.key) >= 0;
    var cls = 'opt', mark = '';
    if (showAns) {
      cls += ' locked';
      if (isCor) {
        if (isPicked || plainOk) {
          cls += ' ok';
        } else {
          cls += ' missed';
        }
        mark = '<span class="opt-mark ok">' + icon('check', 18) + '</span>';
      } else if (isPicked) {
        cls += ' bad';
        mark = '<span class="opt-mark bad">' + icon('x', 18) + '</span>';
      } else {
        cls += ' dim';
      }
    } else if (isPicked) {
      cls += ' sel';
    }
    html += '<button type="button" class="' + cls + '" data-act="pick" data-key="' + esc(o.key) + '"' + (showAns ? ' aria-disabled="true"' : '') + '>' +
      '<span class="opt-key">' + esc(o.key) + '</span>' +
      '<span class="opt-text">' + esc(o.text) + '</span>' + mark +
    '</button>';
  });
  html += '</div>';
  return html;
}

function judgeHtml(q, picked, showAns, plainOk) {
  picked = picked || [];
  var pickedV = picked[0] || '';
  var cor = q.answer;
  var html = '<div class="judge-opts">';
  ['对', '错'].forEach(function (v) {
    var isPicked = pickedV === v;
    var isCor = cor === v;
    var cls = 'judge-btn', sub = '';
    if (showAns) {
      cls += ' locked';
      if (isCor) {
        cls += (isPicked || plainOk) ? ' ok' : ' missed';
        sub = (isPicked && !plainOk) ? '✓ 你的选择 · 正确' : '✓ 正确答案';
      } else if (isPicked) {
        cls += ' bad';
        sub = '✗ 你的选择';
      } else {
        cls += ' dim';
        sub = v === '对' ? '正确' : '错误';
      }
    } else if (isPicked) {
      cls += ' sel';
    }
    html += '<button type="button" class="' + cls + '" data-act="pick" data-key="' + v + '"' + (showAns ? ' aria-disabled="true"' : '') + '>' +
      '<span>' + v + '</span>' + (sub ? '<span class="sub">' + sub + '</span>' : '') +
    '</button>';
  });
  html += '</div>';
  return html;
}

function essayAnswerHtml(q, a, showMine) {
  var txt = a && a.text ? String(a.text).trim() : '';
  var html = '';
  if (showMine && txt) {
    html += '<div class="ref-answer mine"><h4>' + icon('edit', 15) + ' 我的作答</h4><div class="body">' + esc(txt) + '</div></div>';
  }
  html += '<div class="ref-answer"><h4>' + icon('bookOpen', 15) + ' 参考答案</h4><div class="body">' + esc(q.answer) + '</div></div>';
  return html;
}

function essayInputHtml(q, a, hint) {
  return '<div class="essay-box">' +
    '<textarea id="essayInput" placeholder="写下你的答题要点…（可只写关键词，提交后对照参考答案）">' + esc(a && a.text ? a.text : '') + '</textarea>' +
    '<div class="essay-hint">' + hint + '</div>' +
  '</div>';
}

function feedbackHtml(q, a, neutralTitle) {
  if (q.type === 'essay') {
    if (!a || (a.ok !== true && a.ok !== false)) return '';
    var okE = a.ok === true;
    return '<div class="feedback ' + (okE ? 'ok' : 'bad') + '">' +
      '<span class="fb-ico">' + icon(okE ? 'checkCircle' : 'xCircle', 20) + '</span>' +
      '<div class="fb-body"><div class="fb-title">' + (okE ? '自评：答对了' : '自评：没答对') + '</div>' +
      '<div class="fb-line">' + (okE ? '这道题已标记为掌握，历史错题记录已清除。' : '这道题已加入错题本，之后可在错题练习中重做。') + '</div></div></div>';
  }
  if (!a || !a.submitted) return '';
  var exp = q.explain ? '<div class="fb-exp">' + esc(q.explain) + '</div>' : '';
  if (!a.picked || !a.picked.length) {
    return '<div class="feedback neutral">' +
      '<span class="fb-ico">' + icon('info', 20) + '</span>' +
      '<div class="fb-body"><div class="fb-title">' + esc(neutralTitle || '未作答') + '</div>' +
      '<div class="fb-line">正确答案：<span class="fb-answer">' + esc(q.answer) + '</span></div>' + exp + '</div></div>';
  }
  var ok = a.ok === true;
  return '<div class="feedback ' + (ok ? 'ok' : 'bad') + '">' +
    '<span class="fb-ico">' + icon(ok ? 'checkCircle' : 'xCircle', 20) + '</span>' +
    '<div class="fb-body"><div class="fb-title">' + (ok ? '回答正确' : '回答错误') + '</div>' +
    '<div class="fb-line">你的答案：<b>' + esc(answerText(q, a.picked)) + '</b>　正确答案：<span class="fb-answer">' + esc(q.answer) + '</span></div>' + exp + '</div></div>';
}

function cellStateOf(q, a, s) {
  if (!q || !a || !s) return '';
  if (s.mode === 'recite') return '';
  var examLive = s.mode === 'exam' && !s.reviewing;
  if (q.type === 'essay') {
    if (examLive) return (a.text && String(a.text).trim()) ? 'sub' : '';
    if (a.ok === true) return 'ok';
    if (a.ok === false) return 'bad';
    return a.submitted ? 'ans' : '';
  }
  if (examLive) return (a.picked && a.picked.length) ? 'sub' : '';
  if (a.submitted) {
    if (!a.picked || !a.picked.length) return 'ans';
    return a.ok ? 'ok' : 'bad';
  }
  return '';
}

function renderOverlay() {
  var ov = document.getElementById('overlay');
  if (!ov) return;
  var s = S.session;
  if (!S.overlay || !s) { ov.innerHTML = ''; return; }
  var isExamLive = s.mode === 'exam' && !s.reviewing;
  var isRecite = s.mode === 'recite';
  var total = s.ids.length;
  var cells = '';
  var answered = 0;
  s.ids.forEach(function (id, i) {
    var q = QMAP[id];
    var a = s.answers[id];
    var st = '';
    if (!isRecite) {
      st = cellStateOf(q, a, s);
      if (st) answered++;
    }
    var cls = 'cell' + (st ? ' ' + st : '') + (i === s.pos ? ' cur' : '');
    cells += '<button type="button" class="' + cls + '" data-act="jump" data-i="' + i + '" aria-label="第 ' + (i + 1) + ' 题">' + (i + 1) + '</button>';
  });
  var legend;
  if (isExamLive) {
    legend = '<span><i class="lg-ans"></i>已答</span><span><i class="lg-cur"></i>当前</span><span><i class="lg-plain"></i>未答</span>';
  } else if (isRecite) {
    legend = '<span><i class="lg-cur"></i>当前</span>';
  } else {
    legend = '<span><i class="lg-ok"></i>答对</span><span><i class="lg-bad"></i>答错</span><span><i class="lg-ans"></i>简答 / 未答</span><span><i class="lg-cur"></i>当前</span><span><i class="lg-plain"></i>未做</span>';
  }
  ov.innerHTML = '<div class="overlay-mask">' +
    '<div class="sheet" role="dialog" aria-modal="true" aria-label="答题卡">' +
      '<div class="sheet-head"><h3>答题卡　<span style="font-size:12.5px;color:var(--muted);font-weight:500">' + (isRecite ? '共 ' + total + ' 题' : '已答 ' + answered + ' / ' + total) + '</span></h3>' +
        '<button type="button" class="close-x" data-act="close-ov" aria-label="关闭答题卡">' + icon('x', 18) + '</button></div>' +
      '<div class="card-legend">' + legend + '</div>' +
      '<div class="card-grid">' + cells + '</div>' +
    '</div>' +
  '</div>';
}

function renderDetail() {
  var q = QMAP[S.detailId];
  if (!q) return renderHome();
  var quiz = QUIZ_BY_ID[q.quiz];
  var quizNo = quiz ? DB.quizzes.indexOf(quiz) + 1 : 0;
  var favOn = !!store.fav[q.id];
  var ans = store.answered[q.id];
  var stat = ans ? (ans.ok ? '已答对' : '曾答错') : '未练过';
  var badges = '<div class="q-badges">' +
    '<span class="badge ' + q.type + '">' + TYPE_LBL[q.type] + '</span>' +
    '<span class="badge topic">' + esc(q.topic) + '</span>' +
    (quizNo ? '<span class="badge topic">第 ' + quizNo + ' 套 · ' + esc(quiz.title) + '</span>' : '') +
    '<span class="badge num">题号 ' + esc(String(q.id).toUpperCase()) + '</span>' +
    (q.truncated ? '<span class="badge warn" title="原始截图右侧有裁切或遮挡，题干或选项可能存在缺字">' + icon('warn', 13) + ' 原题局部截断</span>' : '') +
    (q.inferred ? '<span class="badge warn" title="该题答案根据上下文与题目语义推断">答案为推断</span>' : '') +
  '</div>';

  var body, answerBox = '';
  if (q.type === 'essay') {
    body = essayAnswerHtml(q, null, false);
    if (q.explain) {
      answerBox = '<div class="feedback neutral"><span class="fb-ico">' + icon('info', 20) + '</span><div class="fb-body"><div class="fb-line">解析</div><div class="fb-exp">' + esc(q.explain) + '</div></div></div>';
    }
  } else if (q.type === 'judge') {
    body = judgeHtml(q, [], true, true);
    answerBox = '<div class="feedback neutral"><span class="fb-ico">' + icon('info', 20) + '</span><div class="fb-body"><div class="fb-line">正确答案：<span class="fb-answer">' + esc(q.answer) + '</span></div>' +
      (q.explain ? '<div class="fb-exp">' + esc(q.explain) + '</div>' : '') + '</div></div>';
  } else {
    body = optsHtml(q, [], true, true);
    answerBox = '<div class="feedback neutral"><span class="fb-ico">' + icon('info', 20) + '</span><div class="fb-body"><div class="fb-line">正确答案：<span class="fb-answer">' + esc(q.answer) + '</span></div>' +
      (q.explain ? '<div class="fb-exp">' + esc(q.explain) + '</div>' : '') + '</div></div>';
  }

  return '<div class="session-wrap">' +
    '<div class="session-bar">' +
      '<button type="button" class="back-btn" data-act="detail-back">' + icon('arrowLeft', 16) + ' 返回题库</button>' +
      '<div class="session-title"><b>' + esc(String(q.id).toUpperCase()) + ' · ' + TYPE_LBL[q.type] + '</b><span>知识点：' + esc(q.topic) + (quizNo ? ' · 来自第 ' + quizNo + ' 套随堂练习' : '') + '</span></div>' +
      '<div class="session-tools">' +
        '<button type="button" class="btn btn-sm ' + (favOn ? 'btn-soft' : 'btn-ghost') + '" data-act="toggle-fav" data-id="' + q.id + '">' + icon(favOn ? 'starFill' : 'star', 16) + ' ' + (favOn ? '已收藏' : '收藏') + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="qcard">' + badges +
      '<h2 class="q-stem">' + esc(q.stem) + '</h2>' +
      body + answerBox +
      '<div class="actions-row">' +
        '<span class="chip">练习状态：' + stat + '</span>' +
        '<div class="right">' +
          '<button type="button" class="btn btn-ghost" data-act="practice-single" data-id="' + q.id + '">' + icon('play', 15) + ' 练这题</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderResult() {
  var r = S.lastResult;
  if (!r) return renderHome();
  var wrongIds = resultWrongIds(r);
  var score = r.score;
  var ringColor = score >= 80 ? 'var(--ok)' : (score >= 60 ? 'var(--primary)' : 'var(--bad)');
  var C = 2 * Math.PI * 60;
  var ring = '<div class="score-ring">' +
    '<svg viewBox="0 0 150 150" width="100%" height="100%" aria-hidden="true">' +
      '<circle cx="75" cy="75" r="60" fill="none" stroke="var(--line)" stroke-width="12"/>' +
      '<circle cx="75" cy="75" r="60" fill="none" stroke="' + ringColor + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - score / 100)).toFixed(1) + '"/>' +
    '</svg>' +
    '<div class="inner"><b>' + score + '</b><span>' + (r.objectiveTotal ? '得分' : '自评') + '</span></div>' +
  '</div>';

  var subParts = [MODE_LBL[r.mode] || '练习', '共 ' + r.ids.length + ' 题'];
  if (r.essayCount && r.objectiveTotal) subParts.push('客观题 ' + r.objectiveTotal + ' 道');
  subParts.push(fmtDateTime(r.ts));

  var stats = '<div class="res-stats">' +
    '<div class="res-stat ok"><b>' + r.correct + '</b><span>正确</span></div>' +
    '<div class="res-stat bad"><b>' + r.wrong + '</b><span>错误</span></div>' +
    '<div class="res-stat"><b>' + r.unanswered + '</b><span>未答</span></div>' +
    (r.essayCount ? '<div class="res-stat"><b>' + r.essayCount + '</b><span>' + (r.exam ? '简答（不计分）' : '简答（自评对 ' + r.essayCorrect + '）') + '</span></div>' : '') +
  '</div>';

  var actions = '<div class="result-actions">' +
    '<button type="button" class="btn btn-primary btn-lg" data-act="review-from-result">' + icon('searchDoc', 16) + ' 查看解析</button>' +
    (wrongIds.length ? '<button type="button" class="btn btn-ghost" data-act="retry-wrong">' + icon('refresh', 16) + ' 只练错题（' + wrongIds.length + '）</button>' : '') +
    '<button type="button" class="btn btn-ghost" data-act="retry-result">' + icon('refresh', 16) + ' 再做一次</button>' +
    '<button type="button" class="btn btn-ghost" data-act="nav" data-view="home">' + icon('home', 16) + ' 返回首页</button>' +
  '</div>';

  var wrongPanel = '';
  if (wrongIds.length) {
    wrongPanel = '<div class="wrong-panel"><h3>' + icon('xCircle', 18) + ' 错题回顾 <span style="font-style:normal;font-size:13px;color:var(--muted);font-weight:500">共 ' + wrongIds.length + ' 题 · 点击查看解析</span></h3>' +
      wrongIds.map(function (id) {
        var q = QMAP[id];
        var a = r.answers[id] || {};
        var idx = r.ids.indexOf(id);
        var meta;
        if (q.type === 'essay') {
          meta = '自评：没答对　<span style="color:var(--muted)">可对照参考答案复习</span>';
        } else if (!a.picked || !a.picked.length) {
          meta = '你的答案：<s>未作答</s>　正确答案：<b>' + esc(q.answer) + '</b>';
        } else {
          meta = '你的答案：<s>' + esc(answerText(q, a.picked)) + '</s>　正确答案：<b>' + esc(q.answer) + '</b>';
        }
        return '<div class="wrong-item" role="button" tabindex="0" data-act="review-at" data-i="' + idx + '">' +
          '<span class="wq-idx">' + (idx + 1) + '</span>' +
          '<div class="wq-body"><div class="wq-stem">' + esc(q.stem) + '</div><div class="wq-meta">' + meta + '</div></div>' +
        '</div>';
      }).join('') + '</div>';
  }

  return '<div class="result-wrap">' +
    '<div class="result-hero">' + ring +
      '<div class="result-info">' +
        '<h1>' + esc(r.title) + '</h1>' +
        '<div class="sub">' + esc(subParts.join(' · ')) + '</div>' +
        stats + actions +
      '</div>' +
    '</div>' + wrongPanel +
  '</div>';
}
