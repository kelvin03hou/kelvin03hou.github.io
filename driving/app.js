(() => {
  'use strict';

  const STORAGE_KEY = 'macau_driving_practice_v1';
  const $ = (id) => document.getElementById(id);
  const storageIndicator = document.querySelector('.storage-indicator');

  let data;
  let state = loadState();
  let activeAttemptId = null;
  let clockTimer = null;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        selectedBookletId: saved.selectedBookletId || 'A',
        attempts: Array.isArray(saved.attempts) ? saved.attempts : []
      };
    } catch {
      return { selectedBookletId: 'A', attempts: [] };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageIndicator.classList.remove('is-unavailable');
      $('storage-status').textContent = '紀錄保存在此裝置';
      return true;
    } catch {
      storageIndicator.classList.add('is-unavailable');
      $('storage-status').textContent = '無法儲存作答紀錄';
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function bookletById(id) {
    return data.booklets.find((booklet) => booklet.id === id);
  }

  function questionById(bookletId, id) {
    return bookletById(bookletId)?.questions.find((question) => question.id === id);
  }

  function currentAttempt() {
    return state.attempts.find((attempt) => attempt.id === activeAttemptId);
  }

  function dateTime(value) {
    return new Intl.DateTimeFormat('zh-TW', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value));
  }

  function elapsedSeconds(attempt) {
    const end = attempt.finishedAt ? new Date(attempt.finishedAt).getTime() : Date.now();
    return Math.max(0, Math.floor((end - new Date(attempt.startedAt).getTime()) / 1000));
  }

  function durationLabel(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes ? `${minutes} 分 ${remainder} 秒` : `${remainder} 秒`;
  }

  function formatClock(seconds) {
    const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
    const remainder = (seconds % 60).toString().padStart(2, '0');
    return `${minutes}:${remainder}`;
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function renderTopics() {
    $('topic-list').innerHTML = data.booklets.map((booklet) => `
      <button class="topic-button" type="button" data-topic="${booklet.id}" aria-current="${state.selectedBookletId === booklet.id}">
        <span class="topic-code">${booklet.id}</span>
        <span class="topic-button-name">${escapeHtml(booklet.title)}</span>
        <span class="topic-button-count">${booklet.count} 題</span>
      </button>
    `).join('');

    $('total-question-count').textContent = data.booklets.reduce((sum, booklet) => sum + booklet.count, 0);
    $('booklet-count').textContent = `${data.booklets.length} 個專題`;
  }

  function openAttemptsFor(bookletId) {
    return state.attempts
      .filter((attempt) => attempt.bookletId === bookletId && attempt.status === 'in-progress')
      .sort((first, second) => new Date(second.startedAt) - new Date(first.startedAt));
  }

  function selectBooklet(id) {
    state.selectedBookletId = id;
    saveState();
    renderTopics();
    renderSelectedTopic();
    renderHistory();
  }

  function renderSelectedTopic() {
    const booklet = bookletById(state.selectedBookletId) || data.booklets[0];
    state.selectedBookletId = booklet.id;
    const bookletIndex = data.booklets.findIndex((item) => item.id === booklet.id) + 1;
    $('selected-topic-index').textContent = booklet.id;
    $('selected-topic-label').textContent = `第${['一', '二', '三', '四', '五'][bookletIndex - 1]}分冊`;
    $('selected-topic-title').textContent = booklet.title;
    $('selected-topic-count').textContent = booklet.count;
    $('source-link').href = `../${encodeURIComponent(booklet.pdf)}`;
    $('source-link').textContent = '開啟原冊 ↗';
    $('question-count').querySelector('option[value="all"]').textContent = `全冊 ${booklet.count} 題`;

    const inProgress = openAttemptsFor(booklet.id);
    $('resume-button').hidden = inProgress.length === 0;
    $('start-button').textContent = inProgress.length ? '開始新練習' : '開始練習';
  }

  function makeWrongSnapshot(attempt, questionId, selected) {
    const question = questionById(attempt.bookletId, questionId);
    if (!question || selected === question.answer) return null;
    return {
      number: question.number,
      stem: question.stem,
      options: question.options,
      images: question.images,
      selected,
      correct: question.answer
    };
  }

  function refreshAttemptStats(attempt) {
    const answered = Object.keys(attempt.answers);
    attempt.answeredCount = answered.length;
    attempt.correctCount = answered.reduce((total, questionId) => {
      const question = questionById(attempt.bookletId, questionId);
      return total + (question && attempt.answers[questionId] === question.answer ? 1 : 0);
    }, 0);
    attempt.wrongQuestions = answered
      .map((questionId) => makeWrongSnapshot(attempt, questionId, attempt.answers[questionId]))
      .filter(Boolean);
  }

  function startAttempt() {
    const booklet = bookletById(state.selectedBookletId);
    const requested = $('question-count').value;
    const count = requested === 'all' ? booklet.count : Math.min(Number(requested), booklet.count);
    const selectedQuestions = shuffle(booklet.questions).slice(0, count);
    const attempt = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      bookletId: booklet.id,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      status: 'in-progress',
      questionIds: selectedQuestions.map((question) => question.id),
      currentIndex: 0,
      answers: {},
      answeredCount: 0,
      correctCount: 0,
      wrongQuestions: []
    };
    state.attempts.unshift(attempt);
    activeAttemptId = attempt.id;
    saveState();
    renderQuiz();
  }

  function resumeAttempt() {
    const attempt = openAttemptsFor(state.selectedBookletId)[0];
    if (!attempt) return;
    activeAttemptId = attempt.id;
    renderQuiz();
  }

  function showHome() {
    clearInterval(clockTimer);
    activeAttemptId = null;
    $('quiz-view').hidden = true;
    $('home-view').hidden = false;
    renderTopics();
    renderSelectedTopic();
    renderHistory();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderQuiz() {
    const attempt = currentAttempt();
    if (!attempt) return showHome();
    $('home-view').hidden = true;
    $('quiz-view').hidden = false;
    $('question-view').hidden = false;
    $('result-view').hidden = true;
    $('result-review').hidden = true;
    $('quiz-topic-label').textContent = `${attempt.bookletId} 組・${bookletById(attempt.bookletId).title}`;
    clearInterval(clockTimer);
    updateClock();
    clockTimer = setInterval(updateClock, 1000);
    renderQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateClock() {
    const attempt = currentAttempt();
    if (attempt) $('quiz-clock').textContent = formatClock(elapsedSeconds(attempt));
  }

  function renderQuestion() {
    const attempt = currentAttempt();
    const booklet = bookletById(attempt.bookletId);
    const questionId = attempt.questionIds[attempt.currentIndex];
    const question = questionById(attempt.bookletId, questionId);
    const total = attempt.questionIds.length;
    const displayIndex = attempt.currentIndex + 1;
    const progress = Math.round((displayIndex / total) * 100);
    const hasAnswer = Object.prototype.hasOwnProperty.call(attempt.answers, questionId);
    const selected = attempt.answers[questionId];

    $('question-progress-label').textContent = `第 ${displayIndex} / ${total} 題`;
    $('question-progress-percent').textContent = `${progress}%`;
    $('question-progress-bar').style.width = `${progress}%`;
    $('question-booklet-label').textContent = `${booklet.id} 組・${booklet.title}`;
    $('question-source-number').textContent = `原題 ${question.number}`;
    $('question-stem').textContent = question.stem;
    $('question-images').innerHTML = question.images.map((image, index) => `
      <img src="${escapeHtml(image)}" alt="第 ${question.figures[index]} 圖" />
    `).join('');
    $('answer-options').innerHTML = question.options.map((option) => {
      const isCorrect = hasAnswer && option.label === question.answer;
      const isWrong = hasAnswer && selected === option.label && !isCorrect;
      const classes = ['answer-option', isCorrect ? 'is-correct' : '', isWrong ? 'is-wrong' : '']
        .filter(Boolean).join(' ');
      return `
        <button class="${classes}" type="button" data-option="${option.label}" ${hasAnswer ? 'disabled' : ''}>
          <span class="answer-letter">${option.label}</span>
          <span>${escapeHtml(option.text)}</span>
        </button>
      `;
    }).join('');

    const feedback = $('answer-feedback');
    feedback.hidden = !hasAnswer;
    feedback.classList.toggle('is-wrong', hasAnswer && selected !== question.answer);
    if (hasAnswer) {
      feedback.textContent = selected === question.answer
        ? '答對了'
        : selected
          ? `未答對，正確答案是 ${question.answer}`
          : `已略過，正確答案是 ${question.answer}`;
    }
    $('skip-button').hidden = hasAnswer;
    $('next-button').hidden = !hasAnswer;
    $('next-button').textContent = displayIndex === total ? '查看成績 →' : '下一題 →';
  }

  function recordAnswer(option) {
    const attempt = currentAttempt();
    const questionId = attempt.questionIds[attempt.currentIndex];
    if (Object.prototype.hasOwnProperty.call(attempt.answers, questionId)) return;
    attempt.answers[questionId] = option;
    refreshAttemptStats(attempt);
    saveState();
    renderQuestion();
  }

  function advanceQuestion() {
    const attempt = currentAttempt();
    if (attempt.currentIndex + 1 < attempt.questionIds.length) {
      attempt.currentIndex += 1;
      saveState();
      renderQuestion();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    completeAttempt(attempt);
  }

  function completeAttempt(attempt) {
    for (const questionId of attempt.questionIds) {
      if (!Object.prototype.hasOwnProperty.call(attempt.answers, questionId)) {
        attempt.answers[questionId] = null;
      }
    }
    attempt.status = 'completed';
    attempt.finishedAt = new Date().toISOString();
    refreshAttemptStats(attempt);
    saveState();
    renderResult();
  }

  function renderReviewItem(item) {
    const selectedText = item.selected
      ? item.options.find((option) => option.label === item.selected)?.text || ''
      : '未作答';
    const correctText = item.options.find((option) => option.label === item.correct)?.text || '';
    return `
      <article class="review-item">
        <h3>原題 ${item.number}　${escapeHtml(item.stem)}</h3>
        ${item.images?.length ? `<img class="review-image" src="${escapeHtml(item.images[0])}" alt="原題圖示" />` : ''}
        <p>你的答案：${item.selected || '未作答'}${selectedText ? `・${escapeHtml(selectedText)}` : ''}</p>
        <p class="review-answer">正確答案：${item.correct}・${escapeHtml(correctText)}</p>
      </article>
    `;
  }

  function renderResult() {
    clearInterval(clockTimer);
    const attempt = currentAttempt();
    const total = attempt.questionIds.length;
    const accuracy = Math.round((attempt.correctCount / total) * 100);
    $('question-view').hidden = true;
    $('result-view').hidden = false;
    $('result-score').textContent = `${attempt.correctCount} / ${total}`;
    $('result-duration').textContent = durationLabel(elapsedSeconds(attempt));
    $('result-accuracy').textContent = `${accuracy}%`;
    $('result-wrong-list').innerHTML = attempt.wrongQuestions.length
      ? attempt.wrongQuestions.map(renderReviewItem).join('')
      : '<p class="empty-history">本次全數答對。</p>';
  }

  function renderHistoryEntry(attempt) {
    const booklet = bookletById(attempt.bookletId);
    const completed = attempt.status === 'completed';
    const score = completed
      ? `${attempt.correctCount} / ${attempt.questionIds.length} 正確`
      : `${attempt.correctCount} 正確・已答 ${attempt.answeredCount} 題`;
    const wrongQuestions = attempt.wrongQuestions || [];
    const details = wrongQuestions.length
      ? wrongQuestions.map(renderReviewItem).join('')
      : '<p class="empty-history">目前沒有錯題。</p>';
    return `
      <article class="history-entry">
        <div class="history-entry-head">
          <div>
            <h3 class="history-entry-title">${booklet.id} 組・${escapeHtml(booklet.title)}</h3>
            <p class="history-entry-time">開始時間 ${dateTime(attempt.startedAt)}</p>
            <p class="history-entry-meta">${completed ? `完成於 ${dateTime(attempt.finishedAt)}・用時 ${durationLabel(elapsedSeconds(attempt))}` : '尚未完成'}</p>
          </div>
          <span class="history-score ${completed ? '' : 'is-pending'}">${score}</span>
        </div>
        ${!completed ? `<button class="text-button" type="button" data-resume-attempt="${escapeHtml(attempt.id)}">繼續作答 →</button>` : ''}
        <details>
          <summary>錯題回顧（${wrongQuestions.length}）</summary>
          <div class="history-review">${details}</div>
        </details>
      </article>
    `;
  }

  function renderHistory() {
    const attempts = [...state.attempts].sort((first, second) => new Date(second.startedAt) - new Date(first.startedAt));
    $('clear-history-button').hidden = attempts.length === 0;
    $('history-list').innerHTML = attempts.length
      ? attempts.map(renderHistoryEntry).join('')
      : '<p class="empty-history">完成一次專題練習後，紀錄會顯示在這裡。</p>';
  }

  function showResultReview() {
    $('result-review').hidden = false;
    $('result-review').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function init() {
    try {
      const response = await fetch('./data/questions.json');
      if (!response.ok) throw new Error('Question data unavailable');
      data = await response.json();
      $('loading-state').hidden = true;
      $('home-view').hidden = false;
      renderTopics();
      renderSelectedTopic();
      renderHistory();
    } catch {
      $('loading-state').hidden = true;
      $('error-state').hidden = false;
    }
  }

  $('topic-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-topic]');
    if (button) selectBooklet(button.dataset.topic);
  });
  $('start-button').addEventListener('click', startAttempt);
  $('resume-button').addEventListener('click', resumeAttempt);
  $('back-button').addEventListener('click', showHome);
  $('answer-options').addEventListener('click', (event) => {
    const button = event.target.closest('[data-option]');
    if (button) recordAnswer(button.dataset.option);
  });
  $('skip-button').addEventListener('click', () => recordAnswer(null));
  $('next-button').addEventListener('click', advanceQuestion);
  $('finish-button').addEventListener('click', showHome);
  $('review-button').addEventListener('click', showResultReview);
  $('result-wrong-list').addEventListener('click', () => {});
  $('history-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-resume-attempt]');
    if (!button) return;
    activeAttemptId = button.dataset.resumeAttempt;
    renderQuiz();
  });
  $('clear-history-button').addEventListener('click', () => {
    if (!window.confirm('要清除這部裝置上的所有作答紀錄嗎？')) return;
    state.attempts = [];
    saveState();
    renderHistory();
    renderSelectedTopic();
  });

  init();
})();