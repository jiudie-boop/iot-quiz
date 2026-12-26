'use strict';

function updateNav() {
  var active = S.view === 'home' ? 'home'
    : (S.view === 'library' || S.view === 'detail' ? 'library'
      : (S.view === 'stats' ? 'stats' : ''));
  var btns = document.querySelectorAll('[data-nav]');
  for (var i = 0; i < btns.length; i++) {
    var on = btns[i].getAttribute('data-nav') === active;
    btns[i].classList.toggle('active', on);
    if (on) btns[i].setAttribute('aria-current', 'page'); else btns[i].removeAttribute('aria-current');
  }
}

function renderApp() {
  var app = document.getElementById('app');
  if (!app) return;
  if (S.view === 'home') app.innerHTML = renderHome();
  else if (S.view === 'session') app.innerHTML = renderSession();
  else if (S.view === 'result') app.innerHTML = renderResult();
  else if (S.view === 'library') renderLibrary();
  else if (S.view === 'stats') app.innerHTML = renderStats();
  else if (S.view === 'detail') app.innerHTML = renderDetail();
  else { S.view = 'home'; app.innerHTML = renderHome(); }
}

function render() {
  updateNav();
  renderApp();
  renderOverlay();
}

function renderView() {
  render();
  window.scrollTo(0, 0);
}

document.addEventListener('click', function (e) {
  var t = e.target;
  if (t && t.classList && t.classList.contains('overlay-mask')) {
    closeOverlay();
    return;
  }
  var el = t && t.closest ? t.closest('[data-act]') : null;
  if (!el) return;
  var act = el.getAttribute('data-act');
  switch (act) {
    case 'nav': navTo(el.getAttribute('data-view') || 'home'); break;
    case 'toggle-theme': toggleTheme(); break;
    case 'start-random': startRandomPractice(); break;
    case 'start-essay': startEssayPractice(); break;
    case 'start-exam-random': startRandomExam(); break;
    case 'start-recite-all': startReciteAll(); break;
    case 'start-quiz': startQuiz(el.getAttribute('data-id'), el.getAttribute('data-resume') === '1'); break;
    case 'start-exam-quiz': startExamQuiz(el.getAttribute('data-id')); break;
    case 'start-recite-quiz': startReciteQuiz(el.getAttribute('data-id')); break;
    case 'view-quiz-questions': goLibraryQuiz(el.getAttribute('data-id')); break;
    case 'start-wrong': startWrongPractice(); break;
    case 'start-fav': startFavPractice(); break;
    case 'lib-fav-toggle': S.lib.favOnly = !S.lib.favOnly; renderLibrary(); break;
    case 'lib-reset': S.lib = { q: '', type: 'all', topic: 'all', quiz: 'all', favOnly: false }; renderLibrary(); break;
    case 'open-q': openDetail(el.getAttribute('data-id')); break;
    case 'detail-back': detailBack(); break;
    case 'toggle-fav': toggleFav(el.getAttribute('data-id')); break;
    case 'practice-single': startSinglePractice(el.getAttribute('data-id')); break;
    case 'pick': pickOption(el.getAttribute('data-key')); break;
    case 'submit-answer': submitCurrent(); break;
    case 'mark-essay': markEssay(el.getAttribute('data-ok') === '1'); break;
    case 'next-q': nextQ(); break;
    case 'prev-q': prevQ(); break;
    case 'exit-session': exitSession(); break;
    case 'open-card': openOverlay(); break;
    case 'close-ov': closeOverlay(); break;
    case 'jump': goTo(el.getAttribute('data-i')); break;
    case 'finish-session': requestFinish(); break;
    case 'review-from-result': reviewFromResult(0); break;
    case 'review-at': reviewFromResult(parseInt(el.getAttribute('data-i'), 10) || 0); break;
    case 'back-to-result': backToResult(); break;
    case 'retry-result': retryLast(); break;
    case 'retry-wrong': retryWrongFromResult(); break;
    case 'reset-data': resetData(); break;
  }
});

document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t) return;
  if (t.id === 'libSearch' && S.view === 'library') {
    S.lib.q = t.value;
    updateLibList();
  } else if (t.id === 'essayInput' && S.session) {
    var q = curQ();
    if (q && q.type === 'essay') ansOf(q.id).text = t.value;
  }
});

document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t || S.view !== 'library') return;
  if (t.id === 'libType') { S.lib.type = t.value; updateLibList(); }
  else if (t.id === 'libTopic') { S.lib.topic = t.value; updateLibList(); }
  else if (t.id === 'libQuiz') { S.lib.quiz = t.value; updateLibList(); }
});

document.addEventListener('keydown', function (e) {
  var t = e.target;
  var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
  var typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  var key = e.key;
  if (key === 'Escape') {
    if (S.overlay) closeOverlay();
    return;
  }
  if (typing) return;
  if (key === 'Enter' && t && t.getAttribute && t.getAttribute('role') === 'button' && t.getAttribute('data-act')) {
    e.preventDefault();
    t.click();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (S.view !== 'session' || !S.session) return;
  if (S.overlay) return;
  var s = S.session;
  var q = curQ();
  if (!q) return;
  if (key === 'ArrowLeft') { e.preventDefault(); prevQ(); return; }
  if (key === 'ArrowRight') { e.preventDefault(); nextQ(); return; }
  if (s.mode === 'recite' || s.reviewing) {
    if (key === 'Enter') { e.preventDefault(); nextQ(); }
    return;
  }
  if (s.mode === 'exam') {
    if (q.type === 'judge') {
      if (key === '1' || key.toLowerCase() === 'a') pickOption('对');
      else if (key === '2' || key.toLowerCase() === 'b') pickOption('错');
    } else if (q.type === 'single' || q.type === 'multi') {
      var k = key.toUpperCase();
      if (k.length === 1 && k >= 'A' && k <= 'J' && (q.options || []).some(function (o) { return o.key === k; })) pickOption(k);
    }
    return;
  }
  if (key === 'Enter') {
    if (q.type === 'essay') {
      var a = s.answers[q.id];
      if (!a || !a.submitted) { e.preventDefault(); submitCurrent(); }
      else if (a.ok === true || a.ok === false) { e.preventDefault(); nextQ(); }
    } else {
      var a2 = s.answers[q.id];
      e.preventDefault();
      if (a2 && a2.submitted) nextQ(); else submitCurrent();
    }
    return;
  }
  if (q.type === 'judge') {
    if (key === '1' || key.toLowerCase() === 'a') pickOption('对');
    else if (key === '2' || key.toLowerCase() === 'b') pickOption('错');
  } else if (q.type === 'single' || q.type === 'multi') {
    var kk = key.toUpperCase();
    if (kk.length === 1 && kk >= 'A' && kk <= 'J' && (q.options || []).some(function (o) { return o.key === kk; })) pickOption(kk);
  }
});

(function init() {
  applyTheme();
  S.view = 'home';
  render();
})();
