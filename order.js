// ▼▼▼ КУДИ НАДСИЛАТИ ЗАМОВЛЕННЯ. Впишіть між лапками; поки порожньо, форма працює як демонстрація.
const ORDER_ENDPOINT = 'https://api.web3forms.com/submit'; // адреса приймача форми, починається з https://
const ORDER_ACCESS_KEY = '3177dcd0-b7ec-4a9e-8e29-d8ff3457ebbb'; // публічний ключ форми, якщо приймач його просить
// ▲▲▲ Цей файл бачать усі відвідувачі: не вписуйте сюди пошту, паролі чи токен бота.

(() => {
'use strict';
const $ = s => document.querySelector(s);
// ▼ АСОРТИМЕНТ І ЦІНИ. Список на сторінці й форма будуються звідси.
// Поштучні десерти: ціна за штуку, kinds це смаки.
const PIECES = [
  { id: 'cupcake', name: 'Капкейки', size: '100–130 г', price: 75, kinds: ['Шоколад і солона карамель', 'Лимон-мак', 'Ванільні класичні', 'Снікерс', 'Вишня-шоколад', 'Банан-карамель', 'Тірамісу'] },
  { id: 'trifle', name: 'Трайфли', size: '180–220 г', price: 100, kinds: ['Три шоколади', 'Снікерс', 'Банан-карамель', 'Баунті', 'Тірамісу', 'Чорний ліс', 'Орео', 'Морквяний з карамеллю та горіхами', 'Медівник', 'Наполеон', 'Спартак'] },
  { id: 'pop', name: 'Кейк-попси', price: 50, kinds: ['Снікерс', 'Ванільно-мармеладні', 'Орео'] },
  { id: 'zefir', name: 'Зефір', size: '45–60 г', price: 30, kinds: ['Яблучний класичний', 'Чорна смородина', 'Вишня', 'Апельсин', 'Виноград', 'Банан', 'М’ята', 'Кава', 'Малина'] },
  { id: 'crinkle', name: 'Печиво «Кракелюр»', size: '50–80 г', price: 40, kinds: ['Шоколадне', 'Апельсинове'] },
  { id: 'ginger', name: 'Імбирне печиво', price: 15 },
  { id: 'lolly', name: 'Льодяники на паличці', price: 25 },
  { id: 'eskimo', name: 'Ескімо', price: 80 },
  { id: 'potato', name: 'Тістечко «Картопля»', price: 70 },
  { id: 'nut', name: 'Горішки зі згущеним молоком', price: 20 },
  { id: 'tube', name: 'Трубочки зі згущеним молоком', price: 45 }
];
// kg: ціна за кілограм, min і max: вага; from: ціна «від»; sizes: розміри; fills: начинки; pieces: що можна скласти поштучно.
const CAKES = [
  { id: 'bento', name: 'Бенто-торти', price: 'від 550 грн', sizes: [{ name: 'Mini', size: '350–500 г', price: '550–650 грн' }, { name: 'Maxi', size: '600–800 г', price: '650–850 грн' }], fills: ['Снікерс', 'Чорний ліс', 'Медівник', 'Спартак', 'Вишня-шоколад', 'Червоний оксамит', 'Банан-карамель'] },
  { id: 'classic', name: 'Класичні торти', kg: 650, min: 1.5, fills: ['Наполеон', 'Медовик', 'Спартак'] },
  { id: 'biscuit', name: 'Бісквітні торти', kg: 900, min: 1.5, fills: ['Снікерс', 'Чорний ліс (Шварцвальд)', 'Рафаелло', 'Червоний оксамит', 'Молочна дівчинка', 'Ваніль-полуниця', 'Празький', 'П’яна вишня', 'Три зустрічі'] },
  { id: 'mousse', name: 'Мусові торти', kg: 1200, min: 0.8, max: 2, step: 0.2, fills: ['Три шоколади', 'Вишня-шоколад', 'Полуничний пломбір', 'Кавове тірамісу', 'Смородина-лимон'] },
  { id: 'party', name: 'Святкові торти із декором', kg: 1100, min: 1.5, from: true },
  { id: 'idea', name: 'Торт за вашою ідеєю', price: 'після погодження ескізу' },
  { id: 'tasting', name: 'Дегустаційний набір начинок', price: '450 грн' },
  { id: 'sweets', name: 'Десерти й кенді-бар', price: 'від 15 грн за штуку', pieces: PIECES.map(p => p.id), minPieces: 4 },
  { id: 'gift', name: 'Подарункові набори', price: 'після погодження складу', pieces: ['trifle', 'cupcake', 'eskimo', 'zefir', 'nut', 'tube', 'crinkle', 'ginger'], minPieces: 1, agreed: true }
];
const ADVISE = 'Порадьте';
const MIN_DAYS = 4, OPEN = 9, CLOSE = 21; // CLOSE: останній час, який можна вибрати
const uah = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ' грн';
const priceOf = c => c.kg ? `${c.from ? 'від ' : ''}${uah(c.kg)} за кг` : c.price;
const piecesOf = c => PIECES.filter(p => c.pieces.includes(p.id));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const minDate = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + MIN_DAYS)); };
const human = s => new Date(s + 'T12:00').toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
const kilos = s => /^\d+([.,]\d+)?$/.test(s.trim()) ? +s.trim().replace(',', '.') : NaN;
const kgText = n => String(+n.toFixed(2)).replace('.', ',') + ' кг';
const phoneOk = s => /^[\d\s()+-]+$/.test(s) && /^(?:\+?38)?0\d{9}$/.test(s.replace(/[\s()-]/g, ''));

