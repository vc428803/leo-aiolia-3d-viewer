const steps = [
  {
    title: '第一次來獅子座群島？',
    copy: '跟著畫面上的提示，快速了解怎麼看島、開船和進入編輯器。你可以隨時跳過。',
  },
  {
    title: '拖曳地圖，換個角度',
    copy: '用滑鼠或單指拖曳 3D 場景來旋轉。滾輪或雙指可縮放，想回到起點時就按「全景」。',
    target: '#viewport', editing: false,
  },
  {
    title: '點一座島看看',
    copy: '點島嶼、島名或雷達上的圓點，船就會自動駛過去。抵達後，鏡頭會切到島嶼近景並打開資訊卡。',
    target: '#radar', editing: false,
  },
  {
    title: '選擇怎麼逛群島',
    copy: '「環島導覽」會自動帶你逐島瀏覽。「自由航海」可以自己駕船，用 WASD、方向鍵或手機方向按鈕控制。',
    target: '#tour, #sail', editing: false,
  },
  {
    title: '想動手改？開啟編輯器',
    copy: '按右上角「開啟編輯器」，就能調整島嶼、建築、天氣與航道。手機直放時，編輯面板在地圖下方。',
    target: '#mode', editing: false,
  },
  {
    title: '存下修改，或下載整個網站',
    copy: '「存檔」會把修改記在這台瀏覽器。「匯出 HTML」會下載一個檔案，給別人也能直接開啟。',
    target: '#editor .panel-footer', editing: true,
  },
  {
    title: '要驗收作業？看學習單的 12 關',
    copy: '點「作業導覽」可查看原始提示詞，並逐關試玩對應功能。想找回這份操作教學，隨時按上方「教學」。',
    target: '#guide-open', editing: false,
  },
];

const seenKey = 'leo-aiolia-introduction-v1';

export function createOnboarding({ getEditing, setEditing, prepare }) {
  const $ = id => document.getElementById(id);
  const overlay = $('onboarding');
  const card = $('onboarding-card');
  const spotlight = $('onboarding-spotlight');
  const next = $('onboarding-next');
  const previous = $('onboarding-prev');
  let session;
  let positionFrame;

  function position() {
    positionFrame = 0;
    if (!session) return;
    const stage = overlay.getBoundingClientRect();
    const margin = 12;
    const gap = 13;
    const padding = 5;
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    const step = steps[session.index];
    const targets = step.target ? Array.from(document.querySelectorAll(step.target)) : [];
    const bounds = targets.map(target => target.getBoundingClientRect())
      .filter(rect => rect.width && rect.height && rect.right > stage.left && rect.left < stage.right
        && rect.bottom > stage.top && rect.top < stage.bottom);
    let left = (stage.width - cardWidth) / 2;
    let top = stage.height - cardHeight - margin;
    spotlight.hidden = bounds.length === 0;
    if (bounds.length) {
      const x = Math.max(2, Math.min(...bounds.map(rect => rect.left - stage.left)) - padding);
      const y = Math.max(2, Math.min(...bounds.map(rect => rect.top - stage.top)) - padding);
      const right = Math.min(stage.width - 2, Math.max(...bounds.map(rect => rect.right - stage.left)) + padding);
      const bottom = Math.min(stage.height - 2, Math.max(...bounds.map(rect => rect.bottom - stage.top)) + padding);
      Object.assign(spotlight.style, {
        left: x + 'px', top: y + 'px', width: right - x + 'px', height: bottom - y + 'px',
      });
      left = (x + right - cardWidth) / 2;
      if (bottom + gap + cardHeight + margin <= stage.height) top = bottom + gap;
      else if (y >= cardHeight + gap + margin) top = y - cardHeight - gap;
      else if (right + gap + cardWidth + margin <= stage.width) {
        left = right + gap;
        top = y;
      } else if (x >= cardWidth + gap + margin) {
        left = x - cardWidth - gap;
        top = y;
      }
    }
    card.style.left = Math.max(margin, Math.min(left, stage.width - cardWidth - margin)) + 'px';
    card.style.top = Math.max(margin, Math.min(top, stage.height - cardHeight - margin)) + 'px';
  }

  function refresh() {
    if (session && !positionFrame) positionFrame = requestAnimationFrame(position);
  }

  function show(index) {
    if (!session) return;
    session.index = index;
    const step = steps[index];
    overlay.dataset.step = String(index);
    $('onboarding-title').textContent = step.title;
    $('onboarding-copy').textContent = step.copy;
    $('onboarding-count').textContent = index ? '第 ' + index + '／' + (steps.length - 1) + ' 步' : '新手操作教學';
    previous.hidden = index < 2;
    $('onboarding-dismiss').textContent = index ? '跳過教學' : '先自己逛';
    next.textContent = !index ? '開始教學' : index === steps.length - 1 ? '完成' : '下一步';
    if (step.editing !== undefined && step.editing !== getEditing()) setEditing(step.editing);
    refresh();
  }

  function open({ focus = true } = {}) {
    if (session) return;
    prepare();
    session = { index: 0, preferredEditing: getEditing() };
    overlay.hidden = false;
    $('onboarding-open').setAttribute('aria-expanded', 'true');
    show(0);
    if (focus) next.focus({ preventScroll: true });
  }

  function close({ focus = true } = {}) {
    if (!session) return;
    const returnToEditor = session.preferredEditing;
    session = undefined;
    overlay.hidden = true;
    $('onboarding-open').setAttribute('aria-expanded', 'false');
    try { localStorage.setItem(seenKey, '1'); } catch {}
    if (getEditing() !== returnToEditor) setEditing(returnToEditor);
    if (focus) $('onboarding-open').focus({ preventScroll: true });
  }

  $('onboarding-open').addEventListener('click', () => session ? close() : open());
  $('onboarding-dismiss').addEventListener('click', () => close());
  previous.addEventListener('click', () => show(session.index - 1));
  next.addEventListener('click', () => session.index === steps.length - 1 ? close() : show(session.index + 1));
  window.addEventListener('resize', refresh);
  window.visualViewport?.addEventListener('resize', refresh);
  const observer = new ResizeObserver(refresh);
  for (const element of [overlay, card, $('viewport'), $('radar'), $('editor'), document.querySelector('header')]) {
    observer.observe(element);
  }

  return {
    open, close, refresh,
    active: () => Boolean(session),
    unseen() {
      try { return localStorage.getItem(seenKey) !== '1'; }
      catch { return true; }
    },
    editorChosen(open) {
      if (!session) return;
      session.preferredEditing = open;
      if (open && session.index === 4) show(5);
    },
  };
}
