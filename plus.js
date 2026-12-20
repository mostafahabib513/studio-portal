/* ============================================================
   بوابة الاستوديو — مركز الخدمات
   طبقة إضافية فوق بوابة الاستوديو: الخدمات، الطلبات والدفعات،
   المكتبة، الفريق، الباقات، الإدارة، الحساب، ما الجديد.
   كل البيانات محلية في المتصفح (localStorage) — مفيش سيرفر.
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'studio.plus.v1';
  var APP_KEY = 'portal.v2';
  var MAX_ROWS = 200;

  /* ---------- أدوات صغيرة ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    }
    if (kids && !Array.isArray(kids)) kids = [kids];
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }
  function uid(p) { return (p || 'p') + Math.random().toString(36).slice(2, 8); }
  var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function arNum(s) { return String(s).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function num(n) {
    if (n === null || n === undefined || isNaN(n)) n = 0;
    var v = Number(n), r = Math.round(v * 100) / 100;
    return arNum(r.toLocaleString('en-US', { maximumFractionDigits: 2 }));
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(ts) {
    var d = new Date(ts);
    return arNum(pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear()) + ' · ' + arNum(pad(d.getHours()) + ':' + pad(d.getMinutes()));
  }
  function ago(ts) {
    var s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return 'قبل ' + arNum(s) + ' ثانية';
    var m = Math.round(s / 60); if (m < 60) return 'قبل ' + arNum(m) + ' دقيقة';
    var h = Math.round(m / 60); if (h < 24) return 'قبل ' + arNum(h) + ' ساعة';
    var d = Math.round(h / 24); if (d < 30) return 'قبل ' + arNum(d) + ' يوم';
    return fmtDate(ts);
  }
  function mkey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  var toastT = null;
  function toast(msg) {
    var t = $('#pl-toast');
    if (!t) { t = el('div', { class: 'pl-toast', id: 'pl-toast' }); document.body.appendChild(t); }
    t.textContent = msg; t.setAttribute('data-open', '1');
    clearTimeout(toastT); toastT = setTimeout(function () { t.setAttribute('data-open', '0'); }, 2600);
  }

  /* ---------- تخزين ---------- */
  function defaults() {
    return {
      v: 1,
      account: { name: '', email: '', role: 'owner', since: Date.now() },
      plan: { id: 'free', yearly: false, since: null, activatedAt: null },
      usage: { month: mkey(), orders: 0, ai: 0 },
      seats: [],
      effects: [], intros: [], logos: [], covers: [],
      team: { members: [], invites: [] },
      people: [], joins: [],
      orders: [], batches: [],
      notifs: [],
      prefs: { sound: true, orderDone: true, invites: true, browser: false },
      drafts: {},
      tg: { linked: false, code: '' },
      seenNews: ''
    };
  }
  var S = null;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      S = raw ? JSON.parse(raw) : defaults();
    } catch (e) { S = defaults(); }
    var d = defaults();
    for (var k in d) if (!(k in S)) S[k] = d[k];
    if (S.usage.month !== mkey()) { S.usage = { month: mkey(), orders: 0, ai: 0 }; }
    return S;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('مساحة المتصفح امتلت — امسح ملفات كبيرة من المكتبة'); }
  }
  function appState() {
    try { return JSON.parse(localStorage.getItem(APP_KEY) || 'null'); } catch (e) { return null; }
  }
  function appNotify(title, body, kind) {
    var a = appState(); if (!a) return;
    a.notifications = a.notifications || [];
    a.notifications.unshift({ id: uid('n'), title: title, body: body || '', at: Date.now(), kind: kind || 'system', read: false });
    if (a.notifications.length > 200) a.notifications.length = 200;
    try { localStorage.setItem(APP_KEY, JSON.stringify(a)); } catch (e) {}
  }
  function notify(title, body, kind) {
    S.notifs.unshift({ id: uid('n'), title: title, body: body || '', at: Date.now(), kind: kind || 'system', read: false });
    if (S.notifs.length > 200) S.notifs.length = 200;
    save();
    appNotify(title, body, kind);
    if (S.prefs.sound) beep();
    if (S.prefs.browser && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body: body || '' }); } catch (e) {}
    }
    paintBell();
  }
  function beep() {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var c = new C(), o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.03;
      o.connect(g); g.connect(c.destination); o.start();
      o.frequency.exponentialRampToValueAtTime(1320, c.currentTime + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35);
      o.stop(c.currentTime + 0.36);
      setTimeout(function () { try { c.close(); } catch (e) {} }, 600);
    } catch (e) {}
  }
  function unread() {
    var mine = S.notifs.filter(function (n) { return !n.read; }).length;
    var a = appState(), theirs = 0;
    if (a && a.notifications) theirs = a.notifications.filter(function (n) { return !n.read; }).length;
    return mine + theirs;
  }

  /* ---------- الباقات ---------- */
  var PLANS = [
    { id: 'free', name: 'المجانية', seats: 1, orders: 2, ai: 0, who: 'تجربة على فيديو واحد، بلا بطاقة.', feats: ['طلبان في الشهر', 'فيديو حتى ٦٠ دقيقة', 'كل الخدمات للعرض، والذكاء الاصطناعي في الباقات'] },
    { id: 'starter', name: 'البداية', seats: 1, orders: 1500, ai: 10, who: 'لصانع محتوى ينشر لوحده.', feats: ['حساب واحد', '١٥٠٠ طلب في الشهر، نحو ٥٠ في اليوم', '١٠ طلبات بالذكاء الاصطناعي', 'الخدمات السبع كلها', '٥ ملفات مقدمة و٥ تأثيرات باسمك', '٢٠٠ طلب في جدول واحد'] },
    { id: 'team', name: 'الفريق', seats: 7, orders: 3000, ai: 20, who: 'لفريق يعمل معاً، بسعر أقل للفرد.', feats: ['٧ حسابات، لكل شخص دخوله وطلباته', '٣٠٠٠ طلب لكل حساب في الشهر', '٢٠ طلباً بالذكاء الاصطناعي لكل حساب', 'تشارك المقدمات والتأثيرات مع فريقك', 'ترى استهلاك كل شخص في صفحة واحدة'] },
    { id: 'business', name: 'الشركات', seats: 20, orders: 10000, ai: 30, who: 'لشركة عندها أرشيف كبير وموظفون كثيرون.', feats: ['٢٠ حساباً للموظفين', '١٠٠٠٠ طلب لكل موظف في الشهر', '٣٠ طلباً بالذكاء الاصطناعي لكل موظف', '٢٠ مقدمة و٢٠ تأثيراً لكل شخص', 'كل ما في الفريق'] }
  ];
  function plan() { for (var i = 0; i < PLANS.length; i++) if (PLANS[i].id === S.plan.id) return PLANS[i]; return PLANS[0]; }
  function seatsUsed() { return 1 + S.seats.length; }
  function quotaLeft() { var p = plan(); return Math.max(0, p.orders - S.usage.orders); }
  function aiLeft() { var p = plan(); return Math.max(0, p.ai - S.usage.ai); }

  /* ---------- الخدمات ---------- */
  var SERVICES = [
    { id: 'fx', name: 'تصميم FX', tag: 'إنتاج وتحرير', ai: false, fields: ['audio', 'design', 'exclude', 'effect', 'logo', 'intro', 'cover'], desc: 'يحط صوتك على تصميمك مع المؤثر اللي تختاره، ويجهّز فيديو للنشر.' },
    { id: 'audio-loop', name: 'تكرار الصوت', tag: 'إنتاج وتحرير', ai: false, fields: ['audio', 'design', 'repeat', 'effect', 'logo', 'intro', 'cover'], desc: 'يحط صوت الفيديو على صورة تصميمك، ويكرّره بالعدد اللي تختاره.' },
    { id: 'video-loop', name: 'تكرار الفيديو', tag: 'إنتاج وتحرير', ai: false, fields: ['video', 'repeat', 'intro', 'cover'], desc: 'يكرّر الفيديو عدة مرات متتالية في فيديو واحد.' },
    { id: 'merge', name: 'دمج الحلقات', tag: 'إنتاج وتحرير', ai: false, fields: ['episodes', 'design', 'ep-exclude', 'trims', 'effect', 'logo', 'intro', 'cover'], desc: 'يجمع عدة حلقات في فيديو واحد متصل، أو يحط صوتها على تصميمك.' },
    { id: 'cuts', name: 'قص بالتوقيت', tag: 'تقطيع الفيديو', ai: false, fields: ['video', 'times', 'bg', 'count', 'cover'], desc: 'يقصّ اللحظات اللي تحددها بالوقت ويحوّلها مقاطع قصيرة عمودية.' },
    { id: 'ai-shorts', name: 'شورتس AI', tag: 'تقطيع الفيديو', ai: true, fields: ['video', 'count', 'bg', 'cover'], desc: 'الذكاء الاصطناعي يختار أبرز لحظات الفيديو ويحوّلها مقاطع قصيرة عمودية.' },
    { id: 'ai-clips', name: 'مقاطع AI', tag: 'تقطيع الفيديو', ai: true, fields: ['video', 'count', 'bg', 'cover'], desc: 'الذكاء الاصطناعي يقطّع الفيديو الطويل لمقاطع جاهزة للنشر، بالعدد اللي تختاره.' }
  ];
  function svc(id) { for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return SERVICES[i]; return null; }
  var EFFECTS = [
    { id: 'none', name: 'بدون تأثير' },
    { id: 'dust', name: 'غبار ذهبي' },
    { id: 'waves', name: 'أمواج ذهبية' },
    { id: 'galaxy', name: 'مجرّة' },
    { id: 'fog', name: 'ضباب' },
    { id: 'snow', name: 'ثلج' },
    { id: 'atoms', name: 'ذرّات نور' },
    { id: 'fireflies', name: 'يراعات' }
  ];
  var BGS = [{ id: 'zoom', name: 'تكبير' }, { id: 'blur', name: 'ضبابية' }, { id: 'black', name: 'أسود' }, { id: 'white', name: 'أبيض' }];
  function draft(id) {
    if (!S.drafts[id]) S.drafts[id] = { mode: 'single', effect: 'dust', strength: 60, speed: 1, intro: '', cover: '', repeat: 5, count: 3, bg: 'zoom', exclude: '', times: '', video: '', audio: '', design: '', episodes: [''], epExclude: '', introTrim: '', outroTrim: '', logo: '', logoPlace: { x: 24, y: 16, size: 18 } };
    return S.drafts[id];
  }

  /* ---------- الهيكل والمسارات ---------- */
  var NAV = [
    { id: 'services', label: 'الخدمات' },
    { id: 'orders', label: 'طلباتي' },
    { id: 'batch', label: 'الدفعات' },
    { id: 'library', label: 'المكتبة' },
    { id: 'team', label: 'الفريق' },
    { id: 'plans', label: 'الباقات' },
    { id: 'admin', label: 'الإدارة' },
    { id: 'news', label: 'ما الجديد' },
    { id: 'account', label: 'الحساب' }
  ];
  var shell = null, body = null;
  function buildShell() {
    if (shell) return shell;
    shell = el('div', { class: 'pl-shell', id: 'pl-shell', dir: 'rtl' }, [
      el('div', { class: 'pl-bar' }, [
        el('div', { class: 'pl-brand' }, [
          el('span', { class: 'pl-mk', html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16v13H4z"/><path d="M8 7V4h8v3"/><path d="M9 12h6"/></svg>' }),
          el('div', {}, [el('b', { text: 'مركز الخدمات' }), el('em', { text: 'بوابة الاستوديو' })])
        ]),
        el('nav', { class: 'pl-tabs', 'aria-label': 'مركز الخدمات' }, NAV.map(function (n) {
          return el('a', { href: '#/plus/' + n.id, 'data-pl-nav': n.id }, [el('span', { text: n.label })]);
        })),
        el('div', { class: 'pl-bar-end' }, [
          el('button', { class: 'pl-icon', id: 'pl-bell', title: 'الإشعارات', onclick: function () { go('notifs'); } }, [
            el('span', { html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M18 8.4a6 6 0 1 0-12 0c0 6-2 7.2-2 7.2h16s-2-1.2-2-7.2"/><path d="M10.4 20a2 2 0 0 0 3.2 0"/></svg>' })
          ]),
          el('button', { class: 'pl-btn is-ghost is-sm', onclick: close }, ['رجوع للبوابة'])
        ])
      ]),
      el('div', { class: 'pl-body', id: 'pl-body' })
    ]);
    document.body.appendChild(shell);
    body = $('#pl-body', shell);
    paintBell();
    return shell;
  }
  function paintBell() {
    var b = $('#pl-bell'); if (!b) return;
    var old = b.querySelector('i'); if (old) old.remove();
    var u = unread();
    if (u) b.appendChild(el('i', { text: arNum(u > 99 ? 99 : u) }));
  }
  function route() {
    var h = (location.hash || '').replace(/^#/, '');
    if (h.indexOf('/plus') !== 0) { hide(); return; }
    var parts = h.split('/').filter(Boolean);
    show(parts[1] || 'services', parts[2] || '');
  }
  function go(section, param) {
    var target = '#/plus/' + section + (param ? '/' + param : '');
    if (location.hash === target) route(); else location.hash = target;
  }
  function show(section, param) {
    buildShell();
    shell.setAttribute('data-open', '1');
    document.documentElement.style.overflow = 'hidden';
    $$('.pl-tabs a', shell).forEach(function (a) {
      if (a.getAttribute('data-pl-nav') === section) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var R = {
      services: renderServices, orders: renderOrders, batch: renderBatch, library: renderLibrary,
      team: renderTeam, plans: renderPlans, admin: renderAdmin, news: renderNews, account: renderAccount, notifs: renderNotifs
    }[section] || renderServices;
    /* نرسم في حاوية منفصلة ثم نستبدل — كده مفيش تكرار لو اتنادى أكتر من مرة */
    var live = body, host = el('div');
    body = host;
    try { R(param); } catch (e) { host.appendChild(el('div', { class: 'pl-note' }, ['حصل خطأ في القسم ده: ' + (e && e.message)])); console.error(e); }
    body = live;
    live.innerHTML = '';
    while (host.firstChild) live.appendChild(host.firstChild);
    shell.scrollTop = 0;
    paintBell();
  }
  function hide() { if (shell) shell.setAttribute('data-open', '0'); document.documentElement.style.overflow = ''; }
  function close() { hide(); if (location.hash.indexOf('/plus') === 0) location.hash = '#/'; }

  /* ---------- مكوّنات مشتركة ---------- */
  function head(eyebrow, title, sub, acts) {
    return el('div', { class: 'pl-h' }, [
      el('div', {}, [el('div', { class: 'pl-eyebrow', text: eyebrow }), el('h2', { text: title }), sub ? el('p', { text: sub }) : null]),
      acts ? el('div', { class: 'pl-acts' }, acts) : null
    ]);
  }
  function card(title, acts, kids) {
    return el('div', { class: 'pl-card' }, [
      title ? el('div', { class: 'pl-card-h' }, [el('b', { text: title }), acts ? el('div', { class: 'pl-acts' }, acts) : null]) : null,
      el('div', { class: 'pl-card-b' }, kids)
    ]);
  }
  function field(label, control, help) {
    return el('label', { class: 'pl-field' }, [el('span', { text: label }), control, help ? el('small', { text: help }) : null]);
  }
  function input(val, opts) {
    opts = opts || {};
    return el('input', {
      class: 'pl-input' + (opts.bad ? ' is-bad' : ''), type: opts.type || 'text', value: val == null ? '' : val,
      placeholder: opts.ph || '', dir: opts.dir || 'ltr', inputmode: opts.inputmode || null,
      oninput: opts.oninput || null, maxlength: opts.max || null
    });
  }
  function ta(val, opts) {
    opts = opts || {};
    return el('textarea', { class: 'pl-ta', placeholder: opts.ph || '', dir: opts.dir || 'rtl', oninput: opts.oninput || null, rows: opts.rows || 4 }, [val || '']);
  }
  function seg(items, cur, onPick) {
    var w = el('div', { class: 'pl-seg', role: 'tablist' });
    items.forEach(function (it) {
      var b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(it.id === cur), class: it.id === cur ? 'is-on' : '', text: it.name });
      b.addEventListener('click', function () { onPick(it.id); });
      w.appendChild(b);
    });
    return w;
  }
  function chip(text, kind) { return el('span', { class: 'pl-chip' + (kind ? ' is-' + kind : ''), text: text }); }
  function meter(used, total) { return el('div', { class: 'pl-meter' }, [el('i', { style: 'width:' + Math.min(100, pct(used, total)) + '%' })]); }
  function empty(text) { return el('p', { class: 'pl-empty', text: text }); }
  function note(html) { return el('div', { class: 'pl-note', html: html }); }
  function modal(title, kids, onOk, okLabel) {
    var m = el('div', { class: 'pl-modal', 'data-open': '1' }, [
      el('div', { class: 'pl-modal-box' }, [
        el('header', { text: title }),
        el('div', { class: 'pl-card-b' }, kids),
        el('footer', {}, [
          el('button', { class: 'pl-btn is-ghost', text: 'إلغاء', onclick: function () { m.remove(); } }),
          el('button', { class: 'pl-btn is-gold', text: okLabel || 'تم', onclick: function () { if (onOk() !== false) m.remove(); } })
        ])
      ])
    ]);
    document.body.appendChild(m);
    return m;
  }
  function linkOk(v) { return /^https?:\/\/(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com|drive\.google\.com|docs\.google\.com)\//i.test(String(v || '').trim()); }
  function linkHost(v) {
    try { var u = new URL(v); var id = u.searchParams.get('v') || ''; return u.hostname.replace('www.', '') + (id ? ' · ' + id.slice(0, 6) + '…' : ''); } catch (e) { return ''; }
  }
  function timesOk(v) { return /^\s*\d{1,2}:\d{2}(:\d{2})?\s*-\s*\d{1,2}:\d{2}(:\d{2})?(\s*[,،]\s*\d{1,2}:\d{2}(:\d{2})?\s*-\s*\d{1,2}:\d{2}(:\d{2})?)*\s*$/.test(String(v || '')); }

  /* ---------- معاينة النتيجة ---------- */
  function startFx(cv, effect, strength, speed) {
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, raf = 0, parts = [], t0 = performance.now(), stop = false;
    function size() {
      var r = cv.getBoundingClientRect();
      W = cv.width = Math.max(80, Math.round(r.width)); H = cv.height = Math.max(140, Math.round(r.height));
    }
    size();
    var s = Math.max(0.1, strength / 100), sp = Math.max(0.2, speed);
    function seed(n) {
      parts = [];
      for (var i = 0; i < n; i++) parts.push({
        x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.6 * sp, vy: -(0.2 + Math.random() * 1.6) * sp,
        a: 0.2 + Math.random() * 0.8, ph: Math.random() * 6.28
      });
    }
    seed(Math.round(24 + s * 70));
    function frame(now) {
      if (stop) return;
      var t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      if (effect === 'waves' || effect === 'fog') {
        for (var k = 0; k < 5; k++) {
          ctx.beginPath();
          var amp = (effect === 'fog' ? 26 : 14) * s;
          for (var x = 0; x <= W; x += 4) {
            var y = H * (0.35 + k * 0.1) + Math.sin((x / W) * 6.28 + t * sp * 1.2 + k) * amp;
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.strokeStyle = 'rgba(211,172,87,' + (effect === 'fog' ? 0.06 : 0.16) * s + ')';
          ctx.lineWidth = effect === 'fog' ? 10 : 1.4;
          ctx.stroke();
        }
      } else if (effect !== 'none') {
        parts.forEach(function (p) {
          if (effect === 'snow') { p.y += Math.abs(p.vy) * 1.1; p.x += Math.sin(t + p.ph) * 0.4; }
          else if (effect === 'galaxy') { p.x += Math.cos(t * 0.5 * sp + p.ph) * 0.5; p.y += Math.sin(t * 0.5 * sp + p.ph) * 0.5; }
          else if (effect === 'atoms') { p.x += Math.cos(t * sp + p.ph) * 1.1; p.y += Math.sin(t * sp + p.ph) * 1.1; }
          else { p.x += p.vx; p.y += p.vy; }
          if (p.y < -6) { p.y = H + 4; p.x = Math.random() * W; }
          if (p.y > H + 6) { p.y = -4; p.x = Math.random() * W; }
          if (p.x < -6) p.x = W + 4; if (p.x > W + 6) p.x = -4;
          var alpha = p.a * s * (effect === 'fireflies' ? (0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 * sp + p.ph))) : 1);
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.fillStyle = effect === 'snow' ? '#e8eef2' : (p.r > 2.2 ? '#f0d79a' : '#d3ac57');
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
        });
        ctx.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return function () { stop = true; cancelAnimationFrame(raf); };
  }

  function previewPane(s) {
    var d = draft(s.id);
    var wrap = el('div', { style: 'display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap' });
    var frame = el('div', { class: 'pl-frame' });
    var cv = el('canvas');
    frame.appendChild(cv);
    var design = el('div', { class: 'pl-fx-design' });
    design.textContent = d.design ? ('التصميم: ' + linkHost(d.design)) : 'بدون تصميم — الصورة أو الفيديو الخلفي';
    frame.appendChild(design);
    if (d.logo) {
      var lg = null;
      for (var i = 0; i < S.logos.length; i++) if (S.logos[i].id === d.logo) lg = S.logos[i];
      var box = el('div', { class: 'pl-fx-logo', style: 'inset-inline-start:' + d.logoPlace.x + '%;top:' + d.logoPlace.y + '%;width:' + (d.logoPlace.size * 1.6) + '%' });
      if (lg && lg.data) box.appendChild(el('img', { src: lg.data, style: 'width:100%;display:block' }));
      else box.textContent = lg ? lg.name : 'شعار';
      var drag = false, sx = 0, sy = 0, ox = 0, oy = 0;
      box.addEventListener('pointerdown', function (e) {
        drag = true; sx = e.clientX; sy = e.clientY; ox = d.logoPlace.x; oy = d.logoPlace.y;
        box.setPointerCapture(e.pointerId); e.preventDefault();
      });
      box.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var r = frame.getBoundingClientRect();
        d.logoPlace.x = Math.min(88, Math.max(0, ox + ((e.clientX - sx) / r.width) * 100 * -1));
        d.logoPlace.y = Math.min(90, Math.max(0, oy + ((e.clientY - sy) / r.height) * 100));
        box.style.insetInlineStart = d.logoPlace.x + '%'; box.style.top = d.logoPlace.y + '%';
      });
      box.addEventListener('pointerup', function () { drag = false; save(); });
      frame.appendChild(box);
    }
    if (d.intro) frame.appendChild(el('span', { class: 'pl-fx-intro', text: 'INTRO: ' + introName(d.intro) }));
    if (d.cover) frame.appendChild(el('span', { class: 'pl-fx-cover', text: 'غلاف: ' + coverName(d.cover) }));
    frame.appendChild(el('span', { class: 'pl-fx-tag', text: '٩:١٦ · ' + (d.effect === 'none' ? 'بدون تأثير' : effectName(d.effect)) + ' ' + arNum(d.strength) + '٪ · ' + arNum(d.speed) + '×' }));
    wrap.appendChild(frame);
    var side = el('div', { style: 'flex:1;min-width:180px;display:flex;flex-direction:column;gap:8px' }, [
      el('div', { class: 'pl-hint', text: 'ده شكل الفيديو الناتج بكل اختياراتك. اسحب الشعار جوه الإطار عشان تحدّد مكانه، وبينت محفوظ لكل خدمة.' }),
      el('div', { class: 'pl-kv' }, [
        el('dt', { text: 'الخدمة' }), el('dd', { text: s.name }),
        el('dt', { text: 'التأثير' }), el('dd', { text: (d.effect === 'none' ? 'بدون' : effectName(d.effect)) + ' · ' + arNum(d.strength) + '٪ · ' + arNum(d.speed) + '×' }),
        el('dt', { text: 'المقدمة' }), el('dd', { text: d.intro ? introName(d.intro) : 'بدون' }),
        el('dt', { text: 'الغلاف' }), el('dd', { text: d.cover ? coverName(d.cover) : 'بدون' })
      ])
    ]);
    wrap.appendChild(side);
    var stopFx = startFx(cv, d.effect, d.strength, d.speed);
    setTimeout(function () { if (document.body.contains(cv)) { stopFx(); stopFx = startFx(cv, d.effect, d.strength, d.speed); } }, 60);
    return wrap;
  }
  function effectName(id) { for (var i = 0; i < EFFECTS.length; i++) if (EFFECTS[i].id === id) return EFFECTS[i].name; return id; }
  function introName(id) { for (var i = 0; i < S.intros.length; i++) if (S.intros[i].id === id) return S.intros[i].name; return ''; }
  function coverName(id) { for (var i = 0; i < S.covers.length; i++) if (S.covers[i].id === id) return S.covers[i].name; return ''; }

  /* ---------- الخدمات ---------- */
  function renderServices(param) {
    var cur = param && svc(param) ? svc(param) : null;
    var p = plan();
    body.appendChild(head('الخدمات', 'اطلب خدمة', 'سبع خدمات على نفس المحرك: من تصميم بصوتك لحد اختيار أقوى اللحظات بالذكاء الاصطناعي. كل اختياراتك بتتحفظ لكل خدمة لوحدها.', [
      chip('باقتك: ' + p.name, 'gold'),
      chip('باقي ' + num(quotaLeft()) + ' طلب', quotaLeft() ? 'ok' : 'wait')
    ]));
    if (cur) {
      var chips = el('div', { style: 'display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px' });
      SERVICES.forEach(function (s) {
        var b = el('button', { type: 'button', class: 'pl-btn is-sm' + (s.id === cur.id ? ' is-gold' : ''), text: s.name + (s.ai ? ' · AI' : '') });
        b.addEventListener('click', function () { go('services', s.id); });
        chips.appendChild(b);
      });
      chips.appendChild(el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: 'كل الخدمات', onclick: function () { go('services'); } }));
      body.appendChild(chips);
    }
    var grid = el('div', { class: 'pl-grid pl-g3', style: 'margin-bottom:12px' + (cur ? ';display:none' : '') });
    SERVICES.forEach(function (s) {
      var b = el('button', { class: 'pl-svc', type: 'button', 'aria-current': String(cur && cur.id === s.id) }, [
        el('div', { class: 'pl-svc-top' }, [
          el('span', { class: 'pl-svc-ico', html: svcIcon(s.id) }),
          el('b', { text: s.name }),
          s.ai ? chip('AI', 'gold') : null
        ]),
        el('p', { text: s.desc })
      ]);
      b.addEventListener('click', function () { go('services', s.id); });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    if (!cur) { body.appendChild(note('<b>ابدأ من خدمة.</b> اختار خدمة من فوق، وحدّد خياراتها، والصق اللينك، وأرسل. «طلب فوري» لفيديو واحد، و«دفعة» لجدول فيه عدة طلبات تُنفَّذ بالترتيب.')); return; }

    var d = draft(cur.id);
    var wrap = el('div', { class: 'pl-grid pl-g2' });
    /* ---- الخيارات ---- */
    var optCard = el('div', { class: 'pl-card' }, [el('div', { class: 'pl-card-h' }, [el('b', { text: cur.name + ' — الخيارات' })])]);
    var ob = el('div', { class: 'pl-card-b', style: 'display:flex;flex-direction:column;gap:11px' });
    var redraw = function () { show('services', cur.id); };
    var soft = function () { save(); };

    if (cur.fields.indexOf('effect') >= 0) {
      var fxWrap = el('div', { style: 'display:flex;gap:5px;flex-wrap:wrap' });
      EFFECTS.forEach(function (f) {
        var c = el('button', { type: 'button', class: 'pl-btn is-sm' + (d.effect === f.id ? ' is-gold' : ''), text: f.name });
        c.addEventListener('click', function () { d.effect = f.id; save(); redraw(); });
        fxWrap.appendChild(c);
      });
      ob.appendChild(field('التأثير', fxWrap, 'حركة خفيفة تتكرر فوق تصميمك طوال الفيديو — أو ارفع تأثيرك الخاص من المكتبة.'));
      ob.appendChild(field('قوة ظهور التأثير', seg([30, 45, 60, 80, 100].map(function (v) { return { id: v, name: arNum(v) + '٪' }; }), d.strength, function (v) { d.strength = v; save(); redraw(); })));
      ob.appendChild(field('سرعة التأثير', seg([0.5, 0.75, 1, 1.5, 2].map(function (v) { return { id: v, name: arNum(v) + '×' }; }), d.speed, function (v) { d.speed = v; save(); redraw(); })));
    }
    if (cur.fields.indexOf('video') >= 0) {
      ob.appendChild(field('رابط الفيديو (يوتيوب أو درايف)', input(d.video, { ph: 'https://youtu.be/…', oninput: function (e) { d.video = e.target.value; soft(); } }), 'من يوتيوب، أو ملف على درايف مشارك مع «أي شخص لديه الرابط».'));
    }
    if (cur.fields.indexOf('audio') >= 0) {
      ob.appendChild(field('رابط الصوت (أو الفيديو اللي فيه الصوت)', input(d.audio, { ph: 'https://drive.google.com/file/d/…', oninput: function (e) { d.audio = e.target.value; soft(); } }), 'لو عندك الصوت بجودة أعلى، حط رابطه من درايف بدل رابط الفيديو.'));
    }
    if (cur.fields.indexOf('design') >= 0) {
      ob.appendChild(field('رابط التصميم على درايف', input(d.design, { ph: 'https://drive.google.com/file/d/…', oninput: function (e) { d.design = e.target.value; soft(); } }), 'صورة أو فيديو التصميم اللي يظهر خلف الصوت، مشارك مع «أي شخص لديه الرابط».'));
    }
    if (cur.fields.indexOf('episodes') >= 0) {
      var epBox = el('div', { style: 'display:flex;flex-direction:column;gap:6px' });
      d.episodes.forEach(function (v, i) {
        var row = el('div', { style: 'display:flex;gap:6px' }, [
          el('span', { class: 'pl-chip', text: 'حلقة ' + arNum(i + 1) }),
          input(v, { ph: 'رابط الحلقة', oninput: function (e) { d.episodes[i] = e.target.value; soft(); } }),
          el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: '×', onclick: function () { d.episodes.splice(i, 1); if (!d.episodes.length) d.episodes = ['']; save(); redraw(); } })
        ]);
        epBox.appendChild(row);
      });
      epBox.appendChild(el('div', { style: 'display:flex;gap:6px' }, [
        el('button', { type: 'button', class: 'pl-btn is-sm', text: 'إضافة حلقة', onclick: function () { d.episodes.push(''); save(); redraw(); } }),
        el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: 'لصق عدة روابط', onclick: function () {
          var box = ta('', { ph: 'الصق كل روابط الحلقات هنا، كل رابط في سطر', rows: 4 });
          modal('لصق روابط الحلقات', [box], function () {
            var links = box.value.split(/[\s,،]+/).filter(function (x) { return /^https?:/.test(x); });
            if (!links.length) { toast('مفيش روابط في النص'); return false; }
            d.episodes = links; save(); redraw(); toast('اتوزّعت ' + arNum(links.length) + ' حلقة على المربعات');
          }, 'وزّعها');
        } })
      ]));
      ob.appendChild(field('روابط الحلقات', epBox, 'رابط كل حلقة في مربع، بالترتيب. أو الصق عدة روابط معاً فتتوزّع وحدها.'));
    }
    if (cur.fields.indexOf('ep-exclude') >= 0) {
      ob.appendChild(field('استبعاد من حلقات بعينها (اختياري)', input(d.epExclude, { dir: 'ltr', ph: '2: 0:10-0:40', oninput: function (e) { d.epExclude = e.target.value; soft(); } }), 'رقم الحلقة ثم الوقت من-إلى، كل حلقة في سطر. مثال: 2: 0:10-0:40'));
    }
    if (cur.fields.indexOf('trims') >= 0) {
      ob.appendChild(el('div', { class: 'pl-grid pl-g2' }, [
        field('حذف التتر من أول كل حلقة (ثواني)', input(d.introTrim, { type: 'number', dir: 'ltr', ph: '0', oninput: function (e) { d.introTrim = e.target.value; soft(); } })),
        field('حذف الشارة من آخر كل حلقة (ثواني)', input(d.outroTrim, { type: 'number', dir: 'ltr', ph: '0', oninput: function (e) { d.outroTrim = e.target.value; soft(); } }))
      ]));
    }
    if (cur.fields.indexOf('exclude') >= 0) {
      ob.appendChild(field('استبعاد (اختياري)', input(d.exclude, { dir: 'ltr', ph: '0:00-1:30, 42:10-45:00', oninput: function (e) { d.exclude = e.target.value; soft(); } }), 'أجزاء مش من حقك تُحذف قبل العمل، مثل تتر أو أغنية في الوسط. من-إلى وبينها فاصلة.'));
    }
    if (cur.fields.indexOf('times') >= 0) {
      ob.appendChild(field('أوقات القص', input(d.times, { dir: 'ltr', ph: '0:30-1:05, 12:00-12:40', oninput: function (e) { d.times = e.target.value; soft(); } }), 'كل وقت يخرج مقطعاً قصيراً عمودياً. من-إلى وبينها فاصلة.'));
    }
    if (cur.fields.indexOf('repeat') >= 0) {
      ob.appendChild(field('عدد مرات التكرار (١-١٠٠)', input(d.repeat, { type: 'number', dir: 'ltr', oninput: function (e) { d.repeat = Math.max(1, Math.min(100, +e.target.value || 1)); soft(); } }), '١٠ تعني عشر مرات متتالية في الملف الناتج.'));
    }
    if (cur.fields.indexOf('count') >= 0) {
      ob.appendChild(field(cur.ai ? 'عدد المقاطع اللي يختارها الذكاء الاصطناعي' : 'عدد المقاطع', input(d.count, { type: 'number', dir: 'ltr', oninput: function (e) { d.count = Math.max(1, Math.min(50, +e.target.value || 1)); soft(); } })));
    }
    if (cur.fields.indexOf('bg') >= 0) {
      ob.appendChild(field('الخلفية', seg(BGS, d.bg, function (v) { d.bg = v; save(); redraw(); }), 'اللي يظهر حول الفيديو لما نحوّله مقطعاً عمودياً.'));
    }
    if (cur.fields.indexOf('logo') >= 0) {
      var lgWrap = el('div', { style: 'display:flex;gap:5px;flex-wrap:wrap;align-items:center' });
      var mkL = function (id, name) {
        var b = el('button', { type: 'button', class: 'pl-btn is-sm' + (d.logo === id ? ' is-gold' : ''), text: name });
        b.addEventListener('click', function () { d.logo = id; save(); redraw(); });
        lgWrap.appendChild(b);
      };
      mkL('', 'بدون شعار');
      S.logos.forEach(function (x) { mkL(x.id, x.name + (x.shared ? ' · مشارك' : '')); });
      var addL = el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: 'أضف شعاراً' });
      addL.addEventListener('click', function () { go('library', 'logos'); });
      lgWrap.appendChild(addL);
      ob.appendChild(field('الشعار (علامتك المائية)', lgWrap, 'اسحبه في المعاينة لتحديد مكانه، والمكان بيتحفظ لكل خدمة.'));
    }
    if (cur.fields.indexOf('intro') >= 0) {
      ob.appendChild(field('INTRO', introPicker(d, redraw), 'فيديو يتوضع في أول الفيديو الناتج، بصوته.'));
    }
    if (cur.fields.indexOf('cover') >= 0) {
      ob.appendChild(field('الغلاف (Thumbnail)', coverPicker(d, redraw), 'صورة تظهر غلافاً لملف الفيديو الناتج.'));
    }
    /* ---- الوضع والإرسال ---- */
    ob.appendChild(field('طريقة الطلب', seg([{ id: 'single', name: 'طلب فوري' }, { id: 'batch', name: 'دفعة' }], d.mode, function (v) { d.mode = v; save(); redraw(); }), d.mode === 'single' ? 'يبدأ التنفيذ مباشرة بعد الإرسال.' : 'الطلب يروح لصفحة «الدفعات» عشان تكمّل الجدول وتراجعه قبل الإرسال.'));
    var err = el('div', { class: 'pl-hint', style: 'color:#e0a095' });
    var send = el('button', { class: 'pl-btn is-gold', text: d.mode === 'batch' ? 'أضف للدفعة' : 'إرسال الطلب' });
    send.addEventListener('click', function () {
      var res = submitOrder(cur);
      if (res.error) { err.textContent = res.error; toast(res.error); return; }
      err.textContent = '';
      toast(res.msg);
      if (d.mode === 'batch') { go('batch'); } else { redraw(); }
    });
    ob.appendChild(el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
      send, el('button', { class: 'pl-btn is-ghost', text: 'شوف المعاينة', onclick: function () { var pv = document.querySelector('.pl-frame'); if (pv) pv.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }), err
    ]));
    optCard.appendChild(ob);
    wrap.appendChild(optCard);

    /* ---- المعاينة + آخر الطلبات ---- */
    var side = el('div', { style: 'display:flex;flex-direction:column;gap:10px' }, [
      card('معاينة النتيجة', null, [previewPane(cur)]),
      card('آخر طلباتك في الخدمة', [el('button', { class: 'pl-btn is-sm is-ghost', text: 'كل الطلبات', onclick: function () { go('orders'); } })], lastInService(cur.id))
    ]);
    wrap.appendChild(side);
    body.appendChild(wrap);
  }
  function svcIcon(id) {
    var p = {
      fx: '<path d="M4 5h16v14H4z"/><path d="M8 9h8"/><path d="M8 13h5"/>',
      'audio-loop': '<path d="M5 9v6"/><path d="M9 6v12"/><path d="M13 8v8"/><path d="M17 10v4"/>',
      'video-loop': '<path d="M4 7h11v10H4z"/><path d="M15 11l5-3v8l-5-3z"/>',
      merge: '<path d="M4 6h7l3 6h6"/><path d="M4 18h7l3-6"/>',
      cuts: '<path d="M4 12h6"/><path d="M14 12h6"/><path d="M10 8v8"/><path d="M14 8v8"/>',
      'ai-shorts': '<path d="M12 4l1.8 4.2L18 10l-4.2 1.8L12 16l-1.8-4.2L6 10l4.2-1.8z"/>',
      'ai-clips': '<path d="M5 6h14"/><path d="M5 12h9"/><path d="M5 18h5"/>'
    }[id] || '<circle cx="12" cy="12" r="8"/>';
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }
  function introPicker(d, redraw) {
    var wrap = el('div', { style: 'display:flex;gap:5px;flex-wrap:wrap;align-items:center' });
    var mk = function (id, name) {
      var b = el('button', { type: 'button', class: 'pl-btn is-sm' + (d.intro === id ? ' is-gold' : ''), text: name });
      b.addEventListener('click', function () { d.intro = id; save(); redraw(); });
      wrap.appendChild(b);
    };
    mk('', 'بدون INTRO');
    S.intros.forEach(function (x) { mk(x.id, x.name + (x.shared ? ' · مشارك' : '')); });
    var add = el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: 'أضف INTRO' });
    add.addEventListener('click', function () { go('library', 'intros'); });
    wrap.appendChild(add);
    return wrap;
  }
  function coverPicker(d, redraw) {
    var wrap = el('div', { style: 'display:flex;gap:5px;flex-wrap:wrap;align-items:center' });
    var mk = function (id, name) {
      var b = el('button', { type: 'button', class: 'pl-btn is-sm' + (d.cover === id ? ' is-gold' : ''), text: name });
      b.addEventListener('click', function () { d.cover = id; save(); redraw(); });
      wrap.appendChild(b);
    };
    mk('', 'بدون صورة');
    S.covers.forEach(function (x) { mk(x.id, x.name + (x.shared ? ' · مشارك' : '')); });
    var add = el('button', { type: 'button', class: 'pl-btn is-sm is-ghost', text: 'أضف صورة' });
    add.addEventListener('click', function () { go('library', 'covers'); });
    wrap.appendChild(add);
    return wrap;
  }
  function lastInService(id) {
    var list = S.orders.filter(function (o) { return o.service === id; }).slice(0, 4);
    if (!list.length) return empty('لسه مفيش طلبات في الخدمة دي. أول طلب هيظهر هنا بحالته.');
    var box = el('div', {});
    list.forEach(function (o) {
      box.appendChild(el('div', { class: 'pl-row' }, [
        el('div', { class: 'pl-row-main' }, [el('b', { text: o.title || linkHost(o.link) || 'طلب' }), el('span', { text: fmtDate(o.createdAt) + ' · ' + (o.link ? linkHost(o.link) : 'بدون رابط') })]),
        statusChip(o.status)
      ]));
    });
    return box;
  }
  var STATUS = { submitted: { t: 'مستلم', k: 'wait' }, queued: { t: 'في الانتظار', k: 'wait' }, working: { t: 'قيد التنفيذ', k: 'work' }, done: { t: 'مكتمل', k: 'ok' }, delivered: { t: 'متسلّم', k: 'ok' }, failed: { t: 'لم يكتمل', k: 'bad' } };
  function statusChip(st) { var s = STATUS[st] || STATUS.submitted; return chip(s.t, s.k); }

  /* ---------- إنشاء الطلب ---------- */
  function orderTitle(s, d) {
    var base = d.video || d.audio || d.design || (d.episodes && d.episodes[0]) || '';
    return s.name + (base ? ' · ' + linkHost(base) : '');
  }
  function validate(s, d) {
    if (s.fields.indexOf('video') >= 0 && !linkOk(d.video)) return 'الصق رابط فيديو صحيح من يوتيوب أو درايف.';
    if (s.fields.indexOf('audio') >= 0 && !linkOk(d.audio)) return 'الصق رابط الصوت (أو الفيديو) من يوتيوب أو درايف.';
    if (s.fields.indexOf('design') >= 0 && d.design && !linkOk(d.design)) return 'رابط التصميم لازم يكون من درايف ومشارك مع «أي شخص لديه الرابط».';
    if (s.fields.indexOf('episodes') >= 0) {
      var eps = d.episodes.filter(function (x) { return x && x.trim(); });
      if (eps.length < 2) return 'دمج الحلقات محتاج رابطين على الأقل.';
      for (var i = 0; i < eps.length; i++) if (!linkOk(eps[i])) return 'الحلقة ' + arNum(i + 1) + ' رابطها مش صحيح.';
    }
    if (s.fields.indexOf('times') >= 0 && !timesOk(d.times)) return 'اكتب أوقات القص من-إلى، مثل 0:30-1:05، وبينها فاصلة.';
    if (s.fields.indexOf('exclude') >= 0 && d.exclude && !timesOk(d.exclude)) return 'استبعاد الأوقات مكتوب غلط — اكتبه من-إلى مثل 0:00-1:30.';
    if (s.ai && plan().ai === 0) return 'خدمات الذكاء الاصطناعي في الباقات المدفوعة. افتح «الباقات» واطلب تفعيل باقة.';
    if (s.ai && aiLeft() <= 0) return 'خلصت حصة الذكاء الاصطناعي الشهر ده. تتجدد أول الشهر أو بباقة أكبر.';
    if (quotaLeft() <= 0) return 'خلصت طلبات الشهر. تتجدد أول الشهر أو بباقة أكبر.';
    return '';
  }
  function submitOrder(s) {
    var d = draft(s.id);
    var bad = validate(s, d);
    if (bad) return { error: bad };
    if (d.mode === 'batch') {
      S.batchRows = S.batchRows || [];
      S.batchRows.push({ id: uid('r'), service: s.id, link: d.video || d.audio || (d.episodes && d.episodes.filter(Boolean)[0]) || '', design: d.design, audio: d.audio, repeat: d.repeat, exclude: d.exclude, note: '' });
      save();
      return { msg: 'اتضاف للدفعة — راجعه وأرسله من صفحة «الدفعات».' };
    }
    var o = {
      id: uid('o'), service: s.id, title: orderTitle(s, d), link: d.video || d.audio || (d.episodes && d.episodes.filter(Boolean)[0]) || '',
      design: d.design || '', audio: d.audio || '', episodes: (d.episodes || []).filter(Boolean),
      repeat: d.repeat, count: d.count, bg: d.bg, effect: d.effect, strength: d.strength, speed: d.speed,
      intro: d.intro, cover: d.cover, exclude: d.exclude, times: d.times,
      status: 'submitted', createdAt: Date.now(), requester: S.account.email || 'أنت'
    };
    S.orders.unshift(o);
    S.usage.orders++;
    if (s.ai) S.usage.ai++;
    save();
    notify('طلب جديد: ' + s.name, o.title || '', 'order');
    return { msg: 'الطلب اتسجل. تجده في «طلباتي».' };
  }


  /* ---------- تنفيذ الطلب محليًا (تصدير حقيقي في المتصفح) ---------- */
  function needsFile(s) { return ['video', 'episodes'].some(function (f) { return s.fields.indexOf(f) >= 0; }); }
  function parseTimes(v) {
    var out = [];
    String(v || '').split(/[,،]/).forEach(function (part) {
      var m = part.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*-\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (!m) return;
      var a = (+m[1]) * 60 + (+m[2]) + (m[3] ? (+m[3]) / 60 : 0);
      var b = (+m[4]) * 60 + (+m[5]) + (m[6] ? (+m[6]) / 60 : 0);
      if (b > a) out.push([a, b]);
    });
    return out;
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return arNum(m) + ':' + arNum(pad(s));
  }
  function executeOrder(o, rerender) {
    var s = svc(o.service) || svc('fx');
    var box = el('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    var fileIn = el('input', { type: 'file', accept: 'video/*', style: 'display:none' });
    var picked = null;
    var pickRow = el('div', { class: 'pl-drop' }, [el('b', { text: 'اختار ملف الفيديو من جهازك' }), el('span', { text: 'التنفيذ بيشتغل على ملف مرفوع من جهازك — روابط يوتيوب مش بتتنزّل هنا.' })]);
    pickRow.addEventListener('click', function () { fileIn.click(); });
    fileIn.addEventListener('change', function () {
      picked = fileIn.files[0] || null;
      if (picked) { pickRow.querySelector('b').textContent = picked.name; pickRow.querySelector('span').textContent = (Math.round(picked.size / 1048576 * 10) / 10) + ' ميجا · جاهز'; }
    });
    var summary = el('div', { class: 'pl-kv' }, [
      el('dt', { text: 'الخدمة' }), el('dd', { text: s.name }),
      el('dt', { text: 'الرابط' }), el('dd', { text: o.link || '—' }),
      el('dt', { text: 'التكرار' }), el('dd', { text: o.repeat ? arNum(o.repeat) + ' مرة' : '—' }),
      el('dt', { text: 'التأثير' }), el('dd', { text: (o.effect && o.effect !== 'none' ? effectName(o.effect) : 'بدون') + (o.strength ? ' · ' + arNum(o.strength) + '٪' : '') }),
      el('dt', { text: 'الشعار' }), el('dd', { text: o.logo ? 'نعم' : 'بدون' }),
      el('dt', { text: 'المقدمة' }), el('dd', { text: o.intro ? introName(o.intro) : 'بدون' }),
      el('dt', { text: 'أوقات القص' }), el('dd', { text: o.times || '—' })
    ]);
    var needFile = needsFile(s) || !o.file;
    box.appendChild(fileIn);
    if (needFile) box.appendChild(pickRow);
    box.appendChild(summary);
    var progWrap = el('div', { style: 'display:none;flex-direction:column;gap:6px' }, [
      el('div', { class: 'pl-hint', id: 'pl-prog-lbl', text: 'بنجهّز…' }),
      el('div', { class: 'pl-meter' }, [el('i', { id: 'pl-prog-bar', style: 'width:0%' })])
    ]);
    box.appendChild(progWrap);
    var outRow = el('div', { style: 'display:none;gap:8px;flex-wrap:wrap' });
    box.appendChild(outRow);
    var m = modal('تنفيذ الطلب: ' + s.name, [box], function () { return false; }, 'إغلاق');
    var footer = m.querySelector('footer');
    footer.innerHTML = '';
    var startBtn = el('button', { class: 'pl-btn is-gold', text: 'ابدأ التنفيذ' });
    var closeBtn = el('button', { class: 'pl-btn is-ghost', text: 'إغلاق', onclick: function () { m.remove(); } });
    footer.appendChild(closeBtn); footer.appendChild(startBtn);
    startBtn.addEventListener('click', async function () {
      if (needFile && !picked) { toast('اختار ملف الفيديو الأول'); return; }
      startBtn.disabled = true; startBtn.textContent = 'بينفّذ…';
      progWrap.style.display = 'flex';
      /* نبدأ تشغيل الفيديو جوه نفس ضغطة الزرار عشان المتصفح يسمح بالصوت */
      var url = URL.createObjectURL(picked);
      var vEl = document.createElement('video');
      vEl.src = url; vEl.playsInline = true; vEl.preload = 'auto';
      var primed = vEl.play(); primed.catch(function () {});
      try {
        var cb = function (p, lbl) {
          var bar = m.querySelector('#pl-prog-bar'); if (bar) bar.style.width = Math.round(p * 100) + '%';
          var l = m.querySelector('#pl-prog-lbl'); if (l) l.textContent = lbl;
        };
        var res;
        try { res = await exportMp4(o, picked, cb, vEl); }
        catch (eMp4) {
          window.__mp4Err = (eMp4 && eMp4.message) || String(eMp4);
          console.warn('MP4 غير متاح، بنرجع لـwebm:', eMp4);
          if (cb) cb(0, 'MP4 مش متاح هنا (' + window.__mp4Err + ') — بنصدّر WebM…');
          res = await renderVideo(o, picked, cb, vEl, url);
          res.fallback = true;
        }
        o.status = 'done'; o.doneAt = Date.now(); o.outSize = res.size; o.outName = res.name;
        save();
        notify('طلب اكتمل: ' + s.name, o.title + ' · ' + (Math.round(res.size / 1048576 * 10) / 10) + ' ميجا', 'order');
        var dl = el('button', { class: 'pl-btn is-gold', text: 'نزّل الفيديو' });
        dl.addEventListener('click', function () {
          var a = el('a', { href: res.url, download: res.name }); document.body.appendChild(a); a.click();
          setTimeout(function () { a.remove(); }, 1000); toast('بينزل على جهازك');
        });
        outRow.style.display = 'flex';
        outRow.appendChild(dl);
        outRow.appendChild(el('span', { class: 'pl-chip is-ok', text: 'خلص · ' + (Math.round(res.size / 1048576 * 10) / 10) + ' ميجا' }));
        startBtn.textContent = 'خلاص';
        var lbl2 = m.querySelector('#pl-prog-lbl');
        if (lbl2) lbl2.textContent = 'الملف جاهز (' + (res.fallback ? 'WebM' : (res.audio ? 'MP4 · H.264 + AAC' : 'MP4 · H.264 من غير صوت — المتصفح ده مش بيدعم ترميز AAC')) + ') — اضغط «نزّل الفيديو».';
        try { vEl.pause(); } catch (e) {}
        if (rerender) rerender();
      } catch (e) {
        console.error(e);
        startBtn.disabled = false; startBtn.textContent = 'جرّب تاني';
        var l3 = m.querySelector('#pl-prog-lbl'); if (l3) l3.textContent = 'التنفيذ وقف: ' + (e && e.message ? e.message : e);
      }
    });
    return m;
  }

  /* ---------- تصدير MP4 (H.264 + AAC) بـWebCodecs ---------- */
  async function exportMp4(o, file, onProgress, vPre) {
    if (!window.VideoEncoder || !window.AudioEncoder) throw new Error('المتصفح مش بيدعم WebCodecs');
    var mod = await import('./mp4-muxer.mjs');
    var Muxer = mod.Muxer, ArrayBufferTarget = mod.ArrayBufferTarget;
    var url = URL.createObjectURL(file);
    var v = vPre || document.createElement('video');
    if (!vPre) { v.src = url; v.playsInline = true; v.preload = 'auto'; }
    await new Promise(function (res, rej) { if (v.readyState >= 1) return res(); v.onloadedmetadata = res; v.onerror = function () { rej(new Error('الملف مش مقروء')); }; });
    var srcW = v.videoWidth, srcH = v.videoHeight;
    var W = Math.min(1080, srcW), H = Math.round(W * (srcH / srcW) / 2) * 2;
    var FPS = 30;
    var vCfg = { codec: 'avc1.42001f', width: W, height: H, bitrate: 4000000, framerate: FPS, avc: { format: 'avc' } };
    var vs = await VideoEncoder.isConfigSupported(vCfg).catch(function () { return { supported: false }; });
    if (!vs || !vs.supported) throw new Error('المتصفح مش بيدعم H.264');
    /* الصوت */
    var audioBuf = null;
    try {
      var ab = await file.arrayBuffer();
      var AC = window.AudioContext || window.webkitAudioContext;
      var actx = new AC();
      audioBuf = await actx.decodeAudioData(ab.slice(0));
      actx.close && actx.close();
    } catch (e) { audioBuf = null; }
    var aCfg = audioBuf ? { codec: 'mp4a.40.2', sampleRate: audioBuf.sampleRate, numberOfChannels: Math.min(2, audioBuf.numberOfChannels), bitrate: 128000 } : null;
    if (aCfg) {
      var as = await AudioEncoder.isConfigSupported(aCfg).catch(function () { return { supported: false }; });
      if (!as || !as.supported) aCfg = null;
    }
    /* لو الملف فيه صوت والمتصفح مش بيدعم AAC: مانطلعش MP4 ساكت — نرجع لـWebM بالصوت */
    if (audioBuf && audioBuf.length > 0 && !aCfg) throw new Error('المتصفح ده مش بيدعم صوت AAC في MP4 — بنصدّر WebM بالصوت');
    /* التخطيط الزمني */
    var segs = parseTimes(o.times);
    var reps = Math.max(1, Math.min(100, +o.repeat || 1));
    var dur = v.duration;
    if (!isFinite(dur) || dur <= 0) dur = 0;
    if (!dur) throw new Error('مدة الفيديو مش مقروءة');
    if (!segs.length) segs = [[0, dur]];
    var spans = [];
    for (var r = 0; r < reps; r++) for (var k = 0; k < segs.length; k++) spans.push(segs[k]);
    var totalSpan = spans.reduce(function (a, s2) { return a + (s2[1] - s2[0]); }, 0);
    /* تجهيز الصوت للخط الزمني */
    var aData = null;
    if (audioBuf) {
      var chs = Math.min(2, audioBuf.numberOfChannels);
      var sr = audioBuf.sampleRate;
      var totalSamples = Math.round(totalSpan * sr);
      var out = [];
      for (var c = 0; c < chs; c++) out.push(new Float32Array(totalSamples));
      var pos = 0;
      spans.forEach(function (s2) {
        var a = Math.max(0, Math.round(s2[0] * sr)), b = Math.min(audioBuf.length, Math.round(s2[1] * sr));
        for (var c2 = 0; c2 < chs; c2++) {
          var srcCh = audioBuf.getChannelData(Math.min(c2, audioBuf.numberOfChannels - 1));
          out[c2].set(srcCh.subarray(a, b), pos);
        }
        pos += (b - a);
      });
      aData = { chs: chs, sr: sr, data: out, frames: totalSamples };
    }
    var target = new ArrayBufferTarget();
    var mux = new Muxer({
      target: target,
      video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      audio: aData ? { codec: 'aac', sampleRate: aData.sr, numberOfChannels: aData.chs } : undefined,
      fastStart: 'in-memory'
    });
    var encErr = null;
    var vEnc = new VideoEncoder({ output: function (chunk, meta) { mux.addVideoChunk(chunk, meta); }, error: function (e) { encErr = e; } });
    vEnc.configure(vCfg);
    var aEnc = null;
    if (aData && aCfg) {
      aEnc = new AudioEncoder({ output: function (chunk, meta) { mux.addAudioChunk(chunk, meta); }, error: function (e) { encErr = e; } });
      aEnc.configure(aCfg);
      /* ترميز الصوت أولاً */
      var CH = 1024;
      for (var off = 0; off < aData.frames; off += CH) {
        var n = Math.min(CH, aData.frames - off);
        var planar = new Float32Array(n * aData.chs);
        for (var c3 = 0; c3 < aData.chs; c3++) planar.set(aData.data[c3].subarray(off, off + n), c3 * n);
        var ad = new AudioData({
          format: 'f32-planar', sampleRate: aData.sr, numberOfFrames: n, numberOfChannels: aData.chs,
          timestamp: Math.round((off / aData.sr) * 1e6), data: planar
        });
        aEnc.encode(ad); ad.close();
      }
    }
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var logo = null;
    if (o.logo) { for (var i2 = 0; i2 < S.logos.length; i2++) if (S.logos[i2].id === o.logo && S.logos[i2].data) logo = S.logos[i2].data; }
    if (logo) { var li = new Image(); li.src = logo; await new Promise(function (r2) { li.onload = r2; li.onerror = r2; }); logo = li; }
    var fx = o.effect && o.effect !== 'none' ? { s: (o.strength || 60) / 100, sp: o.speed || 1, parts: [] } : null;
    if (fx) for (var p2 = 0; p2 < 60; p2++) fx.parts.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 4, vx: (Math.random() - .5) * 1.2 * fx.sp, vy: -(0.5 + Math.random() * 3) * fx.sp, a: .2 + Math.random() * .8 });
    var t = 0, frameIdx = 0;
    var totalFrames = Math.max(1, Math.round(totalSpan * FPS));
    for (var sp2 = 0; sp2 < spans.length; sp2++) {
      var a3 = spans[sp2][0], b3 = spans[sp2][1];
      var steps = Math.max(1, Math.round((b3 - a3) * FPS));
      for (var f = 0; f < steps; f++) {
        if (encErr) throw encErr;
        var tt = a3 + (f / FPS);
        await new Promise(function (res) {
          var done = false;
          var h = function () { if (done) return; done = true; v.removeEventListener('seeked', h); res(); };
          v.addEventListener('seeked', h);
          v.currentTime = Math.min(tt, Math.max(0, dur - 0.001));
          setTimeout(function () { if (!done) { done = true; v.removeEventListener('seeked', h); res(); } }, 700);
        });
        drawCover(ctx, W, H, v);
        if (fx) {
          fx.parts.forEach(function (pt) {
            pt.x += pt.vx; pt.y += pt.vy;
            if (pt.y < -8) { pt.y = H + 6; pt.x = Math.random() * W; }
            if (pt.x < -8) pt.x = W + 6; if (pt.x > W + 8) pt.x = -6;
            ctx.globalAlpha = Math.min(1, pt.a * fx.s); ctx.fillStyle = '#d3ac57';
            ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.2832); ctx.fill();
          });
          ctx.globalAlpha = 1;
        }
        if (logo) {
          var lw = W * ((o.logoSize || 18) / 100), lh = lw * ((logo.height / logo.width) || 1);
          ctx.globalAlpha = 0.95;
          ctx.drawImage(logo, W * ((o.logoX == null ? 24 : o.logoX) / 100), H * ((o.logoY == null ? 16 : o.logoY) / 100), lw, lh);
          ctx.globalAlpha = 1;
        }
        var vf = new VideoFrame(cv, { timestamp: Math.round((frameIdx / FPS) * 1e6), duration: Math.round(1e6 / FPS) });
        vEnc.encode(vf, { keyFrame: frameIdx % (FPS * 2) === 0 });
        vf.close();
        frameIdx++;
        if (frameIdx % 10 === 0) {
          if (onProgress) onProgress(Math.min(0.98, frameIdx / totalFrames), 'بصدّر MP4… إطار ' + arNum(frameIdx) + ' من ' + arNum(totalFrames));
          await new Promise(function (r3) { setTimeout(r3, 0); });
        }
      }
      t += (b3 - a3);
    }
    await vEnc.flush();
    if (aEnc) { await aEnc.flush(); aEnc.close(); }
    vEnc.close();
    mux.finalize();
    var blob = new Blob([target.buffer], { type: 'video/mp4' });
    if (!blob.size) throw new Error('التصدير مارجعش بيانات');
    if (onProgress) onProgress(1, 'خلص');
    return { blob: blob, url: URL.createObjectURL(blob), size: blob.size, name: (o.title || 'طلب').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40) + '.mp4', codec: aEnc ? 'h264+aac' : 'h264', audio: !!aEnc };
  }

  function drawCover(ctx, W, H, v) {
    var vr = (v.videoWidth || 16) / (v.videoHeight || 9), cr = W / H;
    var dw = W, dh = H, dx = 0, dy = 0;
    if (vr > cr) { dh = H; dw = H * vr; dx = (W - dw) / 2; } else { dw = W; dh = W / vr; dy = (H - dh) / 2; }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(v, dx, dy, dw, dh);
  }
  async function renderVideo(o, file, onProgress, vPre, urlPre) {
    if (!file) throw new Error('محتاج ملف الفيديو');
    var url = urlPre || URL.createObjectURL(file);
    var v = vPre || document.createElement('video');
    if (!vPre) { v.src = url; v.playsInline = true; v.crossOrigin = 'anonymous'; v.preload = 'auto'; }
    await new Promise(function (res, rej) { v.onloadedmetadata = res; v.onerror = function () { rej(new Error('المتصفح مش قادر يقرا الملف ده')); }; });
    if (!v.videoWidth) throw new Error('الملف مفيهوش صورة فيديو');
    var W = 1080, H = Math.round(1080 * (v.videoHeight / v.videoWidth) / 2) * 2;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var stream = cv.captureStream(30);
    try {
      var vs = v.captureStream ? v.captureStream() : null;
      if (vs) vs.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
    } catch (e) {}
    var mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].filter(function (x) { return window.MediaRecorder && MediaRecorder.isTypeSupported(x); })[0];
    if (!mime) throw new Error('المتصفح ده مش بيدعم التسجيل');
    var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4500000 });
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (res) { rec.onstop = res; });
    rec.start(1000);
    var logo = null;
    if (o.logo) { for (var i = 0; i < S.logos.length; i++) if (S.logos[i].id === o.logo && S.logos[i].data) logo = S.logos[i].data; }
    if (logo) { var li = new Image(); li.src = logo; await new Promise(function (r) { li.onload = r; li.onerror = r; }); logo = li; }
    var fx = o.effect && o.effect !== 'none' ? { kind: o.effect, s: (o.strength || 60) / 100, sp: o.speed || 1, parts: [] } : null;
    if (fx) for (var p = 0; p < 60; p++) fx.parts.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 4, vx: (Math.random() - .5) * 1.2 * fx.sp, vy: -(0.5 + Math.random() * 3) * fx.sp, a: .2 + Math.random() * .8 });
    function drawFx() {
      if (!fx) return;
      fx.parts.forEach(function (pt) {
        pt.x += pt.vx; pt.y += pt.vy;
        if (pt.y < -8) { pt.y = H + 6; pt.x = Math.random() * W; }
        if (pt.x < -8) pt.x = W + 6; if (pt.x > W + 8) pt.x = -6;
        ctx.globalAlpha = Math.min(1, pt.a * fx.s);
        ctx.fillStyle = '#d3ac57'; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.2832); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    function drawLogo() {
      if (!logo) return;
      var lw = W * ((o.logoSize || 18) / 100), lh = lw * (logo.height / logo.width || 1);
      var x = W * ((o.logoX == null ? 24 : o.logoX) / 100), y = H * ((o.logoY == null ? 16 : o.logoY) / 100);
      ctx.globalAlpha = 0.95; ctx.drawImage(logo, x, y, lw, lh); ctx.globalAlpha = 1;
    }
    var segs = parseTimes(o.times);
    var reps = Math.max(1, Math.min(100, +o.repeat || 1));
    var dur = v.duration || 0;
    var totalSec = segs.length ? segs.reduce(function (a, s2) { return a + (s2[1] - s2[0]); }, 0) * reps : dur * reps;
    var t0 = performance.now();
    var raf = 0;
    function paint() {
      if (v.readyState >= 2) drawCover(ctx, W, H, v);
      drawFx(); drawLogo();
      raf = requestAnimationFrame(paint);
    }
    paint();
    async function playFrom(a, b) {
      v.currentTime = a;
      await new Promise(function (r) { var h = function () { v.removeEventListener('seeked', h); r(); }; v.addEventListener('seeked', h); });
      try { await v.play(); }
      catch (e) { v.muted = true; await v.play(); }
      await new Promise(function (res) {
        var done = false;
        var onTime = function () {
          if (done) return;
          var el2 = (performance.now() - t0) / 1000;
          if (onProgress) onProgress(Math.min(0.99, el2 / Math.max(1, totalSec)), 'بينفّذ… ' + fmtClock(el2) + ' من ' + fmtClock(totalSec));
          if (b != null && v.currentTime >= b) { done = true; v.pause(); v.removeEventListener('timeupdate', onTime); res(); }
        };
        v.addEventListener('timeupdate', onTime);
        v.addEventListener('ended', function onEnd() {
          if (done) return; done = true; v.removeEventListener('ended', onEnd); v.removeEventListener('timeupdate', onTime); res();
        }, { once: true });
      });
    }
    for (var rep = 0; rep < reps; rep++) {
      if (segs.length) { for (var k = 0; k < segs.length; k++) await playFrom(segs[k][0], segs[k][1]); }
      else await playFrom(0, null);
    }
    cancelAnimationFrame(raf);
    rec.stop();
    await stopped;
    v.pause(); URL.revokeObjectURL(url);
    var blob = new Blob(chunks, { type: mime });
    if (!blob.size) throw new Error('التصدير مارجعش بيانات');
    if (onProgress) onProgress(1, 'خلص');
    return { blob: blob, url: URL.createObjectURL(blob), size: blob.size, name: (o.title || 'طلب').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40) + '.webm' };
  }

  /* ---------- طلباتي ---------- */
  function allOrders() {
    var a = appState();
    var fromApp = (a && a.requests ? a.requests : []).map(function (r) {
      return { id: r.id, service: r.kind === 'shorts' ? 'ai-shorts' : 'fx', title: r.title || 'طلب', link: r.link || '', status: r.status, createdAt: r.createdAt, fromApp: true, file: r.file };
    });
    return S.orders.concat(fromApp).sort(function (x, y) { return (y.createdAt || 0) - (x.createdAt || 0); });
  }
  function renderOrders() {
    var list = allOrders();
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var st = { f: 'all', s: 'all' };
    var bodyBox = el('div', {});
    body.appendChild(head('طلباتي', 'كل الطلبات', 'كل طلب ونتيجته وحالته في مكان واحد — طلبات مركز الخدمات وطلبات البوابة مع بعض.', [
      el('button', { class: 'pl-btn is-gold', text: 'اطلب خدمة', onclick: function () { go('services'); } })
    ]));
    body.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px' }, [
      seg([{ id: 'all', name: 'الكل' }, { id: 'today', name: 'اليوم' }, { id: 'yesterday', name: 'أمس' }, { id: 'open', name: 'شغّال' }, { id: 'done', name: 'خلص' }], 'all', function (v) { st.f = v; paint(); }),
      seg([{ id: 'all', name: 'كل الخدمات' }].concat(SERVICES.map(function (s) { return { id: s.id, name: s.name }; })), 'all', function (v) { st.s = v; paint(); })
    ]));
    body.appendChild(bodyBox);
    function paint() {
      bodyBox.innerHTML = '';
      var rows = list.filter(function (o) {
        if (st.s !== 'all' && o.service !== st.s) return false;
        if (st.f === 'today') return (o.createdAt || 0) >= today.getTime();
        if (st.f === 'yesterday') return (o.createdAt || 0) < today.getTime() && (o.createdAt || 0) >= today.getTime() - 864e5;
        if (st.f === 'open') return ['submitted', 'queued', 'working'].indexOf(o.status) >= 0;
        if (st.f === 'done') return ['done', 'delivered', 'ready'].indexOf(o.status) >= 0;
        return true;
      });
      var c = card('الطلبات (' + num(rows.length) + ')', [el('button', { class: 'pl-btn is-sm is-ghost', text: 'تصدير CSV', onclick: function () { exportCsv('orders', rows); } })], []);
      if (!rows.length) { c.appendChild(empty('مفيش طلبات بالفلتر ده. ابدأ من «الخدمات».')); bodyBox.appendChild(c); return; }
      c.appendChild(el('div', { class: 'pl-scroll' }, [
        el('table', { class: 'pl-table' }, [
          el('thead', {}, [el('tr', {}, ['الخدمة', 'الطلب', 'الحالة', 'التاريخ', ''].map(function (h) { return el('th', { text: h }); }))]),
          el('tbody', {}, rows.map(function (o) {
            var s = svc(o.service) || { name: o.service };
            return el('tr', {}, [
              el('td', {}, [el('b', { style: 'font-weight:500', text: s.name }), o.fromApp ? chip('من البوابة') : null]),
              el('td', {}, [el('div', { text: o.title || '—', style: 'max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }), el('span', { class: 'pl-hint', text: o.link ? linkHost(o.link) : '' })]),
              el('td', {}, [statusChip(o.status === 'ready' ? 'done' : o.status)]),
              el('td', { class: 'num pl-date', text: fmtDate(o.createdAt || Date.now()) }),
              el('td', { style: 'white-space:nowrap' }, [
                o.fromApp ? null : el('button', { class: 'pl-btn is-sm is-gold', text: 'نفّذ', onclick: function () { executeOrder(o, function () { show('orders'); }); } }),
                el('button', { class: 'pl-btn is-sm is-ghost', text: 'إعادة', onclick: function () { reorder(o); } }),
                el('button', { class: 'pl-btn is-sm is-danger', text: 'حذف', onclick: function () { delOrder(o); } })
              ])
            ]);
          }))
        ])
      ]));
      bodyBox.appendChild(c);
    }
    paint();
  }
  function reorder(o) {
    var d = draft(o.service);
    if (o.link) { if (svc(o.service) && svc(o.service).fields.indexOf('audio') >= 0) d.audio = o.link; else d.video = o.link; }
    if (o.design) d.design = o.design;
    if (o.repeat) d.repeat = o.repeat;
    if (o.effect) d.effect = o.effect;
    save();
    go('services', o.service);
    toast('اتفتحت الخدمة باختيارات الطلب — راجعها وأرسل.');
  }
  function delOrder(o) {
    if (o.fromApp) { toast('الطلب ده من البوابة — امسحه من صفحة «الطلبات» في البوابة.'); return; }
    modal('حذف الطلب', [el('p', { class: 'pl-hint', text: 'الطلب هيتشال من القائمة عندك. النتيجة على درايف مش هتتأثر.' })], function () {
      S.orders = S.orders.filter(function (x) { return x.id !== o.id; });
      save(); toast('الطلب اتشال'); show('orders');
    }, 'احذف');
  }

  /* ---------- CSV / Excel ---------- */
  function download(name, blob) {
    var a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
  }
  function exportCsv(name, rows) {
    var cols = Object.keys(rows[0] || {});
    var lines = [cols.join(',')].concat(rows.map(function (r) {
      return cols.map(function (c) { var v = r[c]; v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',');
    }));
    download(name + '.csv', new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    toast('اتنزّل ملف CSV');
  }
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      var crc = crc32(data);
      var lh = new Uint8Array(30 + name.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
      lh.set(name, 30);
      parts.push(lh, data);
      var ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
      ch.set(name, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    var cdSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function xlsx(rows, sheetName) {
    function cell(ref, v) {
      if (v === '' || v == null) return '';
      if (typeof v === 'number') return '<c r="' + ref + '"><v>' + v + '</v></c>';
      return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
    }
    var colName = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rows.map(function (r, ri) {
        return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) { return cell(colName(ci) + (ri + 1), v); }).join('') + '</row>';
      }).join('') + '</sheetData></worksheet>';
    return zipStore([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + esc(sheetName || 'Sheet1') + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: xml }
    ]);
  }
  function unzip(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
    var i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Error('ملف مش صالح');
    var count = dv.getUint16(i + 10, true), off = dv.getUint32(i + 16, true);
    for (var n = 0; n < count; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true);
      var csize = dv.getUint32(off + 20, true);
      var nlen = dv.getUint16(off + 28, true), elen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
      var lho = dv.getUint32(off + 42, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nlen));
      var lnlen = dv.getUint16(lho + 26, true), lelen = dv.getUint16(lho + 28, true);
      var start = lho + 30 + lnlen + lelen;
      out[name] = { data: u8.subarray(start, start + csize), method: method };
      off += 46 + nlen + elen + clen;
    }
    return out;
  }
  async function readZipText(entry) {
    if (!entry) return '';
    if (entry.method === 0) return new TextDecoder().decode(entry.data);
    if (typeof DecompressionStream === 'undefined') throw new Error('المتصفح ده مش بيفك ضغط الملفات');
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([entry.data]).stream().pipeThrough(ds);
    return await new Response(stream).text();
  }
  async function readXlsx(file) {
    var buf = await file.arrayBuffer();
    var z = unzip(buf);
    var sheetName = Object.keys(z).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort()[0];
    var shared = [];
    if (z['xl/sharedStrings.xml']) {
      var sx = new DOMParser().parseFromString(await readZipText(z['xl/sharedStrings.xml']), 'text/xml');
      shared = Array.prototype.map.call(sx.getElementsByTagName('si'), function (si) {
        return Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent; }).join('');
      });
    }
    var doc = new DOMParser().parseFromString(await readZipText(z[sheetName]), 'text/xml');
    var rows = [];
    Array.prototype.forEach.call(doc.getElementsByTagName('row'), function (r) {
      var cells = [];
      Array.prototype.forEach.call(r.getElementsByTagName('c'), function (c) {
        var ref = c.getAttribute('r') || '', col = ref.replace(/[0-9]/g, '');
        var idx = 0; for (var i = 0; i < col.length; i++) idx = idx * 26 + (col.charCodeAt(i) - 64);
        var t = c.getAttribute('t'), v = '';
        if (t === 's') { var iv = c.getElementsByTagName('v')[0]; v = iv ? (shared[+iv.textContent] || '') : ''; }
        else if (t === 'inlineStr') { v = Array.prototype.map.call(c.getElementsByTagName('t'), function (x) { return x.textContent; }).join(''); }
        else { var vv = c.getElementsByTagName('v')[0]; v = vv ? vv.textContent : ''; }
        cells[idx - 1] = v;
      });
      rows.push(cells.map(function (x) { return x == null ? '' : x; }));
    });
    return rows;
  }
  var BATCH_COLS = [
    { k: 'service', h: 'الخدمة' }, { k: 'link', h: 'الرابط' }, { k: 'design', h: 'التصميم' },
    { k: 'audio', h: 'الصوت' }, { k: 'repeat', h: 'التكرار' }, { k: 'exclude', h: 'الاستبعاد' }, { k: 'note', h: 'اسم الطلب' }
  ];
  function headerMap(row) {
    var map = {}, hit = false;
    row.forEach(function (cell, i) {
      var v = String(cell || '').trim().toLowerCase();
      if (/^(link|url|رابط|الرابط)$/.test(v)) { map.link = i; hit = true; }
      else if (/^(design|تصميم|التصميم)$/.test(v)) { map.design = i; hit = true; }
      else if (/^(audio|صوت|الصوت)$/.test(v)) { map.audio = i; hit = true; }
      else if (/^(repeat|تكرار|التكرار|count)$/.test(v)) { map.repeat = i; hit = true; }
      else if (/^(exclude|استبعاد|الاستبعاد)$/.test(v)) { map.exclude = i; hit = true; }
      else if (/^(name|اسم|title|عنوان)$/.test(v)) { map.note = i; hit = true; }
      else if (/^(service|خدمة|الخدمة)$/.test(v)) { map.service = i; hit = true; }
    });
    return hit ? map : null;
  }

  /* ---------- الدفعات ---------- */
  function batchRows() { S.batchRows = S.batchRows || []; return S.batchRows; }
  function rowBad(r) {
    if (!r.link || !linkOk(r.link)) return 'الرابط مش صحيح';
    if (r.repeat && (+r.repeat < 1 || +r.repeat > 100)) return 'التكرار من ١ لـ ١٠٠';
    if (r.exclude && !timesOk(r.exclude)) return 'الاستبعاد مكتوب غلط';
    return '';
  }
  function renderBatch() {
    var rows = batchRows();
    body.appendChild(head('الدفعات', 'طلبات في جدول واحد', 'الصق صفوف من Google Sheets أو Excel، أو ارفع ملف، وراجع كل سطر قبل الإرسال. كل سطر طلب، والحد الأقصى ' + arNum(MAX_ROWS) + ' سطر في المرة.', [
      el('button', { class: 'pl-btn', text: 'نموذج Excel', onclick: function () {
        var head = BATCH_COLS.map(function (c) { return c.h; });
        var sample = ['fx', 'https://youtu.be/XXXXXXXXXXX', 'https://drive.google.com/file/d/XXXXXXXX/view', '', 1, '', 'اسم الطلب'];
        download('نموذج-الدفعة.xlsx', xlsx([head, sample], 'الدفعة'));
        toast('اتنزّل النموذج بنفس أسماء الأعمدة');
      } }),
      el('button', { class: 'pl-btn is-gold', text: 'أرسل الدفعة', onclick: sendBatch })
    ]));
    var fileIn = el('input', { type: 'file', accept: '.xlsx,.csv,text/csv', style: 'display:none' });
    fileIn.addEventListener('change', async function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      try {
        var data;
        if (/\.csv$/i.test(f.name)) {
          var txt = await f.text();
          data = txt.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split(','); });
        } else data = await readXlsx(f);
        addRows(data, f.name);
      } catch (e) { toast('مش قادرين نقرا الملف: ' + e.message); }
      fileIn.value = '';
    });
    var drop = el('div', { class: 'pl-drop', onclick: function () { fileIn.click(); } }, [
      el('b', { text: 'ارفع ملف Excel' }), el('span', { text: 'اسحب الملف هنا أو اضغط للاختيار — يقبل xlsx و csv' })
    ]);
    body.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:stretch;margin-bottom:10px' }, [
      el('div', { style: 'flex:1 1 260px' }, [drop]), fileIn,
      el('div', { style: 'flex:1 1 200px;display:flex;flex-direction:column;gap:6px' }, [
        el('button', { class: 'pl-btn', text: 'لصق صفوف', onclick: pasteModal }),
        el('button', { class: 'pl-btn is-ghost', text: 'امسح الجدول', onclick: function () { S.batchRows = []; save(); show('batch'); } })
      ])
    ]));
    var valid = rows.filter(function (r) { return !rowBad(r); }).length;
    var c = card('جدول الدفعة (' + num(rows.length) + ' سطر · ' + num(valid) + ' سليم)', [], []);
    if (!rows.length) { c.appendChild(empty('مفيش سطور. الصق صفوف من شيت أو ارفع ملف إكسل، أو ابدأ من صفحة «الخدمات» واضغط «أضف للدفعة».')); body.appendChild(c); return; }
    var tb = el('table', { class: 'pl-table' });
    tb.appendChild(el('thead', {}, [el('tr', {}, ['#', 'الخدمة', 'الرابط', 'التصميم', 'الصوت', 'التكرار', 'الاستبعاد', 'اسم الطلب', 'الحالة', ''].map(function (h) { return el('th', { text: h }); }))]));
    var tbody = el('tbody', {});
    rows.forEach(function (r, i) {
      var bad = rowBad(r);
      var sel = el('select', { class: 'pl-select', style: 'min-width:110px' }, SERVICES.map(function (s) {
        return el('option', { value: s.id, selected: s.id === r.service }, [s.name]);
      }));
      sel.addEventListener('change', function () { r.service = sel.value; save(); });
      var cellInput = function (key, w) {
        var inp = input(r[key] == null ? '' : r[key], { dir: 'ltr' });
        inp.style.minWidth = (w || 140) + 'px';
        inp.addEventListener('input', function () { r[key] = inp.value; save(); var b = rowBad(r); st.textContent = b || 'سليم'; st.className = 'pl-chip' + (b ? ' is-bad' : ' is-ok'); });
        return inp;
      };
      var st = chip(bad || 'سليم', bad ? 'bad' : 'ok');
      tbody.appendChild(el('tr', {}, [
        el('td', { class: 'num', text: arNum(i + 1) }),
        el('td', {}, [sel]),
        el('td', {}, [cellInput('link', 190)]),
        el('td', {}, [cellInput('design', 150)]),
        el('td', {}, [cellInput('audio', 150)]),
        el('td', {}, [cellInput('repeat', 60)]),
        el('td', {}, [cellInput('exclude', 130)]),
        el('td', {}, [cellInput('note', 120)]),
        el('td', {}, [st]),
        el('td', {}, [el('button', { class: 'pl-btn is-sm is-danger', text: '×', onclick: function () { rows.splice(i, 1); save(); show('batch'); } })])
      ]));
    });
    tb.appendChild(tbody);
    c.appendChild(el('div', { class: 'pl-scroll' }, [tb]));
    body.appendChild(c);
    body.appendChild(note('روابط درايف لازم تكون مشاركة مع «أي شخص لديه الرابط»، وإلا الطلب مش هيكتمل. الطلبات بتتسجل بالترتيب وتشوفها في «طلباتي».'));
  }
  function addRows(data, srcName) {
    var rows = batchRows();
    var head = data.length ? headerMap(data[0]) : null;
    var start = head ? 1 : 0;
    var added = 0;
    for (var i = start; i < data.length && rows.length < MAX_ROWS; i++) {
      var d = data[i] || [];
      var r = { id: uid('r'), service: 'fx', link: '', design: '', audio: '', repeat: 1, exclude: '', note: '' };
      if (head) {
        for (var k in head) if (head[k] != null) r[k] = String(d[head[k]] == null ? '' : d[head[k]]).trim();
      } else {
        r.link = String(d[0] || '').trim(); r.design = String(d[1] || '').trim(); r.audio = String(d[2] || '').trim();
        r.repeat = +(d[3] || 1); r.exclude = String(d[4] || '').trim(); r.note = String(d[5] || '').trim();
      }
      if (!r.link) continue;
      var s = svc(r.service); if (!s) r.service = 'fx';
      r.repeat = Math.max(1, Math.min(100, +r.repeat || 1));
      rows.push(r); added++;
    }
    save();
    show('batch');
    toast(added ? ('اتقرأ ' + arNum(added) + ' سطر' + (srcName ? ' من ' + srcName : '') + (data.length - start > added ? ' — الباقي فوق الحد ' + arNum(MAX_ROWS) : '')) : 'مفيش سطور فيها روابط');
  }
  function pasteModal() {
    var box = ta('', { ph: 'الصق الصفوف هنا (من Excel أو Sheets). أول سطر ممكن يكون العناوين:\nlink\tdesign\taudio\trepeat\texclude\tname\nhttps://youtu.be/…\t\t\t5\t0:00-0:20\tريل ١', rows: 8 });
    var m = modal('لصق صفوف', [box, el('p', { class: 'pl-hint', text: 'لو نسخت من شيت، الأعمدة بتفصلها Tab وحدها. لو لصقت روابط بس، كل رابط في سطر بيبقى طلب لوحده.' })], function () {
      var txt = box.value.trim(); if (!txt) { toast('الصق صفوف الأول'); return false; }
      var lines = txt.split(/\r?\n/).filter(function (l) { return l.trim(); });
      var data = lines.map(function (l) { return l.indexOf('\t') >= 0 ? l.split('\t') : l.split(','); });
      if (data.length && data[0].length === 1) data = lines.map(function (l) { return [l.trim()]; });
      addRows(data, '');
    }, 'اقرأ الصفوف');
    return m;
  }
  function sendBatch() {
    var rows = batchRows();
    if (!rows.length) { toast('مفيش سطور في الجدول'); return; }
    var good = rows.filter(function (r) { return !rowBad(r); });
    if (!good.length) { toast('مفيش سطر سليم — صحّح الروابط الأول'); return; }
    modal('إرسال الدفعة', [el('p', { class: 'pl-hint', text: 'هتتسجل ' + arNum(good.length) + ' طلب بالترتيب. ' + (rows.length - good.length ? 'وفيه ' + arNum(rows.length - good.length) + ' سطر مش سليم هيتجاهل.' : '') })], function () {
      var made = 0, stopped = '';
      for (var i = 0; i < good.length; i++) {
        var r = good[i], s = svc(r.service) || svc('fx');
        if (quotaLeft() <= 0) { stopped = 'خلصت حصة الشهر بعد ' + arNum(made) + ' طلب'; break; }
        if (s.ai && aiLeft() <= 0) { stopped = 'خلصت حصة الذكاء الاصطناعي بعد ' + arNum(made) + ' طلب'; break; }
        S.orders.unshift({
          id: uid('o'), service: s.id, title: r.note || (s.name + ' · ' + linkHost(r.link)), link: r.link, design: r.design || '', audio: r.audio || '',
          repeat: r.repeat || 1, exclude: r.exclude || '', status: 'queued', createdAt: Date.now(), requester: S.account.email || 'أنت', batch: true
        });
        S.usage.orders++; if (s.ai) S.usage.ai++; made++;
      }
      var batchId = uid('b');
      S.batches.unshift({ id: batchId, name: 'دفعة ' + fmtDate(Date.now()), count: made, at: Date.now() });
      /* السطور اللي مااترسلتش (حصة خلصت أو غير سليمة) تفضل في الجدول */
      S.batchRows = rows.filter(function (r) { return rowBad(r); }).concat(good.slice(made));
      save();
      if (made) notify('دفعة اتسجلت', arNum(made) + ' طلب دخلوا الطابور بالترتيب', 'order');
      toast(stopped ? stopped : ('اتسجلت ' + arNum(made) + ' طلب'));
      go('orders');
    }, 'أرسل ' + arNum(good.length));
  }

  /* ---------- المكتبة ---------- */
  var LIB_TABS = [{ id: 'effects', name: 'التأثيرات' }, { id: 'intros', name: 'المقدمات' }, { id: 'logos', name: 'الشعارات' }, { id: 'covers', name: 'الأغلفة' }];
  function libKey(t) { return t; }
  function renderLibrary(param) {
    var tab = param && LIB_TABS.some(function (t) { return t.id === param; }) ? param : 'effects';
    body.appendChild(head('المكتبة', 'أدواتك مرة واحدة', 'تأثيراتك ومقدماتك وشعاراتك وأغلفتك: ترفعها مرة، وتستعملها في كل طلب، وتقرر لكل ملف إذا يظهر لفريقك ولا يفضل لك وحدك.', [
      el('button', { class: 'pl-btn', text: 'تصدير حزمة', onclick: exportPack }),
      el('button', { class: 'pl-btn', text: 'استيراد حزمة', onclick: importPack })
    ]));
    body.appendChild(el('div', { style: 'margin-bottom:10px' }, [seg(LIB_TABS, tab, function (v) { go('library', v); })]));
    var list = S[libKey(tab)] || [];
    var fileIn = el('input', { type: 'file', style: 'display:none', accept: tab === 'effects' || tab === 'intros' ? 'video/*' : 'image/*' });
    fileIn.addEventListener('change', function () { var f = fileIn.files[0]; if (f) addAsset(tab, f); fileIn.value = ''; });
    var c = card(LIB_TABS.filter(function (t) { return t.id === tab; })[0].name + ' (' + num(list.length) + ')', [
      el('button', { class: 'pl-btn is-sm is-gold', text: 'ارفع ملف', onclick: function () { fileIn.click(); } })
    ], [fileIn]);
    if (!list.length) {
      c.appendChild(empty(tab === 'effects' ? 'لسه مفيش تأثيرات. ارفع فيديو تأثير بخلفية سوداء أو خضراء أو شفافة، ويشتغل فوق تصميمك.'
        : tab === 'intros' ? 'لسه مفيش مقدمات. ارفع فيديو INTRO مرة واحدة، وتختاره في أي طلب.'
          : tab === 'logos' ? 'لسه مفيش شعارات. ارفع شعارك (PNG بخلفية شفافة أفضل)، وتحدد مكانه في المعاينة.'
            : 'لسه مفيش أغلفة. ارفع صورة أفقية واضحة، وتظهر غلافاً لملف الفيديو الناتج.'));
    }
    list.forEach(function (a) {
      var thumb = a.data && /^image/.test(a.mime || '') ? el('img', { class: 'pl-thumb', src: a.data }) : el('div', { class: 'pl-thumb', style: 'display:flex;align-items:center;justify-content:center;font-size:9px;color:#8b8578', text: /video/.test(a.mime || '') ? 'فيديو' : 'ملف' });
      var row = el('div', { class: 'pl-row' }, [
        thumb,
        el('div', { class: 'pl-row-main' }, [
          el('b', { text: a.name }),
          el('span', { text: (a.size ? (Math.round(a.size / 1024) + ' كيلو') : '') + (a.data ? ' · محفوظ للمعاينة' : ' · الاسم بس (الملف كبير على التخزين المحلي)') })
        ]),
        chip(a.shared ? 'مشارك' : 'خاص', a.shared ? 'gold' : null),
        el('button', { class: 'pl-btn is-sm is-ghost', text: a.shared ? 'اجعله خاص' : 'شارك', onclick: function () { a.shared = !a.shared; save(); show('library', tab); toast(a.shared ? 'بقى مشارك مع فريقك' : 'بقى لك وحدك'); } }),
        el('button', { class: 'pl-btn is-sm is-ghost', text: 'اسم', onclick: function () {
          var i2 = input(a.name, {}); modal('تغيير الاسم', [i2], function () { a.name = i2.value.trim() || a.name; save(); show('library', tab); }, 'احفظ');
        } }),
        el('button', { class: 'pl-btn is-sm is-danger', text: 'حذف', onclick: function () {
          modal('حذف «' + a.name + '»', [el('p', { class: 'pl-hint', text: 'هيتشال من مكتبتك ومن قوائم من تشاركه معهم.' })], function () {
            S[libKey(tab)] = S[libKey(tab)].filter(function (x) { return x.id !== a.id; });
            save(); show('library', tab); toast('اتشال');
          }, 'احذف');
        } })
      ]);
      c.appendChild(row);
    });
    body.appendChild(c);
    body.appendChild(note(tab === 'effects'
      ? '<b>التأثير بيتكرر إزاي؟</b> التأثير الصالح خلفيته سوداء أو خضراء أو شفافة. تجهيز التكرار النهائي بيتم على سيرفر وقت التنفيذ؛ هنا بترفعه وتسميه وتشاركه، وبتحكم في قوته وسرعته من صفحة الخدمة.'
      : '<b>الملفات الكبيرة:</b> المتصفح بيحفظ معاينة الملفات الصغيرة بس. الملف الأصلي بيفضل على جهازك، والاسم والحجم بيتسجلوا في مكتبتك.'));
  }
  function addAsset(tab, file) {
    var name = file.name.replace(/\.[a-z0-9]+$/i, '');
    var rec = { id: uid('a'), name: name, size: file.size, mime: file.type, shared: false, at: Date.now(), data: null };
    var finish = function () { S[libKey(tab)].unshift(rec); save(); show('library', tab); toast('اتضاف: ' + rec.name); };
    if (file.size < 350 * 1024) {
      var fr = new FileReader();
      fr.onload = function () { rec.data = fr.result; finish(); };
      fr.onerror = finish;
      fr.readAsDataURL(file);
    } else finish();
  }
  function exportPack() {
    var pack = { v: 1, at: Date.now(), studio: (appState() && appState().studio) || 'الاستوديو', effects: S.effects.filter(function (a) { return a.shared; }), intros: S.intros.filter(function (a) { return a.shared; }), logos: S.logos.filter(function (a) { return a.shared; }), covers: S.covers.filter(function (a) { return a.shared; }) };
    var n = pack.effects.length + pack.intros.length + pack.logos.length + pack.covers.length;
    if (!n) { toast('مفيش ملفات مشاركة — علّم «شارك» على اللي عايز تبعته'); return; }
    download('حزمة-الأصول.json', new Blob([JSON.stringify(pack, null, 1)], { type: 'application/json' }));
    toast('اتنزّلت حزمة فيها ' + arNum(n) + ' ملف — ابعتها لزميلك يستوردها');
  }
  function importPack() {
    var f = el('input', { type: 'file', accept: '.json,application/json' });
    f.addEventListener('change', function () {
      var file = f.files[0]; if (!file) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var p = JSON.parse(fr.result); if (!p || !p.v) throw new Error('مش حزمة أصول');
          ['effects', 'intros', 'logos', 'covers'].forEach(function (k) {
            (p[k] || []).forEach(function (a) {
              a.id = uid('a'); a.shared = false;
              S[k].unshift(a);
            });
          });
          save(); show('library'); toast('اتضافت ملفات الحزمة لمكتبتك');
        } catch (e) { toast('الملف ده مش حزمة أصول صالحة'); }
      };
      fr.readAsText(file);
    });
    f.click();
  }

  /* ---------- الفريق ---------- */
  function renderTeam() {
    var p = plan();
    body.appendChild(head('الفريق', 'مشاركة ووصول', 'ادعُ زميلاً مرة واحدة، وقرّر لكل ملف إذا يظهر له ولا يفضل لك. الحد الأعلى للمقاعد في باقتك: ' + arNum(p.seats) + '.', [
      el('button', { class: 'pl-btn is-gold', text: 'أضف شخصاً', onclick: addMemberModal })
    ]));
    var members = [{ email: S.account.email || 'أنت', name: S.account.name || 'صاحب الحساب', role: 'owner', at: S.account.since }].concat(S.seats);
    body.appendChild(card('الأشخاص (' + num(members.length) + ' من ' + arNum(p.seats) + ')', null, members.map(function (m) {
      return el('div', { class: 'pl-row' }, [
        el('div', { class: 'pl-row-main' }, [el('b', { text: m.name || m.email }), el('span', { text: m.email + ' · ' + (m.role === 'owner' ? 'صاحب الحساب' : m.role === 'admin' ? 'مشرف' : m.role === 'client' ? 'عميل' : 'موظف') })]),
        m.role === 'owner' ? chip('المالك', 'gold') : el('button', { class: 'pl-btn is-sm is-danger', text: 'إزالة', onclick: function () {
          modal('إزالة «' + (m.name || m.email) + '»', [el('p', { class: 'pl-hint', text: 'يبقى حسابه وطلباته، لكن بلا مقعد في باقتك.' })], function () {
            S.seats = S.seats.filter(function (x) { return x.email !== m.email; }); save(); show('team'); toast('اتشال من المقاعد');
          }, 'إزالة');
        } })
      ]);
    })));
    body.appendChild(el('div', { style: 'height:10px' }));
    body.appendChild(card('دعوات (' + num(S.team.invites.length) + ')', null, S.team.invites.length ? S.team.invites.map(function (iv) {
      return el('div', { class: 'pl-row' }, [
        el('div', { class: 'pl-row-main' }, [el('b', { text: iv.email }), el('span', { text: fmtDate(iv.at) + ' · ' + (iv.role === 'admin' ? 'مشرف' : iv.role === 'client' ? 'عميل' : 'موظف') })]),
        chip('بانتظار القبول', 'wait'),
        el('button', { class: 'pl-btn is-sm', text: 'انسخ الرابط', onclick: function () {
          var link = location.origin + location.pathname + '#/plus/team?invite=' + iv.id;
          try { navigator.clipboard.writeText(link); toast('اتنسخ رابط الدعوة'); } catch (e) { toast(link); }
        } }),
        el('button', { class: 'pl-btn is-sm is-ghost', text: 'إلغاء', onclick: function () { S.team.invites = S.team.invites.filter(function (x) { return x.id !== iv.id; }); save(); show('team'); } })
      ]);
    }) : empty('مفيش دعوات معلّقة.')));
    body.appendChild(el('div', { style: 'height:10px' }));
    var shared = ['effects', 'intros', 'logos', 'covers'].reduce(function (n, k) { return n + S[k].filter(function (a) { return a.shared; }).length; }, 0);
    body.appendChild(card('الملفات المشاركة', [el('button', { class: 'pl-btn is-sm is-ghost', text: 'افتح المكتبة', onclick: function () { go('library'); } })], [
      el('div', { class: 'pl-kv' }, [
        el('dt', { text: 'مشارك' }), el('dd', { text: num(shared) + ' ملف' }),
        el('dt', { text: 'خاص' }), el('dd', { text: num(['effects', 'intros', 'logos', 'covers'].reduce(function (n, k) { return n + S[k].filter(function (a) { return !a.shared; }).length; }, 0)) + ' ملف' })
      ]),
      note('المشاركة بين الأجهزة محتاجة سيرفر يحفظ الملفات ويعرّف كل شخص بحسابه. اللي شغّال دلوقتي من غير سيرفر: الدعوة ورابطها، وتصدير حزمة الأصول المشاركة من «المكتبة» وتبعت الملف لزميلك يستوردها — وتشتغل فعلاً على جهازه.')
    ]));
  }
  function addMemberModal() {
    var p = plan();
    if (S.seats.length + 1 >= p.seats) {
      modal('امتلأت المقاعد', [el('p', { class: 'pl-hint', text: 'باقتك (' + p.name + ') فيها ' + arNum(p.seats) + ' مقعد. انتقل لباقة أكبر عشان تضيف أشخاصاً.' })], function () { go('plans'); }, 'الباقات');
      return;
    }
    var em = input('', { ph: 'name@example.com', type: 'email' });
    var nm = input('', { dir: 'rtl', ph: 'اسم الشخص' });
    var role = 'member';
    var roleSeg = seg([{ id: 'member', name: 'موظف' }, { id: 'admin', name: 'مشرف' }, { id: 'client', name: 'عميل' }], role, function (v) { role = v; });
    modal('أضف شخصاً', [field('بريد جوجل', em), field('الاسم', nm), field('النوع', roleSeg)], function () {
      var v = em.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) { toast('اكتب بريد صحيح'); return false; }
      S.team.invites.unshift({ id: uid('i'), email: v, name: nm.value.trim(), role: role, at: Date.now(), status: 'pending' });
      S.seats.push({ email: v, name: nm.value.trim(), role: role, at: Date.now() });
      save(); show('team');
      notify('دعوة جديدة', v + ' اتضاف لفريقك', 'team');
      toast('اتضاف ' + v + ' — ابعتله رابط الدعوة');
    }, 'أضف');
  }

  /* ---------- الباقات ---------- */
  function renderPlans() {
    var p = plan();
    body.appendChild(head('الباقات', 'حصصك ومقاعدك', 'الباقات بتختلف في عدد الحسابات والطلبات والحصة الشهرية للذكاء الاصطناعي. الخدمات السبع موجودة في كل الباقات.', [
      chip('باقتك: ' + p.name, 'gold')
    ]));
    var usedO = S.usage.orders, usedA = S.usage.ai;
    body.appendChild(card('استهلاكك الشهر ده', null, [
      el('div', { class: 'pl-grid pl-g3' }, [
        el('div', {}, [el('div', { class: 'pl-hint', text: 'طلبات (' + num(usedO) + ' من ' + num(p.orders) + ')' }), meter(usedO, p.orders)]),
        el('div', {}, [el('div', { class: 'pl-hint', text: 'طلبات الذكاء الاصطناعي (' + num(usedA) + ' من ' + num(p.ai) + ')' }), meter(usedA, p.ai || 1)]),
        el('div', {}, [el('div', { class: 'pl-hint', text: 'المقاعد (' + num(seatsUsed()) + ' من ' + num(p.seats) + ')' }), meter(seatsUsed(), p.seats)])
      ]),
      el('p', { class: 'pl-hint', text: 'العدّ بيبدأ من جديد أول كل شهر. إعادة طلب لم يكتمل مش بتتحسب مرتين.' })
    ]));
    body.appendChild(el('div', { style: 'height:10px' }));
    var grid = el('div', { class: 'pl-grid pl-g4' });
    PLANS.forEach(function (pl) {
      var cur = pl.id === S.plan.id;
      var box = el('div', { class: 'pl-plan' + (cur ? ' is-cur' : '') }, [
        el('div', { style: 'display:flex;align-items:center;gap:6px' }, [el('h3', { text: pl.name }), cur ? chip('الحالية', 'gold') : null]),
        el('div', { class: 'pl-plan-who', text: pl.who }),
        el('ul', {}, pl.feats.map(function (f) { return el('li', { text: f }); })),
        el('div', { class: 'pl-plan-foot' }, [
          cur ? el('button', { class: 'pl-btn is-sm', text: 'باقتك شغالة', disabled: 'disabled' })
            : el('button', { class: 'pl-btn is-sm is-gold', text: 'اطلب تفعيل', onclick: function () { askPlan(pl); } })
        ])
      ]);
      grid.appendChild(box);
    });
    body.appendChild(grid);
    body.appendChild(el('div', { style: 'height:10px' }));
    body.appendChild(note('<b>الدفع:</b> التحصيل والفاتورة بيحصلوا برّه البوابة، عشان البوابة ستاتيك على GitHub Pages ومفيش سيرفر بيستقبل دفع. «اطلب تفعيل» بيسجّل طلبك ويبلّغ صاحب الاستوديو، وهو يفعّل الباقة يدوياً. لو عايز دفع أونلاين داخل البوابة، ده محتاج سيرفر (Render مثلاً) وحساب دفع زي Stripe — أقدر أعمله لما تقول.'));
  }
  function askPlan(pl) {
    modal('تفعيل باقة ' + pl.name, [
      el('p', { class: 'pl-hint', text: pl.feats.join(' · ') }),
      el('p', { class: 'pl-hint', text: 'الطلب هيتسجل عند صاحب الاستوديو، ويتفعّل يدوياً.' })
    ], function () {
      S.plan = { id: pl.id, yearly: S.plan.yearly, since: Date.now(), activatedAt: Date.now() };
      save(); notify('باقة اتفعّلت: ' + pl.name, 'المقاعد: ' + arNum(pl.seats) + ' · الطلبات: ' + num(pl.orders), 'plan');
      show('plans'); toast('باقتك اتفعّلت: ' + pl.name);
    }, 'فعّل');
  }

  /* ---------- الإدارة ---------- */
  function renderAdmin(param) {
    var tab = param || 'overview';
    body.appendChild(head('الإدارة', 'أرقام البوابة', 'كل الأرقام دي محسوبة من طلباتك الحقيقية في البوابة ومركز الخدمات — مفيش بيانات تجريبية.', [
      el('button', { class: 'pl-btn is-sm', text: 'تصدير الأرقام', onclick: function () { exportAdmin(); } })
    ]));
    body.appendChild(el('div', { style: 'margin-bottom:10px' }, [seg([{ id: 'overview', name: 'نظرة عامة' }, { id: 'people', name: 'الأشخاص' }, { id: 'joins', name: 'طلبات الانضمام' }, { id: 'perf', name: 'أداء الخدمات' }], tab, function (v) { go('admin', v); })]));
    var orders = allOrders();
    if (tab === 'overview') {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0);
      var today = orders.filter(function (o) { return (o.createdAt || 0) >= t0.getTime(); });
      var month = orders.filter(function (o) { return mkey(new Date(o.createdAt || Date.now())) === mkey(); });
      var open = orders.filter(function (o) { return ['submitted', 'queued', 'working'].indexOf(o.status) >= 0; });
      var bad = orders.filter(function (o) { return o.status === 'failed' && Date.now() - (o.createdAt || 0) < 1728e5; });
      var done = orders.filter(function (o) { return ['done', 'delivered', 'ready'].indexOf(o.status) >= 0; });
      body.appendChild(el('div', { class: 'pl-grid pl-g4' }, [
        el('div', { class: 'pl-kpi' }, [el('span', { text: 'طلبات النهارده' }), el('b', { text: num(today.length) }), el('i', { text: 'من ' + num(orders.length) + ' إجمالي' })]),
        el('div', { class: 'pl-kpi' }, [el('span', { text: 'الشهر ده' }), el('b', { text: num(month.length) }), el('i', { text: 'حصة الباقة ' + num(plan().orders) })]),
        el('div', { class: 'pl-kpi' }, [el('span', { text: 'شغّال دلوقتي' }), el('b', { text: num(open.length) }), el('i', { text: 'مستلم أو في الانتظار' })]),
        el('div', { class: 'pl-kpi' }, [el('span', { text: 'نسبة الاكتمال' }), el('b', { text: arNum(pct(done.length, orders.length)) + '٪' }), el('i', { text: num(done.length) + ' مكتمل · ' + num(bad.length) + ' لم يكتمل (٤٨ ساعة)' })])
      ]));
      /* الرسم اليومي */
      var days = [];
      for (var i = 6; i >= 0; i--) {
        var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
        var n = orders.filter(function (o) { var x = new Date(o.createdAt || 0); x.setHours(0, 0, 0, 0); return x.getTime() === d.getTime(); }).length;
        days.push({ d: d, n: n });
      }
      var max = Math.max.apply(null, days.map(function (x) { return x.n; }).concat([1]));
      body.appendChild(el('div', { style: 'height:10px' }));
      body.appendChild(card('الطلبات في آخر ٧ أيام', null, [
        el('div', { class: 'pl-bars' }, days.map(function (x) { return el('i', { style: 'height:' + Math.max(3, Math.round((x.n / max) * 100)) + '%', title: x.n + ' طلب' }); })),
        el('div', { class: 'pl-bars-lbl' }, days.map(function (x) { return el('span', { text: arNum(x.d.getDate()) }); }))
      ]));
      /* أكثر ساعة + الخدمات */
      var hours = {};
      orders.forEach(function (o) { var h = new Date(o.createdAt || Date.now()).getHours(); hours[h] = (hours[h] || 0) + 1; });
      var topH = Object.keys(hours).sort(function (a, b) { return hours[b] - hours[a]; })[0];
      var svcCount = {};
      orders.forEach(function (o) { svcCount[o.service] = (svcCount[o.service] || 0) + 1; });
      var svcRows = Object.keys(svcCount).sort(function (a, b) { return svcCount[b] - svcCount[a]; });
      body.appendChild(el('div', { style: 'height:10px' }));
      var g2 = el('div', { class: 'pl-grid pl-g2' });
      g2.appendChild(card('الخدمات الأكثر طلباً', null, svcRows.length ? svcRows.map(function (k) {
        var s = svc(k) || { name: k };
        return el('div', { class: 'pl-row' }, [el('div', { class: 'pl-row-main' }, [el('b', { text: s.name }), el('span', { text: num(svcCount[k]) + ' طلب' })]), el('div', { style: 'width:80px' }, [meter(svcCount[k], orders.length)])]);
      }) : [empty('مفيش طلبات لسه.')]));
      g2.appendChild(card('متى تيجي الطلبات', null, [
        el('div', { class: 'pl-kv' }, [
          el('dt', { text: 'أكثر ساعة' }), el('dd', { text: topH != null ? (arNum(topH) + ':٠٠ — ' + arNum(+topH + 1) + ':٠٠ · ' + num(hours[topH]) + ' طلب') : '—' }),
          el('dt', { text: 'طلبات لم تكتمل (٤٨ ساعة)' }), el('dd', { text: num(bad.length) })
        ]),
        bad.length ? el('div', {}, bad.slice(0, 5).map(function (o) { return el('div', { class: 'pl-row' }, [el('div', { class: 'pl-row-main' }, [el('b', { text: o.title || 'طلب' }), el('span', { text: o.reason || 'لم يكتمل' })]), statusChip('failed')]); })) : el('p', { class: 'pl-hint', text: 'مفيش طلبات لم تكتمل في آخر يومين.' })
      ]));
      body.appendChild(g2);
    } else if (tab === 'people') {
      var people = [{ email: S.account.email || 'you@studio', name: S.account.name || 'صاحب الاستوديو', role: 'owner', enabled: true, quota: plan().orders, lastSeen: Date.now() }].concat(S.people);
      var search = input('', { dir: 'rtl', ph: 'بحث بالاسم أو البريد' });
      search.addEventListener('input', function () { paint(); });
      var sortBy = 'orders';
      body.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px' }, [el('div', { style: 'flex:1 1 200px' }, [search]), seg([{ id: 'orders', name: 'الأكثر طلباً' }, { id: 'name', name: 'بالاسم' }], 'orders', function (v) { sortBy = v; paint(); }), el('button', { class: 'pl-btn is-gold is-sm', text: 'أضف شخص', onclick: addPerson })]));
      var box = el('div', {});
      body.appendChild(box);
      function paint() {
        box.innerHTML = '';
        var q = search.value.trim();
        var rows = people.filter(function (p) { return !q || (p.name || '').indexOf(q) >= 0 || (p.email || '').indexOf(q) >= 0; }).map(function (p) {
          var cnt = orders.filter(function (o) { return (o.requester || '') === p.email; }).length;
          return { p: p, cnt: cnt };
        });
        rows.sort(function (a, b) { return sortBy === 'name' ? String(a.p.name).localeCompare(String(b.p.name), 'ar') : b.cnt - a.cnt; });
        box.appendChild(card('الأشخاص (' + num(rows.length) + ')', null, rows.map(function (r) {
          var p = r.p;
          return el('div', { class: 'pl-row' }, [
            el('div', { class: 'pl-row-main' }, [el('b', { text: p.name || p.email }), el('span', { text: p.email + ' · ' + (p.role === 'owner' ? 'المالك' : p.role === 'admin' ? 'مشرف' : p.role === 'client' ? 'عميل' : 'موظف') + ' · ' + (p.enabled === false ? 'معطّل' : 'مفعّل') })]),
            chip(num(r.cnt) + ' طلب'),
            p.role === 'owner' ? chip('المالك', 'gold') : el('button', { class: 'pl-btn is-sm is-ghost', text: p.enabled === false ? 'فعّل' : 'عطّل', onclick: function () { p.enabled = p.enabled === false; save(); paint(); } }),
            p.role === 'owner' ? null : el('button', { class: 'pl-btn is-sm is-danger', text: 'إزالة', onclick: function () { S.people = S.people.filter(function (x) { return x.email !== p.email; }); save(); show('admin', 'people'); } })
          ]);
        })));
      }
      paint();
    } else if (tab === 'joins') {
      body.appendChild(card('طلبات الانضمام (' + num(S.joins.length) + ')', null, S.joins.length ? S.joins.map(function (j) {
        return el('div', { class: 'pl-row' }, [
          el('div', { class: 'pl-row-main' }, [el('b', { text: j.name || j.email }), el('span', { text: j.email + ' · ' + ago(j.at) })]),
          el('button', { class: 'pl-btn is-sm is-gold', text: 'قبول', onclick: function () { j.status = 'ok'; S.people.push({ email: j.email, name: j.name, role: 'client', enabled: true, lastSeen: 0 }); S.joins = S.joins.filter(function (x) { return x.id !== j.id; }); save(); show('admin', 'joins'); toast('اتقبل'); } }),
          el('button', { class: 'pl-btn is-sm is-danger', text: 'رفض', onclick: function () { S.joins = S.joins.filter(function (x) { return x.id !== j.id; }); save(); show('admin', 'joins'); toast('اترفض'); } })
        ]);
      }) : [empty('مفيش طلبات انضمام دلوقتي.')]));
      body.appendChild(note('الدخول بحساب جوجل وطلبات الانضمام محتاجة سيرفر بيتحقق من الحساب ويحفظ الطلبات لكل الناس. من غير سيرفر، البوابة بتفتح لك مباشرة على جهازك، و«أضف شخص» في تبويب الأشخاص بيسجّل الفريق عندك. لو عايز دخول حقيقي بحساب جوجل، ده أول حاجة أضيفها لما نوصل سيرفر.'));
    } else {
      var bySvc = {};
      orders.forEach(function (o) { (bySvc[o.service] = bySvc[o.service] || []).push(o); });
      var rows = Object.keys(bySvc).map(function (k) {
        var list = bySvc[k], doneList = list.filter(function (o) { return ['done', 'delivered', 'ready'].indexOf(o.status) >= 0; });
        var waits = list.map(function (o) { return o.doneAt ? (o.doneAt - o.createdAt) : null; }).filter(function (x) { return x != null; });
        var avg = waits.length ? Math.round(waits.reduce(function (a, b) { return a + b; }, 0) / waits.length / 1000) : 0;
        return { service: (svc(k) || { name: k }).name, count: list.length, done: doneList.length, avg: avg };
      }).sort(function (a, b) { return b.count - a.count; });
      var t = el('table', { class: 'pl-table' }, [
        el('thead', {}, [el('tr', {}, ['الخدمة', 'الطلبات', 'مكتمل', 'متوسط الوقت', 'نسبة الاكتمال'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, rows.map(function (r) {
          return el('tr', {}, [el('td', { text: r.service }), el('td', { class: 'num', text: num(r.count) }), el('td', { class: 'num', text: num(r.done) }), el('td', { class: 'num', text: r.avg ? arNum(r.avg) + ' ث' : '—' }), el('td', {}, [meter(r.done, r.count || 1)])]);
        }))
      ]);
      body.appendChild(card('أداء الخدمات', [el('button', { class: 'pl-btn is-sm is-ghost', text: 'CSV', onclick: function () { exportCsv('services', rows); } })], rows.length ? [el('div', { class: 'pl-scroll' }, [t])] : [empty('مفيش بيانات كفاية لسه.')]));
      body.appendChild(note('متوسط الوقت بيتحسب من الطلبات اللي ليها وقت بداية ونهاية مسجلين. الطلبات اللي من غير وقت نهاية مش بتدخل المتوسط.'));
    }
  }
  function addPerson() {
    var nm = input('', { dir: 'rtl', ph: 'الاسم' }), em = input('', { type: 'email', ph: 'name@example.com' });
    var role = 'client';
    modal('أضف شخص', [field('الاسم', nm), field('البريد', em), field('النوع', seg([{ id: 'client', name: 'عميل' }, { id: 'member', name: 'موظف' }, { id: 'admin', name: 'مشرف' }], role, function (v) { role = v; }))], function () {
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em.value.trim())) { toast('بريد مش صحيح'); return false; }
      S.people.push({ email: em.value.trim(), name: nm.value.trim(), role: role, enabled: true, lastSeen: 0 });
      save(); show('admin', 'people'); toast('اتضاف');
    }, 'أضف');
  }
  function exportAdmin() {
    var rows = allOrders().map(function (o) { return { service: o.service, title: o.title, status: o.status, at: new Date(o.createdAt || Date.now()).toISOString(), link: o.link }; });
    if (!rows.length) { toast('مفيش أرقام للتصدير'); return; }
    exportCsv('الطلبات', rows);
  }

  /* ---------- ما الجديد ---------- */
  var NEWS = [
    {
      date: '2026-12-20', lead: 'مركز الخدمات: سبع خدمات، دفعات بإكسل، مكتبة وفريق.',
      items: [
        { t: 'سبع خدمات بخياراتها', d: 'تصميم FX، تكرار الصوت، تكرار الفيديو، دمج الحلقات، قص بالتوقيت، شورتس AI، ومقاطع AI — كل خدمة بخياراتها: التأثير وقوته وسرعته، المقدمة، الغلاف، التكرار لحد ١٠٠، أوقات القص، الاستبعاد، حذف التتر والشارة، وخلفية المقطع العمودي.' },
        { t: 'معاينة حقيقية للنتيجة', d: 'بتشوف التأثير بيتحرك فعلاً بقوته وسرعته، وبتسحب الشعار جوه الإطار وتحدد مكانه، والمقدمة والغلاف ظاهرين قبل الإرسال.' },
        { t: 'نفّذ الطلب من جوه طلباتي', d: 'زرار «نفّذ» بياخد إعدادات الطلب ويصدّر الفيديو على جهازك في نفس الصفحة، بيوريك التقدم، ولما يخلص بينزّل الملف وحالة الطلب تبقى «مكتمل».' },
        { t: 'طلبات في جدول واحد', d: 'الصق صفوف من Google Sheets أو Excel، أو ارفع ملف xlsx أو csv، مع نموذج إكسل بأسماء الأعمدة، ومراجعة كل سطر قبل الإرسال، وحد ٢٠٠ سطر.' },
        { t: 'مكتبة أدواتك', d: 'تأثيرات ومقدمات وشعارات وأغلفة: ترفعها مرة، وتقرر لكل ملف إذا يظهر لفريقك ولا يفضل لك، وتصدّر حزمة أصول تبعتها لزميلك يستوردها.' },
        { t: 'فريق ودعوات', d: 'أضف أشخاصاً بأدوارهم، وابعت رابط دعوة، وشوف المقاعد المستخدمة من باقتك.' },
        { t: 'الباقات والحصص', d: 'الباقة المجانية والبداية والفريق والشركات: حصة الطلبات الشهرية، حصة الذكاء الاصطناعي، وعدد المقاعد، مع أشرطة استهلاك بتتحدث لوحدها.' },
        { t: 'لوحة إدارة حقيقية', d: 'طلبات النهارده والشهر، اللي شغّال دلوقتي، اللي لم يكتمل، رسم آخر ٧ أيام، أكثر ساعة، الخدمات الأكثر طلباً، وأداء كل خدمة — كلها من طلباتك الحقيقية.' },
        { t: 'إشعارات المركز', d: 'جرس فيه كل جديد: طلب اتسجل، دعوة، باقة اتفعّلت — بصوت اختياري، وإشعارات المتصفح لو سمحت بها.' }
      ]
    },
    {
      date: '2026-12-20', lead: 'اللي كان موجود في البوابة وفضل زي ما هو.',
      items: [
        { t: 'تصدير WebCodecs', d: 'تصدير الفيديو كامل من المتصفح بترميز حقيقي، مع الطابور وتصدير الدفعات.' },
        { t: 'الترجمة بالمزامنة والـoffset', d: 'قدّم أو أخّر الترجمة لحد ما تطابق الصوت، والتعديل بيتطبق على المعاينة والتصدير.' },
        { t: 'الشعار بأنيميشن', d: 'ثابت، ظهور، انزلاق، نبضة — مع مكان وحجم وشفافية لكل مقاس.' },
        { t: 'الصوت بعدد تكرار', d: 'صوت بلغات، لكل لغة صوتها وترجمتها ومستواها، وتكرار بالعدد.' },
        { t: 'دمج أكتر من مصدر', d: 'كل مقطع بمصدره ومدته وصوته، والتصدير بيبدّل المصدر مع كل مقطع.' },
        { t: 'لينك المراجعة المنقّى', d: 'بنود مرقّمة وحالتها بس، من غير اسم عميل أو مشروع، وبصلاحية بتختارها.' }
      ]
    }
  ];
  function renderNews() {
    body.appendChild(head('ما الجديد', 'التحديثات', 'كل اللي اتضاف للبوابة، بتاريخه.'));
    NEWS.forEach(function (n) {
      var c = card(n.lead, [chip(fmtDate(new Date(n.date).getTime()).split(' · ')[0])], n.items.map(function (it) {
        return el('div', { class: 'pl-row', style: 'align-items:flex-start' }, [
          el('div', { class: 'pl-row-main' }, [el('b', { text: it.t, style: 'white-space:normal' }), el('span', { text: it.d, style: 'display:block;white-space:normal;line-height:1.7;margin-top:2px' })])
        ]);
      }));
      body.appendChild(c);
      body.appendChild(el('div', { style: 'height:10px' }));
    });
  }

  /* ---------- الحساب ---------- */
  function renderAccount() {
    body.appendChild(head('الحساب', 'بياناتك وتفضيلاتك', 'البوابة بتشتغل من غير حساب: كل حاجة بتتحفظ في المتصفح على جهازك. الدخول بحساب جوجل محتاج سيرفر.'));
    var nm = input(S.account.name, { dir: 'rtl', ph: 'اسمك' });
    var em = input(S.account.email, { type: 'email', ph: 'name@example.com' });
    var g2 = el('div', { class: 'pl-grid pl-g2' }, [
      card('البيانات', null, [
        field('الاسم', nm), field('البريد', em),
        el('div', { style: 'display:flex;gap:8px;margin-top:8px' }, [el('button', { class: 'pl-btn is-gold', text: 'احفظ', onclick: function () {
          S.account.name = nm.value.trim(); S.account.email = em.value.trim(); save(); toast('اتحفظ'); paintBell();
        } })])
      ]),
      card('التفضيلات', null, [
        el('label', { class: 'pl-switch' }, [el('input', { type: 'checkbox', checked: S.prefs.sound ? 'checked' : null, onchange: function (e) { S.prefs.sound = e.target.checked; save(); if (e.target.checked) beep(); } }), 'صوت الإشعار']),
        el('label', { class: 'pl-switch' }, [el('input', { type: 'checkbox', checked: S.prefs.orderDone ? 'checked' : null, onchange: function (e) { S.prefs.orderDone = e.target.checked; save(); } }), 'إشعار عند تسجيل الطلب']),
        el('label', { class: 'pl-switch' }, [el('input', { type: 'checkbox', checked: S.prefs.browser ? 'checked' : null, onchange: function (e) {
          if (e.target.checked) {
            if (!('Notification' in window)) { toast('المتصفح ده مش بيدعم الإشعارات'); e.target.checked = false; return; }
            Notification.requestPermission().then(function (p) {
              S.prefs.browser = p === 'granted'; save(); show('account');
              toast(p === 'granted' ? 'إشعارات المتصفح اتفعّلت' : 'المتصفح رفض الإشعارات');
            });
          } else { S.prefs.browser = false; save(); }
        } }), 'إشعارات المتصفح']),
        el('div', { style: 'display:flex;gap:6px;margin-top:6px' }, [
          el('button', { class: 'pl-btn is-sm', text: 'جرّب الصوت', onclick: beep }),
          el('button', { class: 'pl-btn is-sm is-ghost', text: 'نسخة احتياطية', onclick: backup })
        ])
      ])
    ]);
    body.appendChild(g2);
    body.appendChild(el('div', { style: 'height:10px' }));
    body.appendChild(card('تيليجرام', null, [
      el('div', { class: 'pl-kv' }, [el('dt', { text: 'الحالة' }), el('dd', {}, [S.tg.linked ? chip('مربوط', 'ok') : chip('غير مربوط', 'wait')])]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' }, [
        el('button', { class: 'pl-btn is-sm', text: S.tg.linked ? 'إلغاء الربط' : 'اربط تيليجرام', onclick: function () {
          if (S.tg.linked) { S.tg.linked = false; save(); show('account'); return; }
          S.tg.code = S.tg.code || ('ST' + Math.random().toString(36).slice(2, 8).toUpperCase());
          save();
          modal('ربط تيليجرام', [
            el('p', { class: 'pl-hint', text: 'افتح بوت الاستوديو في تيليجرام وابعتله الكود ده:' }),
            el('div', { style: 'font-size:20px;letter-spacing:.2em;text-align:center;padding:10px;border:1px dashed var(--line2);border-radius:10px', text: S.tg.code }),
            el('p', { class: 'pl-hint', text: 'الإشعارات بتوصل على تيليجرام لما السيرفر يبعت الرسالة — وده محتاج بوت شغّال. الكود ده بيتحفظ عندك ويتفعّل أول ما البوت يتوصل.' })
          ], function () { S.tg.linked = true; save(); show('account'); toast('اتحفظ الربط'); }, 'تم');
        } })
      ])
    ]));
    body.appendChild(el('div', { style: 'height:10px' }));
    body.appendChild(card('بيانات المركز', null, [
      el('p', { class: 'pl-hint', text: 'كل طلباتك وملفاتك وإعداداتك في المتصفح ده. خد نسخة احتياطية قبل ما تمسح بيانات المتصفح.' }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px' }, [
        el('button', { class: 'pl-btn is-sm', text: 'نزّل نسخة', onclick: backup }),
        el('button', { class: 'pl-btn is-sm is-danger', text: 'امسح بيانات المركز', onclick: function () {
          modal('مسح بيانات المركز', [el('p', { class: 'pl-hint', text: 'هيتشال كل حاجة: الطلبات، المكتبة، الفريق، الإعدادات. البوابة نفسها مش هتتأثر.' })], function () {
            localStorage.removeItem(KEY); load(); show('account'); toast('اتمسحت بيانات المركز');
          }, 'امسح');
        } })
      ])
    ]));
  }
  function backup() {
    download('نسخة-المركز-' + mkey() + '.json', new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
    toast('اتنزّلت نسخة');
  }

  /* ---------- الإشعارات ---------- */
  function renderNotifs() {
    body.appendChild(head('الإشعارات', 'كل التنبيهات', 'طلباتك ودعواتك والباقات — مع إشعارات البوابة الأساسية.', [
      el('button', { class: 'pl-btn is-sm', text: 'علّم الكل مقروء', onclick: function () {
        S.notifs.forEach(function (n) { n.read = true; }); save();
        var a = appState(); if (a && a.notifications) { a.notifications.forEach(function (n) { n.read = true; }); try { localStorage.setItem(APP_KEY, JSON.stringify(a)); } catch (e) {} }
        show('notifs'); paintBell(); toast('اتعلّم كله مقروء');
      } })
    ]));
    var a = appState();
    var all = S.notifs.map(function (n) { return { id: n.id, title: n.title, body: n.body, at: n.at, read: n.read, src: 'مركز' }; })
      .concat((a && a.notifications ? a.notifications : []).map(function (n) { return { id: n.id, title: n.title, body: n.body, at: n.at, read: n.read, src: 'البوابة' }; }))
      .sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
    var c = card('الكل (' + num(all.length) + ')', null, []);
    if (!all.length) c.appendChild(empty('مفيش إشعارات.'));
    all.slice(0, 60).forEach(function (n) {
      c.appendChild(el('div', { class: 'pl-row' }, [
        el('div', { class: 'pl-row-main' }, [el('b', { text: n.title }), el('span', { text: (n.body || '') + ' · ' + ago(n.at || Date.now()) })]),
        chip(n.src, n.src === 'مركز' ? 'gold' : null),
        n.read ? chip('مقروء') : chip('جديد', 'wait')
      ]));
    });
    body.appendChild(c);
    body.appendChild(note('إشعارات المتصفح بتظهر لو سمحت بها من «الحساب». تيليجرام بيوصل لما البوت يتوصل بسيرفر.'));
  }

  /* ---------- التشغيل ---------- */
  function injectNav() {
    var nav = document.querySelector('nav.hb-nav');
    if (!nav || nav.querySelector('[data-pl-link]')) return;
    NAV.forEach(function (n) {
      var a = el('a', { href: '#/plus/' + n.id, 'data-pl-link': n.id, style: 'order:99' }, [
        el('span', { html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h4l2-6 4 12 2-6h4"/></svg>' }),
        el('span', { class: 'hb-nav-t' }, [el('b', { text: n.label }), el('i', { text: 'مركز الخدمات' })])
      ]);
      nav.appendChild(a);
    });
  }
  function boot() {
    load();
    buildShell();
    route();
    window.addEventListener('hashchange', route);
    injectNav();
    var mo = new MutationObserver(function () { injectNav(); });
    mo.observe(document.body, { childList: true, subtree: true });
    window.studioPlus = { state: S, go: go, save: save, notify: notify, xlsx: xlsx, readXlsx: readXlsx, exportCsv: exportCsv };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
