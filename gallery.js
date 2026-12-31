// Галерея «Наші роботи». Щоб додати фото: покладіть у img/roboty два файли, rНОМЕР.webp (великий)
// і rНОМЕР-s.webp (640 px завширшки), і допишіть рядок нижче.
// Поля: номер, група, підпис, розмір плитки ('' звичайна, 'big' велика, 'wide' широка).
// Перші START фото видно одразу, решту за кнопкою.
(() => {
'use strict';
const GROUPS = [['berry', 'Ягоди й квіти'], ['fest', 'До свята'], ['kids', 'Дитячі'], ['church', 'Весілля, хрестини, Великдень'], ['sweets', 'Тістечка й десерти']];
const START = 10;
const WORKS = [
  [5861, 'church', 'Великодній торт у шоколаді з полуницею', 'big'],
  [4052, 'church', 'Триярусний весільний торт із синім мереживом', 'big'],
  [5876, 'church', 'Білий торт із живими трояндами й монограмою'],
  [6005, 'berry', 'Рожево-жовтий торт із ягодами й лавандою'],
  [5870, 'berry', 'Ягідний торт із живими квітами', 'wide'],
  [5850, 'sweets', 'Десерти в стаканчиках'],
  [5860, 'kids', 'Торт на перший день народження'],
  [5874, 'berry', 'Торт із трояндами, ожиною й лохиною', 'wide'],
  [5855, 'sweets', 'Набори до 8 Березня'],
  [5862, 'fest', 'Торт на сорокаріччя з мармеладом'],
  [5839, 'church', 'Плетена паска з написом «ХВ»', 'big'],
  [5878, 'sweets', 'Тришаровий десерт у стаканчику', 'wide'],
  [6039, 'kids', 'Солодкий стіл із Пікачу', 'wide'],
  [6051, 'berry', 'Рожевий торт із гранатом, ківі й апельсином'],
  [6053, 'sweets', 'Вафельні ріжки в коробці'],
  [6031, 'fest', 'Двоярусний торт на шістдесятиріччя', 'big'],
  [6014, 'kids', 'Торт із зайчиком на перший рік'],
  [5869, 'berry', 'Рожевий торт із полуницею'],
  [6007, 'sweets', 'Набір: зефір і трубочки', 'wide'],
  [5872, 'berry', 'Шоколадний торт із ягодами й трояндами', 'big'],
  [6037, 'berry', 'Шоколадний торт із ягодами, м’ятою й квітами'],
  [5846, 'fest', 'Торт для мами', 'big'],
  [6046, 'kids', 'Торт із супергероями', 'big'],
  [5875, 'berry', 'Кремовий торт із ягодами й виноградом'],
  [6010, 'fest', 'Торт у крихті з шоколадками'],
  [5849, 'sweets', 'Набір: десерти в стаканчиках і зефір'],
  [6017, 'church', 'Торт на хрестини з янголом'],
  [5871, 'berry', 'Торт із полуницею й кокосовою стружкою', 'wide'],
  [6041, 'sweets', 'Капкейки з Пікачу', 'wide'],
  [5845, 'berry', 'Шоколадний торт із полуницею й порічками'],
  [6004, 'berry', 'Жовтий торт із ягодами, трояндами й мигдалем'],
  [5843, 'kids', 'Торт із принцесою'],
  [6050, 'fest', 'Торт «Крутий перець»', 'big'],
  [5848, 'berry', 'Торт з інжиром, ягодами й квітами'],
  [6048, 'kids', 'Торт із йорком'],
  [6040, 'kids', 'Торт із Пікачу для двох іменинників', 'wide'],
  [5877, 'kids', 'Торт із героїнями мультфільму'],
  [6024, 'berry', 'Торт із полуницею та гніздечком', 'wide'],
  [5873, 'berry', 'Рожевий торт із живими трояндами'],
  [6015, 'fest', 'Бузковий торт із метеликами'],
  [5864, 'fest', 'Торт зі спідометром на сорокаріччя'],
  [6133, 'sweets', 'Набір: зефір і печиво «Кракелюр»', 'wide'],
  [5858, 'fest', 'Торт із трояндочками на день народження'],
  [6029, 'kids', 'Торт за мотивами «Гаррі Поттера»'],
  [5853, 'sweets', 'Зефір у трьох кольорах'],
  [6006, 'berry', 'Торт із шоколадною глазур’ю, ягодами й лавандою'],
  [5844, 'fest', 'Торт для вчительки'],
  [6030, 'fest', 'Торт на сторіччя компанії'],
  [5880, 'fest', 'Торт із вишнями й кокосовою стружкою'],
  [6034, 'sweets', 'Печиво «Кракелюр»', 'wide'],
  [5867, 'kids', 'Рожевий торт із героями мультсеріалу'],
  [6045, 'kids', 'Торт із міньйоном і різнобарвними завитками'],
  [5847, 'berry', 'Торт із червоними трояндами'],
  [6018, 'berry', 'Торт із полуницею, цитрусами й мигдалем'],
  [5868, 'church', 'Торт на хрестини'],
  [6042, 'sweets', 'Кейк-попси'],
  [5851, 'fest', 'Торт із мандаринами й ківі'],
  [6025, 'fest', 'Жовтий торт із шоколадними патьоками', 'wide'],
  [5854, 'fest', 'Шоколадний торт із червоними трояндочками'],
  [6023, 'kids', 'Торт із лісовою мавкою'],
  [5856, 'sweets', 'Вісімка до 8 Березня'],
  [6016, 'fest', 'Торт із мигдалем, мармеладом і шоколадом'],
  [5865, 'kids', 'Торт із мопсами'],
  [6047, 'kids', 'Торт зі свинкою Пеппою'],
  [5863, 'fest', 'Торт із мармеладними часточками'],
  [6044, 'berry', 'Жовтий торт із полуницею й трояндами', 'wide'],
  [5879, 'fest', 'Жовтий торт із білими завитками'],
  [6036, 'sweets', 'Льодяники на паличці', 'wide'],
  [6140, 'church', 'Паска з глазур’ю'],
  [6022, 'kids', 'Торт із собаками'],
  [5841, 'kids', 'Зелений торт із міньйоном'],
  [6049, 'fest', 'Торт із вафельними ріжками'],
  [5857, 'sweets', 'Зефір у коробці'],
  [6001, 'sweets', 'Білий і рожевий зефір', 'wide'],
  [5866, 'kids', 'Торт для кіберспортсмена'],
  [6012, 'kids', 'Блакитний торт із шоколадом для донечки'],
  [5852, 'fest', 'Шоколадний торт із блакитними завитками'],
  [6043, 'berry', 'Шоколадний торт із полуницею'],
  [6003, 'sweets', 'Різнобарвні льодяники'],
  [6011, 'fest', 'Торт із візерунком стільників'],
  [6038, 'kids', 'Торт із поні й маршмелоу'],
  [6032, 'sweets', 'Подарункові набори', 'wide'],
  [6008, 'kids', 'Торт із казковими поні'],
  [6009, 'fest', 'Торт із жовто-блакитними завитками'],
  [6013, 'kids', 'Торт з улюбленим гуртом для донечки'],
  [6002, 'sweets', 'Білий зефір', 'wide'],
  [6021, 'kids', 'Торт за мотивами гри']
].map(([id, group, name, size = '']) => ({ id, group, name, size }));

const $ = s => document.querySelector(s), src = (w, small) => `img/roboty/r${w.id}${small ? '-s' : ''}.webp`;
const grid = $('#works-grid'), more = $('#works-more'), box = $('#photo'), big = $('#photo-img');
const tiles = WORKS.map((w, i) => {
  const b = document.createElement('button'), im = new Image();
  b.type = 'button'; b.className = 'work ' + w.size; b.dataset.i = i;
  im.loading = 'lazy'; im.decoding = 'async'; im.alt = w.name; im.width = 640; im.height = w.size === 'wide' ? 400 : 800;
  im.sizes = w.size ? '(max-width:820px) 92vw, 510px' : '(max-width:820px) 46vw, 300px';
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
const want = (w, keep) => document.dispatchEvent(new CustomEvent('sample', { detail: { id: w.id, name: w.name, src: src(w, true), sweets: w.group === 'sweets', keep } }));
$('#photo-want').addEventListener('click', () => { box.close(); want(WORKS[shown[at]]); });
draw();
// #pick=bento&sample=НОМЕР в адресі: фото, вибране на сторінці виду тортів; keep лишає позицію з pick
const hash = new URLSearchParams(location.hash.slice(1));
const asked = WORKS.find(w => w.id === +(hash.get('sample') || new URLSearchParams(location.search).get('sample')));
if (asked) want(asked, true);
// браузер сам прокручує до форми, і оновлення сторінки лишає людину там
if (hash.has('pick')) location.replace('#order');
})();
