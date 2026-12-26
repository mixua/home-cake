// ▼▼▼ КУДИ НАДСИЛАТИ ЗАМОВЛЕННЯ. Впишіть між лапками; поки порожньо, форма працює як демонстрація.
const ORDER_ENDPOINT = 'https://api.web3forms.com/submit'; // адреса приймача форми, починається з https://
const ORDER_ACCESS_KEY = '3177dcd0-b7ec-4a9e-8e29-d8ff3457ebbb'; // публічний ключ форми, якщо приймач його просить
// ▲▲▲ Цей файл бачать усі відвідувачі: не вписуйте сюди пошту, паролі чи токен бота.

(() => {
'use strict';
const $ = s => document.querySelector(s);
const CAKES = [
  { id: 'tasting', name: 'Дегустаційний набір начинок', price: '450 грн' },
  { id: 'bento', name: 'Бенто-торт', price: 'від 600 грн' },
  { id: 'honey', name: 'Медовик', kg: 750 },
  { id: 'napoleon', name: '«Наполеон»', kg: 750 },
  { id: 'berry', name: 'Бісквітні торти із ягодами', kg: 850 },
  { id: 'party', name: 'Святкові торти із декором', kg: 1100 },
  { id: 'idea', name: 'Торт за вашою ідеєю', price: 'після погодження ескізу' },
  { id: 'sweets', name: 'Тістечка й десерти', price: 'за домовленістю' }
];
const MIN_KG = 1.5, MIN_DAYS = 4, OPEN = 9, CLOSE = 21; // CLOSE: останній час, який можна вибрати
const uah = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ' грн';
const priceOf = c => c.kg ? `від ${uah(c.kg)} за кг` : c.price;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const minDate = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + MIN_DAYS)); };
const human = s => new Date(s + 'T12:00').toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
const kilos = s => /^\d+([.,]\d+)?$/.test(s.trim()) ? +s.trim().replace(',', '.') : NaN;
const kgText = n => String(+n.toFixed(2)).replace('.', ',') + ' кг';
const phoneOk = s => /^[\d\s()+-]+$/.test(s) && /^(?:\+?38)?0\d{9}$/.test(s.replace(/[\s()-]/g, ''));

const form = $('#form'), weight = $('#weight'), date = $('#date'), time = $('#time'), done = $('#done');
$('#list').innerHTML = CAKES.map(c => `<li><button type="button" data-pick="${c.id}"><b>${c.name}</b><span>${c.price && !/\d/.test(c.price) ? 'ціна ' : ''}${priceOf(c)}</span></button></li>`).join('');
$('#picks').innerHTML = CAKES.map(c => `<label><input type="radio" name="cake" value="${c.id}"><span>${c.name}</span></label>`).join('');
for (let m = OPEN * 60; m <= CLOSE * 60; m += 30) time.add(new Option(`${Math.floor(m / 60)}:${m % 60 ? '30' : '00'}`));
const refreshMin = () => { const m = minDate(); if (date.min === m) return; date.min = m; $('#h-date').textContent = `Найближчий день: ${human(date.min)}.`; };
refreshMin();

