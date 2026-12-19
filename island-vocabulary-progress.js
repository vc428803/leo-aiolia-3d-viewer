export const progressKey = 'leo-aiolia-vocabulary-progress-v1';

export function chooseRound(pool, progress, shuffle, size = 10) {
  const wrong = [];
  const unseen = [];
  const correct = [];
  for (const entry of pool) {
    const status = progress[entry[0]];
    (status === -1 ? wrong : status === 1 ? correct : unseen).push(entry);
  }
  return [...shuffle(wrong), ...shuffle(unseen), ...shuffle(correct)].slice(0, size);
}

export function createProgress() {
  const empty = () => ({ islands: {}, gold: null });
  let current = empty();
  let memoryOnly = false;

  function read() {
    if (memoryOnly) return current;
    try {
      const saved = JSON.parse(window.localStorage.getItem(progressKey));
      current = saved?.islands && typeof saved.islands === 'object' ? saved : empty();
    } catch {
      memoryOnly = true;
    }
    return current;
  }

  function write(value) {
    current = value;
    try { window.localStorage.setItem(progressKey, JSON.stringify(value)); }
    catch { memoryOnly = true; }
  }

  return {
    island(id) {
      return read().islands[id] ?? {};
    },
    record(id, term, pass) {
      const state = read();
      const island = state.islands[id] ?? {};
      write({ ...state, islands: { ...state.islands, [id]: { ...island, [term]: pass ? 1 : -1 } } });
    },
    gold() {
      return read().gold;
    },
    saveGold(wrong, correct) {
      write({ ...read(), gold: { wrong, correct } });
    },
  };
}