const form = $('#form'), weight = $('#weight'), date = $('#date'), time = $('#time'), done = $('#done');
const line = (name, size, price) => `<b>${name}</b>${size ? ` <i>${size}</i>` : ''}<span>${price}</span>`;
const about = c => c.sizes ? `<ul>${c.sizes.map(z => `<li><p>${line(z.name, z.size, z.price)}</p></li>`).join('')}</ul>` + kindsText(c.fills)
  : c.fills ? kindsText(c.fills)
  : c.agreed ? kindsText(piecesOf(c).map(p => p.name))
  : c.pieces ? `<ul>${piecesOf(c).map(p => `<li><p>${line(p.name, p.size, uah(p.price))}</p>${p.kinds ? kindsText(p.kinds) : ''}</li>`).join('')}</ul>` : '';
const kindsText = a => `<p class="kinds">${a.join(', ')}</p>`;
$('#list').innerHTML = CAKES.map(c => `<li><button type="button" data-pick="${c.id}"><b>${c.name}</b><span>${c.price && !/\d/.test(c.price) ? 'ціна ' : ''}${priceOf(c)}</span></button>${about(c)}</li>`).join('');
$('#picks').innerHTML = CAKES.map(c => `<label><input type="radio" name="cake" value="${c.id}"><span>${c.name}</span></label>`).join('');
for (let m = OPEN * 60; m <= CLOSE * 60; m += 30) time.add(new Option(`${Math.floor(m / 60)}:${m % 60 ? '30' : '00'}`));
const refreshMin = () => { const m = minDate(); if (date.min === m) return; date.min = m; $('#h-date').textContent = `Найближчий день: ${human(date.min)}.`; };
refreshMin();

