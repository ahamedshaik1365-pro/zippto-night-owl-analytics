import { $, ROUTES } from './formatters.js';

let toastTimer = null;

export function showToast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/**
 * ⌘K / Ctrl+K Quick-Jump & Ask-the-Data Command Palette (100% textContent-safe).
 */
export function initCmdk({ getData, onNavigate, onAsk }) {
  const backdrop = $('#cmdk-backdrop');
  const input = $('#cmdk-input');
  const list = $('#cmdk-list');
  if (!backdrop || !input || !list) return;

  const open = () => {
    backdrop.classList.add('open');
    input.value = '';
    render('');
    input.focus();
  };

  const close = () => backdrop.classList.remove('open');

  function render(rawQuery) {
    list.textContent = '';
    const q = rawQuery.trim().toLowerCase();
    const data = getData();

    if (q.length >= 4) {
      const askBtn = document.createElement('button');
      askBtn.type = 'button';
      askBtn.className = 'cmdk-item';
      const lbl = document.createElement('span');
      lbl.textContent = `Ask the data: "${rawQuery.trim()}"`;
      const meta = document.createElement('small');
      meta.textContent = 'Run Q&A →';
      askBtn.append(lbl, meta);
      askBtn.addEventListener('click', () => {
        close();
        onAsk(rawQuery.trim());
      });
      list.append(askBtn);
    }

    const routes = Object.entries(ROUTES).filter(
      ([key, val]) => !q || `${key} ${val.label} ${val.question}`.toLowerCase().includes(q)
    );
    for (const [key, val] of routes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmdk-item';
      const lbl = document.createElement('span');
      lbl.textContent = val.label;
      const meta = document.createElement('small');
      meta.textContent = val.question;
      btn.append(lbl, meta);
      btn.addEventListener('click', () => {
        close();
        onNavigate(key);
      });
      list.append(btn);
    }

    if (data?.questions && q) {
      const qMatches = data.questions
        .filter(item => `q${item.number} ${item.question} ${item.answer}`.toLowerCase().includes(q))
        .slice(0, 5);
      for (const item of qMatches) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cmdk-item';
        const lbl = document.createElement('span');
        lbl.textContent = `Q${item.number}: ${item.question}`;
        const meta = document.createElement('small');
        meta.textContent = 'SQL Proof →';
        btn.append(lbl, meta);
        btn.addEventListener('click', () => {
          close();
          onNavigate('questions', { sqlQuery: `Q${item.number}` });
        });
        list.append(btn);
      }
    }
  }

  $('#cmdk-btn')?.addEventListener('click', open);
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) close();
  });
  input.addEventListener('input', e => render(e.target.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && input.value.trim()) {
      const first = list.querySelector('.cmdk-item');
      first?.click();
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (backdrop.classList.contains('open')) close();
      else open();
    } else if (e.key === 'Escape' && backdrop.classList.contains('open')) {
      close();
    }
  });
}