let sample = null; // робота з галереї, яку людина взяла за зразок
const cake = () => CAKES.find(c => c.id === (form.elements.cake.value || ''));
function rows(full) {
  const c = cake(), kg = kilos(weight.value), r = [];
  r.push(['Торт', c ? c.name : 'ще не обрано']);
  if (c && c.kg) { r.push(['Вага', kg >= MIN_KG ? kgText(kg) : 'від 1,5 кг']); r.push(['Ціна', kg >= MIN_KG ? `від ${uah(c.kg * kg)}` : priceOf(c)]); }
  else if (c) r.push(['Ціна', c.price]);
  if (sample) r.push(['Зразок', full ? `${sample.name} (фото ${sample.id})` : sample.name]);
  if (date.value) r.push(['День', human(date.value)]);
  if (time.value) r.push(['Час', time.value]);
  if (full) { if ($('#note').value.trim()) r.push(['Побажання', $('#note').value.trim()]); r.push(['Ім’я', $('#name').value.trim()], ['Телефон', $('#phone').value.trim()]); }
  return r;
}
// textContent, бо сюди потрапляє введене людиною
const fill = (dl, r) => dl.replaceChildren(...r.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
function update() {
  $('.datebox').classList.toggle('empty', !date.value && !date.validity.badInput); // badInput: дату почали вводити, але не закінчили
  const c = cake(); $('#f-weight').hidden = !(c && c.kg); fill($('#sum'), rows()); }

const checks = {
  cake: () => cake() ? '' : 'Оберіть, що замовляєте.',
  weight: () => { const c = cake(); if (!c || !c.kg) return ''; const n = kilos(weight.value); return !weight.value.trim() ? 'Вкажіть вагу.' : isNaN(n) ? 'Напишіть вагу числом, наприклад 2 або 2,5.' : n < MIN_KG ? 'Найменша вага 1,5 кг.' : ''; },
  date: () => { refreshMin(); return !date.value ? 'Оберіть день отримання.' : date.value < date.min ? `Печемо щонайменше ${MIN_DAYS} дні. Оберіть ${human(date.min)} або пізніше.` : ''; },
  time: () => time.value ? '' : 'Оберіть час отримання.',
  name: () => $('#name').value.trim() ? '' : 'Напишіть, як до вас звертатися.',
  phone: () => { const v = $('#phone').value.trim(); return !v ? 'Залиште номер телефону.' : phoneOk(v) ? '' : 'Перевірте номер: потрібно 10 цифр, наприклад 0XX XXX XX XX, або з +380.'; }
};
const target = k => k === 'cake' ? form.elements.cake[0] : $('#' + k);
function show(k) { const m = checks[k](); $('#e-' + k).textContent = m; if (k !== 'cake') target(k).setAttribute('aria-invalid', !!m); return m; }

// Збирання замовлення не залежить від способу надсилання: для Telegram через сервер досить змінити send().
// Лист без нерозривних пробілів, невидимих знаків і фігурних лапок: їх поштові програми псують найчастіше.
const plain = t => t.replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/[’ʼ‘`]/g, "'").replace(/[«»„“”]/g, '"');
const collect = () => { const r = rows(true); return { subject: plain(`Замовлення: ${cake().name}, ${date.value.slice(8)}.${date.value.slice(5, 7)}`), rows: r, text: plain(r.map(([k, v]) => `${k}: ${v}`).join('\n')) }; };
async function send(order) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
  // FormData без власних заголовків: браузер не робить попереднього запиту OPTIONS
  const f = new FormData(), all = { ...(ORDER_ACCESS_KEY && { access_key: ORDER_ACCESS_KEY }), subject: order.subject, from_name: 'Той самий торт', message: order.text }; // назви полів лише латиницею: кирилицю сервіс псує
  for (const k in all) f.append(k, all[k]);
  try {
    const res = await fetch(ORDER_ENDPOINT, { method: 'POST', signal: stop.signal, body: f });
    const body = await res.text(); let data = null; try { data = JSON.parse(body); } catch { /* відповідь не JSON */ }
    return res.ok && !(data && 'success' in data && data.success !== true) ? '' : refusal(res.status);
  } catch { return stop.signal.aborted ? FAIL.slow : navigator.onLine === false ? FAIL.offline : FAIL.blocked; } finally { clearTimeout(timer); }
}
// send() повертає порожній рядок, коли прийнято, інакше причину для людини
const refusal = c => `Замовлення не надіслано: ${c === 429 ? 'забагато спроб поспіль, спробуйте за годину' : c >= 500 ? 'у сервісу надсилання збій' : 'сервіс надсилання його не прийняв'}. Код: HTTP ${c}.`;
const FAIL = {
  slow: 'Сервіс не відповів за 15 секунд, тож ми не знаємо, чи замовлення дійшло. Код: немає відповіді.',
  offline: 'Замовлення не надіслано: немає інтернету. Код: офлайн.',
  blocked: 'Підтвердження не дійшло: немає зв’язку із сервісом або браузер заблокував запит. Код: запит заблоковано.',
  bot: 'Замовлення не надіслано: заповнено приховане поле для ботів. Оновіть сторінку. Код: захист від ботів.'
};

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* немає доступу, пробуємо старий спосіб */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* лишиться ok = false */ }
  t.remove(); return ok;
}
$('#copy').addEventListener('click', async () => {
  const o = collect(), ok = await copy(`${o.subject}\n\n${o.text}`);
  $('#copied').textContent = ok ? 'Скопійовано.' : 'Не вдалося скопіювати. Виділіть і скопіюйте текст нижче.';
  $('#raw').hidden = ok; $('#raw').textContent = o.text;
});
const submit = form.querySelector('[type=submit]');
function finish(order, sent) {
  $('#fail').hidden = true; submit.textContent = 'Замовити';
  $('#done-h').textContent = sent ? 'Замовлення надіслано' : `${$('#name').value.trim()}, ось що ви вибрали`;
  $('#demo').hidden = sent; $('#sent').hidden = !sent; $('#again').textContent = sent ? 'Нове замовлення' : 'Змінити замовлення'; done.dataset.sent = sent ? 1 : '';
  fill($('#done-sum'), order.rows); form.hidden = true; done.hidden = false;
  $('#done-h').focus({ preventScroll: true }); $('#order').scrollIntoView();
}

let busy = false;
let tried = false;
// Поки відкрито вибір дати чи часу, полів не чіпаємо: iOS через це закриває вибір. Перевіряємо, коли людина вийшла з поля.
const recheck = id => { if (tried) (checks[id] ? [id] : ['cake', 'weight']).forEach(show); };
form.addEventListener('input', e => { update(); if (e.target !== date && e.target !== time) recheck(e.target.id); });
// Із затримкою: інакше помилка зникає під час натискання, кнопка зсувається і Safari губить клік.
form.addEventListener('focusout', e => { update(); if (e.target === date || e.target === time) setTimeout(recheck, 300, e.target.id); });
// Спершу миттєво гортаємо, потім фокус. На дату й час фокус ставимо поруч, щоб вибір не відкривався сам.
function reveal(k) {
  const el = target(k), picker = el === date || el === time, box = k === 'cake' ? $('#f-cake') : el.closest('.field');
  box.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (picker) box.tabIndex = -1;
  (picker ? box : el).focus({ preventScroll: true });
}
form.addEventListener('submit', async e => {
  e.preventDefault(); if (busy) return; tried = true;
  const bad = Object.keys(checks).filter(show);
  if (bad.length) return reveal(bad[0]);
  const order = collect();
  if (!ORDER_ENDPOINT) return finish(order, false);
  busy = true; submit.disabled = true; submit.textContent = 'Надсилаємо…'; $('.fields').inert = true; $('#fail').hidden = true;
  const why = $('#hp-x').value ? FAIL.bot : await send(order); // пастку заповнюють лише боти
  busy = false; submit.disabled = false; $('.fields').inert = false;
  if (!why) return finish(order, true);
  submit.textContent = 'Повторити'; $('#why').textContent = why; $('#copied').textContent = ''; $('#raw').hidden = true; $('#fail').hidden = false;
  $('#fail').focus({ preventScroll: true }); $('#fail').scrollIntoView({ block: 'center' });
});
$('#again').addEventListener('click', () => { if (done.dataset.sent) { form.reset(); setSample(null); tried = false; done.dataset.sent = ''; update(); } done.hidden = true; form.hidden = false; $('#order-h').focus({ preventScroll: true }); $('#order').scrollIntoView(); });
// Після переходу до форми один раз звіряємо місце; дотик людини це скасовує.
let landing;
const land = () => { clearTimeout(landing); if (matchMedia('(pointer:coarse)').matches) landing = setTimeout(() => { if (Math.abs($('#order').getBoundingClientRect().top - 30) > 40) $('#order').scrollIntoView(); }, 400); };
for (const t of ['touchstart', 'wheel', 'keydown']) addEventListener(t, () => clearTimeout(landing), { passive: true });
function setSample(s) {
  sample = s; $('#sample').hidden = !s;
  if (s) { $('#sample-img').src = s.src; $('#sample-name').textContent = s.name; }
  update();
}
$('#sample-off').addEventListener('click', () => { setSample(null); form.elements.cake[0].focus({ preventScroll: true }); });
// «Хочу схожий» у галереї (gallery.js)
document.addEventListener('sample', e => {
  done.hidden = true; form.hidden = false; form.elements.cake.value = e.detail.sweets ? 'sweets' : 'idea';
  setSample(e.detail); recheck('cake'); $('#order').scrollIntoView(); $('#order-h').focus({ preventScroll: true }); land();
});
document.addEventListener('click', e => {
  const s = e.target.closest('[data-step]'), k = e.target.closest('[data-pick]');
  if (s) { const n = kilos(weight.value); weight.value = String(Math.max(MIN_KG, (isNaN(n) ? MIN_KG : n) + +s.dataset.step)).replace('.', ','); form.dispatchEvent(new Event('input')); }
  if (k) { done.hidden = true; form.hidden = false; form.elements.cake.value = k.dataset.pick; form.dispatchEvent(new Event('input')); if (k.tagName === 'BUTTON') $('#order').scrollIntoView(); }
  if (k || e.target.closest('a[href="#order"]')) land();
});
update();
})();
