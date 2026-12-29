/* Mr.Grill — мобільний застосунок (vanilla JS, без збірки) */
(function () {
  'use strict';
  const D = window.DATA;
  const $app = document.getElementById('app');
  const $status = document.getElementById('statusbar');
  const byId = Object.fromEntries(D.PRODUCTS.map(p => [p.id, p]));
  /* товар може стояти в кількох категоріях (як на сайті) */
  const inCat = (p, id) => p.cat === id || !!(p.also && p.also.some(x => x[0] === id));
  const inSub = (p, id, sb) => !sb || (p.cat === id && p.sub === sb) || !!(p.also && p.also.some(x => x[0] === id && x[1] === sb));
  /* фото з сайту не завантажилось — ставимо зображення категорії */
  document.addEventListener('error', e => {
    const im = e.target;
    if (!im || im.tagName !== 'IMG' || im.dataset.fb || !/^https:\/\/mrgrill\.ua\//.test(im.getAttribute('src') || '')) return;
    const p = D.PRODUCTS.find(x => x.img === im.getAttribute('src')), c = p && D.CATS.find(c => c.id === p.cat);
    im.dataset.fb = '1'; im.classList.add('img-fb'); im.src = c ? c.img : 'img/cats/sets.png';
  }, true);
  function posW(n) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'позиція' : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 'позиції' : 'позицій'; }
  D.SETS.forEach(s => { byId[s.id] = Object.assign({ isSet: true, cat: 'sets', unit: 'набір', spec: `${s.count} ${posW(s.count)} на ${s.per} ${s.what ? s.what[2] : 'хот-догів'}`, pack: 'Набір', code: '30674' + s.id.length + '112', rating: 4.9, reviews: 18 }, s); });

  /* ---------------- Сховище ---------------- */
  const KEY = 'mrgrill-app-v1';
  const defaults = () => ({
    theme: 'system', user: null, city: null, mode: null,
    cart: {}, sel: {}, favs: ['sos-prem', 'kotl-yal', 'kovb-dom', 'bul-hd', 'bul-fr', 'kab-ekz'],
    orders: D.ORDERS, shops: D.SHOPS, read: [], recent: ['ковбаски', 'булочка'], reviews: [], push: true, regular: [], restockHide: '',
    paid: ['0017343', '00753482'],
  });
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = defaults(); }
  Object.keys(S.cart).forEach(k => { if (!k.includes('|')) { S.cart[k + '|0'] = S.cart[k]; delete S.cart[k]; } });
  if (!S.viewed) S.viewed = [];
  /* демо «немає в наявності»: в останньому доставленому замовленні є майонез, якого зараз немає */
  (S.orders || []).forEach(o => { if (o.id === '0017343' && !o.items.some(([id]) => id === 'mayo')) o.items.push(['mayo', 12]); });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

  /* Тимчасовий стан інтерфейсу */
  const U = {
    stack: [], scroll: {}, loaded: { home: true }, offline: false, anim: 'fade', sheet: null, toast: null,
    auth: { tab: 'in', email: '', pass: '', show: false, err: {}, loading: false, reg: { name: '', phone: '', email: '', city: '', agree: false } },
    rec: { email: '', code: ['', '', '', ''], p1: '', p2: '', show: false, err: '' },
    banner: 0, hero: 0, hfaq: 0, pick: null, rq: [], rqSteps: false, ac: '', open: '', q: '', sort: 'pop', fNew: false, fSale: false, sub: '',
    tab: 'desc', qty: 1, ordTab: 'active', ordShop: '', ordFrom: '', ordTo: '', fb: { phone: '+380 ', email: '', text: '' }, faqCat: 'Всі', faqOpen: -1, faqVote: {},
    invFrom: '2026-09-01', invTo: '2026-12-31',
    co: { shop: '', day: -1, slot: 0, pay: 'cash', note: '', c: null, promo: '', promoOk: '', promoErr: '' }, shopForm: null, rev: { stars: 0, text: '', pros: '', cons: '', name: '', place: '', photos: [], notify: false, err: '' }, prof: null,
  };

  /* ---------------- Тема ---------------- */
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const themeNow = () => (S.theme === 'system' ? (mq.matches ? 'dark' : 'light') : S.theme);
  function applyTheme() {
    const t = themeNow();
    document.documentElement.setAttribute('data-theme', t);
    document.getElementById('device').setAttribute('data-theme', t);
    document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#21201E' : '#F3F2F1';
  }
  mq.addEventListener && mq.addEventListener('change', () => { applyTheme(); render(); });

  /* ---------------- Хелпери ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls = '') => `<svg class="ic ${n.startsWith('n-') ? 'nic ' : ''}${cls}"><use href="#i-${n}"/></svg>`;
  const logo = (cls = '') => `<svg class="logo ${cls}" viewBox="0 0 130 68"><use href="#logo"/></svg>`;
  const money = v => Number(v).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const price = (v, unit) => {
    const [i, k] = Number(v).toFixed(2).split('.');
    const int = Number(i).toLocaleString('uk-UA');
    return `<span class="price"><span class="int">${int}</span><span class="kop">${k}</span>${unit ? `<span class="unit">₴/${unit}</span>` : ''}</span>`;
  };
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
  const cartCount = () => Object.values(S.cart).reduce((a, b) => a + b, 0);
  const cartLines = () => Object.keys(S.cart).length;
  /* Фасовки: кошик зберігає кількість фасовок під ключем «id|індекс фасовки» */
  /* Без прогнозу часу: лише день доставки */
  const whenTxt = o => String(o.when || '—').replace(/,?\s*\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}/, ', протягом дня');
  /* У режимі «для дому» пропонуємо лише товари з цінами за упаковку */
  /* Для дому — лише домашній асортимент: без оптових позицій із сайту, обладнання, розхідників і наборів */
  const forMode = p => !isHome() ? !p.homeOnly : (!p.site && !p.np && !p.isSet && p.cat !== 'equip' && p.cat !== 'supplies');
  const isSausage = p => p.cat === 'hotdog' && /^(Сосиски|Ковбаски)/.test(p.sub || '');
  function packsOf(p) {
    if (p.packs) return p.packs;
    if (p.isSet) return MULT.map(m => ({ t: `На ${p.per * m} ${perW(p, p.per * m)}`, note: `${p.per * m} шт`, n: m, u: 'набір' }));
    if (isSausage(p)) return [{ t: 'Упаковка', note: '8 шт', n: 8, u: 'уп' }, { t: 'Ящик', note: '18 уп / 144 шт', n: 144, u: 'ящик' }];
    const m = p.pack.match(/(\d+)\s*(шт|кг)/), box = p.pack.split(' ')[0];
    return [{ t: p.unit === 'кг' ? 'Кілограм' : 'Штука', note: `1 ${p.unit}`, n: 1, u: p.unit }, { t: box, note: p.pack.replace(/^\S+\s/, ''), n: m ? Number(m[1]) : 1, u: box.toLowerCase() }];
  }
  const sizesOf = p => p.sizes || (isSausage(p) && !isHome() ? ['600 г  (Ø23мм / 18см)', '540 г  (Ø23мм / 16см)'] : [p.spec]);
  const keyOf = id => (String(id).includes('|') ? id : id + '|0');
  function lineOf(key) {
    const [id, pi] = key.split('|'), p = byId[id];
    if (!p) return null;
    const pk = packsOf(p)[Number(pi)] || packsOf(p)[0];
    return { key, p, pk, q: S.cart[key], price: (p.isSet ? setTotal(p, 0) : p.price) * pk.n, old: p.old ? p.old * pk.n : 0 };
  }
  /* Одиниця набору: хот-доги або дитячі бокси */
  const perW = (p, n) => { const w = p.what || ['хот-дог', 'хот-доги', 'хот-догів']; return plural(n, w[0], w[1], w[2]); };
  const per1 = p => `за ${p.what ? 'один ' + p.what[0] : 'один хот-дог'}`;
  /* Набори: склад (основа + додатково), розмір 40/80/120 хот-догів */
  const MULT = [1, 2, 3];
  function compsOf(p) {
    if (p._comps) return p._comps;
    const raw = (p.comps || p.items.map((id, i) => ({ id, n: (byId[id].sub || byId[id].name).split(' ')[0].replace(/и$/, 'а'), u: '1 ящ 40 шт', base: i < 2 }))).map(c => Object.assign({ q: 1, img: byId[c.id] ? byId[c.id].img : 'img/product-sausage.png', w: byId[c.id] ? byId[c.id].price : 50 }, c));
    /* ціна набору = сума позицій, увімкнених за замовчуванням (як на сайті) */
    const sum = raw.reduce((a, c) => a + (c.on !== false ? c.w * c.q : 0), 0);
    raw.forEach(c => { c.pr = Math.round(c.w * c.q / sum * p.price * 100) / 100 / c.q; });
    const diff = Math.round((p.price - raw.reduce((a, c) => a + (c.on !== false ? c.pr * c.q : 0), 0)) * 100) / 100;
    raw[0].pr += diff / raw[0].q;
    return (p._comps = raw);
  }
  function cfgOf(p) {
    S.setCfg = S.setCfg || {};
    const cs = compsOf(p);
    if (!S.setCfg[p.id] || S.setCfg[p.id].q.length !== cs.length) S.setCfg[p.id] = { size: 0, q: cs.map(c => c.q), on: cs.map(c => c.on !== false) };
    return S.setCfg[p.id];
  }
  function setTotal(p, size) {
    const c = cfgOf(p), k = MULT[size] / MULT[c.size];
    return compsOf(p).reduce((a, x, i) => a + (x.base || c.on[i] ? c.q[i] * k * x.pr : 0), 0);
  }
  const inCart = id => Object.keys(S.cart).filter(k => k.split('|')[0] === id).reduce((a, k) => a + S.cart[k], 0);
  const unread = () => D.NOTIFS.filter(n => n.unread && !S.read.includes(n.id)).length;
  const route = () => U.stack[U.stack.length - 1] || 'home';
  const parts = () => route().split('/');
  const isFav = id => S.favs.includes(id);
  const fmtDate = iso => { const d = new Date(iso); return d.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
  const shopById = id => S.shops.find(s => s.id === id);
  const orderTotal = o => o.items.reduce((a, [id, q]) => a + (byId[id] ? byId[id].price * q : 0), 0);
  const initials = n => (n || 'Г').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  /* ---------------- Режим: для бізнесу / для дому ---------------- */
  const isHome = () => S.mode === 'home';
  const r2 = v => Math.round(v * 100) / 100;
  function applyMode() {
    const home = isHome();
    D.PRODUCTS.forEach(p => {
      if (!p._biz) p._biz = { price: p.price, old: p.old || 0, unit: p.unit, spec: p.spec, img: p.img, hit: false, packs: p.packs };
      Object.assign(p, p._biz); if (!p._biz.packs) delete p.packs;
      if (!home) return;
      const r = D.RETAIL[p.id];
      if (r) Object.assign(p, { price: r.price, old: r.old || 0, unit: 'уп', spec: r.spec, img: r.img || p.img, hit: !!r.hit });
      else if (isSausage(p)) Object.assign(p, { price: r2(p._biz.price * 8), old: p._biz.old ? r2(p._biz.old * 8) : 0, unit: 'уп' });
      p.packs = [{ t: p.unit === 'уп' ? 'Упаковка' : p.unit === 'кг' ? 'Кілограм' : 'Штука', note: p.unit === 'уп' ? (r ? r.spec.split('·').pop().trim() : '8 шт') : '1 ' + p.unit, n: 1, u: p.unit }];
    });
    /* кошик, точки/адреси й замовлення — окремі для кожного режиму */
    const want = home ? 'home' : 'biz', had = S.dataMode || 'biz';
    if (want !== had) {
      S.other = S.other || {};
      S.other[had] = { shops: S.shops, orders: S.orders, paid: S.paid, cart: S.cart, sel: S.sel };
      const d = S.other[want] || (want === 'home'
        ? { shops: JSON.parse(JSON.stringify(D.HOME_ADDRS)), orders: JSON.parse(JSON.stringify(D.HOME_ORDERS)), paid: ['00059114'], cart: {}, sel: {} }
        : { shops: D.SHOPS, orders: D.ORDERS, paid: ['0017343', '00753482'], cart: {}, sel: {} });
      Object.assign(S, d); delete S.other[want]; S.dataMode = want;
    }
    U.co.shop = ''; U.co.slot = 0;
    save();
  }
  const bannersNow = () => D.BANNERS; /* однакові банери в обох режимах */
  const recipesNow = () => (isHome() ? D.HOME_RECIPES : D.BIZ_RECIPES);
  const recipeById = id => D.HOME_RECIPES.concat(D.BIZ_RECIPES).find(x => x.id === id);
  const catsNow = () => (isHome() ? D.CATS.filter(c => c.id !== 'sets' && !c.np && catCount(c) > 0) : D.CATS);
  const faqNow = () => (isHome() ? D.FAQ_HOME : D.FAQ);
  const citiesNow = () => (isHome() ? D.HOME_CITIES : D.CITIES);
  const SALES_TEL = '+380503070791', SALES_TEL_T = '+38 (050) 307 07 91';

  const STATUS = { new: ['Прийнято', 'st-new', 1], pack: ['Збирається', 'st-pack', 2], way: ['В дорозі', 'st-way', 3], done: ['Доставлено', 'st-done', 4], cancel: ['Скасоване', 'st-cancel', 0] };

  function toast(text, undo) {
    clearTimeout(U.toastT);
    U.toast = { text, undo };
    renderOverlay();
    U.toastT = setTimeout(() => { U.toast = null; renderOverlay(); }, 3200);
  }

  /* ---------------- Навігація ---------------- */
  function saveScroll() { const sc = $app.querySelector(':scope > .screen'); if (sc) U.scroll[U.stack.length + ':' + route()] = sc.scrollTop; }
  function go(r) { saveScroll(); if (r.startsWith('cat/')) { U.fNew = U.fSale = false; U.sort = 'pop'; } if (r.startsWith('reviews/')) U.revOpen = {}; if (r.startsWith('product/')) { U.tab = 'desc'; U.pv = null; const id = r.split('/')[1]; S.viewed = [id].concat(S.viewed.filter(x => x !== id)).slice(0, 10); save(); } U.stack.push(r); delete U.scroll[U.stack.length + ':' + r]; U.anim = 'in'; U.sheet = null; render(true); }
  function back() { if (U.stack.length > 1) { delete U.scroll[U.stack.length + ':' + route()]; U.stack.pop(); U.anim = 'back'; U.sheet = null; render(); } }
  function tab(r) { saveScroll(); U.scroll = {}; U.stack = [r]; U.anim = 'fade'; U.sheet = null; render(true); }
  function replace(r) { U.stack[U.stack.length - 1] = r; U.anim = 'fade'; render(true); }

  /* ---------------- Компоненти ---------------- */
  const topbar = (title, right = '', opts = {}) => `
    <div class="topbar">
      ${opts.noBack || U.stack.length < 2 ? '<span></span>' : `<button class="icon-btn" data-a="back" aria-label="Назад">${ic('back')}</button>`}
      <div class="title ${opts.big ? 'big' : ''}">${title}</div>
      ${right || '<span></span>'}
    </div>`;
  const searchBtn = `<button class="icon-btn" data-a="go" data-r="search" aria-label="Пошук">${ic('search')}</button>`;

  function buyCtl(p, cls = '') {
    if (p.out) return `<button class="buy notify ${watching(p.id) ? 'in' : ''} ${cls}" data-a="notify" data-id="${p.id}">${ic(watching(p.id) ? 'check' : 'bell', 'sm')}${watching(p.id) ? 'повідомимо' : 'повідомити'}</button>`;
    const k = Object.keys(S.cart).find(x => x.split('|')[0] === p.id) || keyOf(p.id), q = S.cart[k] || 0;
    /* кілька фасувань: на картці лише «Купити», вибір і кількість — у шторці */
    if (packsOf(p).length > 1) return `<button class="buy ${cls}" data-a="add" data-id="${keyOf(p.id)}">${ic('cart', 'sm')}купити</button>`;
    if (!q) return `<button class="buy ${cls}" data-a="add" data-id="${keyOf(p.id)}">${ic('cart', 'sm')}купити</button>`;
    const pu = packsOf(p)[Number(k.split('|')[1])] || packsOf(p)[0];
    return `<div class="stepper ${cls}"><button data-a="dec" data-id="${k}" aria-label="Менше">${ic('minus', 'sm')}</button><span>${q} ${pu.u}</span><button data-a="inc" data-id="${k}" aria-label="Більше">${ic('plus', 'sm')}</button></div>`;
  }
  /* Компактна картка для стрічок «З цим товаром купують», «Додайте також» */
  const watching = id => !!(S.watch && S.watch[id]);
  function mcard(p) {
    return `<div class="mcard">
      <button class="mimg" data-a="go" data-r="product/${p.id}"><img src="${p.img}" alt="" loading="lazy"></button>
      <button class="fav-btn ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="Обране">${ic('heart', 'sm')}</button>
      <button class="mname" data-a="go" data-r="product/${p.id}"><span>${esc(p.name)}</span></button>
      <div class="mfoot"><b>${money(p.price)} ₴/${p.unit}</b>${p.out ? `<button class="mcart" data-a="notify" data-id="${p.id}" aria-label="Повідомити про наявність">${ic(watching(p.id) ? 'check' : 'bell')}</button>` : `<button class="mcart" data-a="add" data-id="${keyOf(p.id)}" aria-label="Купити">${ic('cart')}</button>`}</div>
    </div>`;
  }

  const NP_DOT = '<i class="np-dot" role="img" aria-label="Доставка Новою поштою"><svg viewBox="0 0 40 40"><path fill="#DA291C" d="M20 4l6.5 6.5h-3.9v6.3h-5.2v-6.3h-3.9zM20 36l-6.5-6.5h3.9v-6.3h5.2v6.3h3.9zM4 20l7.6-7.6v15.2zM36 20l-7.6 7.6V12.4z"/></svg></i>';
  function pcard(p) {
    return `<div class="pcard">
      <button class="pimg" data-a="go" data-r="product/${p.id}">
        <img src="${p.img}" alt="" loading="lazy">
        ${p.old ? saleTag(p) : p.hit ? '<img class="tag-hit" src="img/b2c/tag-hit.svg" alt="Хіт продажів">' : p.isNew ? '<img class="tag-new" src="img/b2c/tag-new.svg" alt="Новинка">' : ''}
        <span class="price-bubble${p.price >= 1000 ? ' wide' : ''}">${p.np ? NP_DOT : ''}${price(p.price)}<span class="per">₴/${p.unit}</span></span>
      </button>
      <button class="fav-btn ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="Обране">${ic('heart')}</button>
      <button data-a="go" data-r="product/${p.id}" style="text-align:left"><div class="pname">${esc(p.name)}</div><div class="pspec">${esc(p.spec)}</div></button>
      <div class="pfoot">${buyCtl(p)}</div>
    </div>`;
  }

  function setcard(s) {
    const items = s.items.map(id => byId[id]).filter(Boolean);
    return `<div class="setcard">
      <button class="simg" data-a="go" data-r="product/${s.id}" style="width:100%;display:block">
        <img src="${s.img}" alt="">
        <span class="tag-cat">${s.tag}</span>
        <span class="mini">${items.slice(0, 3).map(p => `<span><img src="${p.img}" alt=""></span>`).join('')}${items.length > 3 ? `<span class="more">+${items.length - 3}</span>` : ''}</span>
      </button>
      <button class="fav-btn ${isFav(s.id) ? 'on' : ''}" data-a="fav" data-id="${s.id}" style="right:12px;top:12px">${ic('heart')}</button>
      <div class="sbody"><div class="sub2">${esc(s.name)}</div><div class="cap muted" style="margin-top:4px">${s.count} ${posW(s.count)} на ${s.per} ${perW(s, s.per)}</div></div>
      <div class="sfoot"><div>${price(s.price)}<div class="cap faint" style="margin-top:4px">≈ ${Math.round(s.price / s.per)} ₴ ${per1(s)}</div></div>
        <div style="width:150px">${S.cart[s.id] ? buyCtl(s) : `<button class="btn btn-red btn-sm" style="width:100%" data-a="add" data-id="${s.id}">купити ${ic('cart', 'sm')}</button>`}</div></div>
    </div>`;
  }

  const TABS_HOME = [['home', 'n-logo', 'Головна'], ['catalog', 'n-cat', 'Каталог'], ['orders', 'n-orders', 'Замовлення'], ['favs', 'n-heart', 'Обране'], ['menu', 'n-dots', 'Меню']];
  const tabsNow = () => TABS_HOME; /* однаковий бар в обох режимах */
  function tabbar() {
    const T = tabsNow(), r = U.stack[0], idx = Math.max(0, T.findIndex(t => t[0] === r));
    const from = U.tabFrom == null ? idx : U.tabFrom;
    U.tabFrom = idx;
    return `<nav class="tabbar lglass" data-to="${idx}"><i class="tb-ind" style="--x:${from * 100}%"></i>${T.map(([id, icon, label], i) => id === 'home'
      ? `<button class="tb-home${i === idx ? ' on' : ''}" data-a="tab" data-r="home" aria-label="${label}"><svg class="ic nic tb-logo"><use href="#i-n-logo"/></svg></button>`
      : `<button class="${i === idx ? 'on' : ''}" data-a="tab" data-r="${id}"><svg class="ic nic"><use href="#i-${icon}"/></svg><span>${label}</span></button>`).join('')}</nav>`;
  }

  /* Панель над меню: скільки лишилось до безкоштовної доставки + кошик */
  function dbar() {
    const sum = cartTotals().sum, left = Math.max(0, MIN_ORDER - sum), p = Math.min(100, sum / MIN_ORDER * 100), n = cartLines();
    return `<div class="dbar lglass${left ? '' : ' done'}">
      <button class="db-main" data-a="tab" data-r="cart">
        <span class="db-t">${left ? `<span>До безкоштовної доставки ще:</span><b>${money(left)} ₴</b>` : '<span>Доставка безкоштовна</span>'}</span>
        <span class="db-track"><span class="db-fill" style="--p:${p}"><i class="db-truck"><svg class="ic nic"><use href="#i-dtruck"/></svg></i></span>${ic('check', 'xs')}</span>
      </button>
      <button class="db-cart" data-a="tab" data-r="cart" aria-label="Кошик, товарів: ${n}"><span class="db-ci">${ic('cart')}<em>${n > 9 ? '9+' : n}</em></span><span>Кошик</span></button>
    </div>`;
  }

  /* ---------------- Екрани: авторизація ---------------- */
  const burgerIll = `<svg class="ill" viewBox="0 0 160 100" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M70 40c0-14 14-22 30-22s30 8 30 22z"/><path d="M68 46h64M70 52c4 4 8-2 12 2s8-2 12 2 8-2 12 2 8-2 12 2 8-2 12 0"/><path d="M70 60h60v8a6 6 0 0 1-6 6H76a6 6 0 0 1-6-6z"/><path d="M28 70c0-6 6-10 14-10h30c8 0 14 4 14 10s-6 12-14 12H42c-8 0-14-6-14-12z"/><path d="M34 66c6-6 40-6 46 0M38 64c3 3 6-2 9 1s6-2 9 1 6-2 9 1 6-2 9 1"/><path d="M14 38h14m-6-4 6 4-6 4M150 74h-14m6-4-6 4 6 4"/><circle cx="92" cy="28" r=".8"/><circle cx="104" cy="24" r=".8"/><circle cx="112" cy="30" r=".8"/></svg>`;

  function scrAuth() {
    const a = U.auth, reg = a.tab === 'reg';
    const canIn = a.email.trim() && a.pass;
    const r = a.reg;
    const canReg = r.name.trim() && r.phone.trim() && r.email.trim() && r.agree;
    return `<div class="screen auth"><div class="wrap">
      ${logo('logo-big')}
      <button class="mode-pill glass" data-a="switchMode">${ic(isHome() ? 'home' : 'briefcase', 'sm')}${isHome() ? 'Для дому' : 'Для бізнесу'}<span>Змінити</span></button>
      <div class="seg glass"><button class="${!reg ? 'on' : ''}" data-a="authTab" data-v="in">Вхід</button><button class="${reg ? 'on' : ''}" data-a="authTab" data-v="reg">Реєстрація</button></div>
      ${!reg ? `
      <form data-f="login" novalidate style="margin-top:32px">
        <div class="field"><input class="input ${a.err.email ? 'err' : ''}" type="email" inputmode="email" autocomplete="username" placeholder="Ел. пошта" data-in="auth.email" value="${esc(a.email)}"></div>
        ${a.err.email ? `<div class="field-err">${a.err.email}</div>` : ''}
        <div class="field" style="margin-top:20px"><input class="input ${a.err.pass ? 'err' : ''}" type="${a.show ? 'text' : 'password'}" autocomplete="current-password" placeholder="Пароль" data-in="auth.pass" value="${esc(a.pass)}" style="padding-right:56px">
          <span class="suffix"><button type="button" class="icon-btn" data-a="authShow" aria-label="Показати пароль">${ic(a.show ? 'eye-off' : 'eye')}</button></span></div>
        ${a.err.pass ? `<div class="field-err">${a.err.pass}</div>` : ''}
        <div style="text-align:right;margin:20px 0 28px"><button type="button" class="link" data-a="go" data-r="recover" style="font-size:14px">Нагадати пароль</button></div>
        <button class="btn btn-red" type="submit" ${canIn && !a.loading ? '' : 'disabled'}>${a.loading ? 'Входимо…' : 'Увійти'}</button>
      </form>
      ${burgerIll}
      <p class="body-m muted center" style="margin:0 24px 20px">Робити замовлення можуть лише авторизовані або зареєстровані клієнти</p>
      <button class="btn glass" data-a="guest" style="margin-top:auto">Продовжити як гість</button>
      ` : `
      <form data-f="register" novalidate style="margin-top:32px" class="stack">
        <input class="input ${a.err.name ? 'err' : ''}" placeholder="${isHome() ? 'Імʼя та прізвище' : 'Назва закладу або ПІБ'}" data-in="auth.reg.name" value="${esc(r.name)}" autocomplete="organization">
        <input class="input ${a.err.phone ? 'err' : ''}" type="tel" inputmode="tel" placeholder="Телефон" data-in="auth.reg.phone" value="${esc(r.phone)}" autocomplete="tel">
        <div><input class="input ${a.err.remail ? 'err' : ''}" type="email" inputmode="email" placeholder="Ел. пошта" data-in="auth.reg.email" value="${esc(r.email)}" autocomplete="email">
        ${a.err.remail ? `<div class="field-err">${a.err.remail}</div>` : ''}</div>
        <button type="button" class="input" data-a="sheet" data-v="regCity" style="display:flex;align-items:center;justify-content:space-between;text-align:left"><span class="${r.city ? '' : 'faint'}" style="${r.city ? '' : 'opacity:.7'}">${r.city || 'Місто доставки'}</span>${ic('down', 'sm')}</button>
        <button type="button" data-a="regAgree" style="display:flex;gap:12px;align-items:flex-start;text-align:left;padding:4px 8px" class="body-s muted"><span class="check ${r.agree ? 'on' : ''}">${ic('check', 'xs')}</span><span>Погоджуюсь з умовами співпраці та політикою конфіденційності</span></button>
        <button class="btn btn-red" type="submit" ${canReg && !a.loading ? '' : 'disabled'} style="margin-top:24px">${a.loading ? 'Надсилаємо…' : 'Зареєструватися'}</button>
      </form>
      <p class="body-s muted center" style="margin:24px var(--s16) 20px">${isHome() ? 'Пароль для входу прийде на вашу електронну пошту. Доставляємо додому в Київ, Львів, Одесу, Дніпро, Полтаву та Вінницю.' : 'Пароль для входу прийде на вашу електронну пошту після перевірки даних менеджером.'}</p>
      <button class="btn glass" data-a="guest" style="margin-top:auto">Продовжити як гість</button>
      `}
    </div></div>`;
  }

  function scrRegOk() {
    return `<div class="screen auth"><div class="wrap" style="justify-content:center;text-align:center">
      <div style="margin-top:auto">
        <div class="mail-ill glass">${ic('mail')}<span class="badge">1</span></div>
        <h1 class="h2" style="font-size:28px">Дякуємо за реєстрацію!</h1>
        <p class="body-l muted" style="margin:14px 20px 0">На вашу електронну пошту ${U.auth.reg.email ? `<b style="color:inherit">${esc(U.auth.reg.email)}</b>` : ''} буде вислано пароль для входу.</p>
      </div>
      <button class="btn btn-red" data-a="toLogin" style="margin-top:auto">Перейти до входу</button>
    </div></div>`;
  }

  /* ---------------- Зворотний звʼязок (Figma 1969:29461 / 2001:39085 / 1969:29447) ---------------- */
  const fbPhoneOk = () => U.fb.phone.replace(/\D/g, '').length === 12;
  const fbMailOk = () => EMAIL.test(U.fb.email.trim()) && U.fb.text.trim().length > 2;
  const fmtPhone = v => { let d = v.replace(/\D/g, ''); if (!d.startsWith('380')) d = '380' + d.replace(/^3?8?0?/, ''); d = d.slice(0, 12); const p = [d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean); return '+380 ' + p.join(' '); };
  const fbField = (k, label, type, extra = '') => `<fieldset class="fb-f ${type === 'area' ? 'area' : ''}"><legend>${label}</legend>${type === 'area'
    ? `<textarea data-in="fb.${k}" placeholder="${label}" rows="1" ${extra}>${esc(U.fb[k])}</textarea>`
    : `<input type="${type}" data-in="fb.${k}" placeholder="${label}" value="${esc(U.fb[k])}" ${extra}>`}</fieldset>`;
  const callIll = `<svg class="ic" viewBox="0 0 48 48" style="width:52px;height:52px" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="21" cy="18" r="7"/><circle cx="21" cy="18" r="2.5"/><path d="M8 40c0-6.5 5.8-10 13-10s13 3.5 13 10z"/><path d="M33 9.5c2 2.2 3.2 5.2 3.2 8.5s-1.2 6.3-3.2 8.5"/><path d="M38 5.5c3.1 3.3 5 7.7 5 12.5s-1.9 9.2-5 12.5"/></svg>`;
  function scrFeedback() {
    const f = U.fb;
    if (!f.email && S.user && S.user.email) f.email = S.user.email;
    if ((!f.phone || f.phone === '+380 ') && S.user && S.user.phone) f.phone = fmtPhone(S.user.phone);
    return `<div class="screen auth fb">${topbar('Зворотній звʼязок')}<div class="wrap">
      <h2 class="fb-h">Замовити дзвінок</h2>
      <fieldset class="fb-f on"><legend>Номер телефону</legend><input type="tel" inputmode="tel" data-in="fb.phone" data-fb="phone" value="${esc(f.phone)}" autocomplete="tel"></fieldset>
      <button class="fb-btn outline" data-a="fbCall" ${fbPhoneOk() ? '' : 'disabled'}>Зателефонуйте мені</button>
      <div class="fb-mid"><span class="ce-ill glass-tile"><svg class="ic" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M24 7c10 0 18 6.6 18 15s-8 15-18 15c-1.6 0-3.1-.2-4.6-.5L11 41l1.6-7.4C8.6 30.9 6 26.7 6 22 6 13.6 14 7 24 7z"/><circle cx="16.5" cy="22" r="2.2" fill="currentColor" stroke="none"/><circle cx="24" cy="22" r="2.2" fill="currentColor" stroke="none"/><circle cx="31.5" cy="22" r="2.2" fill="currentColor" stroke="none"/></svg></span></div>
      <h2 class="fb-h">Написати листа</h2>
      ${fbField('email', 'Ел. пошта', 'email', 'inputmode="email" autocomplete="email"')}
      ${fbField('text', 'Текст листа', 'area')}
      <button class="fb-btn send ${fbMailOk() ? 'on' : ''}" data-a="fbMail" ${fbMailOk() ? '' : 'disabled'}>Надіслати</button>
    </div></div>`;
  }
  function scrFeedbackOk() {
    const call = parts()[1] === 'call';
    return `<div class="screen auth fb">${topbar('')}<div class="wrap">
      <div class="fb-ok"><span class="ce-ill glass-tile">${callIll}</span>
        <h1>${call ? 'Замовлення прийнято' : 'Дякуємо за звернення!'}</h1>
        <p>${call ? 'Наш менеджер зателефонує Вам у найближчий час.' : 'Ми розглянемо ваш лист та дамо зворотний звʼязок якомога швидше.'}</p></div>
      <button class="btn btn-red" data-a="tab" data-r="home">На головну</button>
    </div></div>`;
  }
  function fbSync() {
    const c = $app.querySelector('[data-a="fbCall"]'), m = $app.querySelector('[data-a="fbMail"]');
    if (c) c.disabled = !fbPhoneOk();
    if (m) { const ok = fbMailOk(); m.disabled = !ok; m.classList.toggle('on', ok); }
    $app.querySelectorAll('.fb textarea').forEach(t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
  }

  function scrRecover() {
    const r = U.rec, step = parts()[0];
    if (step === 'recover') {
      const ok = /^\S+@\S+\.\S+$/.test(r.email.trim());
      return `<div class="screen auth">${topbar('')}<div class="wrap" style="text-align:center">
        <h1 class="h2" style="margin-top:40px;font-size:28px">Забули пароль?</h1>
        <p class="body-l muted" style="margin:14px 12px 32px">Для відновлення вкажіть вашу електронну пошту. Ми надішлемо код підтвердження.</p>
        <form data-f="recover" novalidate>
          <input class="input ${r.err ? 'err' : ''}" type="email" inputmode="email" placeholder="E-mail" data-in="rec.email" value="${esc(r.email)}" autocomplete="email" autofocus>
          ${r.err ? `<div class="field-err" style="text-align:left">${r.err}</div>` : ''}
          ${logo('watermark')}
          <button class="btn ${ok ? 'btn-red' : ''}" type="submit" ${ok ? '' : 'disabled'} style="margin-top:60px">Надіслати запит</button>
        </form>
      </div></div>`;
    }
    if (step === 'recover-code') {
      const full = r.code.every(c => c);
      return `<div class="screen auth">${topbar('')}<div class="wrap" style="text-align:center">
        <h1 class="h2" style="margin-top:40px;font-size:28px">Введіть код</h1>
        <p class="body-l muted" style="margin:14px 12px 32px">Ми надіслали 4-значний код на <b style="color:inherit">${esc(r.email)}</b></p>
        <form data-f="code" novalidate>
          <div class="code">${r.code.map((c, i) => `<input class="input" inputmode="numeric" autocomplete="one-time-code" data-code="${i}" value="${esc(c)}" aria-label="Цифра ${i + 1}">`).join('')}</div>
          ${r.err ? `<div class="field-err">${r.err}</div>` : ''}
          <p class="body-s muted" style="margin-top:24px">Не прийшов лист? <button type="button" class="link" style="font-size:13px" data-a="resend">Надіслати ще раз</button></p>
          <button class="btn ${full ? 'btn-red' : ''}" type="submit" ${full ? '' : 'disabled'} style="margin-top:40px">Підтвердити</button>
        </form>
      </div></div>`;
    }
    const rules = pwRules(r.p1);
    const ok = LIVE.newpass();
    return `<div class="screen auth">${topbar('')}<div class="wrap" style="text-align:center">
      <h1 class="h2" style="margin-top:40px;font-size:28px">Новий пароль</h1>
      <p class="body-l muted" style="margin:14px 12px 32px">Придумайте пароль, яким ви будете входити в застосунок.</p>
      <form data-f="newpass" novalidate style="text-align:left">
        <div class="field"><input class="input" type="${r.show ? 'text' : 'password'}" placeholder="Новий пароль" data-in="rec.p1" value="${esc(r.p1)}" autocomplete="new-password" style="padding-right:56px"><span class="suffix"><button type="button" class="icon-btn" data-a="recShow">${ic(r.show ? 'eye-off' : 'eye')}</button></span></div>
        <div class="pw-rules" data-live="rules">${rulesHTML(rules)}</div>
        <input class="input" style="margin-top:20px" type="${r.show ? 'text' : 'password'}" placeholder="Повторіть пароль" data-in="rec.p2" value="${esc(r.p2)}" autocomplete="new-password">
        <div class="field-err" data-live="mismatch" ${r.p2 && r.p1 !== r.p2 ? '' : 'hidden'}>Паролі не збігаються</div>
        <button class="btn ${ok ? 'btn-red' : ''}" type="submit" ${ok ? '' : 'disabled'} style="margin-top:40px">Зберегти пароль</button>
      </form>
    </div></div>`;
  }

  const EMAIL = /^\S+@\S+\.\S+$/;
  const pwRules = p => [[p.length >= 8, 'Щонайменше 8 символів'], [/\d/.test(p), 'Хоча б одна цифра'], [/[A-ZА-ЯІЇЄҐ]/.test(p), 'Хоча б одна велика літера']];
  const rulesHTML = rules => rules.map(x => `<span class="${x[0] ? 'ok' : ''}">${ic('check', 'xs')}${x[1]}</span>`).join('');
  /* Умови активності кнопок форм — оновлюються без перемальовування екрана */
  const LIVE = {
    login: () => !!(U.auth.email.trim() && U.auth.pass),
    register: () => { const r = U.auth.reg; return !!(r.name.trim() && r.phone.trim() && r.email.trim() && r.agree); },
    recover: () => EMAIL.test(U.rec.email.trim()),
    newpass: () => pwRules(U.rec.p1).every(x => x[0]) && U.rec.p1 === U.rec.p2,
  };

  function saleTag(p, cls = '') {
    if (!p.old) return '';
    const pc = Math.round((1 - p.price / p.old) * 100);
    return pc === 10 ? `<img class="tag-sale ${cls}" src="img/b2c/tag-sale.svg" alt="Знижка −10%">` : `<span class="tag-sale ${cls}">знижка<br>-${pc}%</span>`;
  }
  /* ---------------- Підказки першого запуску ---------------- */
  const INTRO = [
    { img: 'img/hero-office.jpg', t: 'Для бізнесу й для дому', d: 'Кафе, кіоски та АЗС замовляють за оптовими цінами, а вдома — ті самі хот-доги поштучно в упаковках.' },
    { img: 'img/hero-delivery.jpg', t: 'Безкоштовна доставка від 1 500 ₴', d: 'Привеземо власним рефрижератором до точки чи до підʼїзду. У кошику підкажемо, скільки ще додати.' },
    { img: 'img/b2c/r-hotdog.jpg', t: 'Повторюйте в один дотик', d: 'Повторіть минуле замовлення або зробіть його регулярним — нагадаємо, коли час поповнити запаси.' },
  ];
  function scrIntro() {
    const i = Math.min(U.intro || 0, INTRO.length - 1), it = INTRO[i], last = i === INTRO.length - 1;
    return `<div class="screen auth intro" data-swipe="intro"><div class="wrap">
      <div class="in-top"><span class="in-step">${i + 1} / ${INTRO.length}</span><button class="link" data-a="introDone">Пропустити</button></div>
      <div class="in-img"><img src="${it.img}" alt=""></div>
      <h1 class="in-t">${it.t}</h1><p class="in-d">${it.d}</p>
      <div class="dots in-dots">${INTRO.map((x, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn btn-red btn-xl" data-a="${last ? 'introDone' : 'introNext'}">${last ? 'Почати' : 'Далі'}</button>
    </div></div>`;
  }

  /* ---------------- Вибір режиму ---------------- */
  function scrWelcome() {
    const m = U.pick || S.mode || '';
    const opt = (k, icon, t, d, pts) => `<button class="mode-opt ${m === k ? 'on' : ''}" data-a="pickMode" data-v="${k}" aria-pressed="${m === k}"><span class="mo-ic">${icon}</span><span class="mo-t"><b>${t}</b><small>${d}</small><span class="mo-pts">${pts.map(x => `<i>${x}</i>`).join('')}</span></span><span class="radio ${m === k ? 'on' : ''}"></span></button>`;
    return `<div class="screen auth"><div class="wrap">
      ${logo('logo-big')}
      <h1 class="h2 center" style="font-size:28px;margin:-20px 0 0">Як ви будете замовляти?</h1>
      <p class="body-m muted center" style="margin:10px 12px 28px">Підлаштуємо ціни, доставку та розділи застосунку. Змінити можна будь-коли в налаштуваннях.</p>
      <div class="stack-s">
        ${opt('biz', storeIcon, 'Для бізнесу', 'Кафе, кіоски, АЗС, магазини та їдальні', ['Оптові ціни', 'Торгові точки', 'Рахунки й накладні'])}
        ${opt('home', ic('home'), 'Для дому', 'Ті самі хот-доги, що на АЗК, — тепер у вас удома', ['Ціни за упаковку', 'Від 1500 ₴', 'До підʼїзду'])}
      </div>
      <button class="btn ${m ? 'btn-red' : ''}" data-a="modeGo" ${m ? '' : 'disabled'} style="margin-top:auto">Продовжити</button>
    </div></div>`;
  }

  /* ---------------- Головна для дому (за lobachovao.github.io/b2c) ---------------- */
  const nrows = (list, from = 1) => `<div class="nrows">${list.map(([t, d], i) => `<div class="nrow"><span class="n">${String(i + from).padStart(2, '0')}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>`;
  const arrowNE = '<svg class="ic" viewBox="0 0 24 24"><path d="M17 7l-10 10"/><path d="M8 7l9 0l0 9"/></svg>';
  function countFor(r) {
    const [, id, sub] = r.split('/'), sb = sub ? decodeURIComponent(sub) : '';
    const n = D.PRODUCTS.filter(p => forMode(p) && inCat(p, id) && inSub(p, id, sb)).length;
    return `${n} ${plural(n, 'товар', 'товари', 'товарів')}`;
  }
  const strip = st => `<div class="sec-head"><h2 class="h2">${st.t}</h2></div><div class="hscroll">${st.items.map(([t, img, r]) => `<button class="pcat" data-a="go" data-r="${r}"><span class="pcat-img"><img src="${img}" alt="" loading="lazy"></span><b>${t}</b><span class="pcat-foot"><span>${countFor(r)}</span><span class="pcat-btn">Дивитись</span></span></button>`).join('')}</div>`;
  const citiesBand = () => `<div class="cities-band"><small>Доставка додому зараз у містах</small><div class="cb-cities">${D.HOME_CITIES.map(c => `<span>${c}</span>`).join('')}</div><button class="cb-btn" data-a="sheet" data-v="addrCheck">Перевірити свою адресу${ic('right', 'sm')}</button></div>`;
  /* Жовтий фон з напівпрозорими іконками їжі (stroke 2, як Tabler) */
  const WAVE = '<path d="M3.5 13.6c1.1 0 1.1 -.9 2.2 -.9s1.1 .9 2.2 .9s1.1 -.9 2.2 -.9s1.1 .9 2.2 .9s1.1 -.9 2.2 -.9s1.1 .9 2.2 .9s1.1 -.9 2.2 -.9s1.1 .9 1.6 .9"/>';
  const FOOD_IC = { /* іконки з макета користувача, перемальовані у вектор (stroke 1.5) */
    sausage: '<path d="M4.2 19.6c-1.3 -1.4 -.3 -3.7 1.9 -4.6c4 -1.6 7.4 -4.7 8.8 -8.6c.7 -1.9 2.7 -2.8 4.2 -1.8c1.6 1 1.4 3.1 .5 4.8c-2.3 4.3 -6.6 8.5 -11.6 10.4c-1.6 .6 -3 .5 -3.8 -.2z"/><path d="M9.4 14.6l1 1.4"/><path d="M11.4 13.1l1 1.4"/><path d="M13.3 11.3l1.2 1.2"/><path d="M15.1 9.3l1.3 1"/>',
    burger: '<path d="M4 10.5c0 -4 3.6 -7.5 8 -7.5s8 3.5 8 7.5z"/>' + WAVE + '<rect x="4" y="16.5" width="16" height="4" rx="1.5"/>',
    sandwich: '<path d="M3.8 10.5l7.5 -7.1a1 1 0 0 1 1.4 0l7.5 7.1z"/>' + WAVE + '<rect x="4" y="16.5" width="16" height="4" rx="1.5"/>',
    muffin: '<path d="M6 13c-1.7 0 -3 -1.3 -3 -3c0 -1.5 1.2 -2.8 2.8 -2.9c.5 -2.1 2.4 -3.5 4.6 -3.3c1 -.5 2.2 -.5 3.2 0c2.2 -.2 4.1 1.2 4.6 3.3c1.6 .1 2.8 1.4 2.8 2.9c0 1.7 -1.3 3 -3 3z"/><path d="M9 9.4v.6"/><path d="M12 7.4v.6"/><path d="M15 9.4v.6"/><path d="M6.5 13l1.2 7.5h8.6l1.2 -7.5"/><path d="M10.1 13.6l.3 6.7"/><path d="M13.9 13.6l-.3 6.7"/>',
    fries: '<path d="M7.5 12.6v-7.6a1 1 0 0 1 2 0v8"/><path d="M11 13.6v-7.1a1 1 0 0 1 2 0v7.1"/><path d="M14.5 13v-8a1 1 0 0 1 2 0v7.6"/><path d="M4.5 12c2 0 3.5 1.8 7.5 1.8s5.5 -1.8 7.5 -1.8l-1.2 7.6a1.5 1.5 0 0 1 -1.5 1.4h-9.6a1.5 1.5 0 0 1 -1.5 -1.4z"/><path d="M6 17.5h12"/>',
  };
  const FOOD_POS = [['burger', 8, 6, 54, -12], ['sausage', 34, 3, 56, 6], ['muffin', 64, 5, 50, 10], ['fries', 88, 8, 50, -8], ['sandwich', 50, 28, 44, -10], ['sausage', 78, 33, 42, 14], ['fries', 20, 31, 42, 10], ['muffin', 90, 60, 46, -12], ['burger', 86, 86, 40, 8]];
  const foodBg = () => `<span class="cb-icons" aria-hidden="true">${FOOD_POS.map(([k, x, y, sz, r]) => `<svg viewBox="0 0 24 24" style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;transform:translate(-50%,0) rotate(${r}deg)">${FOOD_IC[k]}</svg>`).join('')}</span>`;
  const recipesRow = () => `<div class="hscroll">${recipesNow().map(r => `<button class="occ" data-a="recipe" data-id="${r.id}" aria-label="${r.title}"><img src="${r.img}" alt="" loading="lazy"><span class="occ-meta"><i>${r.time}</i><i>${r.port}</i></span><span class="occ-go">${arrowNE}</span><span class="occ-b"><small>${r.tag}</small><b>${r.title}</b><span class="cnt">${r.items.length} ${plural(r.items.length, 'продукт', 'продукти', 'продуктів')} Mr.Grill</span></span></button>`).join('')}</div>`;
  function scrHomeB2C() {
    const dark = themeNow() === 'dark';
    const rail = D.HOME_RAIL.map(id => byId[id]).filter(Boolean);
    const news = D.PRODUCTS.filter(p => forMode(p) && p.isNew && !p.isSet);
    return `<div class="screen with-tabs b2c">
      <div class="home-head">
        <button style="text-align:left" data-a="sheet" data-v="city"><div class="body-s muted">Доставка додому</div><div class="city-btn">${S.city || 'Оберіть місто'}${ic('down', 'sm')}</div></button>
        <button class="icon-btn" data-a="toggleTheme" aria-label="Змінити тему">${ic(dark ? 'sun' : 'moon')}</button>
      </div>
      <div class="pad"><button class="searchbox" data-a="openSearch">${ic('search')}<span class="body-l" style="opacity:.8">я шукаю...</span></button></div>
      ${homeTop()}
      ${restockCard()}
      ${news.length ? `<div class="sec-head"><h2 class="h2">Новинки</h2><button class="round-btn" data-a="go" data-r="cat/new" aria-label="Усі новинки">${ic('right', 'sm')}</button></div>
      <div class="hscroll">${news.map(pcard).join('')}</div>` : ''}
      <button class="cbanner cb-yellow" data-a="go" data-r="catalog">${foodBg()}<span><b>Увесь асортимент —<br>за цінами виробника</b><small>Ковбаски, булки, соуси, бургери та готові страви, які щодня обирають заклади по всій Україні. Тепер і для вашого дому.</small><i class="btn btn-sm cby-btn">Перейти до каталогу</i></span></button>
      <div class="sec-head"><h2 class="h2">Ковбаски та сосиски</h2><button class="round-btn" data-a="go" data-r="cat/hotdog" aria-label="Усі ковбаски та сосиски">${ic('right', 'sm')}</button></div>
      <div class="hscroll">${rail.map(pcard).join('')}</div>
      <div class="hscroll pills" style="margin-top:24px">
        <button class="pill" data-a="go" data-r="delivery"><span class="pi">${ic('truck')}</span>Доставка</button>
        <button class="pill" data-a="go" data-r="how"><span class="pi">${ic('n-orders')}</span>Як замовити</button>
        <button class="pill" data-a="go" data-r="pay"><span class="pi">${ic('card')}</span>Оплата</button>
        <button class="pill" data-a="go" data-r="why"><span class="pi">${ic('star')}</span>Чому Mr.Grill</button>
      </div>
      <div class="sec-head"><h2 class="h2">Рецепти</h2></div>
      ${recipesRow()}

      ${D.HOME_STRIPS.map(strip).join('')}

      <div class="sec-head"><h2 class="h2">Що кажуть покупці</h2></div>
      <div class="pad"><div class="rating-row" style="margin-top:-6px"><b>4.8</b><div>${starsHTML(5)}<small>середня оцінка покупців</small></div></div></div>
      <div class="hscroll">${D.HOME_REVIEWS.map(r => `<div class="hrev">${starsHTML(r.stars)}<p>«${r.text}»</p><div class="who"><b>${r.name}</b> · ${r.city}</div></div>`).join('')}</div>
      ${helpCard()}
      <div style="height:24px"></div>
    </div>`;
  }
  function scrWhy() {
    return `<div class="screen">${topbar('Чому Mr.Grill')}
      <div class="pad" style="padding-bottom:32px">
        <h2 class="b2-h" style="margin-top:8px">Ті самі хот-доги, що на АЗК, — тепер <span class="accent">у вас удома</span></h2>
        <p class="b2-lead">Ковбаски, булки й соуси, які щодня подають на заправках, у кіно та аеропортах.</p>
        <div class="why">${D.WHY.map(([n, t, d]) => `<div class="why-c"><b>${n}</b><span>${t}</span><p>${d}</p></div>`).join('')}</div>
        <div class="card nrows-card">${nrows(D.WHY_MORE, 5)}</div>
        <button class="btn btn-red" style="margin-top:16px" data-a="go" data-r="catalog">До каталогу</button>
      </div></div>`;
  }
  function scrPayHome() {
    return `<div class="screen">${topbar('Оплата')}
      <div class="pad" style="padding-bottom:32px">
        <h2 class="b2-h" style="margin-top:8px">Платіть так, як вам <span class="accent">зручно</span></h2>
        <p class="b2-lead">Готівкою водію без передоплати, онлайн або за реквізитами.</p>
        <div class="card nrows-card">${nrows(D.HOME_PAY)}</div>
        <div class="card hint-card" style="margin-top:12px">${ic('doc')}<span>Разом із товаром водій передає видаткову накладну та сертифікати якості. Квитанцію про оплату можна завантажити в «Моїх замовленнях».</span></div>
      </div></div>`;
  }
  function scrHow() {
    return `<div class="screen">${topbar('Як замовити')}
      <div class="pad" style="padding-bottom:32px">
        <h2 class="b2-h" style="margin-top:8px">6 кроків до замовлення біля вашого дому</h2>
        <p class="b2-lead">Від реєстрації до доставки до підʼїзду — шість простих кроків.</p>
        <div class="card nrows-card">${nrows(D.HOME_HOW)}</div>
        ${S.user ? `<button class="btn btn-red" style="margin-top:16px" data-a="go" data-r="shops">Додати домашню адресу</button>` : `<button class="btn btn-red" style="margin-top:16px" data-a="toRegister">Зареєструватися</button>`}
        <button class="btn btn-ghost" style="margin-top:10px" data-a="go" data-r="catalog">До каталогу</button>
      </div></div>`;
  }
  function scrDeliveryHome() {
    return `<div class="screen">${topbar('Доставка')}
      <div class="pad" style="padding-bottom:32px">
        <div class="dlv-photo"><img src="img/hero-delivery.jpg" alt="Доставка Mr.Grill"></div>
        <h2 class="b2-h" style="margin-top:20px">Привеземо прямо <span class="accent">до підʼїзду</span></h2>
        <p class="b2-lead">Власними рефрижераторами, наступного дня після замовлення і безкоштовно від 1500 ₴.</p>
        <div class="card nrows-card">${nrows(D.HOME_DELIVERY)}</div>
        ${citiesBand()}
        <button class="btn btn-outline" style="margin-top:16px" data-a="go" data-r="pay">Як оплатити замовлення</button>
      </div></div>`;
  }

  /* ---------------- Головна ---------------- */
  const RECIPES = [
    { t: 'Шаурма', name: 'Шаурма з куркою', img: 'img/snack-doner.png', min: 20 },
    { t: 'Чіабата', name: 'Чіабата з шинкою', img: 'img/snack-panini.png', min: 15 },
    { t: 'Хот-дог', name: 'Мексиканський хот-дог', img: 'img/lunch-hotdog.png', min: 10 },
    { t: 'Бургер', name: 'Чизбургер класичний', img: 'img/burger-royal.png', min: 25 },
  ];
  function homeTop() {
    if (U.banner >= bannersNow().length) U.banner = 0;
    return `<div class="banner" data-swipe="banner"><div class="banner-track" style="transform:translateX(-${U.banner * 100}%)">
        ${bannersNow().map(b => `<div class="banner-slide"><img src="${b.img}" alt="${esc(b.title)}"></div>`).join('')}
      </div></div>
      <div class="dots">${bannersNow().map((b, i) => `<i class="${i === U.banner ? 'on' : ''}"></i>`).join('')}</div>
      <div class="quick">
        <button data-a="go" data-r="search"><span class="qi">${ic('search')}</span>Пошук</button>
        <button data-a="go" data-r="faq"><span class="qi">${ic('question')}</span>Питання</button>
        <button data-a="go" data-r="notifs"><span class="qi">${ic('bell')}${unread() ? `<span class="badge">${unread()}</span>` : ''}</span>Сповіщення</button>
        <button data-a="go" data-r="cat/sale"><span class="qi">${ic('discount')}</span>Акції</button>
        <button data-a="go" data-r="catalog"><span class="qi"><svg class="ic nic"><use href="#i-n-cat"/></svg></span>Каталог</button>
      </div>`;
  }
  const helpCard = () => `<div class="pad" style="margin-top:40px"><div class="card" style="padding:20px"><div class="sub2">Потрібна допомога?</div><p class="body-s muted" style="margin:6px 0 14px">Підкажемо з вибором чи замовленням — пн–пт з 9:00 до 18:00.</p><a class="btn btn-red" href="tel:+380441234567" style="text-decoration:none">${ic('phone', 'sm')}Подзвонити менеджеру</a></div></div>`;
  const WD = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота'];
  const WD_S = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const FREQ = { 1: 'Щотижня', 2: 'Раз на 2 тижні' };
  const NOW = new Date('2026-12-14T09:00:00');
  function lastDone() { return S.orders.filter(o => o.status === 'done').sort((a, b) => b.date.localeCompare(a.date))[0]; }
  function restockCard() {
    if (!S.user) return '';
    const o = lastDone();
    if (!o || U.restockHide === o.id) return '';
    const days = Math.round((NOW - new Date(o.date)) / 864e5);
    if (days < 6) return '';
    const names = o.items.map(([id]) => byId[id]).filter(Boolean);
    const isReg = isHome() || S.regular.some(r => r.from === o.id);
    return `<div class="pad"><div class="card restock rs-c">
      <div class="rs-top"><button class="mini rs-mini" data-a="go" data-r="order/${o.id}" aria-label="Склад замовлення">${names.slice(0, 2).map(p => `<span><img src="${p.img}" alt=""></span>`).join('')}${names.length > 2 ? `<span class="more">+${names.length - 2}</span>` : ''}</button>
        <span><b>Час поповнити запаси?</b><small>${names.length} ${plural(names.length, 'товар', 'товари', 'товарів')} · ${money(orderTotal(o))} ₴</small></span><button class="rs-x" data-a="restockHide" data-id="${o.id}" aria-label="Сховати">${ic('close', 'sm')}</button></div>
      <div class="rs-two ${isReg ? 'one' : ''}"><button class="btn btn-red" data-a="repeat" data-id="${o.id}">Повторити</button>${isReg ? '' : `<button class="btn rs-regb" data-a="sheet" data-v="regular" data-id="${o.id}">Регулярно</button>`}</div>
    </div></div>`;
  }
  function scrRegular() {
    const list = S.regular;
    return `<div class="screen">${topbar('Регулярні замовлення')}
      <div class="pad" style="padding-bottom:32px">
        <p class="body-m muted" style="margin:4px 4px 16px">Напередодні доставки нагадаємо й зберемо кошик — вам лишиться лише підтвердити замовлення.</p>
        ${list.length ? list.map(r => { const o = S.orders.find(x => x.id === r.from); const sh = shopById(r.shop); const items = o ? o.items.map(([id]) => byId[id]).filter(Boolean) : []; return `<div class="card reg-card ${r.on ? '' : 'off'}">
          <div class="rg-top"><span><b>${FREQ[r.freq]}, ${WD[r.day].toLowerCase()}</b><small>${sh ? esc(sh.name) : ''}</small></span><button class="switch red ${r.on ? 'on' : ''}" data-a="regToggle" data-id="${r.id}" aria-label="Увімкнути"></button></div>
          <p class="rs-items">${items.slice(0, 3).map(p => esc(p.name)).join(', ')}${items.length > 3 ? ` і ще ${items.length - 3}` : ''}</p>
          <div class="rg-foot"><span>${o ? money(orderTotal(o)) + ' ₴' : ''}</span><span><button class="link" data-a="regDel" data-id="${r.id}">Видалити</button><button class="btn btn-red btn-sm" data-a="repeat" data-id="${r.from}">Оформити зараз</button></span></div>
        </div>`; }).join('') : `<div class="empty"><div class="ill">${ic('repeat', 'lg')}</div><h3>Поки немає регулярних замовлень</h3><p>Відкрийте будь-яке замовлення й натисніть «Зробити регулярним».</p><button class="btn btn-red btn-sm" style="margin:16px auto 0" data-a="go" data-r="orders">Мої замовлення</button></div>`}
      </div></div>`;
  }
  function scrHome() {
    const news = D.PRODUCTS.filter(p => forMode(p) && p.isNew);
    const top = D.PRODUCTS.filter(p => forMode(p) && p.top);
    const dark = themeNow() === 'dark';
    return `<div class="screen with-tabs">
      <div class="home-head">
        ${S.user && S.shops.length ? (() => { const sh = shopById(U.co.shop) || S.shops[0]; return `<button style="text-align:left;min-width:0" data-a="sheet" data-v="coShop"><div class="body-s muted">Доставка на точку</div><div class="city-btn"><span class="ell">${esc(sh.name)}</span>${ic('down', 'sm')}</div></button>`; })() : `<button style="text-align:left" data-a="sheet" data-v="city"><div class="body-s muted">Доставка</div><div class="city-btn">${S.city || 'Оберіть місто'}${ic('down', 'sm')}</div></button>`}
        <button class="icon-btn" data-a="toggleTheme" aria-label="Змінити тему">${ic(dark ? 'sun' : 'moon')}</button>
      </div>
      <div class="pad"><button class="searchbox" data-a="openSearch">${ic('search')}<span class="body-l" style="opacity:.8">я шукаю...</span></button></div>
      ${homeTop()}
      ${restockCard()}
      <div class="sec-head"><h2 class="h2">Новинки</h2><button class="round-btn" data-a="go" data-r="cat/new" aria-label="Усі новинки">${ic('right', 'sm')}</button></div>
      <div class="hscroll">${news.map(pcard).join('')}</div>
      <button class="promo" data-a="go" data-r="cat/sale"><svg class="promo-badge pb-out" viewBox="0 0 252 252" aria-hidden="true"><path d="M93.3412 158.629L158.641 93.3502M104.219 87.8902H104.324M136.759 164.057H136.864M147.826 40.9762C150.739 44.0921 154.285 46.5492 158.225 48.1827C162.166 49.8161 166.41 50.5882 170.674 50.4472C174.765 50.3082 178.842 51.0115 182.65 52.5137C186.458 54.0158 189.917 56.2847 192.812 59.1794C195.706 62.0742 197.975 65.533 199.477 69.3412C200.979 73.1495 201.683 77.2258 201.544 81.3172C201.401 85.5798 202.172 89.8236 203.803 93.7642C205.435 97.7047 207.89 101.251 211.004 104.165C213.997 106.962 216.382 110.344 218.013 114.1C219.644 117.857 220.486 121.909 220.486 126.005C220.486 130.101 219.644 134.153 218.013 137.91C216.382 141.667 213.997 145.049 211.004 147.845C207.892 150.758 205.437 154.303 203.806 158.241C202.174 162.18 201.403 166.422 201.544 170.683C201.686 174.775 200.985 178.853 199.484 182.662C197.983 186.472 195.714 189.932 192.818 192.827C189.923 195.723 186.463 197.992 182.653 199.493C178.844 200.994 174.766 201.695 170.674 201.553C166.41 201.412 162.166 202.184 158.225 203.817C154.285 205.451 150.739 207.908 147.826 211.024C145.029 214.016 141.647 216.402 137.89 218.033C134.134 219.664 130.081 220.506 125.986 220.506C121.89 220.506 117.838 219.664 114.081 218.033C110.324 216.402 106.942 214.016 104.146 211.024C101.232 207.908 97.6866 205.451 93.746 203.817C89.8054 202.184 85.5611 201.412 81.2977 201.553C77.2063 201.692 73.13 200.988 69.3218 199.486C65.5135 197.984 62.0547 195.715 59.1599 192.821C56.2652 189.926 53.9963 186.467 52.4942 182.659C50.9921 178.85 50.2887 174.774 50.4277 170.683C50.5701 166.42 49.7996 162.176 48.168 158.236C46.5363 154.295 44.0813 150.749 40.9672 147.835C37.9791 145.036 35.5971 141.653 33.9686 137.897C32.3402 134.14 31.5 130.089 31.5 125.995C31.5 121.9 32.3402 117.85 33.9686 114.093C35.5971 110.336 37.9791 106.954 40.9672 104.155C44.0813 101.24 46.5363 97.6942 48.168 93.7537C49.7996 89.8131 50.5701 85.5693 50.4277 81.3067C50.2886 77.2144 50.9923 73.1371 52.4951 69.3282C53.9978 65.5192 56.2676 62.0599 59.1635 59.165C62.0594 56.2701 65.5195 54.0015 69.329 52.5C73.1385 50.9985 77.216 50.2962 81.3082 50.4367C85.5708 50.5791 89.8146 49.8086 93.7552 48.177C97.6957 46.5453 101.242 44.0902 104.156 40.9762C106.953 37.9856 110.334 35.6013 114.09 33.9712C117.846 32.3411 121.897 31.5 125.991 31.5C130.085 31.5 134.136 32.3411 137.892 33.9712C141.648 35.6013 145.029 37.9856 147.826 40.9762Z"/></svg>
        <span class="promo-t"><b>Знижка 10% на котлети</b><span>До кінця тижня для всіх закладів</span></span></button>
      <div class="sec-head"><h2 class="h2">Топ продажів</h2><button class="round-btn" data-a="go" data-r="cat/top" aria-label="Усі топ продажів">${ic('right', 'sm')}</button></div>
      <div class="hscroll">${top.map(pcard).join('')}</div>
      <div class="hscroll pills" style="margin-top:24px">
        <button class="pill" data-a="go" data-r="delivery"><span class="pi">${ic('truck')}</span>Доставка</button>
        <button class="pill" data-a="go" data-r="rent"><span class="pi">${ic('grill')}</span>Оренда</button>
        <button class="pill" data-a="go" data-r="business"><span class="pi">${ic('briefcase')}</span>Власний бізнес</button>
      </div>
      <div class="sec-head"><h2 class="h2">Рецепти</h2></div>
      ${recipesRow()}
      ${helpCard()}
    </div>`;
  }

  /* ---------------- Каталог ---------------- */
  const subsOf = c => c.subs.filter(sb => D.PRODUCTS.some(p => forMode(p) && inCat(p, c.id) && inSub(p, c.id, sb))); /* порожні підкатегорії не показуємо */
  const catCount = c => (c.id === 'sets' ? D.SETS.length : D.PRODUCTS.filter(p => forMode(p) && inCat(p, c.id)).length);
  function scrCatalog() {
    return `<div class="screen with-tabs">
      ${topbar('Каталог товарів', '', { big: true, noBack: U.stack.length < 2 })}
      <div class="pad"><button class="searchbox" data-a="openSearch">${ic('search')}<span class="body-l" style="opacity:.8">Знайти товар або категорію</span></button></div>
      <div class="tiles3" style="margin-top:20px">
        <button class="tile" data-a="go" data-r="cat/sale">${ic('c-sale')}Акції</button>
        <button class="tile" data-a="go" data-r="cat/new">${ic('c-new')}Новинки</button>
        <button class="tile" data-a="go" data-r="cat/last">${ic('c-last')}Останній шанс</button>
      </div>
      <div class="pad cat-list" style="margin-top:16px">
        ${catsNow().map(c => {
          const n = catCount(c), cs = subsOf(c), open = U.open === c.id && cs.length;
          return `<div>
            <button class="cat-row" aria-expanded="${open ? 'true' : 'false'}" data-a="${c.id === 'sets' ? 'go' : cs.length ? 'catOpen' : 'go'}" data-r="${c.id === 'sets' ? 'sets' : 'cat/' + c.id}" data-id="${c.id}">
              <span class="cat-thumb"><img src="${c.img}" alt=""></span>
              <span class="t"><b>${c.name}</b><span>${!n ? 'скоро в асортименті' : `${n} ${c.id === 'sets' ? plural(n, 'набір', 'набори', 'наборів') : plural(n, 'товар', 'товари', 'товарів')}`}</span></span>
              ${ic(cs.length ? (open ? 'up' : 'down') : 'right', 'sm')}
            </button>
            ${open ? `<div class="cat-subs">${subsOf(c).slice(0, 3).map(s => `<button class="chip" data-a="go" data-r="cat/${c.id}/${encodeURIComponent(s)}">${s}</button>`).join('')}<button class="chip on" data-a="go" data-r="cat/${c.id}">Усі ${ic('arrow', 'xs')}</button></div>` : ''}
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  /* ---------------- Список товарів ---------------- */
  const SORTS = { pop: 'за популярністю', cheap: 'спочатку дешевші', exp: 'спочатку дорожчі', new: 'спочатку новинки' };
  function listFor(id, sub) {
    let list, title, img, hero = true;
    if (id === 'new') { list = D.PRODUCTS.filter(p => p.isNew); title = 'Новинки'; img = 'img/cat-kovbasky.png'; }
    else if (id === 'top') { list = D.PRODUCTS.filter(p => p.top); title = 'Топ продажів'; img = 'img/burger-royal.png'; }
    else if (id === 'sale') { list = D.PRODUCTS.filter(p => p.old); title = 'Акції'; img = 'img/burger-patty.png'; }
    else if (id === 'last') { list = isHome() ? D.PRODUCTS.filter((p, i) => i % 4 === 2) : D.PRODUCTS.filter(p => p.avail === 'Закінчується' && !/^Плакат/.test(p.name)); /* у бізнес-режимі — те, що на сайті «Закінчується» */ title = 'Останній шанс'; img = 'img/snack-calzone.png'; }
    else { const c = D.CATS.find(c => c.id === id) || D.CATS[1]; list = D.PRODUCTS.filter(p => inCat(p, c.id)).sort((a, b) => (b.cat === c.id) - (a.cat === c.id)); title = c.name; img = c.img; }
    list = list.filter(forMode);
    return { list, title, img, hero, subs: subsOf(D.CATS.find(c => c.id === id) || { subs: [] }) };
  }
  function scrCategory() {
    const [, id, subRaw] = parts();
    const sub = subRaw ? decodeURIComponent(subRaw) : '';
    const L = listFor(id);
    const activeSub = U.subFor === route() ? U.sub : sub;
    const sw = U.swap && U.swap.cat === id ? U.swap : null;
    let list = L.list.filter(p => inSub(p, id, activeSub) && !(sw && p.id === sw.id));
    if (U.fNew) list = list.filter(p => p.isNew);
    if (U.fSale) list = list.filter(p => p.old);
    list = list.slice();
    if (U.sort === 'cheap') list.sort((a, b) => a.price - b.price);
    if (U.sort === 'exp') list.sort((a, b) => b.price - a.price);
    if (U.sort === 'new') list.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
    const fCount = (U.fNew ? 1 : 0) + (U.fSale ? 1 : 0);
    return `<div class="screen with-tabs">
      ${topbar('', searchBtn)}
      ${sw ? `<div class="pad"><div class="swap-bar"><span class="swap-img"><img src="${byId[sw.id].img}" alt=""></span><span><b>Оберіть заміну</b><small>замість «${esc(byId[sw.id].name)}» — його немає в наявності</small></span><button class="icon-btn" data-a="swapCancel" aria-label="Скасувати заміну">${ic('close', 'sm')}</button></div></div>` : ''}
      ${(() => { const bn = (activeSub && (D.SUB_BANNERS[id + '|' + activeSub] || D.SUB_BANNERS[activeSub])) || D.CAT_BANNERS[id]; return bn
        ? `<div class="cat-ban"><div class="cb-head"><h1>${esc(L.title)}</h1><p>Товарів: ${list.length}</p></div><img src="catban/${bn}.jpg" alt="${esc(activeSub || L.title)}"></div>`
        : `<div class="cat-hero"><h1>${esc(L.title)}</h1><p>Товарів: ${list.length}</p><img src="${L.img}" alt=""></div>`; })()}
      <div class="sortbar">
        <button class="s${U.sort && U.sort !== 'pop' ? ' on' : ''}" data-a="sheet" data-v="sort">${ic('sort')}<span><b>Сортування</b><small>${SORTS[U.sort]}</small></span></button>
        <button class="f" data-a="sheet" data-v="filter">${ic('filter')}<b>Фільтр${fCount ? ` · ${fCount}` : ''}</b></button>
      </div>
      ${L.subs.length ? `<div class="chips" style="margin-top:16px"><button class="chip ${!activeSub ? 'on' : ''}" data-a="sub" data-v="">Усі</button>${L.subs.map(s => `<button class="chip ${activeSub === s ? 'on' : ''}" data-a="sub" data-v="${esc(s)}">${s}</button>`).join('')}</div>` : ''}
      <div style="height:16px"></div>
      ${list.length ? `<div class="grid2">${list.map(pcard).join('')}</div>` : (!L.list.length ? `<div class="empty"><div class="ill">${ic('search', 'lg')}</div><h3>Товари скоро зʼявляться</h3><p>Ми вже наповнюємо цю категорію</p></div>` : `<div class="empty"><div class="ill">${ic('search', 'lg')}</div><h3>Нічого не знайшли</h3><p>Спробуйте прибрати фільтри</p><button class="btn btn-outline btn-sm" style="margin:16px auto 0" data-a="clearFilters">Скинути фільтри</button></div>`)}
    </div>`;
  }
  function setcard(s) {
    const items = compsOf(byId[s.id]);
    const p = byId[s.id], tot = setTotal(p, 0);
    return `<div class="setcard">
      <button class="simg" data-a="go" data-r="product/${s.id}">
        <img src="${s.img}" alt="">
        <span class="tag-cat">${s.tag}</span>
        <span class="mini">${items.slice(0, 3).map(c => `<span><img src="${c.img}" alt=""></span>`).join('')}${items.length > 3 ? `<span class="more">+${items.length - 3}</span>` : ''}</span>
      </button>
      <button class="fav-btn ${isFav(s.id) ? 'on' : ''}" data-a="fav" data-id="${s.id}" aria-label="Обране">${ic('heart')}</button>
      <button class="sbody" data-a="go" data-r="product/${s.id}"><b>Набір<br>${esc(s.name.replace(/^Набір\s*/, ''))}</b><small>${s.count} ${posW(s.count)} на ${s.per} ${perW(s, s.per)}</small></button>
      <div class="sfoot"><div>${price(tot)}<div class="cap faint" style="margin-top:4px">≈ ${Math.round(tot / s.per)}₴ ${per1(s)}</div></div>
        <button class="btn btn-red set-buy" data-a="sheet" data-v="setBuy" data-id="${s.id}">Купити${ic('cart')}</button></div>
    </div>`;
  }
  function scrSets() {
    const tags = ['Усі'].concat([...new Set(D.SETS.map(x => x.tag))]);
    const t = U.setTag || 'Усі';
    let list = D.SETS.filter(x => t === 'Усі' || x.tag === t);
    if (U.sort === 'cheap') list = list.slice().sort((a, b) => a.price - b.price);
    if (U.sort === 'exp') list = list.slice().sort((a, b) => b.price - a.price);
    const shown = list.slice(0, U.setMore ? 99 : 2);
    const add = D.PRODUCTS.filter(p => forMode(p) && (p.top || p.isNew)).slice(0, 8);
    return `<div class="screen with-tabs">
      ${topbar('', searchBtn)}
      <div class="cat-ban"><div class="cb-head"><h1>Набори</h1><p>Наборів: ${D.SETS.length}</p></div><img src="catban/${D.CAT_BANNERS.sets}.jpg" alt="Готові набори"></div>
      <div class="sortbar"><button class="s${U.sort && U.sort !== 'pop' ? ' on' : ''}" data-a="sheet" data-v="sort">${ic('sort')}<span><b>Сортування</b><small>${SORTS[U.sort] || SORTS.pop}</small></span></button><button class="f" data-a="sheet" data-v="filter">${ic('filter')}<b>Фільтр</b></button></div>
      <div class="chips" style="margin:16px 0">${tags.map(x => `<button class="chip ${x === t ? 'on' : ''}" data-a="setTag" data-v="${x}">${x}</button>`).join('')}</div>
      ${shown.map(setcard).join('')}
      ${list.length > shown.length ? `<div class="pad"><button class="btn btn-outline btn-xl" data-a="setMore">Завантажити ще</button></div>` : ''}
      <div class="sec-head"><h2 class="h2">Додайте також</h2></div>
      <div class="hscroll" style="padding-bottom:16px">${add.map(mcard).join('')}</div>
    </div>`;
  }
  function scrSetProduct(p) {
    const c = cfgOf(p), comps = compsOf(p), k = MULT[c.size];
    const tot = setTotal(p, c.size);
    if (!U.pv || U.pv.id !== p.id) U.pv = { id: p.id, size: 0, pack: 0, qty: 1 };
    const qty = U.pv.qty;
    const row = (x, i) => {
      const on = x.base || c.on[i];
      return `<div class="sc-row ${on ? '' : 'off'}">
        ${x.base ? '' : `<button class="check ${on ? 'on' : ''}" data-a="setTog" data-v="${i}" aria-label="Додати до набору" ${x.out ? 'disabled' : ''}>${ic('check', 'xs')}</button>`}
        <span class="sc-img"><img src="${x.img}" alt=""></span>
        <span class="sc-t"><b>${esc(x.n)}</b><small>${x.u}${x.out ? '<em class="sc-out">Немає в наявності</em>' : ''}</small></span>
        <span class="sc-q"><button data-a="setCq" data-v="${i}" data-d="-1" aria-label="Менше" ${!on || c.q[i] <= (x.base ? 1 : 0) ? 'disabled' : ''}>${ic('minus')}</button><span>${on ? c.q[i] : 0}</span><button data-a="setCq" data-v="${i}" data-d="1" aria-label="Більше" ${on ? '' : 'disabled'}>${ic('plus')}</button></span>
      </div>`;
    };
    return `<div class="screen pd">
      <div class="topbar"><button class="icon-btn" data-a="back" aria-label="Закрити">${ic('close')}</button><div class="title">${esc(p.name)}</div><span style="width:44px"></span></div>
      <div class="pd-img"><div class="pd-track"><img src="${p.img}" alt=""></div>
        ${saleTag(p, 'big')}
        <button class="fav-btn lg ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="Обране">${ic('heart')}</button></div>
      <div class="pad">
        <div class="pd-meta"><span>Код:&nbsp; ${p.code}</span><button data-a="go" data-r="reviews/${p.id}" class="pd-rate">${p.reviews ? `${starsHTML(p.rating)}<span>${p.reviews} ${plural(p.reviews, 'відгук', 'відгуки', 'відгуків')}</span>` : '<span>Залишити відгук</span>'}</button></div>
        <div class="instock-caps">Є в наявності</div>
        <h1 class="pd-title">${esc(p.name)}</h1>
        <div class="pd-price"><span class="now">${money(tot)} ₴/набір</span></div>
        <div class="pd-kg">≈ ${money(tot / (p.per * k))} ₴ ${per1(p)}</div>
        ${p.np ? `<div class="np-info">${ic('truck', 'sm')}<span><b>Відправляємо Новою поштою</b>1–3 дні по Україні після передоплати. Доставка за тарифами перевізника.</span></div>` : ''}
        <div class="seg seg3" style="margin-top:18px">${MULT.map((m, i) => `<button type="button" class="${c.size === i ? 'on' : ''}" data-a="setSz" data-v="${i}">${p.per * m} шт</button>`).join('')}</div>
        <div class="sc-head"><b>Основа</b><span>Обовʼязкові товари</span></div>
        <div class="sc-box">${comps.map((x, i) => (x.base ? row(x, i) : '')).join('')}</div>
        <div class="sc-head"><b>Додатково</b><span>Можна змінювати</span></div>
        <div class="sc-box">${comps.map((x, i) => (x.base ? '' : row(x, i))).join('')}</div>
        <div style="margin-top:12px">
          <button class="link-row" data-a="sheet" data-v="spec" data-id="${p.id}">Характеристики${ic('right')}</button>
          <button class="link-row" data-a="sheet" data-v="desc" data-id="${p.id}">Опис${ic('right')}</button>
          <button class="link-row" data-a="go" data-r="reviews/${p.id}">Відгуки та оцінки${ic('right')}</button>
          <button class="link-row" data-a="go" data-r="delivery">Доставка${ic('right')}</button>
        </div>
      </div>
      <div class="sec-head"><h2 class="h2">З цим товаром купують</h2></div>
      <div class="hscroll">${D.PRODUCTS.filter(x => forMode(x) && (x.top || x.isNew)).slice(0, 8).map(mcard).join('')}</div>
      <div class="buybar lglass">
        <div class="qty"><button data-a="pvQty" data-v="-1" aria-label="Менше" ${qty <= 1 ? 'disabled' : ''}>${ic('minus')}</button><span>${qty}</span><button data-a="pvQty" data-v="1" aria-label="Більше">${ic('plus')}</button></div>
        <button class="btn btn-red" data-a="setAdd" data-id="${p.id}" data-size="${c.size}">Купити за ${money(tot * qty)} ₴</button>
      </div>
    </div>`;
  }

  /* ---------------- Картка товару ---------------- */
  const SPEC_SAUSAGE = [['Кількість в упаковці', '8 шт'], ['Для хот-дога', 'великий'], ['Тип', 'преміальна'], ['Вага упаковки', '865 г'], ['Гатунок', 'вищий'], ['Вага одиниці, г', '108'], ['Термін зберігання в заморозці', '270 днів за температури -18 °C'], ['Термін зберігання охолодженим', '5 днів за температури від 0 °C до +6 °C'], ['Термін зберігання після розморожування', '2 дні за температури від 0 °C до +6 °C']];
  const specOf = p => p.specs || (p.isSet ? compsOf(p).map(x => [x.n, x.u + (x.base ? ' · основа' : '')]).concat([['Порцій', `${p.per} / ${p.per * 2} / ${p.per * 3}`]]) : null) || (isSausage(p) ? SPEC_SAUSAGE : [['Код', p.code], ['Розмір', p.spec], ['Пакування', p.pack], ['Зберігання', 'при −18 °C, 6 міс.'], ['Виробник', 'Premier Food, Україна']]);
  const descOf = p => p.desc || 'Продукція Mr.Grill зі справжнього мʼяса, виготовлена за технологією шокової заморозки. Тримає форму на гриль-роликах до 6 годин і не розтріскується.\n\nВигляд товару в ящику може відрізнятись від фото на сайті.';
  const reviewsOf = p => D.REVIEWS.concat(S.reviews.filter(r => r.pid === p.id));
  const starsHTML = n => `<span class="stars">${[1, 2, 3, 4, 5].map(i => `<svg class="ic ${i <= Math.round(n) ? '' : 'off'}"><use href="#i-star"/></svg>`).join('')}</span>`;
  function scrProduct() {
    const p = byId[parts()[1]];
    if (!p) return scrHome();
    if (p.isSet) return scrSetProduct(p);
    if (!U.pv || U.pv.id !== p.id) U.pv = { id: p.id, size: 0, pack: 0, qty: 1 };
    const v = U.pv, packs = packsOf(p), pk = packs[v.pack] || packs[0], sizes = sizesOf(p);
    const g = p.unitG || (isSausage(p) ? 108 : null);
    const withIt = D.PRODUCTS.filter(x => forMode(x) && x.id !== p.id && x.cat === p.cat).concat(D.PRODUCTS.filter(x => forMode(x) && x.cat !== p.cat && x.top)).slice(0, 8);
    const rec = D.PRODUCTS.filter(x => forMode(x) && x.id !== p.id && (x.top || x.isNew) && !withIt.slice(0, 4).includes(x)).slice(0, 8);
    const viewed = S.viewed.filter(id => id !== p.id && byId[id]).map(id => byId[id]).slice(0, 8);
    const sum = p.price * pk.n * v.qty;
    return `<div class="screen pd">
      ${topbar('')}
      <div class="chips anchors">
        <button class="chip sm" data-a="sheet" data-v="spec" data-id="${p.id}">Характеристики</button>
        <button class="chip sm" data-a="sheet" data-v="desc" data-id="${p.id}">Опис</button>
        <button class="chip sm" data-a="scrollTo" data-v="with">З цим товаром купують</button>
        <button class="chip sm" data-a="scrollTo" data-v="how">Інструкція</button>
      </div>
      <div class="pd-img"><div class="pd-track"><img src="${p.img}" alt="">${(p.gallery || []).map(s => `<img src="${s}" alt="" loading="lazy">`).join('')}${p.isSet ? p.items.map(id => `<img src="${byId[id].img}" alt="">`).join('') : ''}</div>
        ${p.old ? saleTag(p, 'big') : p.isNew ? '<img class="tag-new big" src="img/b2c/tag-new.svg" alt="Новинка">' : ''}
        <button class="fav-btn lg ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="Обране">${ic('heart')}</button></div>
      <div class="pad">
        <div class="pd-meta"><span>Код:&nbsp; ${p.code}</span><button data-a="go" data-r="reviews/${p.id}" class="pd-rate">${p.reviews ? `${starsHTML(p.rating)}<span>${p.reviews} ${plural(p.reviews, 'відгук', 'відгуки', 'відгуків')}</span>` : '<span>Залишити відгук</span>'}</button></div>
        <div class="instock-caps ${p.out ? 'oos' : ''}">${p.out ? 'Немає в наявності' : esc(p.avail || 'Є в наявності')}</div>
        <h1 class="pd-title">${esc(p.name)}</h1>
        <div class="pd-price">${p.old ? `<span class="old">${money(p.old)}</span>` : ''}<span class="now ${p.old ? 'sale' : ''}">${money(p.price)} ₴/${p.isSet ? 'набір' : p.unit}</span></div>
        ${g ? `<div class="pd-kg">${money(p.price / g * 1000)} ₴/кг</div>` : p.isSet ? `<div class="pd-kg">≈ ${Math.round(p.price / p.per)} ₴ ${per1(p)}</div>` : ''}
      </div>
      ${sizes.length > 1 || !p.isSet ? `<div class="opt-title">Розмір</div><div class="chips">${sizes.map((t, i) => `<button class="ochip ${v.size === i ? 'on' : ''}" data-a="pv" data-k="size" data-v="${i}">${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="opt-title">Фасовка</div>
      <div class="chips tour-pack">${packs.map((x, i) => `<button class="ochip ${v.pack === i ? 'on' : ''}" data-a="pv" data-k="pack" data-v="${i}">${x.t}&nbsp; (${x.note})</button>`).join('')}</div>
      <div class="pad" style="margin-top:12px">
        ${p.isSet ? `<button class="link-row" data-a="sheet" data-v="compo" data-id="${p.id}">Склад набору${ic('right')}</button>` : ''}
        <button class="link-row" data-a="sheet" data-v="spec" data-id="${p.id}">Характеристики${ic('right')}</button>
        <button class="link-row" data-a="sheet" data-v="desc" data-id="${p.id}">Опис${ic('right')}</button>
      </div>
      <div class="sec-head" id="sec-with"><h2 class="h2">З цим товаром купують</h2></div>
      <div class="hscroll">${withIt.map(mcard).join('')}</div>
      <div class="pad" id="sec-how" style="margin-top:32px"><button class="video" data-a="sheet" data-v="how" data-id="${p.id}"><span class="play">${ic('play')}</span><span class="vcap">Інструкція з приготування · 1:20</span></button></div>
      <div class="sec-head"><h2 class="h2">Рекомендовані товари</h2></div>
      <div class="hscroll">${rec.map(mcard).join('')}</div>
      ${viewed.length ? `<div class="sec-head"><h2 class="h2">Переглянуті товари</h2></div><div class="hscroll">${viewed.map(mcard).join('')}</div>` : ''}
      <div class="buybar lglass">
        ${p.out ? '' : `<div class="qty"><button data-a="pvQty" data-v="-1" aria-label="Менше" ${v.qty <= 1 ? 'disabled' : ''}>${ic('minus')}</button><span>${v.qty}</span><button data-a="pvQty" data-v="1" aria-label="Більше">${ic('plus')}</button></div>`}
        ${p.out ? `<button class="btn btn-red pd-notify" data-a="notify" data-id="${p.id}">${ic(watching(p.id) ? 'check' : 'bell', 'sm')}${watching(p.id) ? 'Повідомимо про наявність' : 'Повідомити про наявність'}</button>` : `<button class="btn btn-red" data-a="buyPd">Купити за ${money(sum)} ₴</button>`}
      </div>
    </div>`;
  }

  /* ---------------- Відгуки та оцінки (макети 1971:29140, 1971:29293, 1984:34873, 1984:34920) ---------------- */
  const REV_POOL = [
    ['Ганна Коваленко', 5, '21.11.2026', 'Смачні, свіжі. Замовляла кілька разів, кожен раз продукція високої якості. Буду звертатись ще.'],
    ['Вероніка Олексіївна', 4, '20.11.2026', 'Замовляли для кавʼярні, хотіли спробувати невелику партію, але продаються тільки великими упаковками. Тепер розуміємо чому - дуже швидко закінчились, гості беруть по дві.'],
    ['Олександр Іванович', 5, '19.11.2026', 'Тримають форму на гриль-роликах увесь день і не розтріскуються. Привезли вчасно, водій допоміг занести товар. Беремо вже третій місяць поспіль.'],
    ['Тетяна Мельник', 5, '12.11.2026', 'Відмінна якість за свою ціну, клієнти помітили різницю одразу.'],
    ['Дмитро Савчук', 4, '02.11.2026', 'Смачно, але хотілося б упаковку менше ніж ящик. В іншому все добре, доставка без затримок.'],
  ];
  function reviewsFor(p) {
    if (!p.reviews) return S.reviews.filter(r => r.pid === p.id);
    const k = p.id.length % REV_POOL.length;
    const base = REV_POOL.slice(k).concat(REV_POOL.slice(0, k)).slice(0, Math.min(p.reviews, REV_POOL.length)).map(([name, stars, date, text]) => ({ name, stars, date, text }));
    return S.reviews.filter(r => r.pid === p.id).concat(base);
  }
  const boughtIt = id => !!S.user && S.orders.some(o => o.status !== 'cancel' && o.items.some(([i]) => i === id));
  const megaIll = n => `<span class="ce-ill glass-tile rv-ill"><svg class="ic" viewBox="0 0 24 24" style="width:44px;height:44px;color:${n ? 'var(--text-primary)' : 'var(--accent)'}"><path d="M5 13.5 15.5 6l3 8.5-12 2.5z"/><path d="m8.5 16 1 3a1.6 1.6 0 0 0 3-1l-.6-1.8M17 3.5l.8-1.5M19.5 6.5l1.6-.6M18.5 4.8 20 3.6"/></svg><span class="ce-plus rv-n">${n}</span></span>`;
  function scrReviews() {
    const p = byId[parts()[1]];
    if (!p) return scrHome();
    const list = reviewsFor(p), can = boughtIt(p.id), open = U.revOpen || {};
    const cta = `<div class="bottom-cta"><button class="btn btn-red btn-xl" data-a="writeReview" data-id="${p.id}">Написати відгук</button></div>`;
    if (!list.length) {
      return `<div class="screen auth rv-empty">${topbar('Відгуки та оцінки')}
        <div class="ce-body">${megaIll(0)}<p class="body-m muted" style="max-width:310px">Відгуків про даний товар ще немає${can ? ', але Ваш відгук може стати першим' : ''}</p></div>${cta}</div>`;
    }
    const avg = list.reduce((a, r) => a + r.stars, 0) / list.length;
    const total = Math.max(p.reviews, list.length);
    return `<div class="screen rv">${topbar('Відгуки та оцінки')}
      <div class="pad">
        <div class="rv-sum"><b>${(p.rating || avg).toFixed(1)}</b>${starsHTML(p.rating || avg)}</div>
        <div class="body-m muted">Основано на оцінках з ${total} ${plural(total, 'відгуку', 'відгуків', 'відгуків')}</div>
        ${can ? '' : `<div class="rv-info">${megaIll(total)}<p class="body-s muted">Відгуки можуть лишати зареєстровані користувачі, які придбали цей товар.</p></div>`}
        <div class="rv-list">${list.map((r, i) => {
          const long = r.text.length > 110, on = open[i];
          return `<div class="rv-item"><div class="rv-h"><b>${esc(r.name)}</b><span>${r.date}</span></div>${starsHTML(r.stars)}
            <p class="${long && !on ? 'clamp' : ''}">${esc(r.text)}</p>
            ${r.pending ? '<span class="cap faint">На перевірці</span>' : ''}
            ${long ? `<button class="rv-more" data-a="revMore" data-v="${i}">${on ? 'Згорнути' : 'Читати більше'}${ic(on ? 'up' : 'down', 'xs')}</button>` : ''}</div>`;
        }).join('')}</div>
      </div>
      ${can ? `<div class="bottom-cta static">${cta.replace('<div class="bottom-cta">', '').replace(/<\/div>$/, '')}</div>` : '<div style="height:32px"></div>'}
    </div>`;
  }

  /* ---------------- Відгук ---------------- */
  const STAR_WORDS = ['', 'Погано', 'Так собі', 'Нормально', 'Добре', 'Відмінно'];
  const revReady = () => U.rev.stars > 0 && U.rev.text.trim().length > 0;
  function scrReview() {
    const p = byId[parts()[1]] || D.PRODUCTS[0];
    const r = U.rev;
    if (S.user && !r.name && !r._filled) { r.name = (S.user.name || '').split(' ')[1] || S.user.name || ''; r.place = (S.shops[0] && S.shops[0].name) || ''; r._filled = true; }
    const area = (k, label, max, rows) => `<label class="ffield ta ${r.err && k === 'text' && !r.text.trim() ? 'err' : ''}"><span>${label}</span><textarea rows="${rows}" maxlength="${max}" placeholder="Нам цікава ваша думка!" data-in="rev.${k}">${esc(r[k])}</textarea></label><div class="cnt-hint" data-live="cnt-${k}">${r[k].length} /${max}</div>`;
    const sub = p.isSet ? `${p.count} ${posW(p.count)} на ${p.per} ${perW(p, p.per)}` : p.spec;
    return `<div class="screen wr">${topbar('')}
      <form class="pad" data-f="review" novalidate style="padding-bottom:24px">
        <div class="wr-prod"><span class="wr-img"><img src="${p.img}" alt=""></span><div><b>${esc(p.name)}</b><small>${esc(sub)}</small></div></div>
        <div class="wr-stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-a="star" data-v="${i}" aria-label="${i} з 5"><svg class="ic ${i <= r.stars ? 'on' : ''}" viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg></button>`).join('')}</div>
        ${r.stars ? `<div class="wr-word">${STAR_WORDS[r.stars]}</div>` : ''}
        <div class="wr-fields">
          ${area('text', 'Коментар', 2000, 3)}
          ${area('pros', 'Переваги', 200, 1)}
          ${area('cons', 'Недоліки', 200, 1)}
        </div>
        <h3 class="wr-h">Щоб відгук був кориснішим</h3>
        <div class="wr-photos">${[0, 1, 2, 3, 4].map(i => r.photos[i] ? `<span class="wr-ph has"><img src="${r.photos[i]}" alt=""><button type="button" class="wr-x" data-a="revPhotoDel" data-v="${i}" aria-label="Прибрати фото">${ic('close', 'xs')}</button></span>` : `<label class="wr-ph" aria-label="Додати фото">${ic('image')}<input type="file" accept="image/*" data-photo="rev|${i}" hidden></label>`).join('')}</div>
        <h3 class="wr-h">Ваші дані</h3>
        <div class="stack-s">
          ${ffield('Імʼя', `<input data-in="rev.name" value="${esc(r.name)}" placeholder="Імʼя" autocomplete="given-name">`)}
          ${ffield('Заклад', `<input data-in="rev.place" value="${esc(r.place)}" placeholder="Назва закладу">`)}
        </div>
        <button type="button" class="wr-notify" data-a="revNotify"><b>Повідомляти про відповіді</b><span class="switch red ${r.notify ? 'on' : ''}"></span></button>
        <p class="wr-rules">Відгук зʼявиться після перевірки. Ми видаляємо відгуки з образами, рекламою та текстом, що не стосується товару. Відгуки від закладів, які купували цей товар, позначаємо «Перевірена покупка».<br><button type="button" class="link-red" data-a="sheet" data-v="revRules">Правила публікації</button></p>
        ${r.err ? `<div class="field-err" style="margin-bottom:10px">${r.err}</div>` : ''}
        <button class="btn btn-xl wr-send ${revReady() ? 'btn-red' : 'btn-dim'}" type="submit">Надіслати</button>
      </form></div>`;
  }
  function scrReviewOk() {
    const id = parts()[1];
    return `<div class="screen auth">
      <div class="ce-body"><h1 class="h1" style="margin:0">Дякуємо за відгук!</h1><p class="body-l muted" style="margin:0">Ви допомагаєте нам стати краще</p></div>
      <div class="bottom-cta"><button class="btn btn-red btn-xl" data-a="revBack" data-id="${id}">Повернутися до товару</button></div>
    </div>`;
  }

  /* ---------------- Пошук ---------------- */
  const norm = s => s.toLowerCase().replace(/[ʼ'’"“”]/g, '');
  function searchResults() {
    const q = norm(U.q.trim());
    if (!q) {
      return `${S.recent.length ? `<div class="list-title" style="margin:20px var(--s16) 4px;display:flex;justify-content:space-between">Нещодавно шукали<button class="link" style="font-size:13px;text-transform:none;letter-spacing:0" data-a="clearRecent">Очистити</button></div>${S.recent.map(r => `<button class="recent" data-a="setQ" data-v="${esc(r)}">${ic('clock', 'sm')}<span class="body-l" style="color:var(--text-primary)">${esc(r)}</span></button>`).join('')}` : ''}
      <div class="sgrid" style="margin-top:16px">${D.CATS.map(c => /* усі категорії, як у бічному меню каталогу */ `<button data-a="go" data-r="${c.id === 'sets' ? 'sets' : 'cat/' + c.id}"><span class="cat-thumb"><img src="${c.img}" alt=""></span>${c.name}</button>`).join('')}</div>`;
    }
    const hl = s => { const i = norm(s).indexOf(q); return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length)); };
    const stems = q.split(/[\s,]+/).filter(w => w.length > 1).map(w => w.length > 5 ? w.slice(0, w.length > 7 ? 5 : 4) : w);
    const hit = str => { const t = norm(str || ''); return t.includes(q) || (stems.length && stems.every(w => t.includes(w))); };
    const cats = catsNow().filter(c => hit(c.name) || subsOf(c).some(hit));
    const prods = Object.values(byId).filter(forMode).filter(p => hit(p.name) || hit(p.sub) || hit(p.name + ' ' + (p.sub || '')));
    if (!cats.length && !prods.length) {
      const sugg = (isHome() ? POPULAR_HOME : POPULAR).slice(0, 6);
      const pop = D.PRODUCTS.filter(p => forMode(p) && (p.top || p.hit) && !p.out).slice(0, 6);
      return `<div class="empty" style="padding-bottom:8px"><div class="ill">${ic('search', 'lg')}</div><h3>Нічого не знайшли</h3><p>За запитом «${esc(U.q)}» товарів немає. Перевірте написання або спробуйте інший запит.</p></div>
        <div class="sh-sec" style="margin-top:8px"><h3 class="sh-h">Можливо, ви шукали</h3><div class="sh-pop">${sugg.map(t => `<button class="sh-chip" data-a="setQ" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
        ${pop.length ? `<div class="sec-head"><h2 class="h2">Популярне зараз</h2></div><div class="hscroll">${pop.map(pcard).join('')}</div>` : ''}
        <div class="pad" style="margin-top:20px"><button class="btn btn-outline" data-a="go" data-r="catalog">До каталогу</button></div>`;
    }
    return `${cats.length ? `<div class="list-title" style="margin:20px var(--s16) 4px">Категорії</div>${cats.map(c => `<button class="result" data-a="go" data-r="${c.id === 'sets' ? 'sets' : 'cat/' + c.id}"><span class="cat-thumb"><img src="${c.img}" alt=""></span><span class="body-l" style="flex:1">${hl(c.name)}</span>${ic('right', 'sm')}</button>`).join('')}` : ''}
      ${prods.length ? `<div class="list-title" style="margin:20px var(--s16) 4px">Товари · ${prods.length}</div>${prods.map(p => `<button class="result" data-a="openResult" data-r="product/${p.id}"><span class="cat-thumb"><img src="${p.img}" alt=""></span><span style="flex:1;min-width:0"><span class="body-m" style="display:block">${hl(p.name)}</span><span class="cap muted">${esc(p.spec)}</span></span>${price(p.price, p.unit)}</button>`).join('')}` : ''}`;
  }
  const SCAN_IC = '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7v-1a2 2 0 0 1 2 -2h2"/><path d="M4 17v1a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v1"/><path d="M16 20h2a2 2 0 0 0 2 -2v-1"/><path d="M8 9v6"/><path d="M12 9v6"/><path d="M16 9v6"/></svg>';
  const POPULAR = ['Сосиски “Прем’єра”', 'Булочки для хот-догів', 'Бургери', 'Сендвічі', 'Котлети', 'Хот-доги', 'Паніні', 'Соуси', 'Шаурма'];
  const POPULAR_HOME = ['Ковбаски', 'Котлети', 'Хот-доги', 'Нагетси', 'Соуси', 'Булочки', 'Кетчуп', 'Сир'];
  const icFill = '<svg class="ic sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 18 6 6M6 15V6h9"/></svg>';
  function searchHomeEmpty() {
    return `<div class="sh-sec"><h3 class="sh-h">Популярні запити</h3>
        <div class="sh-pop">${(isHome() ? POPULAR_HOME : POPULAR).map(t => `<button class="sh-chip" data-a="setQ" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      ${S.recent.length ? `<div class="sh-sec"><div class="sh-hrow"><h3 class="sh-h">Історія пошуку</h3><button class="sh-clear" data-a="clearRecent">Очистити</button></div>
        ${S.recent.map(r => `<div class="sh-hist"><button class="sh-hq" data-a="setQ" data-v="${esc(r)}">${ic('search', 'sm')}<span>${esc(r)}</span></button><button class="sh-fill" data-a="setQ" data-v="${esc(r)}" aria-label="Підставити запит">${icFill}</button></div>`).join('')}</div>` : ''}`;
  }
  function scrSearch() {
    if (parts()[1] === 'home') return `<div class="screen with-tabs sh">
      <div class="sh-top"><button class="icon-btn" data-a="back" aria-label="Назад">${ic('back')}</button></div>
      <div class="sh-bar">
        <form class="searchbox" data-f="search">${ic('search')}<input type="search" placeholder="я шукаю..." data-in="q" value="${esc(U.q)}" enterkeyhint="search" autocomplete="off" id="q">${isHome() ? '' : `<button type="button" class="sb-scan" data-a="sheet" data-v="scan" aria-label="Сканувати штрихкод">${SCAN_IC}</button>`}</form>
        <button type="button" class="sh-x" data-a="shClose" aria-label="Закрити пошук">${ic('close')}</button>
      </div>
      <div id="results">${U.q.trim() ? searchResults() : searchHomeEmpty()}</div>
    </div>`;
    return `<div class="screen with-tabs">
      <div style="display:flex;gap:4px;align-items:center;padding:8px 16px 8px 4px">
        ${U.stack.length > 1 ? `<button class="icon-btn" data-a="back">${ic('back')}</button>` : '<span style="width:8px"></span>'}
        <form class="searchbox" data-f="search" style="flex:1">${ic('search')}<input type="search" placeholder="я шукаю..." data-in="q" value="${esc(U.q)}" enterkeyhint="search" autocomplete="off" id="q">${U.q ? `<button type="button" data-a="setQ" data-v="" aria-label="Очистити">${ic('close', 'sm')}</button>` : ''}${isHome() ? '' : `<button type="button" class="sb-scan" data-a="sheet" data-v="scan" aria-label="Сканувати штрихкод">${SCAN_IC}</button>`}</form>
      </div>
      <div id="results">${searchResults()}</div>
    </div>`;
  }

  /* ---------------- Кошик ---------------- */
  const GIFT_FROM = 3000;
  const MIN_ORDER = 1500;
  byId.gift = Object.assign({}, byId['cheese-s'], { id: 'gift', name: 'Соус сирний — подарунок', price: 0.01, old: 0, isGift: true });
  function cartTotals() {
    const keys = Object.keys(S.cart).filter(k => lineOf(k));
    const lines = keys.map(lineOf);
    const outs = lines.filter(oos);
    const sel = lines.filter(l => !oos(l) && S.sel[l.key] !== false);
    const sum = sel.reduce((a, l) => a + l.price * l.q, 0);
    /* Товари Mr.Grill їдуть нашою машиною (мінімалка 1 500 ₴), розхідники й обладнання — Новою поштою */
    const reg = sel.filter(l => !l.p.np), np = sel.filter(l => l.p.np);
    const regSum = reg.reduce((a, l) => a + l.price * l.q, 0);
    const gift = !isHome() && regSum >= GIFT_FROM;
    const left = reg.length || !np.length ? Math.max(0, MIN_ORDER - regSum) : 0;
    return { keys, lines, outs, sel, selIds: sel.map(l => l.key), sum: sum + (gift ? 0.01 : 0), gift, reg, np, regSum, left };
  }
  /* «Немає в наявності» підсвічуємо лише для товарів, що потрапили в кошик через повтор замовлення */
  const oos = l => !!(l.p.out && S.rep && S.rep[l.key]);
  const outAlert = n => `<div class="oos-alert" role="alert">${ic('info', 'sm')}<span>Зверніть увагу: ${n} ${plural(n, 'товар', 'товари', 'товарів')} не в наявності. Видаліть або замініть ${n === 1 ? 'його' : 'їх'}, щоб оформити замовлення.</span></div>`;
  function cartItem(l, gift) {
    if (!gift && oos(l)) {
      const p = l.p;
      return `<div class="citem out">
      <span class="check dis" aria-hidden="true"></span>
      <button class="cimg" data-a="go" data-r="product/${p.id}"><img src="${p.img}" alt=""></button>
      <div class="cinfo"><div class="cname">${esc(p.name)}</div><div class="cspec">${esc(sizesOf(p)[0])}</div><span class="oos-tag">Немає в наявності</span></div>
      <div class="oos-act"><button class="oos-del" data-a="delLine" data-id="${l.key}">${ic('trash', 'sm')}Видалити</button><button class="oos-swap" data-a="swap" data-id="${l.key}">${ic('repeat', 'sm')}Замінити</button></div>
    </div>`;
    }
    const p = l.p, on = gift || S.sel[l.key] !== false;
    return `<div class="citem">
      ${gift ? `<span class="check on dim">${ic('check', 'xs')}</span>` : `<button class="check ${on ? 'on' : ''}" data-a="sel" data-id="${l.key}" aria-label="Вибрати">${ic('check', 'xs')}</button>`}
      <button class="cimg" data-a="go" data-r="product/${gift ? 'cheese-s' : p.id}"><img src="${p.img}" alt="">${gift ? `<span class="gift">${ic('gift', 'sm')}</span>` : ''}</button>
      <div class="cinfo"><div class="cname">${esc(p.name)}</div><div class="cspec">${esc(sizesOf(p)[0])}</div><div class="cspec">${gift ? 'У подарунок до замовлення від 3 000 ₴' : `${l.pk.t} (${l.pk.note})`}</div></div>
      ${gift ? '<span></span>' : `<button class="ctrash" data-a="delLine" data-id="${l.key}" aria-label="Видалити">${ic('trash')}</button>`}
      <div class="cqty">${gift ? '<span class="faint body-s">1 шт</span>' : `<button data-a="dec" data-id="${l.key}" aria-label="Менше">${ic('minus')}</button><span>${l.q}</span><button data-a="inc" data-id="${l.key}" aria-label="Більше">${ic('plus')}</button>`}</div>
      <div class="csum">${gift ? '<span class="price-old">118,00 ₴</span>' : `<span>${money(l.price)} ₴/ ${l.pk.u}</span>`}<b>${money(gift ? 0.01 : l.price * l.q)} ₴</b></div>
    </div>`;
  }
  function scrCart() {
    const T = cartTotals();
    if (!T.lines.length) {
      return `<div class="screen with-tabs auth cart-empty">
        <div class="cart-head"><h1 class="h1">Мій кошик</h1>${searchBtn}</div>
        <div class="ce-body">
          <button class="ce-ill glass-tile" data-a="go" data-r="catalog" aria-label="До каталогу"><svg class="ic" viewBox="0 0 24 24" style="width:44px;height:44px;color:var(--accent)"><path d="M4 9.5h16l-1.6 9a1.5 1.5 0 0 1-1.5 1.2H7.1a1.5 1.5 0 0 1-1.5-1.2zM8 9.5l3-5M16 9.5l-3-5"/><path d="M15.5 14.5v5M13 17h5" /></svg><span class="ce-plus">${ic('plus', 'sm')}</span></button>
          <p class="body-l muted">Поки що ваш кошик порожній</p>
          <button class="link" data-a="go" data-r="catalog">Перейти до каталогу</button>
        </div>
      </div>`;
    }
    const all = T.sel.length === T.lines.length - T.outs.length;
    const add = D.PRODUCTS.filter(p => forMode(p) && !p.isGift && !inCart(p.id) && (p.top || p.isNew)).slice(0, 8);
    const left = T.left;
    return `<div class="screen with-tabs"><div class="brandbar">${logo()}${searchBtn}</div>
      <h1 class="h1 pad" style="margin-top:20px">Мій кошик</h1>
      <div class="pad"><div class="selrow">
        <button data-a="selAll" class="sel-all"><span class="check ${all ? 'on' : ''}">${ic('check', 'xs')}</span><b>Всі</b><span class="faint body-s">Вибрано ${T.sel.length} з ${T.lines.length - T.outs.length}</span></button>
        <button class="ctrash" data-a="delSel" aria-label="Видалити вибрані" ${T.sel.length ? '' : 'disabled'}>${ic('trash')}</button>
      </div>
      ${T.outs.length ? outAlert(T.outs.length) : ''}
      ${T.lines.filter(l => !l.p.np).map(l => cartItem(l)).join('')}
      ${isHome() ? '' : T.gift ? cartItem({ key: 'gift', p: byId.gift, pk: { t: '', note: '', u: 'шт' }, q: 1, price: 0.01 }, true) : T.regSum < MIN_ORDER ? '' : `<div class="gift-hint">${ic('gift', 'sm')}<span>Додайте ще на ${money(GIFT_FROM - T.regSum)} ₴ — і сирний соус буде в подарунок</span></div>`}
      ${T.lines.some(l => l.p.np) ? `<div class="np-group"><span class="np-gi">${ic('truck', 'sm')}</span><span><b>Відправимо Новою поштою</b><small>Розхідні матеріали та обладнання · 1–3 дні після передоплати</small></span></div>${T.lines.filter(l => l.p.np).map(l => cartItem(l)).join('')}` : ''}
      </div>
      ${add.length ? `<div class="sec-head"><h2 class="h2">Додайте також</h2></div><div class="hscroll">${add.map(mcard).join('')}</div>` : ''}
      <div class="pad cart-total">
        <div class="tot"><span>Разом:</span><b>${money(T.sum)} ₴</b></div>
        ${T.reg.length || !T.np.length ? `<div class="minbar"><i style="width:${Math.min(100, T.regSum / 15)}%"></i></div>
        <div class="body-s ${left ? 'muted' : 'ok-red'}" style="margin:0 0 ${T.np.length ? 6 : 16}px">${left ? `Мінімальне замовлення — 1 500 ₴${T.np.length ? ' без урахування товарів Новою поштою' : ''}. Додайте ще ${money(left)} ₴` : 'Безкоштовна доставка від Mr.Grill'}</div>` : ''}
        ${T.np.length ? `<div class="body-s muted" style="margin:0 0 16px">Товари Новою поштою: доставка за тарифами перевізника</div>` : ''}
        <button class="btn btn-red btn-xl" data-a="checkout" ${T.sel.length && !left ? '' : 'disabled'}>${left ? `Ще ${money(left)} ₴ до замовлення` : 'Оформити замовлення'}</button>
      </div>
    </div>`;
  }

  /* ---------------- Оформлення ---------------- */
  /* Дні доставки — за графіком міста торгової точки (як на сторінці «Доставка та оплата») */
  const WD2 = ['НД', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  const cityOf = addr => { const m = /м\.\s*([^,]+)/.exec(addr || ''); return m ? m[1].trim() : ''; };
  function coCity() { const sh = shopById(U.co && U.co.shop); return (sh && cityOf(sh.addr)) || S.city || 'Київ'; }
  function deliveryDays() {
    if (isHome()) {
      const out = [], d = new Date(); d.setHours(0, 0, 0, 0);
      while (out.length < 4) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) out.push(new Date(d)); }
      return out;
    }
    const sched = DLV_SCHED[coCity()] || DLV_SCHED['Київ'], now = new Date(), out = [];
    for (let off = 0; off < 15; off++) {
      const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off);
      sched.filter(r => r[0] === WD2[d.getDay()]).forEach(([, cut, to]) => {
        const [h, m] = cut.split(':').map(Number);
        if (off === 0 && now.getHours() * 60 + now.getMinutes() >= h * 60 + m) return;
        const del = new Date(d); do del.setDate(del.getDate() + 1); while (WD2[del.getDay()] !== to);
        if (!out.some(x => +x === +del)) { del.orderBy = `${WD2[d.getDay()].toLowerCase()}, ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} до ${cut}`; out.push(del); }
      });
    }
    return out.sort((a, b) => a - b).slice(0, 4);
  }
  const PAYS = { cash: ['При отриманні', 'Готівкою або карткою водію'], card: ['Карткою онлайн', 'WayForPay · Visa, Mastercard, Apple Pay'], invoice: ['За рахунком', 'Для ФОП і юросіб, рахунок у кабінеті'] };
  const PAYS_HOME = { cash: ['Готівкою водію', 'При отриманні, без передоплати'], card: ['Онлайн через WayForPay', 'Privat24, Monobank, Apple Pay, Google Pay · комісія 1%'], invoice: ['За реквізитами', 'Реквізити прийдуть у SMS та на email'] };
  const PROMOS = { GRILL10: 10, MRGRILL5: 5 };
  const PAYS_CO = { cash: ['При отриманні', 'Готівкою або карткою водію'], card: ['WayForPay', 'Visa, Mastercard, Apple Pay, Google Pay'], invoice: ['Розрахунковий рахунок', 'Для ФОП і юросіб, рахунок у кабінеті'] };
  const PAYS_CO_HOME = { cash: ['При отриманні', 'Готівкою або карткою водію'], card: ['WayForPay', 'Privat24, Monobank, Apple Pay, Google Pay'] };
  const coField = (k, label, type, val, ph) => `<label class="cf ${val ? 'has' : ''}"><span>${label}</span><input type="${type}" data-in="co.c.${k}" data-re value="${esc(val)}" placeholder="${ph}" autocomplete="off" ${type === 'tel' ? 'inputmode="tel"' : ''}></label>`;
  /* ---------- Нова пошта ---------- */
  const NP_TYPES = { locker: 'Поштомат', branch: 'Відділення', addr: 'Адреса' };
  const NP_STREETS = ['вул. Центральна', 'просп. Незалежності', 'вул. Садова', 'вул. Шкільна', 'вул. Соборна', 'бул. Шевченка', 'вул. Миру', 'вул. Лісова'];
  function npPoints(city, type) {
    const base = (city.length * 37) % 50;
    return NP_STREETS.map((st, i) => ({
      no: type === 'locker' ? 1001 + base * 3 + i * 7 : 1 + base + i * 4,
      addr: `${st}, ${12 + ((base + i * 9) % 80)}${i % 3 === 0 ? 'а' : ''}`,
      note: type === 'locker' ? ['біля входу в супермаркет', 'у холі житлового комплексу', 'біля аптеки', 'на парковці ТЦ'][i % 4] : ['до 30 кг', 'до 1000 кг', 'до 30 кг', 'вантажне'][i % 4],
      hours: type === 'locker' ? 'Пн–Нд: 00:01–23:59' : i % 2 ? 'Пн–Сб: 09:00–19:00' : 'Пн–Нд: 08:00–21:00',
      days: i % 3 === 2 ? 3 : 2,
    }));
  }
  const npOk = n => !!(n && n.city && n.type && (n.type === 'addr' ? n.street && n.house : n.point));
  const npLine = n => (n.type === 'addr' ? `${n.street}, ${n.house}${n.flat ? ', кв. ' + n.flat : ''}` : `${NP_TYPES[n.type]} №${n.point.no}, ${n.point.addr}`);
  const npRow = (x, i, type) => `<button class="np-pt" data-a="npPoint" data-v="${i}"><small>${type === 'locker' ? 'Самовивіз з поштомату Нової пошти' : 'Відділення Нової пошти'}</small><b>№${x.no}, ${esc(x.addr)}</b><small>${type === 'locker' ? '(' + x.note + ') · ' : ''}${x.hours}</small><em>Середній термін доставки ${x.days} дні</em></button>`;
  function npList() {
    const n = U.np, q = (n.q || '').trim().toLowerCase();
    const all = npPoints(n.city, n.type).map((x, i) => [x, i]).filter(([x]) => !q || (`№${x.no} ${x.addr}`).toLowerCase().includes(q));
    return all.length ? all.map(([x, i]) => npRow(x, i, n.type)).join('') : '<p class="body-m muted" style="text-align:center;margin:24px 0">Нічого не знайшли. Спробуйте номер або вулицю.</p>';
  }
  function npSheet() {
    const n = U.np;
    const head = (t, back) => `<div class="sh-head np-head">${back ? `<button class="icon-btn" data-a="npStep" data-v="main" aria-label="Назад">${ic('back')}</button>` : '<span style="width:40px"></span>'}<h3>${t}</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>`;
    if (n.step === 'city') return head('Ваше місто', true) + `<div class="np-cities">${D.CITIES.map(c => `<button class="np-city ${n.city === c ? 'on' : ''}" data-a="npCity" data-v="${c}">${c}${n.city === c ? ic('check', 'sm') : ''}</button>`).join('')}</div>`;
    if (n.step === 'points') return head(n.type === 'locker' ? 'Оберіть поштомат' : 'Оберіть відділення', true) + `<label class="np-search">${ic('search', 'sm')}<input data-in="np.q" value="${esc(n.q || '')}" placeholder="Введіть номер або адресу ${n.type === 'locker' ? 'поштомату' : 'відділення'}" autocomplete="off"></label><div id="np-list">${npList()}</div>`;
    return head('Доставка Новою поштою') + `
      <button class="np-field" data-a="npStep" data-v="city"><small>Ваше місто</small><b>${esc(n.city)}</b>${ic('right', 'sm')}</button>
      <div class="bs-title">Спосіб доставки</div>
      <div class="np-types">${Object.entries(NP_TYPES).map(([k, t]) => `<div class="np-type ${n.type === k ? 'on' : ''}"><button class="np-tt" data-a="npType" data-v="${k}"><span>${t}<small>${k === 'locker' ? 'Цілодобово, до 30 кг' : k === 'branch' ? 'Видача з паспортом або кодом' : 'Курʼєр привезе до дверей'}</small></span>${n.type === k ? ic('check') : ''}</button>
        ${n.type === k && k !== 'addr' ? `<button class="np-field sm" data-a="npStep" data-v="points">${n.point ? `<b>№${n.point.no}, ${esc(n.point.addr)}</b>` : `<b class="faint">Обрати ${k === 'locker' ? 'поштомат' : 'відділення'}</b>`}${ic('right', 'sm')}</button>` : ''}
        ${n.type === k && k === 'addr' ? `<div class="np-addr"><input class="input" data-in="np.street" value="${esc(n.street || '')}" placeholder="Вулиця" autocomplete="off"><div><input class="input" data-in="np.house" value="${esc(n.house || '')}" placeholder="Будинок" autocomplete="off"><input class="input" data-in="np.flat" value="${esc(n.flat || '')}" placeholder="Квартира" autocomplete="off"></div></div>` : ''}</div>`).join('')}</div>
      <button class="btn btn-red np-save" data-a="npSave" ${npOk(n) ? '' : 'disabled'}>Зберегти</button>`;
  }
  function coTotals() {
    const T = cartTotals(), c = U.co, pct = c.promoOk ? PROMOS[c.promoOk] : 0;
    const disc = Math.round(T.sum * pct) / 100;
    return { T, pct, disc, pay: T.sum - disc };
  }
  function coReady() {
    const c = U.co, k = c.c, T = cartTotals();
    return (!T.reg.length || (c.shop && c.day >= 0)) && (!T.np.length || npOk(c.np)) && k.first.trim() && k.phone.replace(/\D/g, '').length >= 12 && /\S+@\S+\.\S+/.test(k.email);
  }
  function scrCheckout() {
    const c = U.co;
    if (!c.c) { const u = S.user || {}; const [f = '', l = ''] = (u.name || '').split(' '); c.c = { first: f, last: l, phone: u.phone || '+380 ', email: u.email || '' }; }
    const { T, pct, disc, pay } = coTotals();
    const days = deliveryDays(), shop = shopById(c.shop);
    const news = D.PRODUCTS.filter(p => forMode(p) && p.isNew && !p.out);
    const items = T.sel.map(l => l.p);
    const hasReg = T.reg.length > 0, hasNP = T.np.length > 0;
    let pays = isHome() ? PAYS_CO_HOME : PAYS_CO;
    if (hasNP) pays = Object.fromEntries(Object.entries(pays).filter(([k]) => k !== 'cash')); /* Нова пошта — лише передоплата */
    if (!pays[c.pay]) c.pay = hasNP ? 'card' : 'cash';
    return `<div class="screen co">${topbar('Оформити замовлення')}
      ${news.length ? `<div class="nhead pad"><b>Новинки</b><small>(${news.length})</small></div><div class="hscroll ncards">${news.map(ncard).join('')}</div>` : ''}
      <form class="pad" data-f="checkout" novalidate style="padding-bottom:40px">
        ${T.outs.length ? outAlert(T.outs.length).replace('щоб оформити замовлення', 'для повторного замовлення') : ''}
        <section class="card co-card"><h2 class="co-h">Контактні дані</h2>
          ${coField('first', 'Імʼя', 'text', c.c.first, 'Імʼя')}
          ${coField('last', 'Прізвище', 'text', c.c.last, 'Прізвище')}
          ${coField('phone', 'Номер телефону', 'tel', c.c.phone, '+380')}
          ${coField('email', 'E-mail', 'email', c.c.email, 'E-mail')}
        </section>
        <section class="card co-card"><h2 class="co-h">Доставка та оплата</h2>
          ${hasReg ? `${hasNP ? '<div class="co-sub">Товари Mr.Grill · наша доставка</div>' : ''}
          <div class="co-lbl">${isHome() ? 'Адреса доставки' : 'Торгова точка'}</div>
          <button type="button" class="co-pick" data-a="sheet" data-v="coShop"><span><b>${shop ? esc(isHome() ? shop.addr : shop.name) : isHome() ? 'Оберіть адресу' : 'Оберіть торгову точку'}</b><small class="${shop ? '' : 'faint'}">${shop ? esc(isHome() ? shop.name : shop.addr) : 'Не вибрано'}</small></span>${ic('right', 'sm')}</button>
          <div class="co-lbl">Дата доставки</div>
          <button type="button" class="co-pick" data-a="sheet" data-v="coDay"><span><b>${c.day >= 0 && days[c.day] ? days[c.day].toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Дата доставки'}</b><small class="${c.day >= 0 ? '' : 'faint'}">${c.day >= 0 && days[c.day] ? (isHome() ? 'Протягом дня, з 08:00 до 20:00' : `З 08:00 до 20:00 · замовлення ${days[c.day].orderBy}`) : `Графік для міста ${coCity()}`}</small></span>${ic('right', 'sm')}</button>
` : ''}
          ${hasNP ? `${hasReg ? '<div class="co-sub">Розхідники й обладнання · Нова пошта</div>' : ''}<div class="co-lbl np-lbl">${ic('truck', 'sm')}Доставка Новою поштою</div>
          <button type="button" class="co-pick" data-a="npOpen"><span><b>${npOk(c.np) ? esc(npLine(c.np)) : 'Оберіть відділення, поштомат або адресу'}</b><small class="${npOk(c.np) ? '' : 'faint'}">${npOk(c.np) ? esc(c.np.city + ' · ' + NP_TYPES[c.np.type]) : 'Не вибрано'}</small></span>${ic('right', 'sm')}</button>` : ''}
          <div class="co-lbl">Спосіб оплати${hasNP ? ' (передоплата)' : ''}</div>
          <div class="co-pays">${Object.entries(pays).map(([k, [t, d]]) => `<button type="button" class="co-pay ${c.pay === k ? 'on' : ''}" data-a="coSet" data-k="pay" data-v="${k}"><span><b>${t}</b><small>${d}</small></span>${c.pay === k ? ic('check') : ''}</button>`).join('')}</div>
          <div class="co-lbl">Коментар до замовлення</div>
          <textarea class="input co-note" placeholder="Текст коментаря" data-in="co.note">${esc(c.note)}</textarea>
        </section>
        <section class="card co-card"><h2 class="co-h sm">У вас є промокод?</h2>
          ${c.promoOk ? `<div class="co-promo-ok">${ic('check', 'sm')}<span>Промокод <b>${c.promoOk}</b> застосовано: −${pct}%</span><button type="button" class="link" data-a="promoDrop">Скасувати</button></div>` : `
          <input class="input co-promo" placeholder="Введіть промокод" data-in="co.promo" data-re value="${esc(c.promo || '')}" autocomplete="off" autocapitalize="characters">
          ${c.promoErr ? `<p class="co-err">${c.promoErr}</p>` : ''}
          <button type="button" class="btn btn-red co-apply" data-a="promoApply" ${(c.promo || '').trim() ? '' : 'disabled'}>Застосувати промокод</button>`}
        </section>
        <section class="card co-card co-sum">
          <div class="co-sum-h"><b>Ваше замовлення</b><button type="button" class="co-edit" data-a="tab" data-r="cart" aria-label="Редагувати кошик">${ic('edit')}</button></div>
          <p>Товарів: ${T.sel.length}, сума: ${money(T.sum)} ₴</p>
          ${hasReg ? `<p>Доставка${hasNP ? ' Mr.Grill' : ''}: <span class="ok-red">0 ₴</span></p>` : ''}
          ${hasNP ? '<p>Нова пошта: за тарифами перевізника*</p>' : ''}
          ${disc ? `<p>Знижка за промокодом: −${money(disc)} ₴</p>` : ''}
          <div class="co-sum-b"><span class="oc-thumbs">${items.slice(0, 2).map((p, k) => `<span class="${k === 1 && items.length > 2 ? 'more' : ''}"><img src="${p.img}" alt="">${k === 1 && items.length > 2 ? `<em>+${items.length - 2}</em>` : ''}</span>`).join('')}</span>
            <span class="co-pay-t"><small>До сплати:</small><b>${money(pay)} ₴</b></span></div>
        </section>
        ${hasNP ? '<p class="co-np-note">* Вартість доставки розраховується за тарифами Нової Пошти для вашого населеного пункту. Посилку відправимо після підтвердження оплати.</p>' : ''}
        <button class="btn btn-red btn-xl co-go" type="submit" ${coReady() && T.sel.length ? '' : 'disabled'}>Замовлення підтверджую</button>
        <button class="link-row co-terms" data-a="go" data-r="delivery">${ic('truck', 'sm')}<span>Умови доставки та оплати</span>${ic('right')}</button>
        ${coReady() ? '' : `<p class="co-hint">${hasReg && !c.shop ? (isHome() ? 'Оберіть адресу доставки' : 'Оберіть торгову точку') : hasReg && c.day < 0 ? 'Оберіть дату доставки' : hasNP && !npOk(c.np) ? 'Оберіть відділення Нової пошти' : 'Заповніть контактні дані'}</p>`}
      </form></div>`;
  }
  function scrOrderOk() {
    const o = S.orders[0];
    return `<div class="screen"><div class="pad" style="min-height:100%;display:flex;flex-direction:column;padding-bottom:calc(var(--safe-bottom) + 16px)">
      <div style="margin:auto 0;text-align:center"><div class="success-ill">${ic('check')}</div>
        <h1 class="h2" style="font-size:28px">Замовлення прийняте</h1>
        <p class="body-l muted" style="margin:12px 8px 0">№ ${o.id} · ${whenTxt(o)}<br>${o.np && !o.shop ? 'Відправимо Новою поштою після підтвердження оплати. Номер ТТН надішлемо у сповіщенні.' : o.np ? 'Сповістимо, коли машина виїде, а для посилки Новою поштою надішлемо номер ТТН.' : 'Ми надішлемо сповіщення, коли машина виїде.'}</p></div>
      <button class="btn btn-red" data-a="replaceTo" data-r="order/${o.id}">Деталі замовлення</button>
      <button class="btn btn-ghost" style="margin-top:10px" data-a="tab" data-r="home">На головну</button>
    </div></div>`;
  }

  /* ---------------- Замовлення ---------------- */
  const OC_LABEL = { new: ['Новий', 'red'], pack: ['Збирається', 'red'], way: ['В дорозі', 'red'], done: ['Доставлене', 'ok'], cancel: ['Скасоване', 'off'] };
  function ocProg(o) {
    if (o.status === 'cancel') return `<div class="oc-prog off"><span class="oc-pbar"><i></i><i></i><i></i><i></i></span><span class="oc-plab"><em>Замовлення скасоване</em></span></div>`;
    const stp = STATUS[o.status][2];
    const names = ['Прийнято', 'Збирається', 'В дорозі', 'Доставлено'];
    return `<div class="oc-prog${o.status === 'done' ? ' done' : ''}" aria-label="Статус: ${names[stp - 1]}">
      <span class="oc-pbar">${names.map((_, i) => `<i class="${i < stp ? 'on' : ''}${i === stp - 1 ? ' cur' : ''}"></i>`).join('')}</span>
      <span class="oc-plab">${names.map((t, i) => `<em class="${i < stp ? 'on' : ''}${i === stp - 1 ? ' cur' : ''}">${t}</em>`).join('')}</span>
    </div>`;
  }
  function ocard(o) {
    const [label, tone] = OC_LABEL[o.status];
    const shop = shopById(o.shop);
    const items = o.items.map(([id]) => byId[id]).filter(Boolean);
    const live = ['new', 'pack'].includes(o.status);
    const extra = items.length - 2;
    return `<div class="ocard oc2" data-a="go" data-r="order/${o.id}" role="button" tabindex="0">
      <div class="oc-top">
        <div class="oc-info">
          <b class="oc-num">№ ${o.id}</b>
          <span>${esc(o.source)}</span>
          <span class="oc-date">${fmtDate(o.date)}</span>
          <span class="oc-addr">${shop ? esc(shop.addr) : ''}</span>
        </div>
        <div class="oc-side">
          <span class="oc-st ${tone}">${label}${ic('doc', 'sm')}</span>
          <span class="oc-acts ${live ? 'live' : ''}">
            <button type="button" class="oc-act" ${live ? `data-a="go" data-r="order/${o.id}"` : 'disabled'} aria-label="Редагувати">${ic('edit', 'sm')}</button>
            <button type="button" class="oc-act" ${live ? `data-a="sheet" data-v="cancel" data-id="${o.id}"` : 'disabled'} aria-label="Скасувати">${ic('close', 'sm')}</button>
          </span>
          <span class="oc-sum"><small>Сума:</small><b>${money(orderTotal(o))} ₴</b></span>
        </div>
      </div>
      ${ocProg(o)}
      <div class="oc-bot">
        <span class="oc-thumbs">${items.slice(0, 2).map((p, k) => `<span class="${k === 1 && extra > 0 ? 'more' : ''}"><img src="${p.img}" alt="">${k === 1 && extra > 0 ? `<em>+${extra}</em>` : ''}</span>`).join('')}</span>
        ${['done', 'cancel'].includes(o.status) ? `<button type="button" class="oc-repeat" data-a="repeat" data-id="${o.id}">Повторити</button>` : `<button type="button" class="oc-repeat" data-a="go" data-r="order/${o.id}">Деталі</button>`}
      </div>
    </div>`;
  }
  function ncard(p) {
    return `<div class="ncard">
      <button class="nc-img" data-a="go" data-r="product/${p.id}"><img src="${p.img}" alt="" loading="lazy"></button>
      <div class="nc-body">
        <button class="nc-t" data-a="go" data-r="product/${p.id}"><b>${esc(p.name)}</b><small>${esc(p.spec || '')}</small></button>
        <div class="nc-foot"><b>${money(p.price)} ₴/${esc(p.unit || 'шт')}</b>
          <button class="nc-ic fav-btn ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="Обране">${ic('heart', 'sm')}</button>
          <button class="nc-ic cart" data-a="add" data-id="${p.id}" aria-label="В кошик">${ic('cart', 'sm')}</button></div>
      </div>
    </div>`;
  }
  function scrOrders() {
    let list = S.orders.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    if (U.ordShop) list = list.filter(o => o.shop === U.ordShop);
    if (U.ordFrom) list = list.filter(o => o.date >= U.ordFrom);
    if (U.ordTo) list = list.filter(o => o.date <= U.ordTo);
    /* Швидкі фільтри за статусом із лічильниками */
    const ST_F = [['all', 'Всі', () => true], ['active', 'Активні', o => ACTIVE.includes(o.status)], ['done', 'Отримані', o => o.status === 'done'], ['cancel', 'Скасовані', o => o.status === 'cancel']];
    const stCur = ST_F.find(f => f[0] === (U.ordSt || 'all'));
    const stChips = `<div class="chips ord-st">${ST_F.map(([k, t, fn]) => `<button class="chip ${stCur[0] === k ? 'on' : ''}" data-a="ordSt" data-v="${k}">${t}<i>${list.filter(fn).length}</i></button>`).join('')}</div>`;
    const total = list.length;
    list = list.filter(stCur[2]);
    const shop = U.ordShop ? shopById(U.ordShop) : null;
    const any = U.ordShop || U.ordFrom || U.ordTo || stCur[0] !== 'all';
    const dt = (k, label) => `<label class="of-date ${U[k] ? 'set' : ''}"><span>${U[k] ? fmtDate(U[k]) : label}</span>${ic('calendar', 'sm')}<input type="date" data-in="${k}" data-re="1" value="${U[k] || ''}" aria-label="${label}"></label>`;
    const nF = [U.ordShop, U.ordFrom || U.ordTo].filter(Boolean).length;
    return `<div class="screen with-tabs">${topbar('Мої замовлення', `<button class="icon-btn of-tgl ${U.ordF || nF ? 'on' : ''}" data-a="ordF" aria-label="Фільтр">${ic('filter')}${nF ? `<span class="badge">${nF}</span>` : ''}</button>`)}
      ${(() => { const news = D.PRODUCTS.filter(p => p.isNew && !p.out && forMode(p)); return news.length ? `<div class="nhead pad"><b>Новинки</b><small>(${news.length})</small></div><div class="hscroll ncards">${news.map(ncard).join('')}</div>` : ''; })()}
      <p class="ord-found pad">Знайдено <b>${list.length} ${plural(list.length, 'замовлення', 'замовлення', 'замовлень')}</b>${stCur[0] !== 'all' ? ` з ${total}` : ''}</p>
      ${stChips}
      ${U.ordF ? `<div class="pad of">` : '<div hidden>'}
        <div class="of-head"><b>Фільтр замовлення</b>${any ? '<button data-a="ordClear">Очистити</button>' : '<span>Очистити</span>'}</div>
        <div class="of-dates">${dt('ordFrom', 'Дата від')}${dt('ordTo', 'Дата до')}</div>
        <button class="of-shop ${shop ? 'set' : ''}" data-a="sheet" data-v="ordFilter"><span>${shop ? esc(isHome() ? shop.addr : shop.name) : isHome() ? 'Адреса доставки' : 'Торговельна точка'}</span>${ic('down', 'sm')}</button>
      </div>
      ${list.length ? list.map(ocard).join('') : `<div class="empty"><div class="ill">${ic('orders', 'lg')}</div><h3>${any ? 'Нічого не знайдено' : 'Замовлень поки немає'}</h3><p>${any ? 'Змініть дати або торговельну точку.' : 'Оформіть замовлення в каталозі — воно зʼявиться тут.'}</p>${any ? '<button class="btn btn-ghost" data-a="ordClear" style="margin-top:16px">Очистити фільтр</button>' : ''}</div>`}
      <div style="height:24px"></div>
    </div>`;
  }
  function scrOrder() {
    const o = S.orders.find(x => x.id === parts()[1]);
    if (!o) return scrOrders();
    const [label, cls, stp] = STATUS[o.status];
    const shop = shopById(o.shop);
    const canCancel = ['new', 'pack'].includes(o.status);
    const tl = [['Прийнято', fmtDate(o.date)], ['Збирається', ''], ['В дорозі', ''], ['Доставлено', '']];
    return `<div class="screen">${topbar('№ ' + o.id)}
      <div class="pad stack" style="padding-bottom:40px">
        <div class="card" style="padding:20px"><div style="display:flex;justify-content:space-between;align-items:center"><span class="status ${cls}"><i></i>${label}</span><span class="body-s muted">${o.source}</span></div>
          ${o.status !== 'cancel' ? `<div style="margin-top:20px">${tl.map((t, i) => `<div style="display:flex;gap:14px;align-items:flex-start;padding-bottom:${i < 3 ? 14 : 0}px;position:relative">
            <span style="width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;background:${i + 1 <= stp ? 'var(--accent)' : 'var(--bg-card-2)'};color:#fff">${i + 1 <= stp ? ic('check', 'xs') : ''}</span>
            ${i < 3 ? `<i style="position:absolute;left:10px;top:24px;bottom:2px;width:2px;background:${i + 1 < stp ? 'var(--accent)' : 'var(--bg-card-2)'}"></i>` : ''}
            <span class="body-m ${i + 1 <= stp ? '' : 'faint'}">${t[0]}${i + 1 === stp && o.status !== 'done' ? `<span class="body-s muted" style="display:block">${whenTxt(o)}</span>` : ''}</span></div>`).join('')}</div>` : '<p class="body-m muted" style="margin:12px 0 0">Замовлення скасоване. Гроші за онлайн-оплату повертаються протягом 3 банківських днів.</p>'}
        </div>
        <div class="card" style="padding:4px 16px">${shop || !o.np ? `<div class="kv"><span>Адреса</span><span>${shop ? esc(shop.addr) : '—'}</span></div>` : ''}${o.np ? `<div class="kv"><span>Нова пошта</span><span>${esc(o.np.city + ', ' + npLine(o.np))}</span></div>` : ''}<div class="kv"><span>Доставка</span><span>${whenTxt(o)}</span></div><div class="kv" style="border:0"><span>Оплата</span><span>${S.paid.includes(o.id) ? '<span class="ok">Оплачено</span>' : rcpt(o.id) ? 'Квитанція на перевірці' : 'Не оплачено'}</span></div></div>
        ${!isHome() && !S.paid.includes(o.id) && ACTIVE.includes(o.status) ? `<div class="card ord-pay"><div class="op-t"><b>Оплата за рахунком</b><small>Завантажте рахунок, оплатіть у своєму банку й надішліть нам квитанцію</small></div>
          <button class="btn btn-ghost btn-sm" data-a="download" data-id="${o.id}">${ic('download', 'sm')}Завантажити рахунок</button>
          ${rcpt(o.id) ? rcptDone(o) : rcptUp(o, 'btn btn-outline btn-sm')}</div>` : ''}
        <div class="list-title" style="margin:8px 4px 0">Товари · ${o.items.length}</div>
        <div class="card">${o.items.map(([id, q]) => { const p = byId[id]; return p ? `<button class="row" data-a="go" data-r="product/${id}"><span class="cat-thumb" style="width:48px;height:48px"><img src="${p.img}" alt=""></span><span class="rt"><span class="body-m">${esc(p.name)}</span><small>${q} ${p.unit} × ${money(p.price)} ₴</small>${p.out ? '<span class="oos-tag">Зараз немає в наявності</span>' : ''}</span><b class="body-m">${money(p.price * q)} ₴</b></button>` : ''; }).join('')}
          <div class="row" style="font-weight:700;font-size:18px"><span class="rt">Разом</span>${money(orderTotal(o))} ₴</div></div>
        ${['new', 'pack', 'way'].includes(o.status) ? `<div class="card ord-help"><div class="oh-t">${ic('info', 'sm')}<span>${o.status === 'way' ? 'Замовлення вже в дорозі — змінити його не вийде. Якщо щось пішло не так, зателефонуйте менеджеру.' : 'Змінити чи скасувати замовлення можна до 18:00 дня перед доставкою.'}</span></div>
          <a class="btn btn-outline" href="tel:+380441234567" style="text-decoration:none">${ic('phone', 'sm')}Подзвонити менеджеру</a></div>` : ''}
        ${['done', 'cancel'].includes(o.status) ? `<button class="btn btn-red" data-a="repeat" data-id="${o.id}">${ic('repeat', 'sm')}Повторити замовлення</button>` : ''}
        ${!isHome() ? (S.regular.some(r => r.from === o.id) ? `<button class="btn btn-ghost" data-a="go" data-r="regular">${ic('check', 'sm')}Регулярне замовлення налаштоване</button>` : `<button class="btn btn-outline" data-a="sheet" data-v="regular" data-id="${o.id}">${ic('calendar', 'sm')}Зробити регулярним</button>`) : ''}
        ${canCancel ? `<button class="btn btn-ghost" data-a="sheet" data-v="cancel" data-id="${o.id}">Скасувати</button>` : ''}
        ${['done', 'cancel'].includes(o.status) ? `<button class="btn btn-ghost" data-a="go" data-r="faq">${ic('question', 'sm')}Питання щодо замовлення</button>` : ''}
      </div></div>`;
  }

  /* ---------------- Обране, сповіщення, FAQ ---------------- */
  function scrFavs() {
    const list = S.favs.map(id => byId[id]).filter(Boolean);
    return `<div class="screen with-tabs">${topbar('Обране', searchBtn, { big: true })}
      ${list.length ? `<div class="grid2" style="margin-top:8px">${list.map(p => p.isSet ? pcard(Object.assign({}, p)) : pcard(p)).join('')}</div>` : `<div class="empty"><div class="ill">${ic('heart', 'lg')}</div><h3>Тут поки порожньо</h3><p>Натискайте на серце в картці товару, щоб зберегти його тут.</p><button class="btn btn-red btn-sm" style="margin:16px auto 0" data-a="go" data-r="catalog">До каталогу</button></div>`}
    </div>`;
  }
  function scrNotifs() {
    return `<div class="screen with-tabs">${topbar('Сповіщення', unread() ? `<button class="icon-btn" data-a="readAll" aria-label="Прочитати всі">${ic('check')}</button>` : '')}
      <div class="nf-list">
      ${D.NOTIFS.map(n => { const un = n.unread && !S.read.includes(n.id); return `<button class="nf ${un ? 'unread' : ''}" data-a="notif" data-id="${n.id}" data-type="${n.type}">
        <span class="nf-head"><span class="nf-logo">${logo()}</span><span class="nf-src">Mr.Grill</span><span class="nf-date">${n.date}</span></span>
        <span class="nf-body"><span class="nf-txt"><b>${esc(n.title)}</b><p>${esc(n.text)}</p></span>${n.img ? `<span class="nf-img"><img src="${n.img}" alt="" loading="lazy"></span>` : ''}</span>
      </button>`; }).join('')}
      </div>
      <div class="pad" style="margin-top:8px"><div class="card"><div class="row"><span class="ri">${ic('bell')}</span><span class="rt">Push-сповіщення<small>Статуси замовлень та акції</small></span><button class="switch ${S.push ? 'on' : ''}" data-a="push" aria-label="Push"></button></div></div></div>
    </div>`;
  }
  function scrFaq() {
    const cats = ['Всі'].concat([...new Set(faqNow().map(f => f.cat))]);
    const list = faqNow().map((f, i) => Object.assign({ i }, f)).filter(f => U.faqCat === 'Всі' || f.cat === U.faqCat);
    return `<div class="screen with-tabs">${topbar('Поширені питання')}
      <div class="chips" style="margin:8px 0 8px">${cats.map(c => `<button class="chip caps white ${U.faqCat === c ? 'on' : ''}" data-a="faqCat" data-v="${esc(c)}">${c}</button>`).join('')}</div>
      <div class="pad">${list.map(f => { const open = U.faqOpen === f.i, v = U.faqVote[f.i]; return `<div class="faq-item ${open ? 'open' : ''}"><button class="faq-q" data-a="faqOpen" data-v="${f.i}">${esc(f.q)}${ic('down', 'sm')}</button>
        ${open ? `<div class="faq-a">${esc(f.a)}<div class="helpful">${v ? `<span class="ok">${ic('check', 'xs')} Дякуємо за відгук!</span>` : `<span>Відповідь допомогла?</span><button class="chip" style="height:30px" data-a="faqVote" data-v="${f.i}">Так</button><button class="chip" style="height:30px" data-a="faqVote" data-v="${f.i}" data-no="1">Ні</button>`}</div></div>` : ''}</div>`; }).join('')}</div>
      <div class="pad" style="margin-top:24px"><div class="card" style="padding:20px"><div class="sub2">Не знайшли відповідь?</div><p class="body-s muted" style="margin:6px 0 14px">Менеджер відповідає з 9:00 до 18:00 у будні.</p><a class="btn btn-red" href="tel:+380441234567" style="text-decoration:none">${ic('phone', 'sm')}Звʼязатися з менеджером</a></div></div>
    </div>`;
  }

  /* ---------------- Кабінет ---------------- */
  function scrProfile() {
    if (!S.user) {
      return `<div class="screen with-tabs pglass"><div class="brandbar">${logo()}</div>
        <h1 class="h1 pad" style="margin-top:16px">Кабінет</h1>
        <div class="pad" style="margin-top:16px"><div class="card" style="padding:24px;text-align:center">
          <div class="avatar" style="margin:0 auto 16px;background:var(--bg-card-2);color:var(--text-secondary)">${ic('user', 'lg')}</div>
          <div class="sub1">Вхід</div><p class="body-m muted" style="margin:8px 0 20px">Авторизуйтесь та купуйте швидше та вигідніше</p>
          <button class="btn btn-red" data-a="toLogin">Увійти</button>
          <button class="btn btn-ghost" style="margin-top:10px" data-a="toRegister">Реєстрація</button></div></div>
        ${settingsBlock()}
        <p class="cap faint center" style="margin-top:24px">Версія застосунку 1.0.0</p>
      </div>`;
    }
    const u = S.user;
    const month = S.orders.filter(o => o.status !== 'cancel' && o.date >= '2026-12-01').reduce((a, o) => a + orderTotal(o), 0);
    const unpaid = S.orders.filter(o => o.status !== 'cancel' && !S.paid.includes(o.id)).length;
    return `<div class="screen with-tabs pglass"><div class="brandbar">${U.stack.length > 1 ? `<button class="icon-btn" data-a="back" aria-label="Назад">${ic('back')}</button>` : logo()}<button class="icon-btn" data-a="go" data-r="notifs">${ic('bell')}${unread() ? `<span class="badge">${unread()}</span>` : ''}</button></div>
      <button class="card pcard-user" data-a="go" data-r="account" style="width:calc(100% - 2 * var(--s16));text-align:left">
        <span class="avatar">${initials(u.name)}</span><span style="flex:1;min-width:0"><span class="body-s muted" style="display:block">Вітаємо,</span><b style="font-size:20px;display:block">${esc(u.name)}</b><span class="body-s muted">${esc(u.email)}</span></span>${ic('right', 'sm')}</button>
      <div class="stats">
        <button class="card" data-a="go" data-r="orders"><b>${S.orders.filter(o => ['new', 'pack', 'way'].includes(o.status)).length}</b><span>Активні замовлення</span></button>
        ${isHome() ? `<button class="card" data-a="go" data-r="shops"><b>${S.shops.length}</b><span>${plural(S.shops.length, 'Адреса', 'Адреси', 'Адрес')}</span></button>` : `<button class="card" data-a="go" data-r="invoices"><b>${unpaid}</b><span>До оплати</span></button>`}
        <button class="card" data-a="go" data-r="favs"><b>${S.favs.length}</b><span>В обраному</span></button>
      </div>
      <div class="list-title">Покупки</div>
      <div class="list">
        <button class="row" data-a="go" data-r="orders"><span class="ri red">${ic('n-orders')}</span><span class="rt">Мої замовлення<small>За грудень: ${money(month)} ₴</small></span>${ic('right', 'sm')}</button>
        ${isHome() ? `<button class="row" data-a="go" data-r="shops"><span class="ri red">${ic('home')}</span><span class="rt">Мої адреси<small>${S.shops.length} ${plural(S.shops.length, 'адреса', 'адреси', 'адрес')} доставки</small></span>${ic('right', 'sm')}</button>` : `<button class="row" data-a="go" data-r="invoices"><span class="ri red">${ic('doc')}</span><span class="rt">Оплата замовлень<small>Рахунки та накладні</small></span>${ic('right', 'sm')}</button>
        <button class="row" data-a="go" data-r="regular"><span class="ri red">${ic('calendar')}</span><span class="rt">Регулярні замовлення<small>${S.regular.length ? S.regular.filter(r => r.on).length + ' активн' + (S.regular.filter(r => r.on).length === 1 ? 'е' : 'их') : 'Автоматичне нагадування'}</small></span>${ic('right', 'sm')}</button>
        <button class="row" data-a="go" data-r="shops"><span class="ri red">${ic('store')}</span><span class="rt">Мої торгові точки<small>${S.shops.length} ${plural(S.shops.length, 'точка', 'точки', 'точок')} доставки</small></span>${ic('right', 'sm')}</button>`}
        <button class="row" data-a="go" data-r="favs"><span class="ri red">${ic('heart')}</span><span class="rt">Обране</span>${ic('right', 'sm')}</button>
      </div>
      ${settingsBlock()}
      <div class="list" style="margin-top:16px"><button class="row" data-a="sheet" data-v="logout" style="color:var(--accent)"><span class="ri red">${ic('logout')}</span><span class="rt">Вийти</span></button></div>
      <p class="cap faint center" style="margin-top:24px">Версія застосунку 1.0.0</p>
    </div>`;
  }
  function settingsBlock() {
    const names = { system: 'Як у системі', light: 'Світла', dark: 'Темна' };
    return `<div class="list-title">Налаштування</div>
      <div class="list">
        <button class="row" data-a="sheet" data-v="theme"><span class="ri">${ic(themeNow() === 'dark' ? 'moon' : 'sun')}</span><span class="rt">Тема</span><span class="val">${names[S.theme]}</span>${ic('right', 'sm')}</button>
        <button class="row" data-a="switchMode"><span class="ri">${ic(isHome() ? 'home' : 'briefcase')}</span><span class="rt">Режим покупок</span><span class="val">${isHome() ? 'Для дому' : 'Для бізнесу'}</span>${ic('right', 'sm')}</button>
        <button class="row" data-a="sheet" data-v="city"><span class="ri">${ic('pin')}</span><span class="rt">Місто</span><span class="val">${S.city || 'Не обрано'}</span>${ic('right', 'sm')}</button>
        <div class="row"><span class="ri">${ic('bell')}</span><span class="rt">Сповіщення</span><button class="switch ${S.push ? 'on' : ''}" data-a="push" aria-label="Сповіщення"></button></div>
        <button class="row" data-a="introShow"><span class="ri">${ic('info')}</span><span class="rt">Підказки першого запуску<small>Переглянути ще раз</small></span>${ic('right', 'sm')}</button>
      </div>`;
  }
  function scrProfileEdit() {
    if (!U.prof) U.prof = Object.assign({}, S.user);
    const p = U.prof;
    return `<div class="screen">${topbar('Мої дані')}
      <form class="pad stack" data-f="profile" novalidate>
        <div class="center" style="padding:8px 0"><span class="avatar" style="width:84px;height:84px;font-size:30px;margin:0 auto">${initials(p.name)}</span></div>
        <div><label class="label">Імʼя та прізвище</label><input class="input" data-in="prof.name" value="${esc(p.name)}" autocomplete="name"></div>
        ${isHome() ? '' : `<div><label class="label">Заклад</label><input class="input" data-in="prof.company" value="${esc(p.company || '')}" placeholder="Назва закладу"></div>`}
        <div><label class="label">Дата народження</label><input class="input" type="date" data-in="prof.birth" value="${esc(p.birth || '')}"></div>
        <div><label class="label">Телефон</label><input class="input" type="tel" data-in="prof.phone" value="${esc(p.phone || '')}" placeholder="+380"></div>
        <div><label class="label">Ел. пошта</label><input class="input" type="email" data-in="prof.email" value="${esc(p.email)}"></div>
        <button class="btn btn-red" type="submit" style="margin-top:24px">Зберегти</button>
      </form></div>`;
  }

  /* ---------------- Торгові точки (за макетами «Мої торгові точки») ---------------- */
  const FORMATS = ['Кавʼярня', 'Кафе', 'Бар', 'Ресторан', 'Кіоск', 'АЗС', 'Їдальня', 'Магазин'];
  const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
  const DAYS_ACC = ['понеділок', 'вівторок', 'середу', 'четвер', 'пʼятницю', 'суботу', 'неділю'];
  const PHOTOS = [['sign', 'Вивіска'], ['entry', 'Вхід'], ['hall', 'Зал']];
  const deliveryFor = d => (d <= 3 ? d + 1 : 0); // Пн–Чт → наступного дня; Пт, Сб, Нд → у понеділок
  function shopN(x) {
    const m = (x.addr || '').match(/^м\.\s*([^,]+),\s*(.*)$/);
    return Object.assign({ city: m ? m[1] : 'Київ', street: m ? m[2] : (x.addr || ''), format: 'Кафе', days: [1, 1, 1, 1, 1, 1, 0], photos: {}, verified: false }, x);
  }
  const daysLabel = days => { const on = days.map((v, i) => v ? i : -1).filter(i => i >= 0); if (!on.length) return '—'; const run = on.every((d, i) => !i || d === on[i - 1] + 1); return run && on.length > 2 ? `${DAYS[on[0]]}-${DAYS[on[on.length - 1]]}` : on.map(i => DAYS[i]).join(', '); };
  const ffield = (label, inner) => `<label class="ffield"><span>${label}</span>${inner}</label>`;
  const storeIcon = `<svg class="ic" viewBox="0 0 24 24"><path d="M3 21l18 0"/><path d="M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4"/><path d="M5 21l0 -10.15"/><path d="M19 21l0 -10.15"/><path d="M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4"/></svg>`;
  const photoBoxes = (ph, owner) => `<div class="ups">${PHOTOS.map(([k, t]) => `<label class="up ${ph[k] ? 'has' : ''}">${ph[k] ? `<img src="${ph[k]}" alt="">` : `${ic('image')}<span>${t}</span>`}<input type="file" accept="image/*" data-photo="${owner}|${k}" hidden></label>`).join('')}</div>`;

  function scrShops() {
    const shops = S.shops.map(shopN);
    if (!shops.length) {
      return `<div class="screen auth shops-empty">${topbar('Мої торгові точки')}
        <div class="ce-body"><button class="ce-ill glass-tile" data-a="go" data-r="shop-intro" aria-label="Додати точку">${storeIcon.replace('class="ic"', 'class="ic" style="width:44px;height:44px"')}<span class="ce-plus">${ic('plus', 'sm')}</span></button><p class="body-l muted">Немає торгових точок</p></div>
        <div class="bottom-cta"><button class="btn btn-red btn-xl" data-a="go" data-r="shop-intro">${ic('plus')}Додати торгову точку</button></div>
      </div>`;
    }
    const cur = shops.find(x => x.id === U.shopSel) || shops[0];
    const od = U.orderDay == null ? 0 : U.orderDay, dd = deliveryFor(od);
    const filled = PHOTOS.filter(([k]) => cur.photos[k]).length;
    return `<div class="screen">${topbar('Мої торгові точки')}
      <div class="chips" style="margin-bottom:16px">${shops.map(x => `<button class="ochip ${x.id === cur.id ? 'on' : ''}" data-a="shopSel" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
      <div class="pad stack" style="padding-bottom:24px">
        <div class="card shop-card">
          <div class="sc-head"><div><b class="body-l">${esc(cur.format)}</b><div class="body-m">м. ${esc(cur.city)},<br>${esc(cur.street)}</div></div>
            <div class="sc-right"><span class="vbadge ${cur.verified ? 'ok' : ''}">${cur.verified ? 'Верифіковано' : 'Не верифіковано'}</span><button class="icon-btn" data-a="go" data-r="shop-edit/${cur.id}" aria-label="Редагувати">${ic('edit', 'sm')}</button></div></div>
          <div class="ff-row"><div class="ffield ro"><span>Графік роботи</span><b>${daysLabel(cur.days)}</b></div><div class="ffield ro"><span>Години</span><b>${cur.from}-${cur.to}</b></div></div>
          ${cur.verified ? '' : `<div class="ph-head"><span>Вивіска, вхід та зал - так ми швидше підтвердимо точку</span><span class="cnt">${filled} з 3</span></div>${photoBoxes(cur.photos, cur.id)}`}
        </div>
        ${dlvCard()}
      </div>
      <div class="bottom-cta static"><button class="btn btn-red btn-xl" data-a="go" data-r="shop-edit/new">${ic('plus')}Додати торгову точку</button></div>
    </div>`;
  }
  function dlvCard() {
    const od = U.orderDay == null ? 0 : U.orderDay, dd = deliveryFor(od);
    return `<div class="card dlv">
          <div class="dlv-head"><b>Графік доставки</b><span>Торкніться дня</span></div>
          <div class="dlv-grid">
            ${DAYS.map(d => `<span class="dname">${d}</span>`).join('')}
            ${DAYS.map((d, i) => `<button class="dday ${i === od ? 'on' : ''}" data-a="orderDay" data-v="${i}" aria-label="Замовлення у ${DAYS_ACC[i]}">${ic('cart')}</button>`).join('')}
            ${DAYS.map((d, i) => `<span class="dday truck ${i === dd ? 'on' : ''}">${ic('truck')}</span>`).join('')}
          </div>
          <p class="body-m" style="margin:14px 0 8px">Замовте у ${DAYS_ACC[od]} до ${od === 6 ? '17:00' : '18:00'} - привеземо у ${DAYS_ACC[dd]}.</p>
          <div class="legend"><span><i class="w"></i>День замовлення</span><span><i class="r"></i>День доставки</span></div>
        </div>`;
  }
  /* Адреси для дому */
  function scrAddrs() {
    const list = S.shops;
    return `<div class="screen">${topbar('Мої адреси')}
      <div class="pad stack" style="padding-bottom:24px">
        ${list.length ? list.map(a => `<div class="card addr-card"><span class="ri round red">${ic('home')}</span><div class="ac-t"><b>${esc(a.name)}</b><span>${esc(a.addr)}</span><small>Домашня адреса · до підʼїзду, 08:00–20:00</small></div><button class="icon-btn" data-a="go" data-r="shop-edit/${a.id}" aria-label="Редагувати">${ic('edit', 'sm')}</button></div>`).join('') + dlvCard()
        : `<div class="empty"><div class="ill">${ic('home', 'lg')}</div><h3>Адрес ще немає</h3><p>Додайте домашню адресу — її вказуєте один раз.</p></div>`}
      </div>
      <div class="bottom-cta static"><button class="btn btn-red btn-xl" data-a="go" data-r="shop-edit/new">${ic('plus')}Додати адресу</button></div>
    </div>`;
  }
  function scrAddrEdit() {
    const id = parts()[1];
    if (!U.shopForm || U.shopForm._for !== id) {
      U.shopForm = Object.assign({ _for: id, err: {} }, id === 'new' ? { name: 'Дім', city: D.HOME_CITIES.includes(S.city) ? S.city : 'Київ', street: '', entr: '', format: 'Домашня адреса', from: '08:00', to: '20:00', days: [1, 1, 1, 1, 1, 0, 0], photos: {}, verified: true, home: true } : JSON.parse(JSON.stringify(shopN(shopById(id)))));
      U.shopForm.street = U.shopForm.street.replace(/,\s*підʼїзд.*$/, '');
    }
    const f = U.shopForm, e = k => (f.err[k] ? 'err' : '');
    return `<div class="screen">${topbar(id === 'new' ? 'Нова адреса' : 'Редагування адреси')}
      <form class="pad" data-f="shop" novalidate>
        <div class="opt-title" style="margin:8px 0 10px">Місто</div>
        <div class="chips wrap" style="padding:0">${D.HOME_CITIES.map(c => `<button type="button" class="chip ${f.city === c ? 'on' : ''}" data-a="addrCity" data-v="${c}">${c}</button>`).join('')}</div>
        <p class="body-s muted" style="margin:10px 4px 0">Додому возимо лише в міста, де є наш склад.</p>
        <div class="opt-title" style="margin:24px 0 10px">Адреса</div>
        <div class="stack-s">
          ${ffield('Вулиця і будинок', `<input class="${e('street')}" data-in="shopForm.street" value="${esc(f.street)}" placeholder="вул. Липова, 14" autocomplete="street-address">`)}
          ${ffield('Підʼїзд', `<input data-in="shopForm.entr" value="${esc(f.entr || '')}" placeholder="Номер підʼїзду" inputmode="numeric">`)}
          ${ffield('Назва адреси', `<input class="${e('name')}" data-in="shopForm.name" value="${esc(f.name)}" placeholder="Дім">`)}
        </div>
        <div class="card hint-card" style="margin-top:16px">${ic('truck')}<span>Водій привозить замовлення до підʼїзду з 08:00 до 20:00 і не піднімається на поверх.</span></div>
        ${Object.keys(f.err).length ? '<div class="field-err" style="margin-top:12px">Заповніть виділені поля</div>' : ''}
        ${id !== 'new' ? `<button type="button" class="btn btn-ghost" style="color:var(--accent);margin-top:16px" data-a="delShop" data-id="${id}">${ic('trash', 'sm')}Видалити адресу</button>` : ''}
        <div class="bottom-cta static" style="padding-left:0;padding-right:0"><button class="btn btn-red btn-xl" type="submit">${id === 'new' ? 'Зберегти адресу' : 'Зберегти зміни'}</button></div>
      </form></div>`;
  }

  function scrShopIntro() {
    const steps = [['Адреса закладу', 'Місто, вулиця, номер будинку'], ['Графік роботи', 'Дні та години, коли можна доставити'], ['Три фото для верифікації', 'Вивіска, вхід та зал']];
    return `<div class="screen">${topbar('Додати торгову точку')}
      <div class="pad stack" style="padding-top:12px">
        <div class="card intro-card"><span class="intro-ic">${storeIcon}</span><b>Додайте вашу першу торгову точку</b><p>Куди привозити товар і коли - від цього залежить ваш графік доставки</p></div>
        <div class="card need"><div class="need-t">Що знадобиться</div>${steps.map(([t, d], i) => `<div class="need-row"><span class="num">${i + 1}</span><span><b>${t}</b><small>${d}</small></span></div>`).join('')}</div>
        <div class="card hint-card">${storeIcon}<span>Графік доставки менеджер підбере сам після перевірки точки</span></div>
      </div>
      <div class="bottom-cta static"><button class="btn btn-red btn-xl" data-a="replaceTo" data-r="shop-edit/new">${ic('plus')}Додати торгову точку</button></div>
    </div>`;
  }

  function scrShopEdit() {
    const id = parts()[1];
    if (!U.shopForm || U.shopForm._for !== id) U.shopForm = Object.assign({ _for: id, err: {} }, id === 'new' ? { name: '', city: S.city || 'Київ', street: '', format: '', phone: '', from: '07:00', to: '20:00', days: [1, 1, 1, 1, 1, 1, 0], photos: {} } : JSON.parse(JSON.stringify(shopN(shopById(id)))));
    const f = U.shopForm;
    const e = k => (f.err[k] ? 'err' : '');
    return `<div class="screen">${topbar(id === 'new' ? 'Нова торгова точка' : 'Редагування точки')}
      <form class="pad" data-f="shop" novalidate>
        <div class="opt-title" style="margin:8px 0 10px">Адреса</div>
        <div class="stack-s">
          ${ffield('Місто', `<input class="${e('city')}" data-in="shopForm.city" value="${esc(f.city)}" placeholder="Київ" autocomplete="address-level2">`)}
          ${ffield('Вулиця і будинок', `<input class="${e('street')}" data-in="shopForm.street" value="${esc(f.street)}" placeholder="Івана Виговського, 44А" autocomplete="street-address">`)}
          ${ffield('Назва закладу', `<input class="${e('name')}" data-in="shopForm.name" value="${esc(f.name)}" placeholder="Кафе-гриль-бар">`)}
          <button type="button" class="ffield sel ${e('format')}" data-a="go" data-r="shop-format"><span>Формат закладу</span><b class="${f.format ? '' : 'faint'}">${f.format || 'Оберіть формат'}</b>${ic('right', 'sm')}</button>
        </div>
        <div class="opt-title" style="margin:24px 0 10px">Графік роботи</div>
        <div class="days">${DAYS.map((d, i) => `<button type="button" class="day ${f.days[i] ? 'on' : ''}" data-a="shopDay" data-v="${i}" aria-pressed="${!!f.days[i]}">${d}</button>`).join('')}</div>
        <div class="ff-row" style="margin-top:12px"><button type="button" class="ffield sel tf" data-a="timeOpen" data-k="shopForm.from" data-t="Відкриття"><span>Відкриття</span><b>${f.from}</b>${ic('clock', 'sm')}</button><button type="button" class="ffield sel tf" data-a="timeOpen" data-k="shopForm.to" data-t="Закриття"><span>Закриття</span><b>${f.to}</b>${ic('clock', 'sm')}</button></div>
        <div class="opt-title" style="margin:24px 0 10px">Фото точки</div>
        <div class="card photos-card"><p class="body-m" style="margin:0 0 14px">Вивіска, вхід та зал - так ми швидше підтвердимо точку</p>${photoBoxes(f.photos, 'form')}</div>
        ${Object.keys(f.err).length ? '<div class="field-err" style="margin-top:12px">Заповніть виділені поля</div>' : ''}
        ${id !== 'new' ? `<button type="button" class="btn btn-ghost" style="color:var(--accent);margin-top:16px" data-a="delShop" data-id="${id}">${ic('trash', 'sm')}Видалити точку</button>` : ''}
        <div class="bottom-cta static" style="padding-left:0;padding-right:0"><button class="btn btn-red btn-xl" type="submit">${ic('plus')}${id === 'new' ? 'Додати торгову точку' : 'Зберегти зміни'}</button></div>
      </form></div>`;
  }

  function scrShopFormat() {
    const f = U.shopForm || {};
    return `<div class="screen fmt">${topbar('Оберіть формат')}
      <div class="pad">${FORMATS.map(x => `<button class="fmt-row" data-a="pickFormat" data-v="${esc(x)}">${x}${f.format === x ? ic('check') : ''}</button>`).join('')}</div>
    </div>`;
  }

  const ACTIVE = ['new', 'pack', 'way'];
  const rcpt = id => (S.receipts || {})[id];
  const rcptUp = (o, cls = 'btn btn-outline btn-sm') => `<label class="${cls} rc-up">${ic('upload', 'sm')}Завантажити квитанцію<input type="file" accept="image/*,application/pdf" data-receipt="${o.id}" hidden></label>`;
  const rcptDone = o => `<div class="rc-done">${ic('check', 'sm')}<span>Квитанцію надіслано<small>${esc(rcpt(o.id))} · перевіримо оплату протягом робочого дня</small></span><button class="link" data-a="rcptDel" data-id="${o.id}">Змінити</button></div>`;
  function scrInvoices() {
    const list = S.orders.filter(o => o.status !== 'cancel' && o.date >= U.invFrom && o.date <= U.invTo);
    return `<div class="screen">${topbar('Оплата замовлень')}
      <div class="pad"><div class="body-s muted" style="margin:0 4px 8px">Фільтр за датою:</div>
        <div class="time-row"><input class="input" type="date" data-in="invFrom" data-re="1" value="${U.invFrom}"><span class="muted">–</span><input class="input" type="date" data-in="invTo" data-re="1" value="${U.invTo}"></div></div>
      <div class="list" style="margin-top:16px">${list.length ? list.map(o => { const paid = S.paid.includes(o.id); return `<div class="inv"><div style="min-width:0"><b class="body-m">№ ${o.id}</b><div class="body-s muted">від ${fmtDate(o.date)}</div>
          <div style="margin-top:6px;display:flex;gap:8px;align-items:center"><span class="body-s muted">Сума</span><b>${money(orderTotal(o))} ₴</b></div>
          <span class="status ${paid ? 'st-done' : rcpt(o.id) ? 'st-pack' : 'st-new'}" style="margin-top:8px"><i></i>${paid ? 'Оплачено' : rcpt(o.id) ? 'Квитанція на перевірці' : 'Очікує оплати'}</span></div>
          <div style="display:flex;gap:8px">${paid ? '' : `<button class="btn btn-red btn-sm" data-a="sheet" data-v="pay" data-id="${o.id}">Оплатити</button>`}<button class="dl-btn" data-a="download" data-id="${o.id}" aria-label="Завантажити рахунок">${ic('download')}</button></div></div>${!paid && ACTIVE.includes(o.status) ? `<div class="inv-rc">${rcpt(o.id) ? rcptDone(o) : rcptUp(o)}</div>` : ''}`; }).join('') : '<div class="empty" style="padding:32px">За цей період рахунків немає</div>'}</div>
    </div>`;
  }

  /* ---------------- Ще / інформаційні ---------------- */
  const menuRow = (r, icon, t, attrs = '') => `<button class="mrow" ${attrs || `data-a="go" data-r="${r}"`}><span class="mi">${icon}</span><span>${t}</span></button>`;
  function scrMenu() {
    const u = S.user;
    if (isHome()) return scrMenuHome();
    const more = [['business', 'Прокачай точку'], ['price', 'Завантажити прайс', 'data-a="priceOpen"'], ['catalog', 'Каталог'], ['sets', 'Стартовий набір'], ['rent', 'Оренда обладнання'], ['about', 'Про нас'], ['policy', 'Політика конфіденційності'], ['terms', 'Угода користувача'], ['settings', 'Налаштування']];
    return `<div class="screen with-tabs menu-scr">
      <div class="brandbar">${logo()}<button class="icon-btn" data-a="go" data-r="notifs" aria-label="Сповіщення">${ic('bell')}${unread() ? '<i class="dot"></i>' : ''}</button></div>
      <div class="pad">
        <button class="hello" data-a="${u ? 'go' : 'toLogin'}" data-r="profile">
          <span class="mi big">${u ? `<b>${initials(u.name)}</b>` : ic('user')}</span>
          <span><b>${u ? `Вітаємо, ${esc(u.name.split(' ').slice(0, 2).join(' '))}!` : 'Вітаємо!'}</b><small>${u ? 'Кабінет' : 'Увійти або зареєструватись'}${ic('right', 'xs')}</small></span>
        </button>
        <div class="mgroup">
          ${menuRow('orders', ic('n-orders'), 'Мої замовлення', u ? '' : 'data-a="toLogin"')}
          ${menuRow('shops', ic('store'), 'Мої торгові точки', u ? '' : 'data-a="toLogin"')}
          ${menuRow('business', ic('briefcase'), 'Почати бізнес')}
          ${menuRow('', ic('phone'), 'Звʼязок з менеджером', 'data-a="sheet" data-v="manager"')}
          ${menuRow('feedback', ic('msg'), 'Зворотній звʼязок')}
        </div>
      </div>
      <button class="promo red-promo" data-a="go" data-r="cat/sale"><svg class="promo-badge pb-out" viewBox="0 0 252 252" aria-hidden="true"><path d="M93.3412 158.629L158.641 93.3502M104.219 87.8902H104.324M136.759 164.057H136.864M147.826 40.9762C150.739 44.0921 154.285 46.5492 158.225 48.1827C162.166 49.8161 166.41 50.5882 170.674 50.4472C174.765 50.3082 178.842 51.0115 182.65 52.5137C186.458 54.0158 189.917 56.2847 192.812 59.1794C195.706 62.0742 197.975 65.533 199.477 69.3412C200.979 73.1495 201.683 77.2258 201.544 81.3172C201.401 85.5798 202.172 89.8236 203.803 93.7642C205.435 97.7047 207.89 101.251 211.004 104.165C213.997 106.962 216.382 110.344 218.013 114.1C219.644 117.857 220.486 121.909 220.486 126.005C220.486 130.101 219.644 134.153 218.013 137.91C216.382 141.667 213.997 145.049 211.004 147.845C207.892 150.758 205.437 154.303 203.806 158.241C202.174 162.18 201.403 166.422 201.544 170.683C201.686 174.775 200.985 178.853 199.484 182.662C197.983 186.472 195.714 189.932 192.818 192.827C189.923 195.723 186.463 197.992 182.653 199.493C178.844 200.994 174.766 201.695 170.674 201.553C166.41 201.412 162.166 202.184 158.225 203.817C154.285 205.451 150.739 207.908 147.826 211.024C145.029 214.016 141.647 216.402 137.89 218.033C134.134 219.664 130.081 220.506 125.986 220.506C121.89 220.506 117.838 219.664 114.081 218.033C110.324 216.402 106.942 214.016 104.146 211.024C101.232 207.908 97.6866 205.451 93.746 203.817C89.8054 202.184 85.5611 201.412 81.2977 201.553C77.2063 201.692 73.13 200.988 69.3218 199.486C65.5135 197.984 62.0547 195.715 59.1599 192.821C56.2652 189.926 53.9963 186.467 52.4942 182.659C50.9921 178.85 50.2887 174.774 50.4277 170.683C50.5701 166.42 49.7996 162.176 48.168 158.236C46.5363 154.295 44.0813 150.749 40.9672 147.835C37.9791 145.036 35.5971 141.653 33.9686 137.897C32.3402 134.14 31.5 130.089 31.5 125.995C31.5 121.9 32.3402 117.85 33.9686 114.093C35.5971 110.336 37.9791 106.954 40.9672 104.155C44.0813 101.24 46.5363 97.6942 48.168 93.7537C49.7996 89.8131 50.5701 85.5693 50.4277 81.3067C50.2886 77.2144 50.9923 73.1371 52.4951 69.3282C53.9978 65.5192 56.2676 62.0599 59.1635 59.165C62.0594 56.2701 65.5195 54.0015 69.329 52.5C73.1385 50.9985 77.216 50.2962 81.3082 50.4367C85.5708 50.5791 89.8146 49.8086 93.7552 48.177C97.6957 46.5453 101.242 44.0902 104.156 40.9762C106.953 37.9856 110.334 35.6013 114.09 33.9712C117.846 32.3411 121.897 31.5 125.991 31.5C130.085 31.5 134.136 32.3411 137.892 33.9712C141.648 35.6013 145.029 37.9856 147.826 40.9762Z"/></svg>
        <span class="promo-t"><b>Акції тижня</b><span>Знижки до 15% для закладів</span></span></button>
      <div class="pad">
        <div class="mgroup">
          ${menuRow('', ic('pin'), `Місто${S.city ? `<small>${S.city}</small>` : ''}`, 'data-a="sheet" data-v="city"')}
          ${menuRow('faq', ic('question'), 'Поширені питання')}
          ${menuRow('delivery', ic('truck'), 'Доставка та оплата')}
        </div>
        <div class="more-t">Детальніше:</div>
        <div class="more">${more.map(([r, t, a]) => `<button ${a || `data-a="go" data-r="${r}"`}>${t}</button>`).join('')}</div>
        <p class="cap faint center" style="margin:28px 0 8px">Версія додатку 1.0.0</p>
      </div>
    </div>`;
  }
  function scrMenuHome() {
    const u = S.user;
    const more = [['catalog', 'Каталог'], ['about', 'Про нас'], ['business', 'Почати бізнес'], ['', 'Я купую для бізнесу', 'data-a="switchMode"'], ['policy', 'Політика конфіденційності'], ['terms', 'Угода користувача'], ['settings', 'Налаштування']];
    return `<div class="screen with-tabs menu-scr">
      <div class="brandbar">${logo()}<button class="icon-btn" data-a="go" data-r="notifs" aria-label="Сповіщення">${ic('bell')}${unread() ? '<i class="dot"></i>' : ''}</button></div>
      <div class="pad">
        <button class="hello" data-a="${u ? 'go' : 'toLogin'}" data-r="profile">
          <span class="mi big">${u ? `<b>${initials(u.name)}</b>` : ic('user')}</span>
          <span><b>${u ? `Вітаємо, ${esc(u.name.split(' ').slice(0, 2).join(' '))}!` : 'Вітаємо!'}</b><small>${u ? 'Кабінет' : 'Увійти або зареєструватись'}${ic('right', 'xs')}</small></span>
        </button>
        <div class="mgroup">
          ${menuRow('orders', ic('n-orders'), 'Мої замовлення', u ? '' : 'data-a="toLogin"')}
          ${menuRow('', ic('phone'), `Відділ продажу<small>Пн–Сб, 9:00–18:00</small>`, `data-a="call"`)}
          ${menuRow('feedback', ic('msg'), 'Зворотній звʼязок')}
        </div>
      </div>
      <button class="promo red-promo" data-a="go" data-r="delivery">${ic('truck', 'promo-badge')}
        <span class="promo-t"><b>Безкоштовна доставка</b><span>Для замовлень від 1 500 ₴ — до підʼїзду</span></span></button>
      <div class="pad">
        <div class="mgroup">
          ${menuRow('', ic('pin'), `Місто${S.city ? `<small>${S.city}</small>` : ''}`, 'data-a="sheet" data-v="city"')}
          ${menuRow('favs', ic('heart'), 'Обране')}
        </div>
        <div class="mgroup">
          ${menuRow('why', ic('star'), 'Чому Mr.Grill')}
          ${menuRow('delivery', ic('truck'), 'Доставка')}
          ${menuRow('pay', ic('card'), 'Оплата')}
          ${menuRow('how', ic('book'), 'Як замовити')}
          ${menuRow('faq', ic('question'), 'Поширені питання')}
        </div>
        <div class="more-t">Детальніше:</div>
        <div class="more">${more.map(([r, t, a]) => `<button ${a || `data-a="go" data-r="${r}"`}>${t}</button>`).join('')}</div>
        <p class="cap faint center" style="margin:28px 0 8px">Версія додатку 1.0.0</p>
      </div>
    </div>`;
  }
  function scrSettings() {
    return `<div class="screen">${topbar('Налаштування')}<div style="padding-top:8px">${settingsBlock().replace('<div class="list-title">Налаштування</div>', '')}</div></div>`;
  }

  /* ---------------- Профіль (2007:39276 + скрін з картками) ---------------- */
  const BRANDS = { visa: 'Visa', mc: 'Mastercard' };
  const brandOf = num => (/^4/.test(num) ? 'visa' : /^(5[1-5]|2[2-7])/.test(num) ? 'mc' : '');
  const brandLogo = b => b === 'mc' ? '<svg class="brand" viewBox="0 0 38 24"><circle cx="15" cy="12" r="7" fill="#EB001B"/><circle cx="23" cy="12" r="7" fill="#F79E1B" fill-opacity=".9"/></svg>' : b === 'visa' ? '<svg class="brand" viewBox="0 0 38 24"><text x="19" y="16.5" text-anchor="middle" font-size="11" font-weight="800" font-style="italic" fill="#fff" font-family="Arial">VISA</text></svg>' : ic('card');
  const luhn = n => { let sum = 0; n.split('').reverse().forEach((d, i) => { let x = +d; if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; }); return n.length >= 16 && sum % 10 === 0; };
  const fmtDob = d => (d ? d.split('-').reverse().join('.') : 'Не вказано');
  function scrAccount() {
    const u = S.user;
    if (!u) return scrProfile();
    const cards = S.cards || [];
    const prow = (icon, t, sub, attrs) => `<button class="row" ${attrs}><span class="ri round">${ic(icon)}</span><span class="rt">${t}<small>${sub}</small></span>${ic('right', 'sm')}</button>`;
    return `<div class="screen auth acc">
      ${topbar('Профіль', `<button class="tb-link" data-a="sheet" data-v="logout">Вийти</button>`)}
      <div class="acc-head"><span class="avatar">${initials(u.name)}</span><div><b>${esc(u.name)}</b><span>${esc(u.phone || u.email)}</span></div></div>
      <div class="list-title">Особисті дані</div>
      <div class="list">
        ${prow('user', esc(u.name), 'ПІБ', 'data-a="go" data-r="profile-edit"')}
        ${prow('calendar', fmtDob(u.birth), 'Дата народження', 'data-a="go" data-r="profile-edit"')}
        ${prow('phone', esc(u.phone || 'Не вказано'), `Номер телефону${u.phone ? ' · підтверджено' : ''}`, 'data-a="go" data-r="profile-edit"')}
      </div>
      <div class="list-title">Оплата</div>
      <div class="list">
        ${cards.map(c => `<div class="row card-row"><span class="ri card-ic ${c.brand}">${brandLogo(c.brand)}</span><span class="rt"><span class="dots4">••••</span> ${c.last4}<small>${c.main ? 'Основна · ' : ''}до ${c.exp}</small></span>${c.main ? '' : `<button class="mini-link" data-a="cardMain" data-id="${c.id}">Зробити основною</button>`}<button class="icon-btn" data-a="cardDel" data-id="${c.id}" aria-label="Видалити картку">${ic('trash', 'sm')}</button></div>`).join('')}
        <button class="row" data-a="go" data-r="card-add"><span class="ri round red">${ic('plus')}</span><span class="rt">Додати картку<small>Mastercard або Visa для оплати в застосунку</small></span></button>
      </div>
      <div class="list-title">Безпека</div>
      <div class="list">
        ${prow('lock', 'Змінити пароль', 'Востаннє змінено 3 місяці тому', 'data-a="sheet" data-v="pass"')}
        <div class="row"><span class="ri round">${ic('faceid')}</span><span class="rt">Вхід за Face ID<small>Без пароля на цьому пристрої</small></span><button class="switch ${S.faceid ? 'on' : ''}" data-a="faceid" aria-label="Вхід за Face ID"></button></div>
      </div>
      <div class="list-title">Підтримка</div>
      <div class="list">${prow('alert', 'Повідомити про помилку', 'Опишіть, що пішло не так, — і додайте скриншот', 'data-a="sheet" data-v="bug"')}</div>
      <button class="acc-out" data-a="sheet" data-v="logout">${ic('logout', 'sm')}Вийти з акаунта</button>
      <button class="acc-del" data-a="sheet" data-v="delAcc">Видалити акаунт</button>
      <p class="cap faint center" style="margin:10px 0 32px">Версія 1.0.0</p>
    </div>`;
  }
  function scrCardAdd() {
    const c = U.card || (U.card = { num: '', exp: '', cvv: '', main: !(S.cards || []).length, err: '' });
    const digits = c.num.replace(/\D/g, ''), b = brandOf(digits);
    return `<div class="screen auth">${topbar('Нова картка')}
      <form class="pad" data-f="card" novalidate>
        <div class="card-prev ${b}"><div class="cp-top">${logo('cp-logo')}<span class="cp-brand">${b ? brandLogo(b) : ''}</span></div>
          <div class="cp-num" data-live="cpNum">${(digits + '•'.repeat(Math.max(0, 16 - digits.length))).replace(/(.{4})/g, '$1 ').trim()}</div>
          <div class="cp-bot"><span>${S.user ? esc(S.user.name) : ''}</span><span data-live="cpExp">${c.exp || 'ММ/РР'}</span></div></div>
        <div class="stack-s" style="margin-top:24px">
          ${ffield('Номер картки', `<input data-in="card.num" value="${esc(c.num)}" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19">`)}
          <div class="ff-row">${ffield('Термін дії', `<input data-in="card.exp" value="${esc(c.exp)}" inputmode="numeric" autocomplete="cc-exp" placeholder="ММ/РР" maxlength="5">`)}${ffield('CVV', `<input data-in="card.cvv" type="password" value="${esc(c.cvv)}" inputmode="numeric" autocomplete="cc-csc" placeholder="•••" maxlength="3">`)}</div>
        </div>
        <button type="button" class="wr-notify" data-a="cardMainNew" style="margin-top:22px"><b>Зробити основною</b><span class="switch red ${c.main ? 'on' : ''}"></span></button>
        <div class="field-err" data-live="cardErr" style="margin-top:12px">${c.err || ''}</div>
        <p class="body-s muted" style="margin:16px 0 24px;display:flex;gap:10px">${ic('lock', 'sm')}<span>Дані картки передаються напряму платіжному сервісу WayForPay через захищене зʼєднання. Ми зберігаємо лише останні 4 цифри. Для перевірки на картці заблокуємо й одразу повернемо 1 ₴.</span></p>
        <button class="btn btn-xl wr-send ${cardReady() ? 'btn-red' : 'btn-dim'}" type="submit">Додати картку</button>
      </form></div>`;
  }
  function cardReady() {
    const c = U.card; if (!c) return false;
    const d = c.num.replace(/\D/g, ''), m = c.exp.match(/^(\d\d)\/(\d\d)$/);
    return !!brandOf(d) && d.length === 16 && !!m && +m[1] >= 1 && +m[1] <= 12 && /^\d{3}$/.test(c.cvv);
  }

  /* Прайс-лист у PDF для обраного міста */
  const PRICE_K = { 'Київ': 1, 'Львів': 1.02, 'Одеса': 1.02, 'Дніпро': 1.02, 'Харків': 1.04, 'Полтава': 1.03, 'Вінниця': 1.02 };
  function scrPrice() {
    const city = U.priceCity || S.city || 'Київ', k = PRICE_K[city] || 1.04;
    const groups = catsNow().filter(c => c.id !== 'sets').map(c => [c, D.PRODUCTS.filter(p => forMode(p) && p.cat === c.id && !p.isGift)]).filter(([, l]) => l.length);
    return `<div class="screen price-page">${topbar('Прайс-лист')}
      <div class="pad">
        <div class="price-doc card">
          <div class="pd-top">${logo()}<span><b>Прайс-лист</b><small>м. ${city} · дійсний з 22.12.2026</small></span></div>
          <p class="pd-note">Оптові ціни з ПДВ, ₴. Мінімальне замовлення — 1 500 ₴, доставка безкоштовна.</p>
          ${groups.map(([c, l]) => `<div class="pl-cat">${esc(c.name)}</div>${l.map(p => `<div class="pl-row"><span>${esc(p.name)}<small>${esc(packsOf(p).map(x => x.t + (x.n > 1 ? ' ' + x.note : '')).join(' · '))}</small></span><b>${money(p.price * k)}</b><i>₴/${p.unit}</i></div>`).join('')}`).join('')}
          <div class="pd-sets"><div class="pl-cat">Набори</div>${D.SETS.map(x => `<div class="pl-row"><span>${esc(x.name)}<small>${x.count} ${posW(x.count)}</small></span><b>${money(x.price * k)}</b><i>₴/набір</i></div>`).join('')}</div>
          <p class="pd-foot">Ціни можуть змінюватися. Актуальні — у застосунку та на mrgrill.ua.</p>
        </div>
      </div>
      <div class="bottom-cta"><button class="btn btn-red btn-xl" data-a="pricePrint">${ic('download', 'sm')}Зберегти PDF</button></div>
    </div>`;
  }
  /* Доставка та оплата — як mrgrill.ua/delivery-and-payment: графік залежить від міста */
  const WAREHOUSES = ['Київ', 'Львів', 'Одеса', 'Дніпро', 'Полтава', 'Вінниця'];
  const DLV_SCHED = {
    'Київ': [['ПН', '18:00', 'ВТ'], ['ВТ', '18:00', 'СР'], ['СР', '18:00', 'ЧТ'], ['НД', '17:00', 'ПН']],
    'Львів': [['ПН', '17:00', 'ВТ'], ['СР', '17:00', 'ЧТ'], ['ЧТ', '17:00', 'ПТ']],
    'Одеса': [['ПН', '17:00', 'ВТ'], ['ВТ', '17:00', 'СР'], ['ЧТ', '17:00', 'ПТ']],
    'Дніпро': [['ПН', '17:00', 'ВТ'], ['СР', '17:00', 'ЧТ'], ['ПТ', '17:00', 'СБ']],
    'Харків': [['ПН', '17:00', 'ВТ'], ['СР', '17:00', 'ЧТ']],
    'Полтава': [['ВТ', '17:00', 'СР'], ['ЧТ', '17:00', 'ПТ']],
    'Вінниця': [['ПН', '17:00', 'ВТ'], ['СР', '17:00', 'ЧТ']],
  };
  const PAY_METHODS = [
    ['truck', 'При отриманні', 'Оплачуйте замовлення водію при отриманні. Якщо з готівкою складно — скажіть менеджеру, і він надішле посилання на оплату онлайн.'],
    ['card', 'WayForPay', 'Карткою будь-якого банку за посиланням. Посилання прийде в SMS після оформлення замовлення. Після оплати прикріпіть квитанцію за інструкцією.'],
    ['doc', 'Розрахунковий рахунок', 'Через касу будь-якого банку. Реквізити прийдуть у SMS та на пошту після оформлення. Після оплати обовʼязково надішліть квитанцію.'],
    ['calendar', 'Розстрочка', 'Для обладнання: «Оплата частинами» від monobank (до 3 місяців) та миттєва розстрочка від ПриватБанку (до 25 місяців).'],
  ];
  function scrDelivery() {
    const city = S.city || 'Київ', sched = DLV_SCHED[city] || DLV_SCHED['Київ'], wh = WAREHOUSES.includes(city), tab = U.dlvTab || 'dlv';
    const tabs = [['dlv', 'Доставка'], ['pay', 'Оплата'], ['ret', 'Повернення']];
    let body = '';
    if (tab === 'dlv') body = `
      <div class="dlv-sched card">
        <div class="ds-head"><span>Замовте</span><span></span><span>Привеземо</span></div>
        ${sched.map(([d, t, to]) => `<div class="ds-row"><span><b>${d}</b><small>до ${t}</small></span>${ic('arrow', 'sm')}<span><b>${to}</b><small>08:00–20:00</small></span></div>`).join('')}
      </div>
      <div class="dlv-facts">
        <div class="dlv-fact">${ic('gift')}<span><b>Безкоштовно від 1 500 ₴</b><small>Це і мінімальна сума замовлення</small></span></div>
        <div class="dlv-fact">${ic('clock')}<span><b>З 08:00 до 20:00</b><small>Точного часу не попереджаємо — у день доставки на точці має бути відповідальна особа</small></span></div>
        <div class="dlv-fact">${ic('truck')}<span><b>Власні рефрижератори</b><small>Привеземо до точки, куди може підʼїхати вантажне авто, з дотриманням температури</small></span></div>
      </div>
      <div class="dlv-note2">${ic('info', 'sm')}<p>${wh ? `У місті ${city} є наш склад, тож можемо привезти й додому — до підʼїзду протягом дня.` : `Додому возимо лише в містах, де є наші склади: ${WAREHOUSES.join(', ')}.`}</p></div>
      <div class="dlv-note2">${NP_DOT}<p><b>Розхідні матеріали й обладнання</b> відправляємо Новою поштою по всій Україні після передоплати, за тарифами перевізника.</p></div>`;
    if (tab === 'pay') body = `
      <p class="body-m muted" style="margin:4px 0 12px">Оберіть спосіб під час оформлення замовлення й дотримуйтесь інструкцій.</p>
      <div class="pay-ms">${PAY_METHODS.map(([i, t, d]) => `<div class="pay-m card"><span class="pm-ic">${ic(i)}</span><span><b>${t}</b><small>${d}</small></span></div>`).join('')}</div>
      <div class="dlv-note2">${ic('info', 'sm')}<p>При безготівковій оплаті замовлення відвантажимо після надходження коштів.</p></div>`;
    if (tab === 'ret') body = `
      <div class="card ret-card"><p>Згідно з Постановою КМУ від 19.03.1994 № 172 продовольчі товари належної якості не підлягають обміну чи поверненню.</p>
      <p><b>Тому перевіряйте замовлення при водієві</b> — кількість і якість, до того як підписати накладну.</p>
      <p>Якщо є питання щодо якості — зателефонуйте у відділ продажу або напишіть нам.</p></div>
      <button class="btn btn-outline btn-xl" style="margin-top:16px" data-a="go" data-r="feedback">${ic('msg', 'sm')}Написати нам</button>`;
    return `<div class="screen dlv-page with-tabs">${topbar('Доставка та оплата')}
      <div class="pad">
        <button class="dlv-city card" data-a="sheet" data-v="city">${ic('pin')}<span><small>Ваше місто</small><b>${city}</b></span>${ic('right', 'sm')}</button>
        <div class="seg seg3 dlv-tabs">${tabs.map(([k, t]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-a="dlvTab" data-v="${k}">${t}</button>`).join('')}</div>
        ${body}
      </div>
    </div>`;
  }
  const LEGAL = {
    policy: ['Політика конфіденційності', [
      ['Які дані ми збираємо', 'Імʼя, телефон, електронну пошту, адреси доставки або торгових точок, а для бізнесу — назву компанії та ЄДРПОУ. Також історію замовлень, щоб ви могли повторювати їх в один дотик.'],
      ['Навіщо вони потрібні', 'Щоб оформити й доставити замовлення, звʼязатися з вами щодо нього, виставити рахунок і нагадати, коли час поповнити запаси. Рекламні розсилки — лише за вашою згодою, вимкнути їх можна в налаштуваннях.'],
      ['Оплата', 'Дані картки обробляє платіжний сервіс-партнер. Ми не бачимо повного номера картки й зберігаємо лише останні 4 цифри, щоб показати, якою карткою ви платили.'],
      ['Кому ми передаємо дані', 'Лише службі доставки й платіжному сервісу — у тому обсязі, який потрібен для виконання замовлення. Ми не продаємо персональні дані третім особам.'],
      ['Скільки зберігаємо', 'Поки у вас є акаунт. Після видалення акаунта дані видаляються протягом 30 днів, крім документів, які ми мусимо зберігати за законом (накладні, рахунки).'],
      ['Ваші права', 'Ви можете переглянути, змінити або видалити свої дані в профілі, а також написати нам на privacy@example.com — відповімо протягом 10 робочих днів.'],
    ]],
    terms: ['Угода користувача', [
      ['Загальні положення', 'Застосунок Mr.Grill дає змогу замовляти продукцію Premier Food для бізнесу (кафе, кіоски, АЗС, магазини) та для дому. Користуючись застосунком, ви погоджуєтесь з цією угодою.'],
      ['Замовлення', 'Мінімальна сума замовлення — 1 500 ₴. Змінити чи скасувати замовлення можна до 18:00 дня перед доставкою.'],
      ['Ціни та оплата', 'Ціни вказані з ПДВ. Для бізнесу діють оптові ціни. Оплатити можна карткою онлайн, готівкою або карткою при отриманні, а також за рахунком.'],
      ['Доставка', 'Доставляємо власним транспортом із дотриманням температурного режиму. Разом із товаром водій передає видаткову накладну та сертифікати якості.'],
      ['Повернення', 'Якщо товар пошкоджено або він не відповідає замовленню, повідомте водія під час приймання або менеджера протягом 24 годин.'],
    ]],
  };
  function scrLegal(k) {
    const [t, secs] = LEGAL[k];
    return `<div class="screen">${topbar(t)}<div class="pad legal">
      <p class="cap faint">Редакція від 1 грудня 2026 р.</p>
      ${secs.map(([h, b], i) => `<h3>${i + 1}. ${h}</h3><p>${b}</p>`).join('')}
    </div></div>`;
  }
  function scrAbout() {
    const bars = [[5, 72], [4, 18], [3, 6], [2, 3], [1, 1]];
    return `<div class="screen">${topbar('Про нас')}
      <div class="pad stack" style="padding-bottom:40px">
        <div class="card" style="padding:20px">${logo()}<p class="body-m muted" style="margin:14px 0 0">Тільки справжнє мʼясо! Наша компанія надає в платну оренду обладнання для хот-догів, грилі для хот-догів, обладнання для приготування сендвічів і бургерів, а також шейкери для молочних коктейлів.</p>
          <a class="link" href="https://mrgrill.ua" target="_blank" rel="noopener" style="display:inline-block;margin-top:12px">Детальніше на сайті</a></div>
        <div class="list-title" style="margin:16px 4px 0">Контакти</div>
        <div class="card">
          <a class="row" href="tel:+380441234567" style="color:inherit;text-decoration:none"><span class="ri red">${ic('phone')}</span><span class="rt">+380 44 123 45 67<small>Звʼязок з менеджером</small></span></a>
          <div class="row"><span class="ri">${ic('clock')}</span><span class="rt">Графік роботи<small>Пн–Пт з 9:00 до 18:00</small></span></div>
          <a class="row" href="mailto:sales@example.com" style="color:inherit;text-decoration:none"><span class="ri">${ic('mail')}</span><span class="rt">sales@example.com<small>Для пропозицій</small></span></a>
        </div>
        <div class="list-title" style="margin:16px 4px 0">Відгуки про сервіс</div>
        <div class="card"><div class="rating-big"><div><div class="n">4.6</div><span class="stars">${[1, 2, 3, 4, 5].map(i => `<svg class="ic ${i <= 4 ? '' : 'off'}"><use href="#i-star"/></svg>`).join('')}</span><div class="cap muted" style="margin-top:4px">32 відгуки</div></div>
          <div class="bars">${bars.map(([s, p]) => `<div><span>${s}</span><i><b style="width:${p}%"></b></i></div>`).join('')}</div></div></div>
        ${D.REVIEWS.slice(0, 2).map(r => `<div class="review"><div class="rh"><b>${esc(r.name)}</b><span class="cap faint">${r.date}</span></div><div class="cap muted">${esc(r.shop)}</div><p class="body-m" style="margin:8px 0 0">${esc(r.text)}</p></div>`).join('')}
        <button class="btn btn-outline" data-a="go" data-r="review/kovb-dom">${ic('edit', 'sm')}Написати відгук</button>
      </div></div>`;
  }
  function scrInfo(kind) {
    const C = {
      rent: ['Оренда обладнання', 'grill', 'Гриль-ролики, апарати для французьких хот-догів, контактні грилі для паніні та шейкери для коктейлів. Обладнання встановлюємо і навчаємо персонал безкоштовно.', ['Гриль роликовий на 7 роликів', 'Апарат для французького хот-догу', 'Контактний гриль для паніні', 'Шейкер для молочних коктейлів']],
      business: ['Почати бізнес', 'briefcase', 'Допоможемо відкрити точку з хот-догами: від розрахунку окупності до першої поставки. Стартовий набір обладнання — в оренду.', ['Розрахунок окупності', 'Добірка асортименту під формат', 'Брендовані упаковки', 'Навчання персоналу']],
      recipes: ['Рецепти', 'book', 'Технологічні карти страв з продукції Mr.Grill — з собівартістю та порадами з подачі.', ['Мексиканський хот-дог', 'Французький хот-дог з сирним соусом', 'Чизбургер з яловичою котлетою', 'Паніні з куркою']],
    }[kind];
    return `<div class="screen">${topbar(C[0])}
      <div class="pad stack" style="padding-bottom:40px">
        <div class="card" style="padding:20px"><span class="ri red" style="width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:rgba(237,28,36,.12);color:var(--accent)">${ic(C[1])}</span><p class="body-m muted" style="margin:14px 0 0">${C[2]}</p></div>
        <div class="card">${C[3].map(t => `<div class="row"><span class="ri">${ic('check', 'sm')}</span><span class="rt">${t}</span></div>`).join('')}</div>
        <a class="btn btn-red" href="tel:+380441234567" style="text-decoration:none">${ic('phone', 'sm')}Отримати консультацію</a>
      </div></div>`;
  }

  /* ---------------- Шторки ---------------- */
  function sheetHTML() {
    const s = U.sheet;
    if (!s) return '';
    let h = '';
    if (s.v === 'city' || s.v === 'regCity') {
      const cur = s.v === 'city' ? S.city : U.auth.reg.city;
      h = `<h3>Місто доставки</h3>${isHome() ? '<p class="body-m muted" style="margin:-6px 0 12px">Додому возимо в міста, де є наш склад.</p>' : ''}${citiesNow().map(c => `<button class="opt ${cur === c ? 'on' : ''}" data-a="pickCity" data-v="${c}">${c}<span class="radio"></span></button>`).join('')}`;
    }
    if (s.v === 'sort') h = `<h3>Сортування</h3>${Object.entries(SORTS).map(([k, v]) => `<button class="opt ${U.sort === k ? 'on' : ''}" data-a="pickSort" data-v="${k}">${v[0].toUpperCase() + v.slice(1)}<span class="radio"></span></button>`).join('')}`;
    if (s.v === 'filter') h = `<h3>Фільтр</h3>
      <div class="row" style="padding:14px 4px"><span class="rt">Тільки зі знижкою</span><button class="switch ${U.fSale ? 'on' : ''}" data-a="fToggle" data-v="fSale"></button></div>
      <div class="row" style="padding:14px 4px"><span class="rt">Тільки новинки</span><button class="switch ${U.fNew ? 'on' : ''}" data-a="fToggle" data-v="fNew"></button></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px"><button class="btn btn-ghost" data-a="clearFilters">Скинути</button><button class="btn btn-red" data-a="closeSheet">Показати</button></div>`;
    if (s.v === 'theme') h = `<h3>Тема</h3><div class="theme-pick">${[['system', 'Як у системі', '#F3F2F1', '#21201E'], ['light', 'Світла', '#F3F2F1', '#FFFFFF'], ['dark', 'Темна', '#21201E', '#2C2B29']].map(([k, t, a, b]) => `<button class="${S.theme === k ? 'on' : ''}" data-a="pickTheme" data-v="${k}"><div class="sw"><i style="background:${a}"></i><i style="background:${b}"></i></div>${t}</button>`).join('')}</div>`;
    if (s.v === 'logout') h = `<h3>Вийти з кабінету?</h3><p class="body-m muted" style="margin:-6px 0 20px">Кошик і обране збережуться на цьому пристрої.</p><button class="btn btn-red" data-a="logout">Вийти</button><button class="btn btn-ghost" style="margin-top:10px" data-a="closeSheet">Скасувати</button>`;
    if (s.v === 'regular') { s.day = s.day == null ? 1 : s.day; s.freq = s.freq || 1; const o = S.orders.find(x => x.id === s.id); h = `<h3>Регулярне замовлення</h3><p class="body-m muted" style="margin:-6px 0 16px">Склад як у № ${o.id}. Напередодні нагадаємо й зберемо кошик — підтвердите в один дотик.</p>
      <div class="list-title" style="margin:0 4px 8px">День доставки</div><div class="reg-days">${[1, 2, 3, 4, 5].map(d => `<button class="chip ${s.day === d ? 'on' : ''}" data-a="regSet" data-k="day" data-v="${d}">${WD_S[d]}</button>`).join('')}</div>
      <div class="list-title" style="margin:20px 4px 8px">Як часто</div>${Object.entries(FREQ).map(([k, t]) => `<button class="opt ${s.freq === Number(k) ? 'on' : ''}" data-a="regSet" data-k="freq" data-v="${k}">${t}<span class="radio"></span></button>`).join('')}
      <button class="btn btn-red" style="margin-top:20px" data-a="regSave">Зберегти</button>`; }
    if (s.v === 'orderFail') h = `<div class="of-ill">${NET_IC}</div><h3 style="text-align:center">Не вдалося відправити замовлення</h3><p class="body-m muted" style="margin:-4px 8px 20px;text-align:center">Схоже, зникло зʼєднання з інтернетом. Кошик і дані замовлення збережено — спробуйте ще раз, щойно зʼявиться звʼязок.</p>
      <button class="btn btn-red" data-a="orderRetry">Спробувати ще раз</button><a class="btn btn-ghost" style="margin-top:10px;text-decoration:none" href="tel:+380441234567">${ic('phone', 'sm')}Подзвонити менеджеру</a>`;
    if (s.v === 'scan') h = `<div class="sh-head"><h3>Сканування штрихкоду</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
      <div class="scan-view"><i class="sv-c tl"></i><i class="sv-c tr"></i><i class="sv-c bl"></i><i class="sv-c br"></i><i class="sv-line"></i>${SCAN_IC}</div>
      <p class="body-m muted" style="margin:14px 4px 16px;text-align:center">Наведіть камеру на штрихкод з упаковки — відкриємо цей товар, щоб швидко дозамовити.</p>
      <button class="btn btn-red" data-a="scanDemo">Відсканувати (демо)</button>`;
    if (s.v === 'coShop') h = `<h3>${isHome() ? 'Адреса доставки' : 'Торгова точка'}</h3>${S.shops.map(sh => `<button class="opt ${U.co.shop === sh.id ? 'on' : ''}" data-a="coPick" data-k="shop" data-v="${sh.id}"><span>${esc(sh.name)}<span class="body-s muted" style="display:block">${esc(sh.addr)}</span></span><span class="radio"></span></button>`).join('')}
      <button class="opt" data-a="go" data-r="shop-edit/new" style="color:var(--accent)"><span>${ic('plus', 'sm')} ${isHome() ? 'Додати адресу' : 'Додати точку'}</span></button>`;
    if (s.v === 'coDay') h = `<h3>Дата доставки</h3><p class="body-m muted" style="margin:-6px 0 12px">${isHome() ? 'Точний час доставки ми не прогнозуємо — водій приїде протягом дня.' : `Графік для міста ${coCity()}. Привеземо з 08:00 до 20:00 — точного часу не попереджаємо, тож на точці має бути відповідальна особа.`}</p>${deliveryDays().map((d, i) => `<button class="opt ${U.co.day === i ? 'on' : ''}" data-a="coPick" data-k="day" data-v="${i}"><span class="co-dopt"><span>${d.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, x => x.toUpperCase())}</span>${d.orderBy ? `<small>Оформіть до ${d.orderBy.replace(/ до /, ', ')}</small>` : ''}</span><span class="radio"></span></button>`).join('')}${isHome() ? '' : `<button class="link-row" data-a="go" data-r="delivery" style="font-size:15px">Увесь графік доставки${ic('right', 'sm')}</button>`}`;
    if (s.v === 'ordFilter') h = `<h3>Фільтр замовлень</h3><div class="list-title" style="margin:0 4px 8px">${isHome() ? 'Адреса доставки' : 'Торговельна точка'}</div>
      <button class="opt ${!U.ordShop ? 'on' : ''}" data-a="pickOrdShop" data-v="">${isHome() ? 'Усі адреси' : 'Усі точки'}<span class="radio"></span></button>
      ${S.shops.map(sh => `<button class="opt ${U.ordShop === sh.id ? 'on' : ''}" data-a="pickOrdShop" data-v="${sh.id}"><span>${esc(sh.name)}<span class="body-s muted" style="display:block">${esc(sh.addr)}</span></span><span class="radio"></span></button>`).join('')}`;
    if (s.v === 'cancel') h = `<h3>Скасувати замовлення?</h3><p class="body-m muted" style="margin:-6px 0 12px">Скасувати можна до 18:00 дня перед доставкою. Підкажіть причину — так ми станемо кращими.</p>
      ${['Помилився в кількості', 'Не підходить час доставки', 'Знайшов дешевше', 'Інша причина'].map((r, i) => `<button class="opt ${s.reason === i ? 'on' : ''}" data-a="cancelReason" data-v="${i}">${r}<span class="radio"></span></button>`).join('')}
      ${s.reason === 1 ? '<p class="body-s" style="margin:12px 4px 0">Можна просто змінити час — менеджер передзвонить протягом 15 хвилин.</p>' : ''}
      <button class="btn btn-red" style="margin-top:20px" data-a="cancelOrder" data-id="${s.id}" ${s.reason == null ? 'disabled' : ''}>Скасувати замовлення</button>
      <button class="btn btn-ghost" style="margin-top:10px" data-a="closeSheet">Залишити</button>`;
    if (s.v === 'pay') { const o = S.orders.find(x => x.id === s.id); h = `<h3>Оплата № ${o.id}</h3><div class="card" style="padding:4px 16px"><div class="kv" style="border:0;font-weight:700;font-size:18px"><span style="color:var(--text-primary)">До сплати</span><span>${money(orderTotal(o))} ₴</span></div></div>
      <p class="body-s muted" style="margin:12px 4px 16px">Оплата відбудеться на захищеній сторінці WayForPay. Дані картки застосунок не зберігає.</p>
      <button class="btn btn-red" data-a="payOrder" data-id="${o.id}">${ic('card', 'sm')}Оплатити карткою</button><button class="btn btn-ghost" style="margin-top:10px" data-a="closeSheet">Пізніше</button>`; }
    if (s.v === 'invoice') h = `<h3>Рахунок</h3><pre class="card body-s" style="white-space:pre-wrap;padding:16px;margin:0 0 16px;font-family:inherit">${esc(s.text)}</pre><button class="btn btn-red" data-a="saveInvoice">${ic('download', 'sm')}Завантажити PDF</button><button class="btn btn-ghost" style="margin-top:10px" data-a="copyInvoice">${ic('doc', 'sm')}Скопіювати реквізити</button>`;
    if (['spec', 'desc', 'how', 'reviews', 'compo'].includes(s.v)) {
      const p = byId[s.id];
      const head = t => `<div class="sh-head"><h3>${t}</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>`;
      if (s.v === 'spec') h = head('Характеристики') + `<div class="spec">${specOf(p).map(([k, v]) => `<span>${k}</span><span>${esc(v)}</span>`).join('')}</div>`;
      if (s.v === 'desc') h = head('Опис') + descOf(p).split('\n\n').map(t => `<p class="body-m">${esc(t)}</p>`).join('');
      if (s.v === 'compo') h = head('Склад набору') + p.items.map(id => `<button class="row" data-a="go" data-r="product/${id}"><span class="cat-thumb" style="width:44px;height:44px"><img src="${byId[id].img}" alt=""></span><span class="rt body-m">${esc(byId[id].name)}</span>${ic('right', 'sm')}</button>`).join('') + `<p class="body-s muted">${esc(p.desc)}</p>`;
      if (s.v === 'how') h = head('Інструкція з приготування') + `<div class="video" style="margin-bottom:16px"><span class="play">${ic('play')}</span><span class="vcap">Відео зʼявиться після публікації</span></div><ol class="body-m" style="padding-left:20px;margin:0;line-height:26px"><li>Розморозьте в холодильнику 6–8 годин.</li><li>Розігрійте гриль-ролики до 180 °C.</li><li>Готуйте 12–15 хвилин, повертаючи.</li><li>Подавайте в підігрітій булочці з соусом.</li></ol>`;
      if (s.v === 'reviews') { const rv = reviewsOf(p); h = head(`Відгуки · ${p.reviews}`) + `<div class="stack">${rv.map(r => `<div class="review"><div class="rh"><b>${esc(r.name)}</b><span class="cap faint">${r.date}</span></div>${starsHTML(r.stars)}<p class="body-m" style="margin:8px 0 0">${esc(r.text)}</p>${r.verified ? `<span class="verified">${ic('check', 'xs')}Перевірена покупка</span>` : r.pending ? '<span class="cap faint" style="display:block;margin-top:8px">На перевірці</span>' : ''}</div>`).join('')}<button class="btn btn-outline" data-a="go" data-r="review/${p.id}">${ic('edit', 'sm')}Написати відгук</button></div>`; }
    }
    if (s.v === 'dlvMore') h = `<div class="sh-head"><h3>Доставка і оплата</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
      <div class="kvs">${[['Безкоштовно', 'від 1 500 ₴'], ['Менша сума', '150 ₴'], ['Пн–Чт до 18:00', 'Наступного дня'], ['Пт до 18:00', 'У понеділок'], ['Нд до 17:00', 'У понеділок'], ['Час доставки', '08:00–20:00']].map(([a, b]) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`).join('')}</div>
      <div class="list-title" style="margin:16px 0 4px">Способи оплати</div>${Object.values(PAYS).map(([t, d]) => `<div class="kv"><span>${t}</span><span class="body-s muted" style="text-align:right">${d}</span></div>`).join('')}
      <p class="body-s muted" style="margin-top:14px">Якість продукції перевіряйте при отриманні разом із водієм. Харчові продукти належної якості поверненню не підлягають (Постанова КМУ від 19.03.1994 № 172).</p>`;
    if (s.v === 'setBuy') {
      const p = byId[s.id]; if (s.size == null) s.size = cfgOf(p).size;
      h = `<div class="sb-prod"><span class="wr-img"><img src="${p.img}" alt=""></span><div><b>Набір<br>${esc(p.name.replace(/^Набір\s*/, ''))}</b><small>${p.count} ${posW(p.count)} на ${p.per} ${perW(p, p.per)}</small></div></div>
        <div class="sb-q">На скільки ${perW(p, 5)}?</div>
        ${MULT.map((m, i) => { const t = setTotal(p, i); return `<button class="sb-opt ${s.size === i ? 'on' : ''}" data-a="setPick" data-v="${i}"><span class="radio ${s.size === i ? 'on' : ''}"></span><span class="sb-t"><b>На ${p.per * m} ${perW(p, p.per * m)}</b><small>≈ ${Math.round(t / (p.per * m))}₴ ${per1(p)}</small></span><b class="sb-p">${money(t)} ₴</b></button>`; }).join('')}
        <button class="sb-edit" data-a="setEdit" data-id="${p.id}">${ic('edit', 'sm')}Змінити склад</button>
        <button class="btn btn-red btn-xl" data-a="setAdd" data-id="${p.id}" data-size="${s.size}">У кошик <i class="sb-dot"></i> ${money(setTotal(p, s.size))} ₴</button>`;
    }
    if (s.v === 'time') {
      const col = (n, step, cur, key) => `<div class="tp-col" data-tp="${key}">${'<i></i>'.repeat(2)}${Array.from({ length: n / step }, (_, i) => i * step).map(v => `<button class="${v === cur ? 'on' : ''}" data-a="timeSet" data-k="${key}" data-v="${v}">${String(v).padStart(2, '0')}</button>`).join('')}${'<i></i>'.repeat(2)}</div>`;
      h = `<div class="sh-head"><h3>${esc(s.t)}</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
        <div class="tp"><span class="tp-band"></span>${col(24, 1, s.h, 'h')}<span class="tp-colon">:</span>${col(60, 5, s.m, 'm')}</div>
        <button class="btn btn-red btn-xl" data-a="timeOk" style="margin-top:18px">Готово</button>`;
    }
    const shHead = t => `<div class="sh-head"><h3>${t}</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>`;
    if (s.v === 'manager') h = shHead('Звʼязок з менеджером') + `<p class="body-m muted" style="margin:0 0 16px">Ваш менеджер: Олена Петренко. Пн–Пт 09:00–18:00, Сб 10:00–15:00.</p><a class="btn btn-red" href="tel:+380441234567">${ic('phone', 'sm')}Зателефонувати</a><button class="btn btn-ghost" style="margin-top:10px" data-a="sheet" data-v="bug">${ic('msg', 'sm')}Написати повідомлення</button>`;
    if (s.v === 'price') h = shHead('Прайс-лист') + `<p class="body-m muted" style="margin:0 0 16px">Актуальні ціни на ${D.PRODUCTS.length} товарів станом на ${new Date().toLocaleDateString('uk-UA')}.</p><div class="kvs">${D.PRODUCTS.slice(0, 8).map(p => `<div class="kv"><span>${esc(p.name)}</span><span>${money(p.price)} ₴/${p.unit}</span></div>`).join('')}</div><button class="btn btn-red" style="margin-top:16px" data-a="closeSheet">Готово</button>`;
    if (s.v === 'policy' || s.v === 'terms') h = shHead(s.v === 'policy' ? 'Політика конфіденційності' : 'Угода користувача') + `<p class="body-m muted" style="margin:0">${s.v === 'policy' ? 'Ми обробляємо лише дані, потрібні для оформлення та доставки замовлень: імʼя, телефон, ел. пошту й адреси торгових точок. Дані картки обробляє платіжний сервіс, ми зберігаємо лише останні 4 цифри. Ви можете видалити акаунт у профілі.' : 'Застосунок призначений для оптових покупців — закладів громадського харчування та ФОП. Оформлюючи замовлення, ви погоджуєтесь з умовами доставки, оплати та повернення, наведеними в розділі «Доставка та оплата».'}</p>`;
    if (s.v === 'cardDel') h = `<h3>Видалити картку?</h3><p class="body-m muted" style="margin:-6px 0 20px">${s.t} більше не буде доступна для оплати в застосунку.</p><button class="btn btn-red" data-a="cardDelOk">Видалити</button><button class="btn btn-ghost" style="margin-top:10px" data-a="closeSheet">Скасувати</button>`;
    if (s.v === 'delAcc') h = `<h3>Видалити акаунт?</h3><p class="body-m muted" style="margin:-6px 0 20px">Історія замовлень, торгові точки та збережені картки буде видалено. Цю дію неможливо скасувати.</p><button class="btn btn-red" data-a="delAccOk">Видалити назавжди</button><button class="btn btn-ghost" style="margin-top:10px" data-a="closeSheet">Залишити акаунт</button>`;
    if (s.v === 'bug') h = shHead('Повідомити про помилку') + `<textarea id="bugText" class="input" rows="4" style="height:auto;padding-top:12px" placeholder="Що сталося і на якому екрані?"></textarea><label class="btn btn-ghost" style="margin-top:10px">${ic('plus', 'sm')}Додати скриншот<input type="file" accept="image/*" hidden></label><button class="btn btn-red" style="margin-top:10px" data-a="sendBug">Надіслати</button>`;
    if (s.v === 'pass') h = shHead('Змінити пароль') + `<div class="stack-s">${ffield('Поточний пароль', '<input id="pw1" type="password" autocomplete="current-password">')}${ffield('Новий пароль', '<input id="pw2" type="password" autocomplete="new-password">')}</div><p class="body-s muted">Щонайменше 8 символів, одна цифра та одна велика літера.</p><button class="btn btn-red" data-a="passSave">Зберегти</button>`;
    if (s.v === 'revRules') h = `<div class="sh-head"><h3>Правила публікації</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div><ol class="body-m" style="padding-left:20px;margin:0;line-height:24px"><li>Пишіть про товар: смак, як тримає форму, як готується.</li><li>Без образ, реклами, посилань і особистих даних.</li><li>Фото — лише ваші власні, до 5 штук.</li><li>Відгук перевіряє модератор протягом 1–2 робочих днів.</li><li>Відгуки закладів, які купували товар, позначаємо «Перевірена покупка».</li></ol>`;
    if (s.v === 'needLogin') h = `<h3>Увійдіть, щоб оформити</h3><p class="body-m muted" style="margin:-6px 0 20px">Робити замовлення можуть лише авторизовані або зареєстровані клієнти. Кошик збережеться.</p><button class="btn btn-red" data-a="toLogin">Увійти</button><button class="btn btn-ghost" style="margin-top:10px" data-a="toRegister">Реєстрація</button>`;
    if (s.v === 'recipe') {
      const r = recipeById(s.id), q = U.rq;
      const total = r.items.reduce((a, [id], i) => a + byId[id].price * q[i], 0), cnt = q.reduce((a, b) => a + b, 0);
      h = `<div class="sh-head"><h3>${r.title}</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
        <div class="rc-img"><img src="${r.img}" alt=""></div>
        <div class="cap muted" style="margin-top:12px">${r.tag} · ${r.time} · ${r.port}</div>
        <p class="body-m" style="margin:6px 0 14px">${r.text}</p>
        <div class="seg" style="margin-bottom:14px"><button class="${U.rqSteps ? '' : 'on'}" data-a="rqView" data-v="0">Продукти · ${r.items.length}</button><button class="${U.rqSteps ? 'on' : ''}" data-a="rqView" data-v="1">Рецепт</button></div>
        ${U.rqSteps ? (r.parts ? r.parts.map(pt => `<div class="rc-part">${pt.img ? `<img src="${pt.img}" alt="" loading="lazy">` : ''}${r.parts.length > 1 ? `<h4>${esc(pt.h)}</h4>` : ''}<div class="rc-sub">Інгредієнти</div><ul class="rc-ing">${pt.ing.map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="rc-sub">Приготування</div><ol class="rc-steps">${pt.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>`).join('') + (r.src ? `<a class="rc-src" href="${r.src}" target="_blank" rel="noopener">Рецепт у блозі Mr.Grill ${ic('arrow', 'xs')}</a>` : '') : `<ol class="rc-steps">${r.steps.map(t => `<li>${t}</li>`).join('')}</ol>`) : `<div class="rc-items">${r.items.map(([id], i) => { const p = byId[id]; return `<div class="rc-item ${q[i] ? '' : 'zero'}"><img src="${p.img}" alt=""><div style="min-width:0"><b>${esc(p.name)}</b><small>${esc(p.spec)}</small><span>${money(p.price)} ₴/${p.unit}</span></div><div class="rc-q"><div class="stepper light"><button data-a="rq" data-i="${i}" data-d="-1" aria-label="Менше">${ic('minus', 'sm')}</button><span>${q[i]}</span><button data-a="rq" data-i="${i}" data-d="1" aria-label="Більше">${ic('plus', 'sm')}</button></div><b>${money(p.price * q[i])} ₴</b></div></div>`; }).join('')}</div>`}
        <button class="btn btn-red" style="margin-top:16px" data-a="rqAdd" ${cnt ? '' : 'disabled'}>Додати в кошик · ${money(total)} ₴</button>`;
    }
    if (s.v === 'addrCheck') {
      const c = U.ac;
      h = `<div class="sh-head"><h3>Перевірити адресу</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
        <p class="body-m muted" style="margin:-6px 0 16px">Додому возимо в міста, де є наш склад. Оберіть своє місто.</p>
        <div class="chips wrap" style="padding:0">${D.HOME_CITIES.concat(['Інше місто']).map(x => `<button class="chip ${c === x ? 'on' : ''}" data-a="acPick" data-v="${x}">${x}</button>`).join('')}</div>
        ${!c ? '' : c === 'Інше місто'
          ? `<div class="ac-res no">${ic('info')}<span><b>Поки не возимо додому</b>Зателефонуйте у відділ продажу — запропонуємо найближчий варіант.</span></div><a class="btn btn-outline" href="tel:${SALES_TEL}" style="text-decoration:none">${ic('phone', 'sm')}${SALES_TEL_T}</a>`
          : `<div class="ac-res ok">${ic('check')}<span><b>Доставляємо в м. ${c}</b>Замовте до 18:00 — привеземо завтра. Безкоштовно від 1500 ₴.</span></div><button class="btn btn-red" data-a="acOk" data-v="${c}">Обрати ${c} і перейти до каталогу</button>`}`;
    }
    if (s.v === 'np') h = npSheet();
    if (s.v === 'price') {
      h = `<div class="sh-head"><h3>Оберіть ваше місто</h3><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
        <div class="pr-info">${ic('truck', 'sm')}<span>Оберіть місто й отримайте актуальний прайс-лист у PDF.</span></div>
        ${D.CITIES.map(c => `<button class="opt ${s.city === c ? 'on' : ''}" data-a="priceCity" data-v="${c}">${c}<span class="radio"></span></button>`).join('')}
        <button class="btn btn-red btn-xl" style="margin-top:16px" data-a="priceGet">${ic('download', 'sm')}Завантажити прайс</button>`;
    }
    if (s.v === 'notify') {
      const p = byId[s.id], w = (S.watch || {})[s.id];
      h = `<div class="bs-head"><span class="bs-img"><img src="${p.img}" alt=""></span><span><b>${esc(p.name)}</b><small class="nt-oos">Немає в наявності</small></span><button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
        <h3 class="nt-h">Повідомити, коли зʼявиться?</h3>
        <p class="nt-p">Надішлемо одне повідомлення, щойно товар повернеться на склад.</p>
        <div class="bs-list">
          <button class="bs-row" data-a="ntTog" data-v="push"><span><span class="bs-t">Сповіщення в застосунку</span><span class="bs-p">Прийде на цей телефон</span></span><i class="switch red ${s.push ? 'on' : ''}"></i></button>
          <button class="bs-row" data-a="ntTog" data-v="mail"><span><span class="bs-t">Лист на пошту</span><span class="bs-p">Якщо сповіщення вимкнені</span></span><i class="switch red ${s.mail ? 'on' : ''}"></i></button>
        </div>
        ${s.mail ? `<div class="field nt-mail"><input id="nt-email" class="input ${s.err ? 'err' : ''}" type="email" inputmode="email" autocomplete="email" placeholder="Ел. пошта" aria-label="Електронна пошта" value="${esc(s.email || '')}"></div>${s.err ? `<div class="field-err">${s.err}</div>` : ''}` : ''}
        <div class="nt-foot">
          <button class="btn btn-red" data-a="ntSave" ${!s.push && !s.mail ? 'disabled' : ''}>${w ? 'Зберегти' : 'Повідомити про наявність'}</button>
          ${w ? `<button class="btn btn-ghost" data-a="ntOff">Не повідомляти</button>` : ''}
        </div>`;
    }
    if (s.v === 'buy') {
      const p = byId[s.id], packs = packsOf(p), unit = p.isSet ? setTotal(p, 0) : p.price, pk = packs[s.pack] || packs[0];
      h = `<div class="bs-head"><span class="bs-img"><img src="${p.img}" alt=""></span><b>${esc(p.name)}</b></div>
        <div class="bs-title">Фасування</div>
        <div class="bs-list">${packs.map((x, i) => `<button class="bs-row" data-a="buyPack" data-v="${i}"><span><span class="bs-t">${esc(x.t)}${x.n > 1 || p.isSet ? ` (${esc(x.note)})` : ''}</span><span class="bs-p">${money(unit * x.n)} ₴</span></span><i class="switch red ${s.pack === i ? 'on' : ''}"></i></button>`).join('')}</div>
        <div class="bs-foot">
          <div class="bs-sum"><span>Разом:</span><b>${money(unit * pk.n * s.qty)} ₴</b></div>
          <div class="bs-act"><div class="bs-qty"><button data-a="buyQty" data-v="-1" aria-label="Менше" ${s.qty <= 1 ? 'disabled' : ''}>${ic('minus')}</button><span>${s.qty}</span><button data-a="buyQty" data-v="1" aria-label="Більше">${ic('plus')}</button></div><button class="btn btn-red" data-a="buySheet">Купити</button></div>
        </div>`;
    }
    if (s.v === 'grilli') return grSheet();
    return `<div class="scrim" data-a="closeSheet"></div><div class="sheet${s.v === 'buy' || s.v === 'notify' ? ' buy-sheet' : ''}${s.v === 'np' ? ' np-sheet' : ''}" role="dialog">${h}</div>`;
  }

  /* ---------------- GRILLI — AI-помічник (прототип: відповіді за сценаріями) ---------------- */
  const GR_HEAD = 'grilli/head.png', GR_FULL = 'grilli/fig.png';
  /* Емоції Гріллі: векторні LED-очі поверх екрана-обличчя (координати — у системі head.png 200×200) */
  const GR_EYE = { L: [86.5, 126, 1], R: [144.5, 118, .8], rot: -7.5 };
  const GR_HEART = 'M0 9 C-4 5 -14 0 -14 -6 C-14 -11 -9 -13 -6 -12 C-3 -11 -1 -9 0 -7 C1 -9 3 -11 6 -12 C9 -13 14 -11 14 -6 C14 0 4 5 0 9Z';
  const grEyeSVG = (emo, side) => {
    const st = 'class="ge-s"', fl = 'class="ge-f"';
    switch (emo) {
      case 'blink': return `<path ${st} d="M-15 2 L15 2"/>`;
      case 'wink': return side === 'R' ? `<path ${st} d="M-15 2 L15 2"/>` : `<path ${st} d="M-16 6 Q0 -12 16 6"/>`;
      case 'open': return `<rect ${fl} x="-8" y="-12" width="16" height="24" rx="8"/>`;
      case 'think': return `<rect ${fl} x="-2" y="-15" width="14" height="20" rx="7"/>`;
      case 'wow': return `<circle class="ge-s ge-thin" r="10"/>`;
      case 'sad': return side === 'L' ? `<path ${st} d="M-14 -3 Q0 -6 14 6"/>` : `<path ${st} d="M-14 6 Q0 -6 14 -3"/>`;
      case 'love': return `<path ${fl} d="${GR_HEART}" transform="scale(1.1)"/>`;
      case 'happy': return `<path ${st} d="M-17 7 Q0 -14 17 7"/>`;
      default: return `<path ${st} d="M-16 5 Q0 -12 16 5"/>`; /* smile — як на оригіналі */
    }
  };
  const grEyes = emo => ['L', 'R'].map(s => { const [x, y, sx] = GR_EYE[s]; return `<g transform="translate(${x} ${y}) rotate(${GR_EYE.rot}) scale(${sx} 1)">${grEyeSVG(emo, s)}</g>`; }).join('');
  const GR_BLINKS = ['smile', 'open', 'happy', 'think'];
  function grFace(emo = 'smile', kind = 'head', pose = '', attrs = '') {
    const full = kind === 'full';
    const patch = ['L', 'R'].map(s => { const [x, y, sx] = GR_EYE[s]; const w = 50 * sx, h = 32; return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="15" transform="rotate(${GR_EYE.rot} ${x} ${y})"/>`; }).join('');
    const g = `<g class="ge-patch" filter="url(#grBlur)">${patch}</g><g class="ge-main">${grEyes(emo)}</g>${GR_BLINKS.includes(emo) ? `<g class="ge-blink">${grEyes('blink')}</g>` : ''}`;
    return `<span class="grf grf-${kind} emo-${emo}${pose ? ' pose-' + pose : ''}" ${attrs}><img src="${full ? GR_FULL : GR_HEAD}" alt="" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.getAttribute('src')+'?r=1'}"><svg viewBox="0 0 ${full ? '290 400' : '200 200'}" aria-hidden="true">${full ? `<g transform="translate(1.855 13.09) scale(1.2481)">${g}</g>` : g}</svg></span>`;
  }
  const GR_EMOS = [['smile', 'wave'], ['happy', 'jump'], ['wink', 'nod'], ['think', 'tilt'], ['wow', 'jump'], ['love', 'jump'], ['sad', 'shake'], ['open', 'nod']];

  const GR_HIDE = ['intro', 'welcome', 'auth', 'reg-ok', 'recover', 'recover-code', 'recover-new', /* форми й оформлення — тут Гріллі лише заважає */ 'checkout', 'order-ok', 'review', 'review-ok', 'profile-edit', 'shop-edit', 'card-add', 'feedback', 'fb-ok', 'shop-intro', 'shop-format'];
  const grOn = name => !GR_HIDE.includes(name);
  /* Червоний «пилок» — дрібні світні частинки позаду Гріллі: [x%, y%, розмір px, тривалість s, затримка s] */
  const GR_DUST_P = [[8, 70, 3, 3.4, 0], [18, 40, 2, 4.2, 1.1], [30, 82, 2.5, 3.8, .6], [84, 64, 3, 3.6, 1.7], [92, 36, 2, 4.4, .3], [74, 86, 2.5, 3.2, 2.2], [50, 20, 2, 4.6, 1.4], [12, 18, 2, 4, 2.6], [64, 10, 2.5, 3.9, .9], [40, 58, 2, 4.1, 2.9], [96, 78, 2, 3.5, 1.2], [4, 50, 2.5, 4.3, 3.2], [24, 92, 3, 3.7, 1.9], [58, 94, 2.5, 4.2, .2], [88, 14, 2.5, 3.6, 2.4], [34, 8, 2, 4.5, 3.6]];
  const GR_DUST = `<span class="gr-dust" aria-hidden="true">${GR_DUST_P.map(([x, y, z, d, l]) => `<i style="left:${x}%;top:${y}%;width:${z + 1}px;height:${z + 1}px;animation-duration:${d}s;animation-delay:-${l}s"></i>`).join('')}</span>`;
  function grFab(name, fabOn, dbarOn) {
    if (!grOn(name)) return '';
    const pos = NO_TABS.includes(name) ? (name === 'product' ? 'gr-pd' : 'gr-nt') : dbarOn ? 'gr-db' : fabOn ? 'gr-cf' : '';
    const first = !U.grShown; U.grShown = true;
    return `<button class="gr-fab ${pos}${first ? ' gr-in' : ''}"${U.grBottom ? ` style="bottom:${U.grBottom}px"` : ''} data-a="grOpen" aria-label="AI-помічник Гріллі">${GR_DUST}${grFace('smile', 'full', first ? 'wave' : '')}</button>`;
  }
  /* Гріллі стає над найвищою нижньою панеллю (таббар, панель доставки, кошик, «Купити»…), щоб не налазити на неї */
  const GR_BARS = '.tabbar, .dbar, .cfab, .cstrip, .sticky-buy, .total-bar, .buybar, .bottom-cta';
  function grPlace() {
    const fab = $app.querySelector(':scope > .gr-fab');
    if (!fab) return;
    const A = $app.getBoundingClientRect(), k = A.width / $app.offsetWidth || 1, H = $app.offsetHeight;
    const fr = fab.getBoundingClientRect(), fl = (fr.left - A.left) / k - 6, frr = (fr.right - A.left) / k + 6;
    let top = H - 8;
    $app.querySelectorAll(GR_BARS).forEach(el => {
      if (el.closest('.leaving, #overlay')) return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const t = (r.top - A.top) / k, b = (r.bottom - A.top) / k, l = (r.left - A.left) / k, rr = (r.right - A.left) / k;
      if (b < H * .55 || t > H || rr < fl || l > frr) return; /* лише видимі панелі внизу під Гріллі */
      top = Math.min(top, t);
    });
    const bottom = Math.round(H - top + 8);
    fab.style.bottom = bottom + 'px'; U.grBottom = bottom;
    /* місце внизу екрана, щоб останні кнопки можна було прокрутити над Гріллі (на картці товару є свій «Купити») */
    const sc = $app.querySelector(':scope > .screen');
    if (sc && !(sc.dataset.r || '').startsWith('product/')) {
      const need = Math.round(bottom + fab.offsetHeight + 12);
      if (sc.dataset.grPad !== String(need)) { sc.style.paddingBottom = ''; if (need > parseFloat(getComputedStyle(sc).paddingBottom)) sc.style.paddingBottom = need + 'px'; sc.dataset.grPad = need; }
    }
    const tip = $app.querySelector(':scope > .gr-tip'); if (tip) tip.style.bottom = (bottom + 22) + 'px';
  }
  let grPlaceRaf = 0;
  const grPlaceSoon = () => { cancelAnimationFrame(grPlaceRaf); grPlaceRaf = requestAnimationFrame(grPlace); };
  /* Якщо людина довго нічого не робить — Гріллі коротко розповідає, хто він */
  const GR_TIP = 'Я Гріллі — AI-помічник Mr.Grill. Підберу продукцію, підкажу статус замовлення і порахую собівартість хот-дога.';
  function grTipHide() { const t = $app.querySelector('.gr-tip'); if (t) { t.classList.add('out'); setTimeout(() => t.remove(), 260); } const f = $app.querySelector('.gr-fab .grf'); if (f && f.dataset.tip) { f.outerHTML = grFace('smile', 'full'); } }
  function grTipShow() {
    const fab = $app.querySelector(':scope > .gr-fab');
    if (!fab || U.sheet || U.grTipOff || $app.querySelector('.gr-tip, .coach')) return;
    const pos = [...fab.classList].find(c => /^gr-(cf|db|pd|nt)$/.test(c)) || '';
    fab.querySelector('.grf').outerHTML = grFace('wink', 'full', 'wave', 'data-tip="1"');
    fab.insertAdjacentHTML('afterend', `<div class="gr-tip ${pos}" role="status"><button class="gr-tip-t" data-a="grOpen">${GR_TIP}<b>Запитати Гріллі</b></button><button class="gr-tip-x" data-a="grTipOff" aria-label="Закрити">${ic('close', 'xs')}</button></div>`);
    grPlace();
    U.grTips = (U.grTips || 0) + 1;
  }
  function grIdle() { clearTimeout(U.grIdleT); if ($app.querySelector('.gr-tip')) grTipHide(); if (U.grTipOff || (U.grTips || 0) >= 3) return; U.grIdleT = setTimeout(grTipShow, U.grTips ? 25000 : 8000); }
  const grCatProds = (re, n = 4) => D.PRODUCTS.filter(p => forMode(p) && !p.isSet && re.test(p.name + ' ' + (p.sub || ''))).sort((a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0) || (b.hit ? 1 : 0) - (a.hit ? 1 : 0)).filter((p, i, l) => l.findIndex(x => x.name === p.name) === i).slice(0, n);
  const GR_TOPICS = [
    [/хот|сосиск|ковбас/i, /Сосиск|Ковбаск/i, 'Для хот-догів найчастіше беруть ці сосиски й ковбаски:'],
    [/бургер|котлет/i, /Котлет|Булк.*бургер/i, 'Для бургерів раджу почати з цього:'],
    [/кав|зерн|напо/i, /Кава/i, 'Ось кава, яку беруть заклади найчастіше:'],
    [/соус|кетчуп|гірчиц|майонез/i, /Соус|Кетчуп|Гірчиц|Майонез/i, 'Соуси, які добре продаються:'],
    [/булк|хліб/i, /Булк|Булочк|Хліб/i, 'Булки й хліб:'],
  ];
  function grMainChips() {
    const name = parts()[0], p = name === 'product' ? byId[parts()[1]] : null;
    const ctx = p ? [`Що подати до «${p.name.length > 26 ? p.name.slice(0, 24) + '…' : p.name}»?`] : [];
    return ctx.concat(isHome()
      ? ['Підібрати продукти', 'Ідея для вечері', 'Статус замовлення', 'Доставка й оплата']
      : ['Підібрати продукцію', 'Статус замовлення', 'Розрахувати собівартість хот-дога', 'Почати бізнес з Mr.Grill']);
  }
  function grReply(text) {
    const t = text.toLowerCase(), name = parts()[0];
    const say = (html, extra = {}) => Object.assign({ from: 'bot', t: html }, extra);
    if (/^що подати до/.test(t)) {
      const p = byId[parts()[1]];
      const pair = p && /Сосиск|Ковбаск/.test(p.name) ? grCatProds(/Булк|Булочк|Кетчуп|Гірчиц/i) : p && /Котлет/.test(p.name) ? grCatProds(/Булк.*бургер|Сир|Соус/i) : grCatProds(/Соус|Кетчуп|Гірчиц/i);
      return say(`До цього товару зазвичай додають:`, { emo: 'happy', prods: pair.filter(x => !p || x.id !== p.id).slice(0, 4).map(x => x.id), chips: ['Підібрати продукцію'] });
    }
    if (/підібрати|асортимент|що взяти|порад/.test(t) && !GR_TOPICS.some(([k]) => k.test(t))) return say(isHome() ? 'Що плануєте готувати?' : 'Під який формат підбираємо?', { chips: isHome() ? ['Хот-доги вдома', 'Бургери', 'Соуси'] : ['Хот-доги', 'Бургери', 'Кава', 'Соуси'] });
    if (/інша категорія/.test(t)) return say('Оберіть категорію:', { chips: ['Хот-доги', 'Бургери', 'Кава', 'Соуси', 'Булки'] });
    if (/статус|замовлен|де моє|доставк.*коли/.test(t)) {
      if (!S.user) return say('Щоб я побачив ваші замовлення, увійдіть в акаунт.', { emo: 'open', links: [['Увійти', 'auth']] });
      const act = (S.orders || []).filter(o => ['new', 'pack', 'way'].includes(o.status)).sort((a, b) => b.date.localeCompare(a.date));
      if (!act.length) return say('Активних замовлень зараз немає. Усі попередні вже доставлено.', { links: [['Мої замовлення', 'orders']] });
      const o = act[0], st = STATUS[o.status][0];
      return say(`Замовлення <b>№${o.id}</b> — <b>${st.toLowerCase()}</b>.${o.status === 'way' ? ' Водій уже їде, орієнтовно сьогодні до 18:00.' : o.status === 'pack' ? ' Склад збирає товари, відправимо сьогодні.' : ' Менеджер підтвердить його найближчим часом.'}${act.length > 1 ? `<br>Ще активних: ${act.length - 1}.` : ''}`, { emo: 'open', links: [['Відкрити замовлення', 'order/' + o.id]] });
    }
    if (/собівартість|маржа|націнк|розрахувати/.test(t)) return say(`Приклад для класичного хот-дога:
      <div class="gr-calc">${[['Сосиска', 14.9], ['Булка', 6.2], ['Соус, 20 г', 1.8], ['Топінг (огірок, цибуля)', 2.5], ['Упаковка й серветка', 1.1]].map(([a, b]) => `<span>${a}</span><b>${money(b)} ₴</b>`).join('')}
      <span class="gr-sum">Собівартість</span><b class="gr-sum">${money(26.5)} ₴</b></div>
      При ціні продажу 65 ₴ ваша маржа — <b>${money(38.5)} ₴ (59%)</b> з кожного хот-дога.`, { emo: 'wow', chips: ['Підібрати сосиски', 'Почати бізнес з Mr.Grill'] });
    if (/бізнес|відкрити|почати|оренд|обладнан/.test(t)) return say('Допоможемо запустити точку: стартовий набір продукції, обладнання в оренду і навчання персоналу. Менеджер підбере формат під ваше місце.', { emo: 'wink', links: [['Стартовий набір', 'sets'], ['Оренда обладнання', 'rent'], ['Почати бізнес', 'business']] });
    for (const [k, re, intro] of GR_TOPICS) if (k.test(t)) { const ps = grCatProds(re); if (ps.length) return say(intro, { emo: 'happy', prods: ps.map(x => x.id), chips: ['Інша категорія', 'Статус замовлення'] }); }
    if (/вечер|рецепт|приготувати/.test(t)) return say('Швидка ідея: домашні хот-доги з гриля за 15 хвилин. Ось що знадобиться:', { prods: grCatProds(/Сосиск|Булочк|Кетчуп/i, 3).map(x => x.id), links: [['Більше рецептів', 'recipes']] });
    if (/оплат|доставк/.test(t)) return say(isHome() ? 'Доставляємо додому в міста, де є наш склад. Оплата карткою онлайн або при отриманні.' : 'Доставляємо власним транспортом. Від 3000 ₴ доставка безкоштовна. Оплата за рахунком або карткою.', { links: [['Доставка та оплата', 'delivery']] });
    if (/менеджер|людин|оператор|подзвон/.test(t)) return say('Передам ваше питання менеджеру. Він зателефонує протягом 15 хвилин у робочий час.', { chips: ['Підібрати продукцію'] });
    const words = t.split(/[^a-zа-яіїєґ0-9]+/i).filter(w => w.length > 3).map(w => w.slice(0, Math.max(4, w.length - 2)));
    const found = words.length ? D.PRODUCTS.filter(p => forMode(p) && words.some(w => p.name.toLowerCase().includes(w))).slice(0, 4) : [];
    if (found.length) return say('Ось що знайшов у каталозі:', { emo: 'happy', prods: found.map(x => x.id), chips: ['Підібрати продукцію', 'Статус замовлення'] });
    return say('Поки що я вчуся і не все розумію. Ось із чим можу допомогти:', { emo: 'sad', chips: grMainChips(), menu: true });
  }
  function grMsgHTML(m, last) {
    if (m.from === 'me') return `<div class="gr-msg me"><div class="gr-txt">${esc(m.t)}</div></div>`;
    return `<div class="gr-msg bot">${grFace(m.emo || 'smile', 'head').replace('class="grf ', 'class="grf gr-ava ')}<div class="gr-col"><div class="gr-txt">${m.t}</div>
      ${m.prods && m.prods.length ? `<div class="gr-prods">${m.prods.map(id => byId[id]).filter(Boolean).map(p => `<div class="gr-prod"><button class="gr-pi" data-a="grGo" data-r="product/${p.id}"><img src="${p.img}" alt="" loading="lazy"></button><button class="gr-pn" data-a="grGo" data-r="product/${p.id}"><span>${esc(p.name)}</span></button><div class="gr-pf"><b>${money(p.price)} ₴<small>/${p.unit}</small></b><button class="gr-add" data-a="grAdd" data-id="${p.id}" aria-label="Додати в кошик">${ic('plus', 'sm')}</button></div></div>`).join('')}</div>` : ''}
      ${m.links ? `<div class="gr-links">${m.links.map(([t, r]) => `<button class="btn btn-sm gr-link" data-a="grGo" data-r="${r}">${t}${ic('chevron-right', 'xs')}</button>`).join('')}</div>` : ''}
      ${last && m.chips ? `<div class="gr-chips">${m.chips.map(c => `<button data-a="grAsk" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
    </div></div>`;
  }
  function grSheet() {
    const g = U.gr;
    return `<div class="scrim" data-a="closeSheet"></div><div class="sheet gr-sheet" role="dialog" aria-label="AI-помічник Гріллі">
      <div class="gr-head">${grFace(g.typing ? 'think' : (g.emo || 'smile'), 'head', g.typing ? 'tilt' : '')}<div><b>GRILLI</b><small>AI-помічник Mr.Grill</small></div><button class="gr-x" data-a="closeSheet" aria-label="Закрити">${ic('close')}</button></div>
      <div class="gr-body">
        <div class="gr-hello"><button class="gr-demo" data-a="grDemo" aria-label="Показати емоції Гріллі">${GR_DUST}${grFace((GR_EMOS[g.demo || 0] || GR_EMOS[0])[0], 'full', (GR_EMOS[g.demo || 0] || GR_EMOS[0])[1])}</button><h3>Привіт! Я Гріллі</h3><p>Допоможу знайти продукцію, перевірити замовлення і відповім на запитання про співпрацю з Mr.Grill.</p></div>
        ${g.msgs.map((m, i) => grMsgHTML(m, i === g.msgs.length - 1)).join('')}
        ${g.typing ? `<div class="gr-msg bot">${grFace('think', 'head').replace('class="grf ', 'class="grf gr-ava ')}<div class="gr-col"><div class="gr-txt gr-typing"><i></i><i></i><i></i></div></div></div>` : ''}
      </div>
      <form class="gr-foot" data-f="grSend" autocomplete="off"><input id="gr-in" type="text" placeholder="Напишіть своє запитання…" enterkeyhint="send"><button type="submit" class="gr-send" aria-label="Надіслати">${ic('send')}</button></form>
    </div>`;
  }
  function grScroll() { const b = $app.querySelector('.gr-body'); if (b) b.scrollTop = b.scrollHeight; }
  function grAsk(text) {
    text = String(text || '').trim();
    if (!text || U.gr.typing) return;
    U.gr.msgs.push({ from: 'me', t: text }); U.gr.typing = true;
    renderOverlay(); grScroll();
    setTimeout(() => { U.gr.typing = false; const m = grReply(text); U.gr.msgs.push(m); U.gr.emo = m.emo || 'smile'; if (U.sheet && U.sheet.v === 'grilli') { renderOverlay(); grScroll(); } }, 900);
  }
  function grOpen() {
    if (!U.gr) U.gr = { msgs: [], typing: false };
    if (!U.gr.msgs.length || !U.gr.msgs[U.gr.msgs.length - 1].menu) U.gr.msgs.push({ from: 'bot', t: 'Чим можу допомогти?', chips: grMainChips(), menu: true });
    else U.gr.msgs[U.gr.msgs.length - 1].chips = grMainChips();
    U.sheet = { v: 'grilli' }; renderOverlay(); grScroll();
  }

  /* ---------------- Рендер ---------------- */
  const SCREENS = {
    intro: scrIntro, welcome: scrWelcome, feedback: scrFeedback, 'fb-ok': scrFeedbackOk, auth: scrAuth, 'reg-ok': scrRegOk, recover: scrRecover, 'recover-code': scrRecover, 'recover-new': scrRecover,
    home: () => (isHome() ? scrHomeB2C() : scrHome()), how: scrHow, price: scrPrice, why: scrWhy, pay: scrPayHome, catalog: scrCatalog, cat: scrCategory, sets: scrSets, product: scrProduct, review: scrReview, 'review-ok': scrReviewOk,
    search: scrSearch, cart: scrCart, checkout: scrCheckout, 'order-ok': scrOrderOk, orders: scrOrders, order: scrOrder,
    favs: scrFavs, notifs: scrNotifs, faq: scrFaq, profile: scrProfile, 'profile-edit': scrProfileEdit, shops: () => (isHome() ? scrAddrs() : scrShops()),
    'shop-edit': () => (isHome() ? scrAddrEdit() : scrShopEdit()), 'shop-intro': scrShopIntro, account: scrAccount, 'card-add': scrCardAdd, settings: scrSettings, reviews: scrReviews, 'shop-format': scrShopFormat, invoices: scrInvoices, menu: scrMenu, delivery: () => (isHome() ? scrDeliveryHome() : scrDelivery()), about: scrAbout, policy: () => scrLegal('policy'), terms: () => scrLegal('terms'),
    regular: scrRegular, rent: () => scrInfo('rent'), business: () => scrInfo('business'), recipes: () => scrInfo('recipes'),
  };
  const NO_TABS = ['intro', 'price', 'welcome', 'feedback', 'fb-ok', 'how', 'why', 'pay', 'auth', 'reg-ok', 'recover', 'recover-code', 'recover-new', 'product', 'review', 'checkout', 'order-ok', 'profile-edit', 'shop-edit', 'shop-intro', 'shop-format', 'shops', 'reviews', 'review-ok', 'account', 'card-add', 'settings'];

  /* ---------- Мікроанімації: порівнюємо стан до й після перемальовування ---------- */
  const TOG = '.switch, .check, .radio, .fav-btn, .day, .dday, .faq-item, .opt, .mode-opt, .sb-opt';
  const NUM = '.stepper > span, .sc-q > span, .cqty > span, .badge, .tot b, .buybar .btn-red';
  const GLIDE = '.seg, .chips';
  const isOn = e => e.classList.contains('on') || e.classList.contains('open');
  function relRect(el, c) {
    const a = el.getBoundingClientRect(), b = c.getBoundingClientRect(), k = (b.width / c.offsetWidth) || 1;
    return { x: (a.left - b.left) / k + c.scrollLeft, y: (a.top - b.top) / k + c.scrollTop, w: a.width / k, h: a.height / k };
  }
  function snap(root) {
    const q = sel => [...root.querySelectorAll(sel)].filter(e => !e.closest('.leaving, .closing'));
    return {
      tog: q(TOG).map(isOn), num: q(NUM).map(e => e.textContent),
      gl: q(GLIDE).map(c => { const on = [...c.children].filter(x => x.classList.contains('on')); return { n: c.children.length, r: on.length === 1 ? relRect(on[0], c) : null }; }),
      sl: q('.hscroll, .chips').map(c => c.scrollLeft),
    };
  }
  function animate(root, b) {
    if (!b) return;
    const q = sel => [...root.querySelectorAll(sel)].filter(e => !e.closest('.leaving, .closing'));
    const sc = q('.hscroll, .chips'); if (sc.length === b.sl.length) sc.forEach((c, i) => { c.scrollLeft = b.sl[i]; });
    const t = q(TOG); if (t.length === b.tog.length) t.forEach((e, i) => { if (isOn(e) !== b.tog[i]) { e.classList.add('flip'); setTimeout(() => e.classList.remove('flip'), 450); } });
    const n = q(NUM); if (n.length === b.num.length) n.forEach((e, i) => { if (e.textContent !== b.num[i]) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } });
    const g = q(GLIDE); if (g.length !== b.gl.length) return;
    g.forEach((c, i) => {
      const o = b.gl[i], on = [...c.children].filter(x => x.classList.contains('on'));
      if (!o.r || on.length !== 1 || c.children.length !== o.n) return;
      const nr = relRect(on[0], c);
      if (Math.abs(nr.x - o.r.x) < 1 && Math.abs(nr.y - o.r.y) < 1) return;
      const cs = getComputedStyle(on[0]);
      if (getComputedStyle(c).position === 'static') c.style.position = 'relative';
      const gl = document.createElement('i'); gl.className = 'glide';
      Object.assign(gl.style, { left: o.r.x + 'px', top: o.r.y + 'px', width: o.r.w + 'px', height: o.r.h + 'px', background: cs.backgroundColor, borderRadius: cs.borderRadius });
      c.classList.add('gliding'); on[0].classList.add('glide-target'); c.prepend(gl);
      requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(gl.style, { left: nr.x + 'px', top: nr.y + 'px', width: nr.w + 'px', height: nr.h + 'px' })));
      setTimeout(() => { gl.remove(); c.classList.remove('gliding'); on[0].classList.remove('glide-target'); }, 380);
    });
  }
  /* Шторка: плавно ховаємо, а при оновленні вмісту не «вистрибує» знову */
  function overlayOld() {
    const ov = document.getElementById('overlay');
    const sh = ov && ov.querySelector('.sheet:not(.closing)');
    return sh ? { v: sh.dataset.v, sheet: sh, scrim: ov.querySelector('.scrim:not(.closing)'), top: sh.scrollTop } : null;
  }
  /* Назва бренду завжди «Mr.Grill», навіть у заголовках, які CSS пише великими літерами */
  function brandCase(root) {
    if (!root || !root.textContent.includes('Mr.Grill')) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.includes('Mr.Grill') && !n.parentElement.closest('.brand-n') ? 1 : 2 });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    list.forEach(n => {
      const tt = getComputedStyle(n.parentElement).textTransform;
      if (tt === 'none') return;
      const frag = document.createDocumentFragment();
      n.nodeValue.split('Mr.Grill').forEach((part, i) => { if (i) { const b = document.createElement('span'); b.className = 'brand-n'; b.textContent = 'Mr.Grill'; frag.appendChild(b); } if (part) frag.appendChild(document.createTextNode(part)); });
      n.replaceWith(frag);
    });
  }
  function renderOverlay(old) {
    let ov = document.getElementById('overlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'overlay'; $app.appendChild(ov); }
    if (old === undefined) old = overlayOld();
    const before = old && U.sheet && old.v === U.sheet.v ? snap(ov) : null;
    ov.innerHTML = sheetHTML() + (U.toast ? `<div class="toast lglass"><i class="toast-ic">${ic('check', 'sm')}</i><span>${esc(U.toast.text)}</span>${U.toast.undo ? '<button data-a="undo">Повернути</button>' : ''}</div>` : '');
    const sh = ov.querySelector('.sheet');
    brandCase(ov);
    if (sh) sh.dataset.v = U.sheet.v;
    if (old && sh && old.v === U.sheet.v) { sh.classList.add('stay'); ov.querySelector('.scrim').classList.add('stay'); sh.scrollTop = old.top; animate(ov, before); }
    else if (old && !sh) {
      [old.scrim, old.sheet].forEach(e => { if (e) { e.classList.add('closing'); ov.prepend(e); } });
      if (old.sheet) old.sheet.scrollTop = old.top;
      setTimeout(() => ov.querySelectorAll('.closing').forEach(e => e.remove()), 260);
    }
  }

  /* ---------- Підказки першого запуску: затемнення + пояснення блоку ---------- */
  const TOURS = {
    home: () => [
      { sel: '.home-head > button:first-child', t: $app.querySelector('.home-head [data-v="coShop"]') ? 'Торгова точка' : 'Місто доставки',
        d: $app.querySelector('.home-head [data-v="coShop"]') ? 'Оберіть, на яку точку везти замовлення. Від неї залежать графік і умови доставки, змінити можна будь-коли.' : 'Оберіть місто, і ми покажемо, коли зможемо привезти замовлення.' },
      { sel: '.restock', t: 'Час поповнити запаси',
        d: isHome() ? 'Коли від останнього замовлення минає тиждень, нагадаємо про нього тут. «Повторити» покладе ті самі товари в кошик одним натиском.' : 'Коли від останнього замовлення минає тиждень, нагадаємо про нього тут. «Повторити» покладе ті самі товари в кошик, а «Регулярно» налаштує автоматичне нагадування за графіком.' },
      { sel: '.hscroll .pcard', t: 'Картка товару', d: 'Ціна в кружечку вказана за одну штуку. Під назвою розміри: D — діаметр, L — довжина, далі вага упаковки. Сердечко додає товар в «Обране».' },
      { sel: '.tabbar [data-r="menu"]', t: 'Розділ «Ще»', d: 'Доставка й оплата, акції, звʼязок з менеджером і відповіді на часті питання.', pad: 2 },
    ],
    catalog: () => [
      { sel: '[data-r="cat/last"]', t: 'Останній шанс', d: 'Товари, які скоро виводимо з асортименту. Поки є залишки, їх можна замовити, часто зі знижкою.' },
    ],
    cart: () => [
      { sel: '.selrow', t: 'Вибір товарів', d: 'Оформлюються лише відмічені товари. Зніміть позначку, і товар залишиться в кошику на потім.' },
      { sel: '.cart-total', t: 'Мінімальне замовлення', d: cartTotals().sum >= MIN_ORDER ? 'Мінімальна сума замовлення — 1 500 ₴. Смужка показує, скільки до неї лишилось. Зараз вона заповнена, тож доставка безкоштовна.' : 'Мінімальна сума замовлення — 1 500 ₴. Смужка показує, скільки ще лишилось. Щойно вона заповниться, доставка буде безкоштовною.' },
    ],
    product: () => [
      { sel: '.tour-pack', t: 'Фасовка', d: 'Оберіть, як купувати: поштучно чи цілим ящиком. Сума на кнопці «Купити» перерахується автоматично.' },
    ],
  };
  function tourCheck(name) {
    clearTimeout(U.tourT);
    if (U.tour && U.tour.k !== name) U.tour = null;
    if (U.tour) return drawCoach();
    const sc = $app.querySelector(':scope > .screen');
    if (!TOURS[name] || (S.tours || {})[name] || U.sheet || !sc || sc.classList.contains('sk-screen')) return removeCoach();
    U.tourT = setTimeout(() => {
      if (parts()[0] !== name || U.sheet || U.tour) return;
      const steps = TOURS[name]().filter(st => $app.querySelector(st.sel));
      if (!steps.length) return;
      U.tour = { k: name, i: 0, steps };
      drawCoach();
    }, 700);
  }
  function removeCoach() { const c = $app.querySelector(':scope > .coach'); if (c) { c.classList.add('cm-out'); setTimeout(() => c.remove(), 250); } }
  function drawCoach() {
    const T = U.tour, st = T && T.steps[T.i];
    const el = st && $app.querySelector(st.sel);
    if (!el) { if (T && T.i < T.steps.length - 1) { T.i++; return drawCoach(); } return tourEnd(); }
    const sc = $app.querySelector(':scope > .screen');
    if (sc && sc.contains(el)) { /* прокручуємо, щоб блок був у верхній третині екрана */
      const k = $app.getBoundingClientRect().width / $app.offsetWidth;
      sc.scrollTop += (el.getBoundingClientRect().top - sc.getBoundingClientRect().top) / k - 150;
    }
    const a = $app.getBoundingClientRect(), k = a.width / $app.offsetWidth, r = el.getBoundingClientRect();
    const pad = st.pad != null ? st.pad : 6, W = $app.offsetWidth, H = $app.offsetHeight;
    /* рамка не виходить за краї екрана: широкі блоки підсвічуються з відступом 8px */
    const x0 = Math.max(8, (r.left - a.left) / k - pad), x1 = Math.min(W - 8, (r.right - a.left) / k + pad);
    const y0 = Math.max(8, (r.top - a.top) / k - pad), y1 = Math.min(H - 8, (r.bottom - a.top) / k + pad);
    const x = x0, y = y0, w = x1 - x0, h = y1 - y0;
    const rad = (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 16) + pad;
    let c = $app.querySelector(':scope > .coach');
    if (!c) { c = document.createElement('div'); c.className = 'coach'; c.innerHTML = '<div class="cm-hole"></div><div class="cm-tip"></div>'; $app.appendChild(c); }
    const hole = c.querySelector('.cm-hole'), tip = c.querySelector('.cm-tip');
    Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: Math.min(rad, h / 2) + 'px' });
    const last = T.i === T.steps.length - 1, below = H - (y + h) > 230 || y < 230;
    tip.className = 'cm-tip ' + (below ? 'below' : 'above');
    tip.style.top = below ? (y + h + 14) + 'px' : ''; tip.style.bottom = below ? '' : (H - y + 14) + 'px';
    tip.style.setProperty('--ax', Math.max(28, Math.min(W - 60, x + w / 2 - 16)) + 'px');
    tip.innerHTML = `<i class="cm-arrow"></i>${T.steps.length > 1 ? `<span class="cm-step">${T.i + 1} з ${T.steps.length}</span>` : ''}<b>${st.t}</b><p>${st.d}</p>
      <div class="cm-foot">${last ? '<span></span>' : '<button class="link" data-a="tourEnd">Пропустити</button>'}<button class="btn btn-red btn-sm" data-a="tourNext">${last ? 'Зрозуміло' : 'Далі'}</button></div>`;
    tip.classList.remove('cm-pop'); void tip.offsetWidth; tip.classList.add('cm-pop');
  }
  function tourEnd() { if (U.tour) { S.tours = Object.assign({}, S.tours, { [U.tour.k]: true }); save(); } U.tour = null; removeCoach(); }

  function render(fresh) {
    const name = parts()[0];
    const fn = SCREENS[name] || scrHome;
    const prev = $app.querySelector(':scope > .screen');
    const keepScroll = !fresh && prev && prev.dataset.r === route() ? prev.scrollTop : (U.scroll[U.stack.length + ':' + route()] || 0);
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.in : null;
    const kind = U.anim, push = kind === 'in' || kind === 'back';
    const same = prev && prev.dataset.r === route() && !push;
    const before = same ? snap($app) : null;
    const oldOv = overlayOld();
    let leaving = null;
    if (push && prev) {
      leaving = document.createElement('div'); leaving.className = 'leaving ' + kind;
      const top = prev.scrollTop, oldTb = $app.querySelector('.tabbar');
      leaving.appendChild(prev); if (oldTb) leaving.appendChild(oldTb);
      prev.scrollTop = top;
    }
    $app.querySelectorAll('.leaving').forEach(e => e.remove());
    const fabOn = !NO_TABS.includes(name) && !['home', 'cart'].includes(name) && (!['profile', 'menu'].includes(name) || cartLines() > 0);
    const fab = fabOn ? `<button class="cfab${U.fabOn ? '' : ' fab-in'}" data-a="tab" data-r="cart" aria-label="Кошик${cartLines() ? ', товарів: ' + cartLines() : ''}">${cartLines() && cartTotals().sum < MIN_ORDER ? `<i class="cfab-ring" style="--p:${Math.min(100, cartTotals().sum / MIN_ORDER * 100)}"></i>` : ''}<span class="cfab-ic">${ic('cart')}${cartLines() ? `<em>${cartLines()}</em>` : ''}</span><span class="cfab-t">Кошик</span></button>` : '';
    const dbarOn = !NO_TABS.includes(name) && name !== 'cart' && cartLines() > 0;
    U.fabOn = fabOn;
    const stripOn = false && fabOn && cartLines() > 0 && (U.stripUntil || 0) > Date.now(); /* плашка показується кілька секунд після додавання товару */
    let strip = '';
    if (stripOn) {
      const sum = cartTotals().sum, left = Math.max(0, MIN_ORDER - sum);
      const key = left ? 'min' : 'done';
      strip = `<button class="cstrip lglass${left ? '' : ' done'}${U.stripKey === key ? '' : ' cs-in'}" data-a="tab" data-r="cart">${left
        ? `<span class="cs-ring" style="--p:${Math.min(100, sum / MIN_ORDER * 100)}"></span><span class="cs-t"><b>Ще ${money(left)} ₴</b> до мінімального замовлення</span>`
        : `<i class="toast-ic">${ic('check', 'sm')}</i><span class="cs-t">Безкоштовна доставка від Mr.Grill</span>${ic('truck', 'sm')}`}</button>`;
    }
    U.stripKey = stripOn ? (cartTotals().sum >= MIN_ORDER ? 'done' : 'min') : null;
    clearTimeout(U.stripT);
    if (stripOn) U.stripT = setTimeout(() => { const el = $app.querySelector(':scope > .cstrip'); if (el) { el.classList.add('cs-out'); setTimeout(() => el.remove(), 320); } U.stripKey = null; }, U.stripUntil - Date.now());
    const r0 = route(), needData = SKEL.includes(name);
    let body;
    if (needData && U.offline && !U.loaded[r0]) body = scrOffline();
    else if (needData && !U.loaded[r0]) {
      body = skeleton(name);
      clearTimeout(U.skT);
      U.skT = setTimeout(() => { U.loaded[r0] = true; if (route() === r0) { U.justLoaded = true; render(); } }, 750);
    } else body = fn();
    if (U.offline && needData && U.loaded[r0]) body = body.replace(/(<div class="screen[^>]*>)/, `$1<div class="net-bar">${NET_IC}<span>Немає інтернету — показуємо збережені дані</span></div>`);
    $app.innerHTML = body + (NO_TABS.includes(name) ? '' : tabbar()) + (dbarOn ? dbar() : fab) + grFab(name, fabOn, dbarOn) + strip + '<div id="overlay"></div>';
    if (leaving) {
      const scr = leaving.querySelector('.screen'), top = scr.scrollTop;
      if (kind === 'in') $app.prepend(leaving); else $app.insertBefore(leaving, $app.querySelector('#overlay'));
      scr.scrollTop = top;
      setTimeout(() => leaving.remove(), 420);
      const tbNew = $app.querySelector(':scope > .tabbar');
      if (tbNew && !leaving.querySelector('.tabbar')) tbNew.classList.add(kind === 'in' ? 'tb-in' : 'tb-back');
    }
    const sc = $app.querySelector(':scope > .screen');
    sc.dataset.r = route();
    if (!NO_TABS.includes(name)) sc.classList.add('with-tabs');
    else if (grOn(name) && name !== 'product') sc.classList.add('gr-room'); /* місце внизу, щоб останній блок не ховався за Гріллі */
    if (fresh || kind === 'back') sc.classList.add(kind === 'in' ? (prev ? 'anim-in' : 'anim-fade') : kind === 'back' ? 'anim-back' : 'anim-fade');
    if (U.justLoaded) { sc.classList.add('sk-in'); U.justLoaded = false; }
    U.anim = null;
    sc.scrollTop = keepScroll;
    const authLike = name === 'intro' || name === 'auth' || name === 'profile' || name === 'welcome' || name === 'feedback' || name === 'fb-ok' || name.startsWith('recover') || name === 'reg-ok' || (name === 'cart' && !cartLines()) || (name === 'shops' && !S.shops.length && !isHome()) || name === 'review-ok' || (name === 'reviews' && byId[parts()[1]] && !reviewsFor(byId[parts()[1]]).length);
    const fullBg = authLike || sc.classList.contains('auth') || sc.classList.contains('pglass'); /* градієнт тягнеться під статус-бар */
    $status.classList.toggle('clear', fullBg);
    $status.classList.toggle('on-dark', fullBg && themeNow() === 'dark');
    renderOverlay(oldOv);
    if (before) animate($app, before);
    const tb = $app.querySelector(':scope > .tabbar');
    if (tb) requestAnimationFrame(() => requestAnimationFrame(() => { const ind = tb.querySelector('.tb-ind'); if (ind) ind.style.setProperty('--x', `${tb.dataset.to * 100}%`); }));
    if (focused) { const el = $app.querySelector(`[data-in="${focused}"]`); if (el) { el.focus(); const v = el.value; try { el.setSelectionRange(v.length, v.length); } catch (e) { } } }
    if (name === 'feedback') fbSync();
    if (name === 'search' && fresh) { const q = document.getElementById('q'); if (q) setTimeout(() => q.focus({ preventScroll: true }), 50); }
    grPlace(); setTimeout(grPlace, 450);
    brandCase($app.querySelector(':scope > .screen'));
    tourCheck(name);
  }

  /* ---------- Завантаження, офлайн ---------- */
  const SKEL = ['catalog', 'cat', 'sets', 'orders', 'order', 'favs', 'notifs', 'product', 'invoices', 'reviews'];
  const NET_IC = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 18l.01 0"/><path d="M9.172 15.172a4 4 0 0 1 5.656 0"/><path d="M6.343 12.343a7.963 7.963 0 0 1 3.864 -2.14m4.163 .155a7.965 7.965 0 0 1 3.287 2"/><path d="M3.515 9.515a12 12 0 0 1 3.544 -2.455m3.101 -.92a12 12 0 0 1 10.325 3.374"/><path d="M3 3l18 18"/></svg>';
  function skeleton(name) {
    const bar = (w, h = 14, m = 10) => `<i class="sk" style="width:${w};height:${h}px;margin-top:${m}px"></i>`;
    const card = () => `<div class="sk-card"><i class="sk" style="height:150px;border-radius:18px"></i>${bar('80%')}${bar('50%', 12, 8)}${bar('100%', 40, 16)}</div>`;
    const row = () => `<div class="sk-row"><i class="sk" style="width:64px;height:64px;border-radius:20px;flex:none"></i><div style="flex:1">${bar('70%', 16, 4)}${bar('40%', 12, 10)}</div></div>`;
    const head = `<div class="topbar">${U.stack.length > 1 ? `<button class="icon-btn" data-a="back" aria-label="Назад">${ic('back')}</button>` : '<span style="width:40px"></span>'}<span></span><span style="width:40px"></span></div>`;
    const grid = `<div class="sk-grid">${card()}${card()}${card()}${card()}</div>`;
    const list = `<div class="pad">${row()}${row()}${row()}${row()}${row()}</div>`;
    const big = `<div class="pad"><i class="sk" style="height:300px;border-radius:28px;display:block"></i>${bar('75%', 22, 20)}${bar('40%', 14, 12)}${bar('100%', 52, 24)}</div>`;
    const inner = name === 'product' ? big : ['cat', 'sets', 'favs'].includes(name) ? `<div class="pad">${bar('55%', 28, 8)}</div>${grid}` : list;
    return `<div class="screen sk-screen" aria-busy="true" aria-label="Завантаження">${head}${inner}</div>`;
  }
  function scrOffline() {
    return `<div class="screen"><div class="topbar">${U.stack.length > 1 ? `<button class="icon-btn" data-a="back" aria-label="Назад">${ic('back')}</button>` : '<span></span>'}<span></span><span style="width:40px"></span></div>
      <div class="net-off"><div class="net-ill">${NET_IC}</div><h2>Немає зʼєднання з інтернетом</h2><p>Перевірте Wi-Fi або мобільний інтернет і спробуйте ще раз. Кошик і обране збережені на телефоні.</p>
        <button class="btn btn-red" data-a="netRetry">Спробувати ще раз</button><button class="btn btn-ghost" style="margin-top:10px" data-a="tab" data-r="cart">Перейти до кошика</button></div></div>`;
  }
  window.addEventListener('offline', () => { U.offline = true; render(); });
  window.addEventListener('online', () => { U.offline = false; render(); });

  /* ---------------- Кошик: дії ---------------- */
  /* Заміна відсутнього товару: прибираємо його з кошика й повертаємося в кошик */
  function swapDone(newKey) {
    const sw = U.swap;
    if (!sw) return false;
    U.swap = null;
    delete S.cart[sw.key]; if (S.sel) delete S.sel[sw.key]; if (S.rep) delete S.rep[sw.key]; save();
    const nm = byId[String(newKey).split('|')[0]].name;
    U.stack = ['cart']; U.anim = 'back'; render();
    toast(`«${byId[sw.id].name}» замінено на «${nm}»`);
    return true;
  }
  function addToCart(id, n = 1) {
    U.stripUntil = Date.now() + 4000;
    const k = keyOf(id);
    S.cart[k] = (S.cart[k] || 0) + n;
    if (S.cart[k] <= 0) { delete S.cart[k]; delete S.sel[k]; }
    save();
  }

  /* ---------------- Дії ---------------- */
  const getPath = path => path.split('.').reduce((o, k) => (o ? o[k] : undefined), U);
  const setPath = (path, val) => { const k = path.split('.'); let o = U; while (k.length > 1) o = o[k.shift()]; o[k[0]] = val; };
  const A = {
    back, go: el => go(el.dataset.r), tab: el => tab(el.dataset.r), replaceTo: el => replace(el.dataset.r),
    toggleTheme() { S.theme = themeNow() === 'dark' ? 'light' : 'dark'; save(); applyTheme(); render(); },
    pickTheme(el) { S.theme = el.dataset.v; save(); applyTheme(); U.sheet = null; render(); },
    sheet(el) { U.sheet = { v: el.dataset.v, id: el.dataset.id }; renderOverlay(); },
    closeSheet() { U.sheet = null; render(); },
    grOpen() { clearTimeout(U.grIdleT); grTipHide(); grOpen(); },
    grTipOff() { U.grTipOff = true; grTipHide(); },
    grDemo() { U.gr.demo = ((U.gr.demo || 0) + 1) % GR_EMOS.length; renderOverlay(); },
    grAsk(el) { grAsk(el.dataset.v); },
    grGo(el) { U.sheet = null; const r = el.dataset.r; if (['cart', 'catalog'].includes(r)) tab(r); else go(r); },
    grAdd(el) { const p = byId[el.dataset.id]; addToCart(p.id); U.gr.emo = 'love'; U.gr.msgs.push({ from: 'bot', emo: 'love', t: `Додав «${esc(p.name)}» у кошик.`, links: [['Перейти до кошика', 'cart']], chips: ['Підібрати продукцію'] }); renderOverlay(); grScroll(); },
    pickCity(el) { if (U.sheet.v === 'city') { S.city = el.dataset.v; save(); } else U.auth.reg.city = el.dataset.v; U.sheet = null; render(); },
    pickSort(el) { U.sort = el.dataset.v; U.sheet = null; render(); },
    fToggle(el) { U[el.dataset.v] = !U[el.dataset.v]; render(); renderOverlay(); },
    clearFilters() { U.fNew = U.fSale = false; U.sub = ''; U.subFor = route(); U.sheet = null; render(); },
    sub(el) { U.sub = el.dataset.v; U.subFor = route(); render(); },
    priceOpen() { U.sheet = { v: 'price', city: S.city || 'Київ' }; renderOverlay(); },
    priceCity(el) { U.sheet.city = el.dataset.v; renderOverlay(); },
    priceGet() { U.priceCity = U.sheet.city; U.sheet = null; go('price'); toast(`Прайс-лист для міста ${U.priceCity} готовий`); },
    pricePrint() { window.print(); },
    dlvTab(el) { U.dlvTab = el.dataset.v; render(); },
    catOpen(el) { U.open = U.open === el.dataset.id ? '' : el.dataset.id; render(); },
    fav(el) { const id = el.dataset.id; const i = S.favs.indexOf(id); if (i >= 0) { S.favs.splice(i, 1); toast('Прибрано з обраного'); } else { S.favs.push(id); toast('Додано в обране'); } save(); render(); },
    swap(el) {
      const k = el.dataset.id, p = byId[k.split('|')[0]];
      const inSub = p.sub && D.PRODUCTS.some(x => x.cat === p.cat && x.sub === p.sub && x.id !== p.id && !x.out);
      U.swap = { key: k, id: p.id, cat: p.cat };
      go(`cat/${p.cat}${inSub ? '/' + encodeURIComponent(p.sub) : ''}`);
    },
    ordSt(el) { U.ordSt = el.dataset.v; render(); },
    swapCancel() { U.swap = null; render(); },
    npOpen() { const c = U.co.np; U.np = Object.assign({ city: S.city || 'Київ', type: 'branch', point: null, street: '', house: '', flat: '' }, c ? JSON.parse(JSON.stringify(c)) : {}, { step: 'main', q: '' }); U.sheet = { v: 'np' }; renderOverlay(); },
    npStep(el) { U.np.step = el.dataset.v; U.np.q = ''; renderOverlay(); },
    npCity(el) { if (U.np.city !== el.dataset.v) U.np.point = null; U.np.city = el.dataset.v; U.np.step = 'main'; renderOverlay(); },
    npType(el) { if (U.np.type !== el.dataset.v) U.np.point = null; U.np.type = el.dataset.v; renderOverlay(); },
    npPoint(el) { U.np.point = npPoints(U.np.city, U.np.type)[Number(el.dataset.v)]; U.np.step = 'main'; renderOverlay(); },
    npSave() { const n = U.np; if (!npOk(n)) return; U.co.np = { city: n.city, type: n.type, point: n.point, street: n.street.trim(), house: n.house.trim(), flat: n.flat.trim() }; U.sheet = null; render(); toast('Адресу Нової пошти збережено'); },
    add(el) { const p = byId[el.dataset.id.split('|')[0]]; if (p && packsOf(p).length > 1) { U.sheet = { v: 'buy', id: p.id, pack: 0, qty: 1 }; return renderOverlay(); } addToCart(el.dataset.id); if (swapDone(el.dataset.id)) return; render(); toast('Додано в кошик'); },
    notify(el) {
      const id = el.dataset.id, w = (S.watch || {})[id];
      U.sheet = w ? { v: 'notify', id, push: w.push, mail: w.mail, email: w.email } : { v: 'notify', id, push: true, mail: false, email: (S.user && S.user.email) || '' };
      renderOverlay();
    },
    ntTog(el) { const s = U.sheet, f = document.getElementById('nt-email'); if (f) s.email = f.value; s[el.dataset.v] = !s[el.dataset.v]; s.err = ''; renderOverlay(); },
    ntSave() {
      const s = U.sheet, f = document.getElementById('nt-email'); if (f) s.email = f.value.trim();
      if (s.mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email || '')) { s.err = 'Вкажіть правильну пошту'; return renderOverlay(); }
      S.watch = S.watch || {}; S.watch[s.id] = { push: s.push, mail: s.mail, email: s.mail ? s.email : '' }; save();
      U.sheet = null; render();
      toast(s.push && s.mail ? 'Повідомимо в застосунку і на пошту' : s.mail ? 'Надішлемо лист, коли товар зʼявиться' : 'Повідомимо, коли товар зʼявиться');
    },
    ntOff() { const id = U.sheet.id; delete S.watch[id]; save(); U.sheet = null; render(); toast('Не будемо повідомляти'); },
    buyPack(el) { U.sheet.pack = Number(el.dataset.v); renderOverlay(); },
    buyQty(el) { U.sheet.qty = Math.max(1, U.sheet.qty + Number(el.dataset.v)); renderOverlay(); },
    buySheet() { const s = U.sheet; addToCart(s.id + '|' + s.pack, s.qty); U.sheet = null; if (swapDone(s.id)) return; render(); toast('Додано в кошик'); },
    inc(el) { addToCart(el.dataset.id); render(); },
    dec(el) {
      const k = keyOf(el.dataset.id), q = S.cart[k];
      addToCart(k, -1); render();
      if (q === 1) { U.undo = { [k]: 1 }; toast('Товар прибрано з кошика', true); }
    },
    delLine(el) { const k = el.dataset.id; U.undo = { [k]: S.cart[k] }; delete S.cart[k]; delete S.sel[k]; if (S.rep) delete S.rep[k]; save(); render(); toast('Товар прибрано з кошика', true); },
    setTag(el) { U.setTag = el.dataset.v; U.setMore = false; render(); },
    setMore() { U.setMore = true; render(); },
    setSz(el) { const p = byId[parts()[1]], c = cfgOf(p), n = Number(el.dataset.v), k = MULT[n] / MULT[c.size]; c.q = c.q.map(q => Math.max(0, Math.round(q * k))); c.size = n; save(); render(); },
    setCq(el) { const p = byId[parts()[1]], c = cfgOf(p), i = Number(el.dataset.v), x = compsOf(p)[i]; c.q[i] = Math.max(x.base ? 1 : 0, c.q[i] + Number(el.dataset.d)); if (!x.base && !c.q[i]) c.on[i] = false; save(); render(); },
    setTog(el) { const p = byId[parts()[1]], c = cfgOf(p), i = Number(el.dataset.v); c.on[i] = !c.on[i]; if (c.on[i] && !c.q[i]) c.q[i] = MULT[c.size]; save(); render(); },
    setPick(el) { U.sheet.size = Number(el.dataset.v); renderOverlay(); },
    setAdd(el) { const id = el.dataset.id, size = Number(el.dataset.size || 0), n = U.sheet ? 1 : (U.pv && U.pv.id === id ? U.pv.qty : 1); addToCart(id + '|' + size, n); if (U.pv) U.pv.qty = 1; U.sheet = null; render(); toast('Набір додано в кошик'); },
    setEdit(el) { const id = el.dataset.id, c = cfgOf(byId[id]), n = U.sheet.size; if (n !== c.size) { const k = MULT[n] / MULT[c.size]; c.q = c.q.map(q => Math.round(q * k)); c.size = n; save(); } go('product/' + id); },
    timeOpen(el) { const [h, m] = (getPath(el.dataset.k) || '08:00').split(':'); U.sheet = { v: 'time', k: el.dataset.k, t: el.dataset.t, h: Number(h), m: Number(m) }; renderOverlay(); setTimeout(timeScrollInit, 30); },
    timeSet(el) { const col = el.closest('.tp-col'); col.scrollTo({ top: el.offsetTop - col.clientHeight / 2 + TP_ROW / 2, behavior: 'smooth' }); },
    timeOk() { const s0 = U.sheet; setPath(s0.k, `${String(s0.h).padStart(2, '0')}:${String(s0.m).padStart(2, '0')}`); U.sheet = null; render(); },
    faceid() { S.faceid = !S.faceid; save(); render(); toast(S.faceid ? 'Вхід за Face ID увімкнено' : 'Вхід за Face ID вимкнено'); },
    cardDel(el) { const c = S.cards.find(x => x.id === el.dataset.id); U.sheet = { v: 'cardDel', id: c.id, t: `${BRANDS[c.brand]} •••• ${c.last4}` }; renderOverlay(); },
    cardDelOk() { const id = U.sheet.id; S.cards = S.cards.filter(x => x.id !== id); if (S.cards.length && !S.cards.some(x => x.main)) S.cards[0].main = true; save(); U.sheet = null; render(); toast('Картку видалено'); },
    cardMain(el) { S.cards.forEach(x => { x.main = x.id === el.dataset.id; }); save(); render(); toast('Основну картку змінено'); },
    cardMainNew() { U.card.main = !U.card.main; render(); },
    sendBug() { const t = document.querySelector('#bugText'); if (!t || !t.value.trim()) return toast('Опишіть, що сталося'); U.sheet = null; render(); toast('Дякуємо! Ми розберемося'); },
    passSave() { const a = document.querySelector('#pw1'), b = document.querySelector('#pw2'); if (!a.value || pwRules(b.value).some(x => !x[0])) return toast('Новий пароль: 8+ символів, цифра і велика літера'); U.sheet = null; render(); toast('Пароль змінено'); },
    delAccOk() { S.user = null; S.cards = []; save(); U.sheet = null; A.toLogin(); toast('Акаунт видалено'); },
    revNotify() { U.rev.notify = !U.rev.notify; render(); },
    revPhotoDel(el) { U.rev.photos[Number(el.dataset.v)] = null; render(); },
    revBack(el) { const id = el.dataset.id; U.stack.pop(); while (U.stack.length > 1 && !route().startsWith('product/' + id)) U.stack.pop(); if (!route().startsWith('product/')) U.stack.push('product/' + id); U.anim = 'back'; render(true); },
    revMore(el) { U.revOpen = U.revOpen || {}; U.revOpen[el.dataset.v] = !U.revOpen[el.dataset.v]; render(); },
    writeReview(el) { const id = el.dataset.id; if (!S.user) { U.sheet = { v: 'needLogin' }; renderOverlay(); return; } if (!boughtIt(id)) return toast('Відгуки можуть лишати користувачі, які придбали цей товар'); go('review/' + id); },
    pv(el) { U.pv[el.dataset.k] = Number(el.dataset.v); render(); },
    pvQty(el) { U.pv.qty = Math.max(1, U.pv.qty + Number(el.dataset.v)); render(); },
    buyPd() { const v = U.pv; addToCart(v.id + '|' + v.pack, v.qty); U.pv.qty = 1; render(); toast('Додано в кошик'); },
    scrollTo(el) { const t = $app.querySelector('#sec-' + el.dataset.v), sc = $app.querySelector(':scope > .screen'); if (t) sc.scrollTo({ top: t.offsetTop - 70, behavior: 'smooth' }); },
    undo() { Object.entries(U.undo || {}).forEach(([id, q]) => addToCart(id, q)); U.undo = null; U.toast = null; render(); },
    sel(el) { const id = el.dataset.id; S.sel[id] = S.sel[id] === false; save(); render(); },
    selAll() { const T = cartTotals(); const all = T.sel.length === T.lines.length - T.outs.length; T.lines.filter(l => !oos(l)).forEach(l => { S.sel[l.key] = !all; }); save(); render(); },
    delSel() { const T = cartTotals(); U.undo = {}; T.selIds.forEach(id => { U.undo[id] = S.cart[id]; delete S.cart[id]; delete S.sel[id]; }); save(); render(); toast(`Видалено: ${T.selIds.length}`, true); },
    checkout() { if (!S.user) { U.sheet = { v: 'needLogin' }; renderOverlay(); return; } go('checkout'); },
    netRetry(el) { el.classList.add('busy'); el.disabled = true; setTimeout(() => { if (U.offline) { el.classList.remove('busy'); el.disabled = false; toast('Досі немає зʼєднання'); } else render(); }, 900); },
    demoOffline() { U.offline = !U.offline; if (U.offline) U.loaded = { home: true }; render(); toast(U.offline ? 'Демо: інтернет вимкнено' : 'Демо: інтернет є'); },
    orderRetry() { U.sheet = null; renderOverlay(); const f = $app.querySelector('form[data-f="checkout"]'); if (f) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); },
    scanDemo() { U.sheet = null; const p = D.PRODUCTS.find(x => x.code) || D.PRODUCTS[0]; toast('Штрихкод розпізнано'); go('product/' + p.id); },
    promoApply() { const c = U.co, code = (c.promo || '').trim().toUpperCase(); if (PROMOS[code]) { c.promoOk = code; c.promoErr = ''; toast(`Знижка ${PROMOS[code]}% застосована`); } else c.promoErr = 'Такого промокоду немає або він уже не діє'; render(); },
    promoDrop() { U.co.promoOk = ''; U.co.promo = ''; render(); },
    coPick(el) { const k = el.dataset.k; if (k === 'shop' && U.co.shop !== el.dataset.v) U.co.day = -1; U.co[k] = k === 'day' ? Number(el.dataset.v) : el.dataset.v; U.sheet = null; render(); },
    coSet(el) { const k = el.dataset.k; U.co[k] = k === 'day' || k === 'slot' ? Number(el.dataset.v) : el.dataset.v; render(); },
    tabSet(el) { U.tab = el.dataset.v; render(); },
    openSearch() { U.q = ''; go('search/home'); },
    shClose() { if (U.q) { U.q = ''; render(); const q = document.getElementById('q'); q && q.focus(); } else back(); },
    setQ(el) { U.q = el.dataset.v; render(); const q = document.getElementById('q'); q && q.focus(); },
    clearRecent() { S.recent = []; save(); render(); },
    openResult(el) { const q = U.q.trim(); if (q) { S.recent = [q].concat(S.recent.filter(r => r !== q)).slice(0, 10); save(); } go(el.dataset.r); },
    ordTab(el) { U.ordTab = el.dataset.v; render(); },
    fbCall() { if (!fbPhoneOk()) return; U.stack.push('fb-ok/call'); U.anim = 'in'; render(true); },
    fbMail() { if (!fbMailOk()) return; U.fb.text = ''; U.stack.push('fb-ok/mail'); U.anim = 'in'; render(true); },
    ordClear() { U.ordShop = ''; U.ordFrom = ''; U.ordTo = ''; render(); },
    pickOrdShop(el) { U.ordShop = el.dataset.v; U.sheet = null; render(); },
    restockHide(el) { U.restockHide = el.dataset.id; render(); }, /* ховаємо лише до перезапуску */
    regSet(el) { U.sheet[el.dataset.k] = Number(el.dataset.v); renderOverlay(); },
    regSave() { const sh = U.sheet, o = S.orders.find(x => x.id === sh.id); S.regular.push({ id: 'r' + Date.now(), from: o.id, shop: o.shop, day: sh.day, freq: sh.freq, on: true }); save(); U.sheet = null; render(); toast(`Готово: ${FREQ[sh.freq].toLowerCase()}, ${WD[sh.day].toLowerCase()}`); },
    regToggle(el) { const r = S.regular.find(x => x.id === el.dataset.id); r.on = !r.on; save(); render(); },
    regDel(el) { S.regular = S.regular.filter(x => x.id !== el.dataset.id); save(); render(); toast('Регулярне замовлення видалено'); },
    ordF() { U.ordF = !U.ordF; render(); },
    cancelReason(el) { U.sheet.reason = Number(el.dataset.v); renderOverlay(); },
    cancelOrder(el) { const o = S.orders.find(x => x.id === el.dataset.id); o.status = 'cancel'; o.when = '—'; save(); U.sheet = null; render(); toast('Замовлення скасоване'); },
    repeat(el) { const o = S.orders.find(x => x.id === el.dataset.id); S.rep = S.rep || {}; o.items.forEach(([id, q]) => { if (!byId[id] || byId[id].isGift) return; addToCart(id + '|0', Math.max(1, Math.round(q / packsOf(byId[id])[0].n))); if (byId[id].out) S.rep[id + '|0'] = true; }); save(); const n = o.items.filter(([id]) => byId[id] && byId[id].out).length; toast(n ? `Додано в кошик. ${n} ${plural(n, 'товар', 'товари', 'товарів')} немає в наявності` : 'Товари додано в кошик'); tab('cart'); },
    payOrder(el) { const id = el.dataset.id; U.sheet = null; render(); toast('Переходимо до WayForPay…'); setTimeout(() => { S.paid.push(id); save(); render(); toast('Оплата пройшла успішно'); }, 1400); },
    download(el) {
      const o = S.orders.find(x => x.id === el.dataset.id);
      const lines = [`Рахунок № ${o.id} від ${fmtDate(o.date)}`, 'Постачальник: Mr.Grill (Premier Food)', ''].concat(o.items.map(([id, q]) => `${byId[id].name} — ${q} ${byId[id].unit} × ${money(byId[id].price)} ₴ = ${money(byId[id].price * q)} ₴`), ['', `Разом: ${money(orderTotal(o))} ₴`]);
      U.sheet = { v: 'invoice', id: o.id, text: ['Отримувач: ТОВ «Премʼєр Фуд»', 'IBAN: UA00 0000 0000 0000 0000 0000 000', 'Призначення: оплата за рахунком № ' + o.id, ''].concat(lines).join('\n') }; renderOverlay();
    },
    saveInvoice(el) { const id = U.sheet.id; el.classList.add('busy'); setTimeout(() => { U.sheet = null; renderOverlay(); toast(`Рахунок_${id}.pdf збережено у «Файли»`); }, 900); },
    rcptDel(el) { delete S.receipts[el.dataset.id]; save(); render(); },
    copyInvoice() { const t = U.sheet.text; U.sheet = null; renderOverlay(); Promise.resolve().then(() => navigator.clipboard.writeText(t)).then(() => toast('Рахунок скопійовано'), () => toast('Не вдалося скопіювати')); },
    faqCat(el) { U.faqCat = el.dataset.v; U.faqOpen = -1; render(); },
    faqOpen(el) { const i = Number(el.dataset.v); U.faqOpen = U.faqOpen === i ? -1 : i; render(); },
    faqVote(el) { U.faqVote[el.dataset.v] = 1; render(); },
    notif(el) { const id = Number(el.dataset.id); if (!S.read.includes(id)) S.read.push(id); save(); if (el.dataset.type === 'order') go('order/00053431'); else if (el.dataset.type === 'promo') go('cat/sale'); else go('cat/new'); },
    readAll() { D.NOTIFS.forEach(n => S.read.includes(n.id) || S.read.push(n.id)); save(); render(); },
    push() { S.push = !S.push; save(); render(); },
    star(el) { U.rev.stars = Number(el.dataset.v); render(); },
    delShop(el) { S.shops = S.shops.filter(s => s.id !== el.dataset.id); save(); U.shopForm = null; back(); toast(isHome() ? 'Адресу видалено' : 'Точку видалено'); },
    shopSel(el) { U.shopSel = el.dataset.id; render(); },
    orderDay(el) { U.orderDay = Number(el.dataset.v); render(); },
    shopDay(el) { const i = Number(el.dataset.v); U.shopForm.days[i] = U.shopForm.days[i] ? 0 : 1; render(); },
    pickFormat(el) { U.shopForm.format = el.dataset.v; delete U.shopForm.err.format; back(); },
    authTab(el) { U.auth.tab = el.dataset.v; U.auth.err = {}; render(); },
    authShow() { U.auth.show = !U.auth.show; render(); },
    regAgree() { U.auth.reg.agree = !U.auth.reg.agree; render(); },
    recShow() { U.rec.show = !U.rec.show; render(); },
    resend() { toast('Код надіслано повторно'); },
    guest() { tab('home'); },
    pickMode(el) { U.pick = el.dataset.v; render(); },
    modeGo() { const m = U.pick || S.mode; if (!m) return; S.mode = m; applyMode(); U.pick = null; U.hero = 0; U.tabFrom = null; if (S.user) { tab('home'); toast(m === 'home' ? 'Режим «Для дому»' : 'Режим «Для бізнесу»'); } else { U.auth.tab = 'in'; U.stack = ['auth']; U.anim = 'in'; render(true); } },
    introNext() { U.intro = (U.intro || 0) + 1; render(); },
    introDone() { S.introSeen = true; save(); U.intro = 0; U.stack = [S.user ? 'home' : S.mode ? 'auth' : 'welcome']; U.anim = 'in'; render(true); },
    tourNext() { U.tour.i++; drawCoach(); },
    tourEnd() { tourEnd(); },
    introShow() { S.tours = {}; save(); U.tour = null; U.intro = 0; U.sheet = null; U.stack = ['intro']; U.anim = 'fade'; render(true); },
    switchMode() { U.sheet = null; U.pick = S.mode; U.stack = ['welcome']; U.anim = 'fade'; render(true); },
    hfaq(el) { const i = +el.dataset.v; U.hfaq = U.hfaq === i ? -1 : i; render(); },
    recipe(el) { const r = recipeById(el.dataset.id); U.rq = r.items.map(x => x[1]); U.rqSteps = false; U.sheet = { v: 'recipe', id: r.id }; renderOverlay(); },
    rq(el) { const i = +el.dataset.i; U.rq[i] = Math.max(0, U.rq[i] + Number(el.dataset.d)); renderOverlay(); },
    rqView(el) { U.rqSteps = el.dataset.v === '1'; renderOverlay(); },
    rqAdd() { const r = recipeById(U.sheet.id); let n = 0; r.items.forEach(([id], i) => { if (U.rq[i]) { addToCart(id + '|0', U.rq[i]); n++; } }); U.sheet = null; render(); toast(`Додано в кошик: ${n} ${plural(n, 'товар', 'товари', 'товарів')}`); },
    acPick(el) { U.ac = el.dataset.v; renderOverlay(); },
    acOk(el) { S.city = el.dataset.v; save(); U.sheet = null; U.ac = ''; go('catalog'); },
    addrCity(el) { U.shopForm.city = el.dataset.v; render(); },
    call() { location.href = 'tel:' + SALES_TEL; },
    toLogin() { U.auth.tab = 'in'; U.sheet = null; U.stack = ['auth']; U.anim = 'fade'; render(true); },
    toRegister() { U.auth.tab = 'reg'; U.sheet = null; U.stack = ['auth']; U.anim = 'fade'; render(true); },
    logout() { S.user = null; save(); U.sheet = null; A.toLogin(); },
  };

  /* ---------------- Форми ---------------- */
  const F = {
    grSend(f) { const i = f.querySelector('#gr-in'); const v = i.value; i.value = ''; grAsk(v); },
    login() {
      const a = U.auth; a.err = {};
      if (!/^\S+@\S+\.\S+$/.test(a.email.trim())) a.err.email = 'Перевірте адресу ел. пошти';
      if (a.pass.length < 6) a.err.pass = 'Пароль має містити щонайменше 6 символів';
      if (Object.keys(a.err).length) return render();
      a.loading = true; render();
      setTimeout(() => {
        a.loading = false;
        const local = a.email.split('@')[0].replace(/[._-]+/g, ' ');
        S.user = { email: a.email.trim(), name: local.replace(/\b\w/g, c => c.toUpperCase()) || 'Клієнт', company: '', phone: '' };
        save(); a.pass = ''; tab('home'); toast('Ви увійшли');
      }, 700);
    },
    register() {
      const a = U.auth, r = a.reg; a.err = {};
      if (!/^\S+@\S+\.\S+$/.test(r.email.trim())) a.err.remail = 'Перевірте адресу ел. пошти';
      if (r.phone.replace(/\D/g, '').length < 10) a.err.phone = 1;
      if (Object.keys(a.err).length) return render();
      a.loading = true; render();
      setTimeout(() => { a.loading = false; a.email = r.email; U.stack = ['reg-ok']; render(true); }, 700);
    },
    recover() { if (!/^\S+@\S+\.\S+$/.test(U.rec.email.trim())) { U.rec.err = 'Перевірте адресу ел. пошти'; return render(); } U.rec.err = ''; go('recover-code'); },
    code() { U.rec.err = ''; go('recover-new'); },
    newpass() { U.auth.email = U.rec.email; U.rec = { email: '', code: ['', '', '', ''], p1: '', p2: '', show: false, err: '' }; A.toLogin(); toast('Пароль змінено. Увійдіть з новим паролем'); },
    search() { const q = U.q.trim(); if (q) { S.recent = [q].concat(S.recent.filter(r => r !== q)).slice(0, 10); save(); } document.activeElement && document.activeElement.blur(); },
    subscribe(form) { const v = (form.querySelector('input').value || '').trim(); if (!/^\S+@\S+\.\S+$/.test(v)) return toast('Перевірте адресу ел. пошти'); form.querySelector('input').value = ''; toast('Ви підписані на новини'); },
    checkout() {
      const T = cartTotals(), c = U.co;
      if (!coReady() || !T.sel.length) return render();
      if (U.offline) { U.sheet = { v: 'orderFail' }; renderOverlay(); return; }
      const d = T.reg.length ? deliveryDays()[c.day] : null;
      const id = String(Math.floor(10000000 + Math.random() * 89999999));
      const o = { id, date: new Date().toISOString().slice(0, 10), status: 'new', source: 'Застосунок', shop: T.reg.length ? c.shop : '', items: T.sel.map(l => [l.p.id, l.q * l.pk.n]).concat(T.gift ? [['gift', 1]] : []), when: d ? `${d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}, 08:00–20:00` : 'Новою поштою, 1–3 дні', pay: c.pay, promo: c.promoOk || '' };
      if (T.np.length) o.np = Object.assign({}, c.np);
      if (c.pay === 'card') S.paid.push(id);
      S.orders.unshift(o);
      T.selIds.forEach(i => { delete S.cart[i]; delete S.sel[i]; });
      c.note = ''; c.day = -1; c.promo = ''; c.promoOk = ''; c.promoErr = ''; save();
      U.stack = ['cart', 'order-ok']; U.anim = 'in'; render(true);
    },
    review() {
      const r = U.rev;
      if (!revReady()) { r.err = !r.stars ? 'Поставте оцінку від 1 до 5' : 'Напишіть коментар про товар'; return render(); }
      const pid = parts()[1];
      const extra = [r.pros.trim() && `Переваги: ${r.pros.trim()}`, r.cons.trim() && `Недоліки: ${r.cons.trim()}`].filter(Boolean).join('\n');
      S.reviews.unshift({ pid, name: [r.name.trim() || (S.user ? S.user.name : 'Гість'), r.place.trim()].filter(Boolean).join(', '), stars: r.stars, date: new Date().toLocaleDateString('uk-UA'), text: r.text.trim() + (extra ? '\n' + extra : ''), photos: r.photos.filter(Boolean), pending: true });
      save(); U.rev = { stars: 0, text: '', pros: '', cons: '', name: '', place: '', photos: [], notify: false, err: '' };
      replace('review-ok/' + pid);
    },
    card() {
      const c = U.card;
      if (!cardReady()) { c.err = 'Перевірте дані картки'; return render(); }
      const d = c.num.replace(/\D/g, '');
      if (!luhn(d)) { c.err = 'Номер картки введено з помилкою'; return render(); }
      const [mm, yy] = c.exp.split('/').map(Number), now = new Date();
      if (2000 + yy < now.getFullYear() || (2000 + yy === now.getFullYear() && mm < now.getMonth() + 1)) { c.err = 'Термін дії картки минув'; return render(); }
      S.cards = S.cards || [];
      if (S.cards.some(x => x.last4 === d.slice(-4) && x.exp === c.exp)) { c.err = 'Ця картка вже додана'; return render(); }
      if (c.main) S.cards.forEach(x => { x.main = false; });
      S.cards.push({ id: 'c' + Date.now(), brand: brandOf(d), last4: d.slice(-4), exp: c.exp, main: c.main || !S.cards.length });
      save(); U.card = null; back(); toast('Картку додано');
    },
    profile() { S.user = Object.assign({}, U.prof); U.prof = null; save(); back(); toast('Дані збережено'); },
    shop() {
      const f = U.shopForm; f.err = {};
      ['city', 'street', 'name', 'format'].forEach(k => { if (!String(f[k] || '').trim()) f.err[k] = 1; });
      if (!f.days.some(Boolean)) f.err.days = 1;
      if (Object.keys(f.err).length) return render();
      const rec = { id: f._for === 'new' ? 'shop' + Date.now() : f._for, name: f.name.trim(), city: f.city.trim(), street: f.street.trim(), addr: `м. ${f.city.trim()}, ${f.street.trim()}${f.entr ? ', підʼїзд ' + f.entr : ''}`, entr: f.entr || '', home: !!f.home, format: f.format, phone: f.phone || '', from: f.from, to: f.to, days: f.days, photos: f.photos, verified: !!f.verified };
      if (f._for === 'new') { S.shops.push(rec); U.co.shop = rec.id; } else S.shops = S.shops.map(x => (x.id === rec.id ? rec : x));
      U.shopSel = rec.id;
      try { save(); } catch (e) { }
      U.shopForm = null;
      const wasNew = f._for === 'new';
      if (wasNew && U.stack[U.stack.length - 2] === 'shops') back(); else { U.stack.pop(); if (route() !== 'shops' && route() !== 'checkout') U.stack.push('shops'); render(true); }
      toast(wasNew ? (isHome() ? 'Адресу додано' : 'Точку додано. Менеджер перевірить її найближчим часом') : 'Зміни збережено');
    },
  };

  /* ---------------- Події ---------------- */
  $app.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (!el || !$app.contains(el)) return;
    const fn = A[el.dataset.a];
    if (fn) { e.preventDefault(); fn(el); }
  });
  ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(ev => document.addEventListener(ev, e => { if (!e.target.closest || !e.target.closest('.gr-tip')) grIdle(); }, { passive: true, capture: true }));
  $app.addEventListener('scroll', () => { grIdle(); grPlaceSoon(); }, { passive: true, capture: true });
  window.addEventListener('resize', grPlaceSoon);
  setTimeout(grIdle, 500);
  $app.addEventListener('submit', e => {
    const f = e.target.closest('[data-f]');
    if (!f) return;
    e.preventDefault();
    const fn = F[f.dataset.f];
    if (fn) fn(f);
  });
  $app.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.code != null) {
      const i = Number(el.dataset.code), code = U.rec.code, prev = code[i];
      let digits = el.value.replace(/\D/g, '');
      if (prev && digits.startsWith(prev) && digits.length > 1) digits = digits.slice(prev.length);
      if (!digits) code[i] = '';
      else {
        let k = prev && digits !== el.value.replace(/\D/g, '') ? code.findIndex((c, j) => j > i && !c) : i;
        if (k < 0) k = 3;
        for (const d of digits) { if (k > 3) break; code[k++] = d; }
      }
      $app.querySelectorAll('[data-code]').forEach((inp, j) => { inp.value = code[j]; });
      const next = code.findIndex(c => !c);
      if (digits) $app.querySelector(`[data-code="${next < 0 ? 3 : next}"]`).focus();
      const btn = $app.querySelector('[data-f="code"] .btn'); const full = U.rec.code.every(c => c);
      btn.disabled = !full; btn.classList.toggle('btn-red', full);
      return;
    }
    const path = el.dataset.in;
    if (!path) return;
    if (el.dataset.fb === 'phone') { const v = fmtPhone(el.value); if (v !== el.value) el.value = v; }
    setPath(path, el.value);
    if (path.startsWith('fb.')) { fbSync(); return; }
    if (path === 'np.q') { const l = document.getElementById('np-list'); if (l) l.innerHTML = npList(); return; }
    if (path.startsWith('np.')) { const b = $app.querySelector('.np-save'); if (b) b.disabled = !npOk(U.np); return; }
    if (path === 'q' && parts()[1] === 'home') { document.getElementById('results').innerHTML = el.value.trim() ? searchResults() : searchHomeEmpty(); return; }
    if (path === 'q') { document.getElementById('results').innerHTML = searchResults(); const f = el.closest('form'); const has = !!el.value; if (!!f.querySelector('[data-a=setQ]') !== has) render(); return; }
    if (path.startsWith('card.')) {
      const k = path.slice(5); let v = el.value;
      if (k === 'num') v = v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
      if (k === 'exp') { const d = v.replace(/\D/g, '').slice(0, 4); v = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : (d.length === 2 && (e.inputType || '').startsWith('insert') ? d + '/' : d); }
      if (k === 'cvv') v = v.replace(/\D/g, '').slice(0, 3);
      if (v !== el.value) el.value = v;
      U.card[k] = v; U.card.err = '';
      const d = U.card.num.replace(/\D/g, ''), n = $app.querySelector('[data-live="cpNum"]'), x = $app.querySelector('[data-live="cpExp"]'), er = $app.querySelector('[data-live="cardErr"]');
      if (n) n.textContent = (d + '•'.repeat(Math.max(0, 16 - d.length))).replace(/(.{4})/g, '$1 ').trim();
      if (x) x.textContent = U.card.exp || 'ММ/РР';
      if (er) er.textContent = '';
      const pv = $app.querySelector('.card-prev'); if (pv) pv.className = 'card-prev ' + brandOf(d);
      const br = $app.querySelector('.cp-brand'); if (br) br.innerHTML = brandOf(d) ? brandLogo(brandOf(d)) : '';
      const b = $app.querySelector('.wr-send'); if (b) { b.classList.toggle('btn-red', cardReady()); b.classList.toggle('btn-dim', !cardReady()); }
      if (k === 'num' && d.length === 16) $app.querySelector('[data-in="card.exp"]').focus();
      if (k === 'exp' && v.length === 5) $app.querySelector('[data-in="card.cvv"]').focus();
      return;
    }
    if (path.startsWith('rev.')) {
      const k = path.slice(4), c = $app.querySelector(`[data-live="cnt-${k}"]`); if (c) c.textContent = `${el.value.length} /${el.maxLength}`;
      const b = $app.querySelector('.wr-send'); if (b) { b.classList.toggle('btn-red', revReady()); b.classList.toggle('btn-dim', !revReady()); }
      if (k === 'text') el.closest('.ffield').classList.remove('err');
      if (el.tagName === 'TEXTAREA') { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
      return;
    }
    el.classList.remove('err');
    const form = el.closest('[data-f]');
    if (form && LIVE[form.dataset.f]) {
      const ok = LIVE[form.dataset.f](), btn = form.querySelector('[type="submit"]');
      if (btn && !U.auth.loading) { btn.disabled = !ok; if (form.dataset.f !== 'login' && form.dataset.f !== 'register') btn.classList.toggle('btn-red', ok); }
      if (form.dataset.f === 'newpass') {
        $app.querySelector('[data-live="rules"]').innerHTML = rulesHTML(pwRules(U.rec.p1));
        $app.querySelector('[data-live="mismatch"]').hidden = !(U.rec.p2 && U.rec.p1 !== U.rec.p2);
      }
      return;
    }
    if (el.dataset.re) render();
  });
  /* Пікер часу: барабани з прокруткою і «прилипанням» */
  const TP_ROW = 44;
  function timeScrollInit() {
    document.querySelectorAll('.tp-col').forEach(col => {
      const on = col.querySelector('button.on'); if (on) col.scrollTop = on.offsetTop - col.clientHeight / 2 + TP_ROW / 2;
      let t; col.addEventListener('scroll', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const btns = [...col.querySelectorAll('button')], mid = col.scrollTop + col.clientHeight / 2;
          const b = btns.reduce((a, x) => (Math.abs(x.offsetTop + TP_ROW / 2 - mid) < Math.abs(a.offsetTop + TP_ROW / 2 - mid) ? x : a), btns[0]);
          btns.forEach(x => x.classList.toggle('on', x === b));
          if (U.sheet && U.sheet.v === 'time') U.sheet[col.dataset.tp] = Number(b.dataset.v);
        }, 90);
      }, { passive: true });
    });
  }
  /* Рідке скло: лінза під пальцем збільшується, тягнеться за ним і «прилипає» до вкладки */
  let glass = null;
  $app.addEventListener('pointerdown', e => {
    const tb = e.target.closest('.tabbar'); if (!tb) return;
    const ind = tb.querySelector('.tb-ind'), r = tb.getBoundingClientRect(), w = (r.width - 8) / 5;
    const scale = r.width / tb.offsetWidth;
    glass = { tb, ind, r, w, scale, x0: e.clientX, moved: false, id: e.pointerId };
    tb.classList.add('press');
    const pos = Math.min(4, Math.max(0, (e.clientX - r.left - 4) / w - .5));
    ind.style.setProperty('--x', `${pos * 100}%`);
    tb.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    try { tb.setPointerCapture(e.pointerId); } catch (er) { }
  });
  $app.addEventListener('pointermove', e => {
    if (!glass || e.pointerId !== glass.id) return;
    const { tb, ind, r, w } = glass;
    if (Math.abs(e.clientX - glass.x0) > 6) glass.moved = true;
    const pos = Math.min(4.15, Math.max(-.15, (e.clientX - r.left - 4) / w - .5));
    ind.style.setProperty('--x', `${pos * 100}%`);
    tb.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    tb.querySelectorAll('button').forEach((b, i) => b.classList.toggle('hover', Math.round(pos) === i));
  });
  const glassUp = e => {
    if (!glass || e.pointerId !== glass.id) return;
    const g = glass; glass = null;
    g.tb.classList.remove('press');
    const i = Math.min(4, Math.max(0, Math.round((e.clientX - g.r.left - 4) / g.w - .5)));
    g.ind.style.setProperty('--x', `${i * 100}%`);
    if (g.moved || e.type === 'pointerup') {
      g.tb.querySelectorAll('button').forEach(b => b.classList.remove('hover'));
      U.tabFrom = i;
      setTimeout(() => { const r0 = tabsNow()[i][0]; if (U.stack[0] !== r0 || U.stack.length > 1) tab(r0); }, 160);
    }
  };
  $app.addEventListener('pointerup', glassUp);
  $app.addEventListener('pointercancel', e => { if (glass) { glass.tb.classList.remove('press'); glass = null; render(); } });
  $app.addEventListener('click', e => { if (e.target.closest('.tabbar')) { e.stopPropagation(); e.preventDefault(); } }, true);

  $app.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset && el.dataset.receipt && el.files && el.files[0]) { S.receipts = S.receipts || {}; S.receipts[el.dataset.receipt] = el.files[0].name; save(); render(); toast('Квитанцію надіслано менеджеру'); return; }
    if (!el.dataset || !el.dataset.photo || !el.files || !el.files[0]) return;
    const [owner, k] = el.dataset.photo.split('|');
    const img = new Image(), url = URL.createObjectURL(el.files[0]);
    img.onload = () => {
      const c = document.createElement('canvas'), m = 240, r = Math.min(1, m / Math.max(img.width, img.height));
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', .78); URL.revokeObjectURL(url);
      if (owner === 'rev') U.rev.photos[Number(k)] = data;
      else if (owner === 'form') U.shopForm.photos[k] = data;
      else { const sh = S.shops.find(x => x.id === owner); if (sh) { sh.photos = Object.assign({}, sh.photos, { [k]: data }); save(); } }
      render(); toast('Фото додано');
    };
    img.onerror = () => toast('Не вдалося відкрити фото');
    img.src = url;
  });
  $app.addEventListener('keydown', e => {
    const el = e.target;
    if (el.dataset && el.dataset.code != null && e.key === 'Backspace' && !el.value) {
      const i = Number(el.dataset.code); if (i > 0) { const p = $app.querySelector(`[data-code="${i - 1}"]`); p.focus(); p.value = ''; U.rec.code[i - 1] = ''; }
    }
  });

  /* Свайп банера + автопрокрутка */
  let sx = null, sk = null, heroAt = 0;
  const swipeOf = e => { const w = e.target.closest('[data-swipe]'); return w && !e.target.closest('button') ? w.dataset.swipe : null; };
  const slideCount = k => (k === 'hero' ? D.HERO.length : bannersNow().length);
  const step = (k, d) => { if (k === 'intro') { U.intro = Math.max(0, Math.min(INTRO.length - 1, (U.intro || 0) + d)); return render(); } U[k] = (U[k] + d + slideCount(k)) % slideCount(k); slideBanner(k); };
  $app.addEventListener('touchstart', e => { sk = swipeOf(e); if (sk) sx = e.touches[0].clientX; }, { passive: true });
  $app.addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 40) step(sk, dx < 0 ? 1 : -1);
  });
  $app.addEventListener('mousedown', e => { sk = swipeOf(e); if (sk) { sx = e.clientX; e.preventDefault(); } });
  $app.addEventListener('mouseup', e => {
    if (sx == null) return;
    const dx = e.clientX - sx; sx = null;
    if (sk === 'hero' || sk === 'intro') { if (Math.abs(dx) > 20) step(sk, dx < 0 ? 1 : -1); }
    else step(sk, dx < -20 ? 1 : dx > 20 ? -1 : 1);
  });
  function slideBanner(k = 'banner') {
    const box = $app.querySelector(`[data-swipe="${k}"]`);
    if (!box) return;
    box.querySelector('.banner-track').style.transform = `translateX(-${U[k] * 100}%)`;
    if (k === 'hero') {
      heroAt = Date.now();
      box.querySelectorAll('.hero-dots i').forEach((d, i) => d.classList.toggle('on', i === U.hero));
      const cap = box.querySelector('.hero-cap'); cap.classList.add('out');
      setTimeout(() => { const h = D.HERO[U.hero]; cap.querySelector('.hero-t').innerHTML = `${h.t1}<br><span>${h.t2}</span>`; cap.querySelector('p').textContent = h.sub; cap.classList.remove('out'); }, 260);
    } else $app.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === U.banner));
  }
  setInterval(() => {
    if (route() !== 'home' || U.sheet || document.visibilityState !== 'visible') return;
    step('banner', 1);
  }, 6000);

  /* Системна кнопка «назад» у браузері */
  try {
    history.replaceState({ n: 0 }, '');
    window.addEventListener('popstate', () => { if (U.sheet) { U.sheet = null; renderOverlay(); } else back(); try { history.pushState({}, ''); } catch (e) { } });
    history.pushState({}, '');
  } catch (e) { }

  /* ---------------- Старт ---------------- */
  applyTheme();
  applyMode();
  const start = location.hash.replace(/^#\/?/, '');
  /* Прототип: онбординг показуємо при кожному відкритті посилання (крім прямих посилань на екран через #) */
  U.stack = [start && SCREENS[start.split('/')[0]] ? start : 'intro'];
  if (start && !['home', 'search', 'catalog', 'cart', 'profile', 'menu', 'auth', 'welcome', 'intro'].includes(start.split('/')[0])) U.stack.unshift('home');
  render(true);
  window.MG = { S, U, go, tab, render, applyMode, grFace };
})();
