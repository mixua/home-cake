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
  [4005, 'berry', 'Рожево-жовтий торт із ягодами й лавандою'],
  [3870, 'berry', 'Ягідний торт із живими квітами', 'wide'],
  [3850, 'sweets', 'Десерти в стаканчиках'],
  [3860, 'kids', 'Торт на перший день народження'],
  [4052, 'church', 'Триярусний весільний торт із синім мереживом', 'big'],
  [3874, 'berry', 'Торт із трояндами, ожиною й лохиною', 'wide'],
  [4031, 'fest', 'Двоярусний торт на шістдесятиріччя', 'big'],
  [4014, 'kids', 'Торт із зайчиком на перший рік'],
  [3869, 'berry', 'Рожевий торт із полуницею'],
  [4007, 'sweets', 'Набір: зефір і трубочки', 'wide'],
  [3872, 'berry', 'Шоколадний торт із ягодами й трояндами', 'big'],
  [4037, 'berry', 'Шоколадний торт із ягодами, м’ятою й квітами'],
  [3846, 'fest', 'Торт для мами', 'big'],
  [4046, 'kids', 'Торт із супергероями', 'big'],
  [3875, 'berry', 'Кремовий торт із ягодами й виноградом'],
  [4010, 'fest', 'Торт у крихті з шоколадками'],
  [3849, 'sweets', 'Набір: десерти в стаканчиках і зефір'],
  [4017, 'church', 'Торт на хрестини з янголом'],
  [3871, 'berry', 'Торт із полуницею й кокосовою стружкою', 'wide'],
  [4041, 'sweets', 'Капкейки з Пікачу', 'wide'],
  [3845, 'berry', 'Шоколадний торт із полуницею й порічками'],
  [4004, 'berry', 'Жовтий торт із ягодами, трояндами й мигдалем'],
  [3843, 'kids', 'Торт із принцесою'],
  [4050, 'fest', 'Торт «Крутий перець»', 'big'],
  [3848, 'berry', 'Торт з інжиром, ягодами й квітами'],
  [4048, 'kids', 'Торт із йорком'],
  [4040, 'kids', 'Торт із Пікачу для двох іменинників', 'wide'],
  [3877, 'kids', 'Торт із героїнями мультфільму'],
  [4024, 'berry', 'Торт із полуницею та гніздечком', 'wide'],
  [3873, 'berry', 'Рожевий торт із живими трояндами'],
  [4015, 'fest', 'Бузковий торт із метеликами'],
  [3864, 'fest', 'Торт зі спідометром на сорокаріччя'],
  [4133, 'sweets', 'Набір: зефір і печиво «Кракелюр»', 'wide'],
  [3858, 'fest', 'Торт із трояндочками на день народження'],
  [4029, 'kids', 'Торт за мотивами «Гаррі Поттера»'],
  [3853, 'sweets', 'Зефір у трьох кольорах'],
  [4006, 'berry', 'Торт із шоколадною глазур’ю, ягодами й лавандою'],
  [3844, 'fest', 'Торт для вчительки'],
  [4030, 'fest', 'Торт на сторіччя компанії'],
  [3880, 'fest', 'Торт із вишнями й кокосовою стружкою'],
  [4034, 'sweets', 'Печиво «Кракелюр»', 'wide'],
  [3867, 'kids', 'Рожевий торт із героями мультсеріалу'],
  [4045, 'kids', 'Торт із міньйоном і різнобарвними завитками'],
  [3847, 'berry', 'Торт із червоними трояндами'],
  [4018, 'berry', 'Торт із полуницею, цитрусами й мигдалем'],
  [3868, 'church', 'Торт на хрестини'],
  [4042, 'sweets', 'Кейк-попси'],
  [3851, 'fest', 'Торт із мандаринами й ківі'],
  [4025, 'fest', 'Жовтий торт із шоколадними патьоками', 'wide'],
  [3854, 'fest', 'Шоколадний торт із червоними трояндочками'],
  [4023, 'kids', 'Торт із лісовою мавкою'],
  [3856, 'sweets', 'Вісімка до 8 Березня'],
  [4016, 'fest', 'Торт із мигдалем, мармеладом і шоколадом'],
  [3865, 'kids', 'Торт із мопсами'],
  [4047, 'kids', 'Торт зі свинкою Пеппою'],
  [3863, 'fest', 'Торт із мармеладними часточками'],
  [4044, 'berry', 'Жовтий торт із полуницею й трояндами', 'wide'],
  [3879, 'fest', 'Жовтий торт із білими завитками'],
  [4036, 'sweets', 'Льодяники на паличці', 'wide'],
  [4140, 'church', 'Паска з глазур’ю'],
  [4022, 'kids', 'Торт із собаками'],
  [3841, 'kids', 'Зелений торт із міньйоном'],
  [4049, 'fest', 'Торт із вафельними ріжками'],
  [3857, 'sweets', 'Зефір у коробці'],
  [4001, 'sweets', 'Білий і рожевий зефір', 'wide'],
  [3866, 'kids', 'Торт для кіберспортсмена'],
  [4012, 'kids', 'Блакитний торт із шоколадом для донечки'],
  [3852, 'fest', 'Шоколадний торт із блакитними завитками'],
  [4043, 'berry', 'Шоколадний торт із полуницею'],
  [4003, 'sweets', 'Різнобарвні льодяники'],
  [4011, 'fest', 'Торт із візерунком стільників'],
  [4038, 'kids', 'Торт із поні й маршмелоу'],
  [4032, 'sweets', 'Подарункові набори', 'wide'],
  [4008, 'kids', 'Торт із казковими поні'],
  [4009, 'fest', 'Торт із жовто-блакитними завитками'],
  [4013, 'kids', 'Торт з улюбленим гуртом для донечки'],
  [4002, 'sweets', 'Білий зефір', 'wide'],
  [4021, 'kids', 'Торт за мотивами гри']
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