let sample = null; // робота з галереї, яку людина взяла за зразок
const cake = () => CAKES.find(c => c.id === (form.elements.cake.value || ''));
const chosen = name => form.querySelector(`[name=${name}]:checked`)?.value || '';
let shown = '', qty = {}; // для якої позиції зібрано поля; скільки штук кожного десерту
// Поля під вибрану позицію: розмір, начинка, вага або штуки
function build(c) {
  shown = c ? c.id : ''; qty = {};
  const radios = (name, a) => a.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('');
  $('#f-size').hidden = !(c && c.sizes); $('#sizes').innerHTML = c && c.sizes ? radios('size', c.sizes.map(z => [z.name, `${z.name}, ${z.size}, ${z.price}`])) : '';
  $('#f-fill').hidden = !(c && c.fills); $('#fills').innerHTML = c && c.fills ? radios('fill', [...c.fills, ADVISE].map(f => [f, f])) : '';
  $('#f-pieces').hidden = !(c && c.pieces);
  $('#pieces').innerHTML = c && c.pieces ? piecesOf(c).map(p => `<li data-piece="${p.id}"><p>${line(p.name, p.size, uah(p.price))}</p><div class="stepper"><button type="button" data-q="-1" aria-label="${p.name}: менше">−</button><output aria-label="${p.name}, штук">0</output><button type="button" data-q="1" aria-label="${p.name}: більше">+</button></div>${p.kinds ? `<div class="picks" role="group" aria-label="${p.name}: смаки" hidden>${p.kinds.map(k => `<label><input type="checkbox" value="${k}"><span>${k}</span></label>`).join('')}</div>` : ''}</li>`).join('') : '';
  $('#h-pieces').textContent = c && c.minPieces > 1 ? `Від ${c.minPieces} штук одного виду. Смаків можна вибрати кілька.` : 'Смаків можна вибрати кілька.';
  $('#f-weight').hidden = !(c && c.kg);
  if (c && c.kg) {
    const n = kilos(weight.value); if (isNaN(n) || n < c.min || n > (c.max || Infinity)) weight.value = String(c.min).replace('.', ',');
    $('#h-weight').textContent = c.max ? `Від ${kgText(c.min)} до ${kgText(c.max)}.` : `Найменше ${kgText(c.min)}.`;
  }
  for (const k of ['size', 'fill', 'pieces', 'weight']) $('#e-' + k).textContent = '';
}
const weightOk = (c, kg) => kg >= c.min && kg <= (c.max || Infinity);
function rows(full) {
  const c = cake(), kg = kilos(weight.value), r = [];
  r.push(['Позиція', c ? c.name : 'ще не обрано']);
  if (c && c.sizes) { const z = c.sizes.find(x => x.name === chosen('size')); if (z) r.push(['Розмір', `${z.name}, ${z.size}`]); r.push(['Ціна', z ? z.price : c.price]); }
  else if (c && c.kg) { r.push(['Вага', weightOk(c, kg) ? kgText(kg) : `від ${kgText(c.min)}`]); r.push(['Ціна', weightOk(c, kg) ? `${c.from ? 'від ' : ''}${uah(c.kg * kg)}` : priceOf(c)]); }
  else if (c && c.pieces) {
    let sum = 0;
    for (const p of piecesOf(c)) if (qty[p.id]) {
      const kinds = [...form.querySelectorAll(`[data-piece=${p.id}] input:checked`)].map(i => i.value); sum += p.price * qty[p.id];
      r.push([p.name, `${qty[p.id]} шт.${kinds.length ? '\n' + kinds.join(', ') : ''}`]);
    }
    r.push(['Ціна', sum && !c.agreed ? uah(sum) : c.price]);
  } else if (c) r.push(['Ціна', c.price]);
  if (c && c.fills && chosen('fill')) r.splice(1, 0, ['Начинка', chosen('fill') === ADVISE ? 'порадьте' : chosen('fill')]);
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
  const c = cake(); if ((c ? c.id : '') !== shown) build(c); fill($('#sum'), rows()); }

