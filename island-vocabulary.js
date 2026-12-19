import words from './island-vocabulary-data.json';
import { goldPractice } from './island-toeic.js';
import { chooseRound, createProgress, progressKey } from './island-vocabulary-progress.js';

const profiles = {
  beacon: ['國小入門', 'p'],
  taurus: ['國中基礎', 'b'],
  gemini: ['國中延伸', 'c'],
  cancer: ['高中詞彙第 1 級', '1'],
  leo: ['高中詞彙第 2 級', '2'],
  virgo: ['高中詞彙第 3 級', '3'],
  libra: ['高中詞彙第 4 級', '4'],
  scorpio: ['高中詞彙第 5 級', '5'],
  sagittarius: ['高中詞彙第 6 級', '6'],
  capricorn: ['全民英檢初級 A2', 'e'],
  aquarius: ['全民英檢中級 B1', 'i'],
  pisces: ['全民英檢中高級 B2', 'h'],
};
const gradeNames = {
  b: '課綱基本 1,200', c: '課綱常用 800',
  e: '全民英檢初級 A2', i: '全民英檢中級 B1', h: '全民英檢中高級 B2',
  n: 'NGSL 1.2', s: 'NGSL 補充表', t: 'TSL 1.2',
};
const byTerm = new Map(words.map(entry => [entry[0].toLowerCase(), entry]));
const pools = new Map(Object.entries(profiles).map(([id, [, code]]) => [
  id, words.filter(([, tags, supplemental]) => (supplemental === 'beacon' ? 'taurus' : supplemental) === id
    || (tags.includes(code) && (id !== 'taurus' || !tags.includes('p')))),
]));

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function sources(term) {
  const entry = byTerm.get(term.toLowerCase());
  return entry ? [...entry[1]].filter(code => code !== 'p').map(code => gradeNames[code] ?? '大考中心第 ' + code + ' 級').join(' · ') : '';
}

function spellingQuestion([term]) {
  const positions = [...term.matchAll(/[A-Za-z]/g)].map(match => match.index);
  if (positions.length < 3) return { type: 'memory', term, answer: term };
  const position = positions[Math.floor(Math.random() * positions.length)];
  const head = term.slice(0, position);
  const tail = term.slice(position + 1);
  const answer = term[position];
  const alphabet = answer === answer.toUpperCase() ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'abcdefghijklmnopqrstuvwxyz';
  const distractors = [...alphabet].filter(letter => letter !== answer && !byTerm.has((head + letter + tail).toLowerCase()));
  return { type: 'choice', kind: '拼字填空', term, answer, prompt: head + '＿' + tail,
    options: shuffle([answer, ...shuffle(distractors).slice(0, 3)]) };
}

function goldQuestions() {
  return goldPractice.map(([kind, passage, options, explanation, question, term]) => ({
    type: kind === '聽力理解' ? 'listening' : 'choice',
    kind, passage, prompt: question ?? '選出最合適的答案。',
    options: shuffle(options), answer: options[0], explanation, term: term ?? options[0],
  }));
}

