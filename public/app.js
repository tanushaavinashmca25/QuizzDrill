const setupScreen = document.getElementById('setup-screen');
const loadingScreen = document.getElementById('loading-screen');
const quizScreen = document.getElementById('quiz-screen');
const resultsScreen = document.getElementById('results-screen');

const setupForm = document.getElementById('setup-form');
const setupError = document.getElementById('setup-error');
const loadingText = document.getElementById('loading-text');

const QUESTION_SECONDS = 50;

let questions = [];
let currentIndex = 0;
let score = 0;
let currentSubject = '';
let answered = false;
let timerInterval = null;
let timeLeft = QUESTION_SECONDS;

const loadingMessages = [
  'Writing your questions…',
  'Checking what actually shows up in real exams…',
  'Thinking up tricky wrong answers…',
  'Almost ready…'
];

function showScreen(screen) {
  [setupScreen, loadingScreen, quizScreen, resultsScreen].forEach((s) => { s.hidden = true; });
  screen.hidden = false;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

setupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setupError.hidden = true;

  const subject = document.getElementById('subject').value.trim();
  const numQuestions = document.getElementById('numQuestions').value;
  const difficulty = document.getElementById('difficulty').value;
  const useGrounding = document.getElementById('useGrounding').checked;

  if (!subject) return;

  currentSubject = subject;
  showScreen(loadingScreen);

  let msgIndex = 0;
  loadingText.textContent = loadingMessages[0];
  const loadingInterval = setInterval(() => {
    msgIndex = (msgIndex + 1) % loadingMessages.length;
    loadingText.textContent = loadingMessages[msgIndex];
  }, 1800);

  try {
    const res = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, numQuestions, difficulty, useGrounding })
    });
    const data = await res.json();

    clearInterval(loadingInterval);

    if (!res.ok || !data.questions || !data.questions.length) {
      throw new Error(data.error || 'Could not generate a quiz. Try again.');
    }

    questions = data.questions;
    currentIndex = 0;
    score = 0;
    showScreen(quizScreen);
    renderQuestion();
  } catch (err) {
    clearInterval(loadingInterval);
    showScreen(setupScreen);
    setupError.textContent = err.message || 'Something went wrong. Try again.';
    setupError.hidden = false;
  }
});

function renderQuestion() {
  const q = questions[currentIndex];
  answered = false;

  document.getElementById('quiz-subject').textContent = currentSubject;
  document.getElementById('quiz-progress').textContent = `Q${currentIndex + 1} / ${questions.length}`;
  document.getElementById('quiz-score').textContent = `Score: ${score}`;
  document.getElementById('progress-fill').style.width = `${(currentIndex / questions.length) * 100}%`;
  document.getElementById('question-text').textContent = q.question;

  const optionsList = document.getElementById('options-list');
  optionsList.innerHTML = '';

  const letters = ['A', 'B', 'C', 'D'];
  q.options.forEach((optionText, i) => {
    const btn = document.createElement('button');
    btn.className = 'option';
    btn.type = 'button';
    btn.innerHTML = `<span class="option-letter">${letters[i]}</span><span>${escapeHtml(optionText)}</span>`;
    btn.addEventListener('click', () => selectOption(i));
    optionsList.appendChild(btn);
  });

  document.getElementById('explanation').hidden = true;
  document.getElementById('next-btn').hidden = true;

  startTimer();
}

function startTimer() {
  clearTimer();
  timeLeft = QUESTION_SECONDS;
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerDisplay();
    if (timeLeft <= 0) {
      clearTimer();
      lockQuestion(null);
    }
  }, 1000);
}

function clearTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimerDisplay() {
  const el = document.getElementById('quiz-timer');
  el.textContent = `⏱ ${timeLeft}s`;
  el.classList.toggle('low', timeLeft <= 10);
}

function selectOption(selectedIndex) {
  if (answered) return;
  lockQuestion(selectedIndex);
}

function lockQuestion(selectedIndex) {
  if (answered) return;
  answered = true;
  clearTimer();

  const q = questions[currentIndex];
  const allOptions = document.querySelectorAll('.option');
  allOptions.forEach((opt) => opt.classList.add('locked'));

  const isCorrect = selectedIndex !== null && selectedIndex === q.correctIndex;
  if (isCorrect) score++;

  if (selectedIndex !== null) {
    allOptions[selectedIndex].classList.add(isCorrect ? 'correct' : 'wrong');
    const stamp = document.createElement('span');
    stamp.className = `stamp ${isCorrect ? 'correct' : 'wrong'}`;
    stamp.textContent = isCorrect ? '✓ correct' : '✗ wrong';
    allOptions[selectedIndex].appendChild(stamp);
  }

  if (!isCorrect) {
    allOptions[q.correctIndex].classList.add('correct');
    if (selectedIndex === null) {
      const stamp = document.createElement('span');
      stamp.className = 'stamp correct';
      stamp.textContent = '✓ correct';
      allOptions[q.correctIndex].appendChild(stamp);
    }
  }

  document.getElementById('quiz-score').textContent = `Score: ${score}`;

  const explanationEl = document.getElementById('explanation');
  const prefix = selectedIndex === null ? "⏱ Time's up. " : '';
  const explanationText = `${prefix}${q.explanation || ''}`;
  explanationEl.textContent = explanationText;
  explanationEl.hidden = !explanationText.trim();

  document.getElementById('next-btn').hidden = false;
}

function goToNext() {
  currentIndex++;
  if (currentIndex >= questions.length) {
    showResults();
  } else {
    renderQuestion();
  }
}

document.getElementById('next-btn').addEventListener('click', goToNext);

function showResults() {
  clearTimer();
  document.getElementById('progress-fill').style.width = '100%';
  const pct = Math.round((score / questions.length) * 100);

  document.getElementById('results-title').textContent = `${currentSubject} — done`;
  document.getElementById('results-score').textContent = `${score} / ${questions.length}`;

  let message;
  if (pct >= 80) message = "Strong round — you're placement-ready on this one.";
  else if (pct >= 50) message = 'Decent, but a few gaps to close. Worth another pass.';
  else message = "Rough one — that's exactly what these drills are for. Run it again.";

  document.getElementById('results-message').textContent = message;
  showScreen(resultsScreen);
}

document.getElementById('retry-btn').addEventListener('click', () => {
  document.getElementById('subject').value = '';
  showScreen(setupScreen);
});

// Keyboard shortcuts: A-D to answer, Enter to advance — only while the quiz screen is active.
document.addEventListener('keydown', (e) => {
  if (quizScreen.hidden) return;

  const key = e.key.toLowerCase();
  const letterIndex = ['a', 'b', 'c', 'd'].indexOf(key);

  if (letterIndex !== -1 && !answered) {
    const options = document.querySelectorAll('.option');
    if (options[letterIndex]) {
      selectOption(letterIndex);
    }
  } else if (key === 'enter' && answered) {
    goToNext();
  }
});