const checks = {
  cake: () => cake() ? '' : 'Оберіть, що замовляєте.',
  size: () => cake()?.sizes && !chosen('size') ? 'Оберіть розмір.' : '',
  fill: () => cake()?.fills && !chosen('fill') ? `Оберіть начинку або «${ADVISE}».` : '',
  pieces: () => {
    const c = cake(); if (!c || !c.pieces) return '';
    const got = piecesOf(c).filter(p => qty[p.id]); if (!got.length) return 'Додайте хоча б один десерт.';
    const p = got.find(p => p.kinds && !form.querySelector(`[data-piece=${p.id}] input:checked`)); return p ? `Оберіть смак: ${p.name}.` : '';
  },
  weight: () => { const c = cake(); if (!c || !c.kg) return ''; const n = kilos(weight.value); return !weight.value.trim() ? 'Вкажіть вагу.' : isNaN(n) ? 'Напишіть вагу числом, наприклад 2 або 2,5.' : n < c.min ? `Найменша вага ${kgText(c.min)}.` : c.max && n > c.max ? `Найбільша вага ${kgText(c.max)}.` : ''; },
  date: () => { refreshMin(); return !date.value ? 'Оберіть день отримання.' : date.value < date.min ? `Печемо щонайменше ${MIN_DAYS} дні. Оберіть ${human(date.min)} або пізніше.` : ''; },
  time: () => time.value ? '' : 'Оберіть час отримання.',
  name: () => $('#name').value.trim() ? '' : 'Напишіть, як до вас звертатися.',
  phone: () => { const v = $('#phone').value.trim(); return !v ? 'Залиште номер телефону.' : phoneOk(v) ? '' : 'Перевірте номер: потрібно 10 цифр, наприклад 0XX XXX XX XX, або з +380.'; }
};
const GROUPS = ['cake', 'size', 'fill', 'pieces']; // тут кілька кнопок, а не одне поле
const target = k => GROUPS.includes(k) ? $(`#f-${k} input, #f-${k} button`) : $('#' + k);
function show(k) { const m = checks[k](); $('#e-' + k).textContent = m; if (!GROUPS.includes(k)) target(k).setAttribute('aria-invalid', !!m); return m; }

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
const recheck = id => { if (tried) (checks[id] ? [id] : [...GROUPS, 'weight']).forEach(show); };
form.addEventListener('input', e => { update(); if (e.target !== date && e.target !== time) recheck(e.target.id); });
// Із затримкою: інакше помилка зникає під час натискання, кнопка зсувається і Safari губить клік.
form.addEventListener('focusout', e => { update(); if (e.target === date || e.target === time) setTimeout(recheck, 300, e.target.id); });
// Спершу миттєво гортаємо, потім фокус. На дату й час фокус ставимо поруч, щоб вибір не відкривався сам.
function reveal(k) {
  const el = target(k), picker = el === date || el === time, box = GROUPS.includes(k) ? $('#f-' + k) : el.closest('.field');
  box.scrollIntoView({ block: GROUPS.includes(k) ? 'start' : 'center', behavior: 'instant' });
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
  if (s) { const c = cake(), n = kilos(weight.value), next = (isNaN(n) ? c.min : n) + s.dataset.step * (c.step || 0.5); weight.value = String(+Math.min(c.max || Infinity, Math.max(c.min, next)).toFixed(2)).replace('.', ','); form.dispatchEvent(new Event('input')); }
  const q = e.target.closest('[data-q]');
  if (q) { // перший «+» одразу ставить найменшу кількість, «−» від неї прибирає десерт
    const li = q.closest('[data-piece]'), id = li.dataset.piece, min = cake().minPieces, was = qty[id] || 0, n = +q.dataset.q > 0 ? Math.max(min, was + 1) : was - 1;
    qty[id] = n < min ? 0 : n; li.querySelector('output').textContent = qty[id];
    const kinds = li.querySelector('.picks'); if (kinds) { kinds.hidden = !qty[id]; if (!qty[id]) kinds.querySelectorAll('input').forEach(i => { i.checked = false; }); }
    form.dispatchEvent(new Event('input'));
  }
  if (k) { done.hidden = true; form.hidden = false; form.elements.cake.value = k.dataset.pick; form.dispatchEvent(new Event('input')); if (k.tagName === 'BUTTON') $('#order').scrollIntoView(); }
  if (k || e.target.closest('a[href="#order"]')) land();
});
update();
})();