export function createVocabularyPractice({ beforeOpen }) {
  const $ = id => document.getElementById(id);
  const dialog = $('vocab-dialog');
  const launch = $('vocab-open');
  const gold = $('vocab-gold');
  const reviewLaunch = $('vocab-open-review');
  const review = $('vocab-review');
  const reviewBack = $('vocab-review-back');
  const reviewList = $('vocab-review-list');
  const progress = createProgress();
  const form = $('vocab-form');
  const input = $('vocab-input');
  const options = $('vocab-options');
  const next = $('vocab-next');
  const listen = $('vocab-listen');
  const transcript = $('vocab-transcript');
  const passage = $('vocab-passage');
  const sound = 'speechSynthesis' in window;
  let island;
  let title;
  let roundIsland;
  let mistakes;
  let mode;
  let questions;
  let index;
  let correct;
  let answered;

  function updateIslandProgress() {
    const pool = pools.get(island);
    if (pool) {
      const results = progress.island(island);
      const practiced = pool.filter(([term]) => results[term] === 1 || results[term] === -1).length;
      $('vocab-level').textContent = profiles[island][0] + ' · 已練 '
        + practiced.toLocaleString('zh-TW') + '／' + pool.length.toLocaleString('zh-TW') + ' 詞';
    }
    reviewLaunch.hidden = island !== 'pisces' || !progress.gold()?.wrong?.length;
  }

  function grade(answer) {
    const question = questions[index];
    if (answered || !question) return;
    answered = true;
    const pass = answer.trim().toLowerCase() === question.answer.toLowerCase();
    if (pass) correct++;
    if (mode) {
      if (!pass) {
        const { kind, passage, prompt, explanation } = question;
        mistakes.push({ number: index + 1, kind, passage, prompt, explanation, answer: question.answer, selected: answer });
      }
      if (index + 1 === questions.length) {
        progress.saveGold(mistakes, correct);
        updateIslandProgress();
      }
    } else {
      progress.record(roundIsland, question.term, pass);
      updateIslandProgress();
    }
    for (const button of options.children) {
      button.disabled = true;
      if (button.textContent === question.answer) button.dataset.correct = 'true';
      else if (button.textContent === answer) button.dataset.incorrect = 'true';
    }
    form.hidden = true;
    $('vocab-feedback').textContent = (pass ? '答對了' : '正解是 ' + question.answer)
      + (question.explanation ? '。' + question.explanation : '。完整詞條為 ' + question.term + '。');
    const attribution = sources(question.term);
    $('vocab-source').textContent = attribution ? '詞條 ' + question.term + ' · ' + attribution : '';
    next.hidden = false;
    next.textContent = index + 1 === questions.length ? '查看結果' : '下一題';
    next.focus({ preventScroll: true });
  }

  function clearQuestion() {
    if (sound) speechSynthesis.cancel();
    answered = false;
    review.hidden = true;
    reviewBack.hidden = true;
    reviewList.hidden = true;
    reviewList.replaceChildren();
    $('vocab-retry').hidden = true;
    options.replaceChildren();
    form.hidden = true;
    listen.hidden = true;
    transcript.hidden = true;
    transcript.setAttribute('aria-expanded', 'false');
    $('vocab-memory').hidden = true;
    passage.hidden = true;
    next.hidden = true;
    $('vocab-feedback').textContent = '';
    $('vocab-source').textContent = '';
  }

  function render() {
    clearQuestion();
    $('vocab-note').hidden = !mode;
    const question = questions[index];
    if (!question) {
      $('vocab-progress').textContent = '本回合完成';
      $('vocab-prompt').textContent = '答對 ' + correct + '／' + questions.length + ' 題';
      $('vocab-retry').hidden = false;
      review.hidden = !mode || !mistakes.length;
      if (mode && !mistakes.length) $('vocab-feedback').textContent = '這回合沒有錯題。';
      $('vocab-retry').focus();
      return;
    }
    $('vocab-progress').textContent = (index + 1) + '／' + questions.length + ' · ' + (question.kind ?? '看字拼寫');
    $('vocab-prompt').textContent = question.prompt ?? question.term;
    if (!mode) {
      $('vocab-prompt').textContent = question.term;
      $('vocab-memory').hidden = false;
      listen.hidden = !sound;
      $('vocab-prompt').focus({ preventScroll: true });
      return;
    }
    if (question.type === 'listening') {
      listen.hidden = !sound;
      transcript.hidden = false;
      transcript.textContent = '顯示逐字稿';
    } else if (question.passage) {
      passage.textContent = question.passage;
      passage.hidden = false;
    }
    showOptions(question);
  }

  function showOptions(question) {
    for (const label of question.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.lang = 'en';
      button.addEventListener('click', () => grade(label));
      options.append(button);
    }
    $('vocab-prompt').focus({ preventScroll: true });
  }

  function openReview(fromRound) {
    const saved = fromRound ? { wrong: mistakes, correct } : progress.gold();
    if (!saved?.wrong?.length) return;
    clearQuestion();
    $('vocab-title').textContent = title + ' · 多益錯題回顧';
    $('vocab-note').hidden = true;
    $('vocab-progress').textContent = '答對 ' + saved.correct + '／' + goldPractice.length + ' 題';
    $('vocab-prompt').textContent = saved.wrong.length + ' 道錯題';
    reviewBack.hidden = !fromRound;
    reviewList.hidden = false;
    for (const item of saved.wrong) {
      const row = document.createElement('li');
      const detail = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = '第 ' + item.number + ' 題 · ' + item.kind;
      detail.append(heading);
      for (const content of [item.passage, item.prompt, '你的答案　' + item.selected,
        '正解　' + item.answer, '解析　' + item.explanation]) {
        const line = document.createElement('p');
        line.textContent = content;
        detail.append(line);
      }
      row.append(detail);
      reviewList.append(row);
    }
    reviewList.querySelector('details').open = true;
    if (!dialog.open) {
      beforeOpen();
      dialog.showModal();
    }
    $('vocab-prompt').focus({ preventScroll: true });
  }

  function start(goldMode) {
    mode = goldMode;
    roundIsland = island;
    mistakes = [];
    index = correct = 0;
    questions = mode ? goldQuestions()
      : chooseRound(pools.get(roundIsland), progress.island(roundIsland), shuffle).map(spellingQuestion);
    $('vocab-title').textContent = title + ' · ' + (mode ? '多益金色證書綜合練習' : profiles[island][0]);
    $('vocab-note').hidden = !mode;
    if (!dialog.open) {
      beforeOpen();
      dialog.showModal();
    }
    render();
  }

  launch.addEventListener('click', () => start(false));
  gold.addEventListener('click', () => start(true));
  reviewLaunch.addEventListener('click', () => openReview(false));
  review.addEventListener('click', () => openReview(true));
  reviewBack.addEventListener('click', render);
  window.addEventListener('storage', event => {
    if (event.key === progressKey || event.key === null) updateIslandProgress();
  });
  $('vocab-close').addEventListener('click', () => dialog.close());
  $('vocab-retry').addEventListener('click', () => start(mode));
  next.addEventListener('click', () => { index++; render(); });
  dialog.addEventListener('close', () => { if (sound) speechSynthesis.cancel(); });
  $('vocab-memory').addEventListener('click', () => {
    const question = questions[index];
    $('vocab-memory').hidden = true;
    listen.hidden = true;
    if (sound) speechSynthesis.cancel();
    if (question.type === 'choice') {
      $('vocab-prompt').textContent = question.prompt;
      showOptions(question);
      return;
    }
    $('vocab-prompt').textContent = '拼出剛才的詞。';
    input.value = '';
    form.hidden = false;
    input.focus();
  });
  form.addEventListener('submit', event => { event.preventDefault(); if (input.value.trim()) grade(input.value); });
  listen.addEventListener('click', () => {
    speechSynthesis.cancel();
    const question = questions[index];
    const speech = new SpeechSynthesisUtterance(question.passage ?? question.term);
    speech.lang = 'en-US';
    speech.rate = .9;
    speechSynthesis.speak(speech);
  });
  transcript.addEventListener('click', () => {
    passage.hidden = !passage.hidden;
    passage.textContent = questions[index].passage;
    transcript.textContent = passage.hidden ? '顯示逐字稿' : '隱藏逐字稿';
    transcript.setAttribute('aria-expanded', String(!passage.hidden));
  });

  return {
    show(id, name) {
      island = id;
      title = name;
      const pool = pools.get(id);
      launch.hidden = !pool?.length;
      gold.hidden = id !== 'pisces';
      $('vocab-level').hidden = !pool?.length;
      updateIslandProgress();
    },
  };
}
