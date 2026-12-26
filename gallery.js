// Галерея «Наші роботи». Щоб додати фото: покладіть у img/roboty два файли, rНОМЕР.webp (великий)
// і rНОМЕР-s.webp (640 px завширшки), і допишіть рядок нижче.
// Поля: номер, група, підпис, розмір плитки ('' звичайна, 'big' велика, 'wide' широка).
// Перші START фото видно одразу, решту за кнопкою.
(() => {
'use strict';
const GROUPS = [['berry', 'Ягоди й квіти'], ['fest', 'До свята'], ['kids', 'Дитячі'], ['church', 'Весілля, хрестини, Великдень'], ['sweets', 'Тістечка й десерти']];
const START = 8;
const WORKS = [
  [3861, 'church', 'Великодній торт у шоколаді з полуницею', 'big'],
  [3876, 'church', 'Білий торт із живими трояндами й монограмою'],
  [3869, 'berry', 'Рожевий торт із полуницею'],
  [3870, 'berry', 'Ягідний торт із живими квітами', 'wide'],
  [3850, 'sweets', 'Десерти в стаканчиках'],
  [3860, 'kids', 'Торт на перший день народження'],
  [3872, 'berry', 'Шоколадний торт із ягодами й трояндами', 'big'],
  [3874, 'berry', 'Торт із трояндами, ожиною й лохиною', 'wide'],
  [3846, 'fest', 'Торт для мами', 'big'],
  [3875, 'berry', 'Кремовий торт із ягодами й виноградом'],
  [3849, 'sweets', 'Набір: десерти в стаканчиках і зефір'],
  [3871, 'berry', 'Торт із полуницею й кокосовою стружкою', 'wide'],
  [3845, 'berry', 'Шоколадний торт із полуницею й порічками'],
  [3843, 'kids', 'Торт із принцесою'],
  [3848, 'berry', 'Торт з інжиром, ягодами й квітами'],
  [3877, 'kids', 'Торт із героїнями мультфільму'],
  [3873, 'berry', 'Рожевий торт із живими трояндами'],
  [3864, 'fest', 'Торт зі спідометром на сорокаріччя'],
  [3858, 'fest', 'Торт із трояндочками на день народження'],
  [3853, 'sweets', 'Зефір у трьох кольорах'],
  [3844, 'fest', 'Торт для вчительки'],
  [3880, 'fest', 'Торт із вишнями й кокосовою стружкою'],
  [3867, 'kids', 'Рожевий торт із героями мультсеріалу'],
  [3847, 'berry', 'Торт із червоними трояндами'],
  [3868, 'church', 'Торт на хрестини'],
  [3851, 'fest', 'Торт із мандаринами й ківі'],
  [3854, 'fest', 'Шоколадний торт із червоними трояндочками'],
  [3856, 'sweets', 'Вісімка до 8 Березня'],
  [3865, 'kids', 'Торт із мопсами'],
  [3863, 'fest', 'Торт із мармеладними часточками'],
  [3879, 'fest', 'Жовтий торт із білими завитками'],
  [3840, 'church', 'Паска з глазур’ю'],
  [3841, 'kids', 'Зелений торт із міньйоном'],
  [3857, 'sweets', 'Зефір у коробці'],
  [3866, 'kids', 'Торт для кіберспортсмена'],
  [3852, 'fest', 'Шоколадний торт із блакитними завитками']
].map(([id, group, name, size = '']) => ({ id, group, name, size }));

const $ = s => document.querySelector(s), src = (w, small) => `img/roboty/r${w.id}${small ? '-s' : ''}.webp`;
const grid = $('#works-grid'), more = $('#works-more'), box = $('#photo'), big = $('#photo-img');
const tiles = WORKS.map((w, i) => {
  const b = document.createElement('button'), im = new Image();
  b.type = 'button'; b.className = 'work ' + w.size; b.dataset.i = i;
  im.loading = 'lazy'; im.decoding = 'async'; im.alt = w.name; im.width = 640; im.height = w.size === 'wide' ? 400 : 800;
  im.sizes = w.size ? '(max-width:820px) 92vw, 600px' : '(max-width:820px) 46vw, 300px';
  im.srcset = `${src(w, true)} 640w, ${src(w)} 1200w`; im.src = src(w, true);
  b.append(im); grid.append(b); return b;
});
let group = '', all = false, shown = [], at = 0;
function draw() {
  shown = [];
  tiles.forEach((t, i) => { const on = group ? WORKS[i].group === group : all || i < START; t.hidden = !on; if (on) shown.push(i); });
  grid.classList.toggle('one', !!group);
  more.hidden = !!group || all;
}
more.textContent = `Показати всі ${WORKS.length}`;
more.addEventListener('click', () => { all = true; draw(); tiles[START].focus({ preventScroll: true }); });
$('#works-groups').append(...[['', 'Усі'], ...GROUPS].map(([id, name]) => {
  const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span');
  r.type = 'radio'; r.name = 'works'; r.checked = !id; s.textContent = name; l.append(r, s);
  r.addEventListener('change', () => { group = id; draw(); }); return l;
}));

function put(n) {
  at = (n + shown.length) % shown.length; const w = WORKS[shown[at]];
  big.src = src(w); big.alt = w.name; $('#photo-name').textContent = w.name; $('#photo-n').textContent = `${at + 1} з ${shown.length}`;
  for (const k of [at + 1, at - 1]) new Image().src = src(WORKS[shown[(k + shown.length) % shown.length]]);
}
grid.addEventListener('click', e => { const t = e.target.closest('.work'); if (t) { put(shown.indexOf(+t.dataset.i)); box.showModal(); } });
$('#photo-prev').addEventListener('click', () => put(at - 1));
$('#photo-next').addEventListener('click', () => put(at + 1));
$('#photo-close').addEventListener('click', () => box.close());
box.addEventListener('click', e => { if (e.target === box) box.close(); });
box.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') put(at - 1); if (e.key === 'ArrowRight') put(at + 1); });
let x0 = null, y0 = 0;
big.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
big.addEventListener('touchend', e => { if (x0 === null) return; const t = e.changedTouches[0], dx = t.clientX - x0; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(t.clientY - y0)) put(at + (dx < 0 ? 1 : -1)); x0 = null; }, { passive: true });
// Форма замовлення (order.js) слухає подію sample і запам'ятовує обраний зразок.
$('#photo-want').addEventListener('click', () => {
  const w = WORKS[shown[at]]; box.close();
  document.dispatchEvent(new CustomEvent('sample', { detail: { id: w.id, name: w.name, src: src(w, true), sweets: w.group === 'sweets' } }));
});
draw();
})();
