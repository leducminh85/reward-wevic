import { check, grandTiers, money, moneyShort, participants, remaining, summary, toCSV, type Config, type Session, type Tier } from './logic.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const el = (tag: string, text = '', cls = '') => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

export function renderHud(s: Session) {
  document.title = s.config.title;
  $('.hud-title').textContent = s.config.title;
  $('#intro-title').textContent = s.config.title;
  $('#intro-sub').textContent = s.config.subtitle;
  const amounts = [...new Set(s.packs.map((p) => p.amount))].sort((a, b) => b - a);
  $('#prizes').replaceChildren(
    ...amounts.map((a) => {
      const left = s.packs.filter((p) => p.amount === a && !p.numbers).length;
      const li = el('li', '', left ? '' : 'out');
      li.title = left ? `Còn ${left} bao` : 'Đã hết';
      li.append(el('b', moneyShort(a)), el('span', left ? `còn ${left} bao` : 'đã hết'));
      return li;
    }),
  );
  $<HTMLButtonElement>('#random').disabled = !summary(s).packsLeft;
}

export function setupDialogs() {
  document.querySelectorAll('dialog').forEach((d) => {
    d.querySelector<HTMLElement>('[data-close]')!.onclick = () => d.close();
    d.addEventListener('mousedown', (e) => e.target === d && d.close());
  });
}

/* ── Kết quả ── */
export function openResults(s: Session) {
  const sum = summary(s);
  $('#res-stat').textContent = sum.peopleDone
    ? `Đã trao ${money(sum.paid)} trên ${money(sum.total)} cho ${sum.peopleDone}/${sum.peopleAll} người. ${sum.packsLeft ? `Còn ${sum.packsLeft} bao trên cây.` : 'Đã mở hết bao trên cây.'}`
    : 'Chưa mở bao nào. Hãy bấm vào một bao lì xì trên cây.';
  const find = $<HTMLInputElement>('#res-find');
  find.value = '';
  const amounts = [...new Set(s.packs.filter((p) => p.numbers).map((p) => p.amount))].sort((a, b) => b - a);
  const last = sum.packsLeft ? [] : remaining(s);
  const draw = () => {
    const q = find.value.trim() === '' ? NaN : Number(find.value);
    const hit = s.packs.find((p) => p.numbers?.includes(q));
    $('#res-found').textContent = Number.isNaN(q) ? '' : hit ? `Số ${q} nhận ${money(hit.amount)}` : last.includes(q) ? `Số ${q} nằm trong các số cuối, nhận lộc lớn` : participants(s.config).includes(q) ? `Số ${q} chưa được xổ` : `Số ${find.value} không có trong danh sách`;
    $('#res-list').replaceChildren(
      ...amounts.map((a) => {
        const nums = s.packs.filter((p) => p.amount === a).flatMap((p) => p.numbers ?? []).sort((x, y) => x - y);
        const g = el('div', '', 'group'), h = el('h3', money(a));
        h.append(el('small', `${nums.length} người`));
        const box = el('div', '', 'nums');
        box.append(...nums.map((n) => el('i', String(n), n === q ? 'hit' : '')));
        g.append(h, box);
        return g;
      }),
    );
    if (last.length) {
      const g = el('div', '', 'group'), h = el('h3', 'Lộc lớn'), box = el('div', '', 'nums');
      h.append(el('small', `${last.length} số cuối cùng, trao ngoài chương trình`));
      box.append(...last.map((n) => el('i', String(n), n === q ? 'hit' : '')));
      g.append(h, box);
      $('#res-list').prepend(g);
    }
  };
  find.oninput = draw;
  draw();
  const csv = $<HTMLButtonElement>('#res-csv');
  csv.disabled = !sum.peopleDone;
  csv.onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCSV(s)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'ket-qua-li-xi.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $<HTMLDialogElement>('#dlg-results').showModal();
}

/* ── Cài đặt ── */
type SettingsHooks = { practice: boolean; onSave: (c: Config) => void; onReset: () => void; onPractice: (on: boolean) => void };

export function openSettings(s: Session, hooks: SettingsHooks) {
  const dlg = $<HTMLDialogElement>('#dlg-settings'), form = $<HTMLFormElement>('#set-form'), body = $('#tiers');
  const opened = summary(s).peopleDone > 0;
  const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  $('#set-lock').hidden = !opened;
  $<HTMLFieldSetElement>('#set-fields').disabled = opened;
  field('title').value = s.config.title;
  field('subtitle').value = s.config.subtitle;
  field('from').value = String(s.config.from);
  field('to').value = String(s.config.to);
  field('excluded').value = s.config.excluded.join(', ');

  const addRow = (t: Tier) => {
    const tr = el('tr');
    const labels = ['Mệnh giá (nghìn đồng)', 'Số người nhận', 'Số bao'];
    [t.amount, t.people, t.packs].forEach((v, i) => {
      const td = el('td'), inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '1';
      inp.value = String(v);
      inp.setAttribute('aria-label', labels[i]);
      td.append(inp);
      tr.append(td);
    });
    const big = document.createElement('input'), bigTd = el('td');
    big.type = 'checkbox';
    big.checked = !!t.grand;
    big.setAttribute('aria-label', 'Lộc lớn');
    bigTd.append(big);
    const packs = tr.querySelectorAll('input')[2];
    big.onchange = () => {
      packs.disabled = big.checked;
      if (big.checked) packs.value = '1';
    };
    packs.disabled = big.checked;
    const del = el('button', 'Xoá', 'btn') as HTMLButtonElement;
    del.type = 'button';
    del.onclick = () => {
      tr.remove();
      refresh();
    };
    const last = el('td');
    last.append(del);
    tr.append(bigTd, el('td'), last);
    body.append(tr);
  };
  body.replaceChildren();
  s.config.tiers.forEach(addRow);

  const read = (): Config => ({
    title: field('title').value.trim() || 'Thiên Tử Ban Lộc',
    subtitle: field('subtitle').value.trim(),
    from: Number(field('from').value),
    to: Number(field('to').value),
    excluded: [...new Set((field('excluded').value.match(/\d+/g) ?? []).map(Number))].sort((a, b) => a - b),
    tiers: [...body.children].map((tr) => {
      const inputs = [...tr.querySelectorAll('input')];
      const [amount, people, packs] = inputs.map((i) => Number(i.value));
      return { amount, people, packs, grand: inputs[3].checked };
    }),
  });
  const refresh = () => {
    const c = read(), r = check(c);
    c.tiers.forEach((t, i) => (body.children[i].children[4].textContent = money(t.amount * t.people)));
    const sum = $('#set-sum');
    sum.replaceChildren('Tổng ', el('b', money(r.total)), `, ${r.slots} suất cho ${r.people} người, ${r.packs} bao trên cây, ${r.grandSlots} suất lộc lớn.`);
    $('#set-msg').replaceChildren(...r.errors.map((e) => el('li', e, 'err')), ...r.warnings.map((e) => el('li', e, 'warn')));
    $<HTMLButtonElement>('#set-save').disabled = opened || r.errors.length > 0;
  };
  form.oninput = refresh;
  $('#tier-add').onclick = () => {
    addRow({ amount: 100, people: 1, packs: 1 });
    refresh();
  };
  // dồn phần chênh vào mệnh giá thấp nhất
  $('#tier-fit').onclick = () => {
    const c = read(), r = check(c);
    if (!c.tiers.length) return;
    const i = c.tiers.reduce((m, t, k) => (t.amount < c.tiers[m].amount ? k : m), 0);
    const inp = body.children[i].querySelectorAll('input')[1];
    inp.value = String(Math.max(1, c.tiers[i].people + r.people - r.slots));
    refresh();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const c = read();
    if (opened || check(c).errors.length) return;
    dlg.close();
    hooks.onSave(c);
  };
  const prac = $<HTMLInputElement>('#set-practice');
  prac.checked = hooks.practice;
  prac.onchange = () => {
    dlg.close();
    hooks.onPractice(prac.checked);
  };
  const r1 = $<HTMLButtonElement>('#reset'), r2 = $<HTMLButtonElement>('#reset-2');
  r2.hidden = true;
  r1.disabled = !opened;
  r1.onclick = () => {
    r2.textContent = `Xoá kết quả của ${summary(s).peopleDone} người và xổ lại`;
    r2.hidden = false;
    r2.focus();
  };
  r2.onclick = () => {
    dlg.close();
    hooks.onReset();
  };
  refresh();
  dlg.showModal();
}
