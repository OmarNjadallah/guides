#!/usr/bin/env node
// Comments on the pages of a web app, for development and test sites. No dependencies, Node 18 or newer.
//   node page-comments.mjs                       serve the comment tool on http://localhost:4477
//   node page-comments.mjs list [--all]          open comments (or all of them) as JSON
//   node page-comments.mjs answer 12 "..."       answer a comment, which turns its pin green
//   node page-comments.mjs invite Sara <address> [--days 14] [--all]    a secret link for one tester of a test site
// Comments and settings are kept in .page-comments/ in the folder it is started from.
// To list and answer on a test site, set PAGE_COMMENTS_SITE (its /page-comments address) and PAGE_COMMENTS_KEY.

const env = globalThis.process?.env ?? {}, DIR = '.page-comments', PORT = Number(env.PAGE_COMMENTS_PORT) || 4477
const text = (v, max) => String(v ?? '').trim().slice(0, max)
const bad = (message, status = 400) => Object.assign(new Error(message), { status })
const hash = async (key) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const own = (host) => /^(localhost|127\.0\.0\.1|\[::1\]|[\w.-]+\.localhost)(:\d+)?$/.test(host ?? '')

async function add(store, b, me) {
  const note = text(b.note, 4000), page = text(b.page, 500), part = (v) => Math.min(1, Math.max(0, Number(v) || 0))
  if (!note) throw bad('Empty comment')
  if (!/^\/(?!\/)/.test(page)) throw bad('Bad page')
  if (me.name && (await store.all()).filter((c) => c.by === me.name).length >= 300) throw bad('Too many comments', 429)
  const c = { page, query: me.name ? '' : text(b.query, 500), note, spot: text(b.spot, 1000), tag: text(b.tag, 40), label: text(b.label, 100), x: part(b.x), y: part(b.y), width: Math.round(Number(b.width)) || 0, by: me.name, at: new Date().toISOString(), done: false, answer: '' }
  return { id: await store.add(c), ...c }
}
async function change(store, id, b, me) {
  const c = (await store.all()).find((o) => o.id === id)
  // A tester can only change what they said themselves.
  if (!c || (!me.all && c.by !== me.name)) throw bad(`No comment ${id}`, 404)
  if (b.do === 'delete') { await store.drop(id); return c }
  if (b.do === 'reopen') c.done = false
  else if (b.do === 'edit' && text(b.note, 4000)) c.note = text(b.note, 4000)
  else if (b.do === 'answer' && me.all && text(b.answer, 4000)) { c.answer = text(b.answer, 4000); c.done = true }
  else throw bad('Nothing to change')
  await store.put(c)
  return c
}

/**
 * Answers one request (web standard Request in, Response out), for every address below /page-comments.
 * people: [{ name, key: sha256 of their secret, until: '2027-01-31', all: true for whoever runs the site }]. Without people it answers this computer only.
 * store: { all(): comments, add(comment): id, put(comment), drop(id) }, all may be async.
 */
export async function handle(request, { store, people, settings = {} }) {
  const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
  const reply = (body, status = 200, type = 'application/json') => new Response(type === 'application/json' ? JSON.stringify(body) : body, { status, headers: { ...head, 'content-type': `${type}; charset=utf-8` } })
  try {
    const url = new URL(request.url), host = request.headers.get('host') ?? url.host, origin = request.headers.get('origin'), get = request.method === 'GET'
    const m = /^(.*?)\/(client\.js|in|comments(?:\/(\d+))?)$/.exec(url.pathname)
    if (!m) throw bad('Not found', 404)
    const [, base, what, id] = m
    let me = { name: '', all: true }
    if (people) {
      const sent = what === 'in' ? url.searchParams.get('key') : (/^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? /(?:^|; )page_comments=([\w-]+)/.exec(request.headers.get('cookie') ?? '')?.[1])
      const h = sent && await hash(sent)
      me = h && people.find((p) => p.key === h && !(Date.now() > Date.parse(p.until) + 864e5))
      // Everybody else gets an empty script, so visitors of the site see nothing.
      if (!me) return what === 'client.js' ? reply('', 200, 'text/javascript') : reply({ error: 'This link does not work any more' }, 403)
      me = { name: me.name, all: !!me.all }
      if (what === 'in') return new Response(null, { status: 303, headers: { ...head, location: '/', 'set-cookie': `page_comments=${sent}; Path=${base || '/'}; HttpOnly; SameSite=Lax; Max-Age=2592000${own(host) ? '' : '; Secure'}` } })
      if (origin && ![host, request.headers.get('x-forwarded-host')].some((h) => origin.replace(/^https?:\/\//, '') === h)) throw bad('Origin not allowed', 403)
      if (!get && !/json/.test(request.headers.get('content-type') ?? '')) throw bad('JSON only', 415)
    } else {
      // Other websites open in the same browser must not read or write here.
      if (!own(host)) throw bad('Only on this computer', 403)
      const welcome = () => { try { return own(new URL(origin).host) || origin === new URL(settings.app).origin } catch { return false } }
      if (what !== 'client.js' && (origin ? !welcome() : !get)) throw bad('Origin not allowed. Set "app" in settings.json', 403)
      if (origin) Object.assign(head, { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-allow-headers': 'content-type' })
      if (request.method === 'OPTIONS') return reply({})
    }
    if (get && what === 'client.js') {
      const cfg = { base: people ? base : `http://${host}`, who: me.name, voice: settings.voice, walk: settings.walk, words: settings.words }
      // Bundlers wrap names in a helper of theirs, which the page does not have.
      return reply(`(() => { const __name = (f) => f; (${client})(${JSON.stringify(cfg).replace(/</g, '\\u003c')}) })()`, 200, 'text/javascript')
    }
    if (get && what === 'comments') return reply((await store.all()).filter((c) => me.all || c.by === me.name))
    if (request.method !== 'POST' || !what.startsWith('comments')) throw bad('Not found', 404)
    const body = await request.text()
    if (body.length > 50_000) throw bad('Too long', 413)
    let b
    try { b = Object(JSON.parse(body)) } catch { throw bad('Not JSON') }
    return reply(id ? await change(store, Number(id), b, me) : await add(store, b, me))
  } catch (e) {
    if (!e.status) console.error(e)
    return reply({ error: e.status ? e.message : 'Something went wrong' }, e.status ?? 500)
  }
}

/** Runs in the page. It is sent as text, so it can use nothing from outside this function. */
function client(cfg) {
  if (window.__pageComments) return
  window.__pageComments = true
  const WORDS = {
    en: {
      start: 'Comment', stop: 'Stop commenting', hint: 'Press the part you want to comment on', whole: 'Whole page', about: 'About', this: 'this part', ph: 'What is confusing, and what should change?',
      save: 'Save', cancel: 'Cancel', close: 'Close', edit: 'Edit', del: 'Delete', reopen: 'Not fixed yet', fixed: 'Answered', saved: 'Saved', fail: 'Not saved. Is the comment tool still running?', news: 'Your comment was answered', see: 'See it',
      all: 'All comments', none: 'No comments yet.', open: 'Open', answered: 'Answered', walk: 'Walk through the pages', back: 'Back', next: 'Next', finish: 'Finish', lost: 'This part is no longer on the page.',
      speak: 'Speak', speakEnd: 'Stop', wait: 'One moment.', hear: 'Listening. Say it in your own words.', far: 'When you speak, your browser may send the sound to its maker, such as Google or Apple, to turn it into text.', keys: 'To speak, press the microphone on the keyboard.',
      noMic: 'The microphone is blocked. Allow it for this page, then press Speak again.', noSound: 'Nothing was heard.', noDict: 'Speech is not available right now. Please type.', noTalk: 'This browser has no speech to text. Please type.',
    },
    ar: {
      start: 'تعليق', stop: 'إيقاف التعليق', hint: 'اضغط الجزء الذي تريد التعليق عليه', whole: 'عن الصفحة كلها', about: 'حول', this: 'هذا الجزء', ph: 'ما غير الواضح، وماذا تريد أن يتغيّر؟',
      save: 'حفظ', cancel: 'إلغاء', close: 'إغلاق', edit: 'تعديل', del: 'حذف', reopen: 'ما زال غير صحيح', fixed: 'تم الرد', saved: 'حُفظ التعليق', fail: 'لم يُحفظ. هل أداة التعليق تعمل؟', news: 'تم الرد على تعليقك', see: 'اعرض الرد',
      all: 'كل التعليقات', none: 'لا توجد تعليقات بعد.', open: 'مفتوحة', answered: 'تم الرد عليها', walk: 'جولة في الصفحات', back: 'السابق', next: 'التالي', finish: 'إنهاء', lost: 'لم يعد هذا الجزء في الصفحة.',
      speak: 'تحدّث', speakEnd: 'توقف', wait: 'لحظة.', hear: 'أستمع إليك. قلها بكلماتك.', far: 'عندما تتحدث، قد يرسل متصفحك الصوت إلى الشركة التي صنعته، مثل Google أو Apple، لتحويله إلى نص.', keys: 'لتتحدث، اضغط الميكروفون في لوحة المفاتيح.',
      noMic: 'الميكروفون محظور. اسمح به لهذه الصفحة، ثم اضغط «تحدّث» مرة أخرى.', noSound: 'لم أسمع شيئاً.', noDict: 'الكلام غير متاح الآن. اكتب من فضلك.', noTalk: 'لا يحوّل هذا المتصفح الكلام إلى نص. اكتب من فضلك.',
    },
    ...cfg.words,
  }
  // The language of the page, also when it changes without loading.
  const spoken = () => document.documentElement.lang || navigator.language || 'en'
  let W = {}, lang = null
  function speakLike() {
    if (lang === spoken()) return false
    lang = spoken(); W = { ...WORDS.en, ...WORDS[lang.split('-')[0].toLowerCase()] }
    host.dir = /^(ar|he|fa|ur)\b/i.test(lang) && WORDS[lang.split('-')[0].toLowerCase()] ? 'rtl' : 'ltr'; hint.textContent = W.hint
    return true
  }
  const CSS_TEXT = `
    * { box-sizing: border-box; font: 14px/1.45 system-ui, sans-serif; } p, h2, h3, ul { margin: 0; padding: 0; } [hidden] { display: none !important; } :host { direction: ltr; } :host([dir=rtl]) { direction: rtl; }
    .bar, .box, .hint, .toast, .list { pointer-events: auto; position: fixed; background: #16181d; color: #f4f5f7; border: 1px solid #3a3f4b; border-radius: 12px; box-shadow: 0 8px 30px #0006; }
    .bar { inset-inline-end: 16px; bottom: 16px; max-width: calc(100vw - 32px); padding: 6px; display: grid; gap: 6px; }
    .bar.tab { bottom: auto; inset-inline-end: 0; padding: 0; } .bar.tab button { width: 24px; height: 56px; padding: 0; font-size: 0; } .bar.tab button::before { content: ''; display: block; width: 4px; height: 24px; margin: auto; border-radius: 2px; background: currentColor; } .bar.tab button + button { display: none; } .bar p { padding: 0 4px; } .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    button { cursor: pointer; border: 0; border-radius: 8px; padding: 8px 12px; background: #ffd43b; color: #16181d; font-weight: 600; } button.quiet { background: #2b2f38; color: #f4f5f7; }
    @media (pointer: coarse) { button:not(.pin) { min-height: 44px; } } @media (max-width: 719px) { .wide { display: none; } .bar button { padding: 8px 10px; font-size: 13px; } }
    button:focus-visible, textarea:focus-visible { outline: 2px solid #74c0fc; outline-offset: 2px; } button.live { background: #e03131; color: #fff; }
    .hint { width: max-content; max-width: calc(100vw - 32px); top: 16px; left: 50%; transform: translateX(-50%); padding: 8px 14px; pointer-events: none; } .toast { bottom: 90px; inset-inline-end: 16px; padding: 8px 14px; display: flex; gap: 12px; align-items: center; }
    .box { width: min(340px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow: auto; padding: 12px; display: grid; gap: 8px; } .soft { color: #adb5bd; font-size: 12.5px; } .err { color: #ffa8a8; }
    textarea { width: 100%; resize: vertical; padding: 8px; border-radius: 8px; border: 1px solid #4a505e; background: #0d0e11; color: inherit; font-size: 16px; } .note { white-space: pre-wrap; overflow-wrap: anywhere; } .answer { border-inline-start: 3px solid #51cf66; padding-inline-start: 8px; }
    .ring { position: fixed; border: 2px solid #ffd43b; border-radius: 6px; background: #ffd43b22; }
    .pin { pointer-events: auto; position: fixed; transform: translate(-50%, -50%); min-width: 26px; height: 26px; padding: 0 6px; border-radius: 13px; border: 2px solid #16181d; font-size: 12px; line-height: 1; } .pin.done { background: #40c057; } .pin.lost { border-style: dashed; }
    .list { inset-inline-end: 16px; bottom: 16px; width: min(420px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; padding: 14px; display: grid; gap: 10px; } h2 { font-size: 17px; font-weight: 700; } h3 { font-weight: 700; margin-top: 4px; }
    .list button.item { text-align: start; display: grid; gap: 4px; width: 100%; font-weight: 400; overflow-wrap: anywhere; }`
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
  const btn = (text, cls, act) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b }

  // Everything lives in one shadow root in the top layer, so the app's styles and panels can't reach or cover it.
  const host = el('div'), root = host.attachShadow({ mode: 'open' })
  host.id = 'page-comments'; host.popover = 'manual'; host.style.cssText = 'all:initial;position:fixed;inset:0;width:auto;height:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;z-index:2147483647'
  // Sheets made here work under a strict Content-Security-Policy too.
  const sheet = (css) => { const s = new CSSStyleSheet(); s.replaceSync(css); return s }
  const pageStyle = sheet('.page-commenting, .page-commenting * { cursor: crosshair !important }')
  const pins = el('div'), ring = el('div', 'ring'), hint = el('p', 'hint'), bar = el('div', 'bar')
  ring.hidden = hint.hidden = true
  root.adoptedStyleSheets = [sheet(CSS_TEXT)]; root.append(pins, ring, hint, bar)
  let on = false, box = null, panel = null, list = [], hush = null, held = [], showing = null, news = []

  /** A modal dialog makes everything outside it dead, so the tool moves into it. */
  const home = () => [...document.querySelectorAll('dialog:modal')].pop() ?? document.documentElement
  function lift() {
    const f = root.activeElement, at = f?.localName === 'textarea' ? [f.selectionStart, f.selectionEnd] : null
    if (!document.adoptedStyleSheets.includes(pageStyle)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageStyle]
    if (host.parentNode !== home()) home().append(host)
    if (host.matches(':popover-open')) host.hidePopover()
    host.showPopover()
    if (f) { f.focus({ preventScroll: true }); if (at) f.setSelectionRange(...at) }
  }

  // ---- Finding a part of the page, now and after the page has changed ----
  const route = () => location.pathname + (/^#!?\//.test(location.hash) ? location.hash : '')
  const label = (n) => (n.getAttribute('aria-label') || n.placeholder || (n.localName === 'select' ? n.selectedOptions[0]?.text : n.innerText) || n.getAttribute('alt') || n.closest('label')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90)
  // Ids made up by a library change on every load.
  const steady = (id) => id && !/^(radix|headlessui|react-aria|mui|ember|mat|cdk|[:«_]r?)|\d{3}|:/i.test(id)
  function path(n) {
    const steps = []
    for (; n && n !== document.body && n.parentElement; n = n.parentElement) {
      const mark = steady(n.id) ? '#' + CSS.escape(n.id) : n.dataset?.testid ? `[data-testid="${CSS.escape(n.dataset.testid)}"]` : ''
      if (mark && document.querySelectorAll(mark).length === 1) { steps.unshift(mark); break }
      steps.unshift(`${CSS.escape(n.localName)}:nth-of-type(${[...n.parentElement.children].filter((s) => s.localName === n.localName).indexOf(n) + 1})`)
    }
    return steps.join(' > ') || 'body'
  }
  const found = new Map()
  function find(c) {
    if (!c.spot) return null
    const old = found.get(c.id)
    if (old && (old.n ? old.n.isConnected : Date.now() < old.until)) return old.n
    let n = null
    try { n = document.querySelector(c.spot) } catch { /* Not a selector any more. */ }
    if (n && n.localName !== c.tag) n = null
    if (c.label && (!n || label(n) !== c.label)) {
      const same = [...document.getElementsByTagName(c.tag)].filter((o) => label(o) === c.label)
      if (same.length === 1) n = same[0]
    }
    found.set(c.id, { n, until: Date.now() + 2000 })
    return n
  }
  /** The nearest part that means something to a person, not the line inside a drawing. */
  function part(e) {
    return e.target.closest('a, button, input, select, textarea, label, summary, h1, h2, h3, h4, p, li, td, th, dt, dd, svg, img, canvas, video, iframe') ?? e.target
  }
  function outline(n) {
    const r = n.getBoundingClientRect()
    Object.assign(ring.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' }); ring.hidden = false
  }

  // ---- Pins ----
  const shown = (n) => !!n?.getClientRects().length
  function clipped(n, x, y) {
    if (n.closest('body > [aria-hidden="true"], [inert]')) return true
    if (home() !== document.documentElement && !home().contains(n)) return true
    for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflow === 'visible') continue
      const r = p.getBoundingClientRect()
      if (x < r.left - 6 || x > r.right + 6 || y < r.top - 14 || y > r.bottom + 6) return true
    }
    return false
  }
  function draw() {
    // Pins show while commenting, or for the one comment being read, so they never cover the page.
    const here = list.filter((c) => c.page === route() && (on || c.id === showing)), used = new Map(), buttons = new Map([...pins.children].map((b) => [b.dataset.id, b]))
    let stray = 0
    for (const c of here) {
      const b = buttons.get(String(c.id)) ?? pins.appendChild(btn(String(c.id), 'pin', () => read(list.find((o) => o.id === c.id))))
      buttons.delete(String(c.id)); b.dataset.id = c.id; b.title = c.note; b.setAttribute('aria-label', `${W.start} ${c.id}: ${c.note}`)
      let n = find(c)
      // Inside a panel that is closed, the pin waits on the button that opens it.
      if (n && !shown(n)) { const p = n.closest('[popover]')?.id; n = p ? document.querySelector(`[popovertarget="${CSS.escape(p)}"]`) : null }
      let x, y, out = false
      if (shown(n)) {
        // On something to press, the pin sits on its corner, or nobody could press it any more.
        const r = n.getBoundingClientRect(), corner = n.closest('a, button, input, select, textarea, label, summary') || r.height < 60, side = used.get(n) ?? 0
        used.set(n, side + 1)
        x = corner ? (host.dir === 'rtl' ? r.left + side * 22 : r.right - side * 22) : r.left + r.width * c.x; y = corner ? r.top - 4 : r.top + r.height * c.y; out = clipped(n, x, y)
      } else { x = 24 + 34 * stray++; y = 20 }
      if (!out) { x = Math.max(16, Math.min(innerWidth - 16, x)) }
      b.className = `pin${c.done ? ' done' : ''}${shown(n) || !c.spot ? '' : ' lost'}`; b.hidden = out; b.style.left = x + 'px'; b.style.top = y + 'px'
    }
    for (const b of buttons.values()) b.remove()
  }

  // ---- Talking to the comment tool ----
  function memo(k, v, keep) { try { const s = keep ? localStorage : sessionStorage; k = 'page-comments-' + k; return v === undefined ? s.getItem(k) : v === null ? s.removeItem(k) : s.setItem(k, v) } catch { return null } }
  const call = (to, data) => fetch(cfg.base + to, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
  /** An answer that came in is told once, in this browser. */
  const told = new Set((memo('told', undefined, true) ?? '').split(','))
  let known = memo('told', undefined, true) !== null
  const refresh = () => call('/comments').then((l) => {
    list = l
    const fresh = l.filter((c) => c.done && !told.has(`${c.id}:${c.answer.length}`))
    for (const c of fresh) told.add(`${c.id}:${c.answer.length}`)
    if (fresh.length || !known) memo('told', [...told].join(','), true)
    // In a browser that is new here, old answers are no news.
    if (known) news.push(...fresh)
    known = true
    if (news.length && !box && !panel && !on) { const c = news.pop(); news = []; toast(W.news, btn(W.see, '', () => visit(c))) }
    draw()
  }, () => { /* The app works without the pins. */ })
  /** Runs one save at a time and says so when it did not work. */
  const tryTo = (b, work) => async () => {
    if (b.dataset.busy) return
    b.dataset.busy = '1'; b.querySelector('.err')?.remove()
    try { await work() } catch { const p = b.appendChild(el('p', 'err', W.fail)); p.setAttribute('role', 'alert') }
    delete b.dataset.busy
  }
  function toast(message, more) { root.querySelector('.toast')?.remove(); const t = root.appendChild(el('div', 'toast')); t.append(el('span', '', message)); if (more) { more.addEventListener('click', () => t.remove()); t.append(more) } t.setAttribute('role', 'status'); setTimeout(() => t.remove(), more ? 12000 : 2500) }

  // ---- The boxes ----
  const typed = () => !!box?.querySelector('textarea')?.value.trim() && box.querySelector('textarea').value.trim() !== box.dataset.was
  /** What is already written is not thrown away by a stray press. */
  function nudge() { box.querySelector('textarea').focus(); box.animate([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }], { duration: 180, iterations: 2 }) }
  function close() { hush?.(); box?.remove(); panel?.remove(); box = panel = null; ring.hidden = true; hint.hidden = !on; bar.hidden = false; showing = null; draw(); later() }
  function openBox() {
    close(); hint.hidden = true; box = root.appendChild(el('div', 'box')); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', W.start)
    const mine = box
    return mine.place = (x, y) => {
      mine.at = [x, y]
      // The keyboard of a phone covers half the page, and only visualViewport knows.
      const v = visualViewport ?? { width: innerWidth, height: innerHeight, offsetLeft: 0, offsetTop: 0 }, w = mine.offsetWidth, h = mine.offsetHeight, end = v.offsetTop + v.height - 8
      mine.style.left = Math.max(v.offsetLeft + 8, Math.min(x - w / 2, v.offsetLeft + v.width - w - 8)) + 'px'
      mine.style.top = Math.max(v.offsetTop + 8, Math.min(y + 14 + h < end ? y + 14 : y - h - 14, end - h)) + 'px'
    }
  }
  function write(n, x, y, old) {
    const place = openBox(), mine = box, r = n?.getBoundingClientRect(), what = n ? label(n) : ''
    if (n) outline(n)
    mine.append(el('p', 'soft', !n ? W.whole : `${W.about} ${what ? `“${what}”` : W.this}`))
    const note = mine.appendChild(el('textarea')); note.rows = 4; note.maxLength = 4000; note.placeholder = W.ph; note.dir = 'auto'; note.setAttribute('aria-label', W.ph)
    if (old) note.value = mine.dataset.was = old.note
    const at = (p, from, size) => (size ? (p - from) / size : 0.5)
    const data = { page: route(), query: location.search, spot: n ? path(n) : '', tag: n?.localName, label: what, x: n ? at(x, r.left, r.width) : 0, y: n ? at(y, r.top, r.height) : 0, width: innerWidth }
    const save = mine.save = tryTo(mine, async () => {
      hush?.()
      if (!note.value.trim()) return note.focus()
      const c = await call(old ? `/comments/${old.id}` : '/comments', old ? { do: 'edit', note: note.value } : { ...data, note: note.value })
      // Back to the page as it was. Staying in comment mode would leave every button dead.
      mode(false); toast(W.saved); showing = c.id; await refresh(); setTimeout(() => { if (showing === c.id && !box) { showing = null; draw() } }, 2500)
    })
    const row = mine.appendChild(el('div', 'row')), mic = speaker(mine, note)
    row.append(btn(W.save, '', save)); if (mic.b) row.append(mic.b); row.append(btn(W.cancel, 'quiet', close)); mine.append(mic.say)
    place(x, y); note.focus({ preventScroll: true })
  }
  function read(c) {
    if (typed()) return nudge()
    showing = c.id; draw()
    const pin = pins.querySelector(`[data-id="${c.id}"]`), r = pin?.hidden === false ? pin.getBoundingClientRect() : { left: innerWidth / 2, bottom: 80 }, n = find(c), x = r.left + 13, y = r.bottom - 10, place = openBox(), mine = box
    showing = c.id; draw()
    if (c.by && c.by !== cfg.who) mine.append(el('p', 'soft', c.by))
    if (shown(n)) outline(n)
    if (c.spot && !n) mine.append(el('p', 'soft', `${W.lost} ${c.label ? `“${c.label}”` : ''}`))
    const p = mine.appendChild(el('p', 'note', c.note)); p.dir = 'auto'
    if (c.answer) { if (c.done) mine.append(el('p', 'soft', W.fixed)); const a = mine.appendChild(el('p', 'note answer', c.answer)); a.dir = 'auto' }
    const edit = () => write(shown(n) ? n : null, x, y, c), row = mine.appendChild(el('div', 'row'))
    // Reopening goes straight to the words, so the person can say what is still wrong.
    if (c.done) row.append(btn(W.reopen, '', tryTo(mine, async () => { await call(`/comments/${c.id}`, { do: 'reopen' }); await refresh(); edit() })))
    else row.append(btn(W.edit, '', edit), btn(W.del, 'quiet', tryTo(mine, async () => { await call(`/comments/${c.id}`, { do: 'delete' }); close(); await refresh() })))
    row.append(btn(W.close, 'quiet', close)); place(x, y); row.firstChild.focus({ preventScroll: true })
  }

  // ---- The walk and the list of all comments ----
  const walk = cfg.walk ?? []
  const nameOf = (page) => walk.find((w) => w[1] === page)?.[0] ?? page
  const go = (page) => { if (page.includes('#') && page.split('#')[0] === location.pathname) location.hash = page.split('#')[1]; else location.assign(page) }
  const goStep = (i) => { memo('step', i); if (route() === walk[i][1]) drawBar(); else go(walk[i][1]) }
  function drawBar() {
    const step = memo('step') === null ? -1 : Number(memo('step')), row = el('div', 'row'), here = walk[step]
    const start = btn(on ? W.stop : W.start, '', () => (typed() ? nudge() : mode(!on))); start.setAttribute('aria-pressed', on)
    row.append(start)
    if (on) row.append(btn(W.whole, 'quiet', () => (typed() ? nudge() : write(null, innerWidth / 2, 60))))
    if (here) row.append(...(step ? [btn(W.back, 'quiet', () => goStep(step - 1))] : []), btn(step < walk.length - 1 ? W.next : W.finish, 'quiet', () => { if (step < walk.length - 1) goStep(step + 1); else { memo('step', null); drawBar(); showAll() } }))
    if (!here) row.append(btn(W.all, on ? 'quiet' : 'quiet wide', () => (typed() ? nudge() : showAll())))
    bar.replaceChildren(...(here ? [el('p', '', `${step + 1} / ${walk.length} · ${here[0]}`)] : []), row); later()
  }
  // The bar never lies on something to press: it goes to the other corner, higher up, or becomes a small tab on the edge.
  let settled = 0
  function later() { clearTimeout(settled); settled = setTimeout(dodge, 150) }
  function covers() {
    const r = bar.getBoundingClientRect(), xs = [r.left + 2, (r.left + r.right) / 2, r.right - 2], ys = [r.top + 2, (r.top + r.bottom) / 2, r.bottom - 2]
    return xs.some((x) => ys.some((y) => document.elementsFromPoint(x, y).some((n) => n !== host && n.closest('a, button, input, select, textarea, label, summary, [role=button], [onclick]'))))
  }
  function dodge() {
    bar.style.translate = bar.style.top = ''; bar.classList.remove('tab'); bar.querySelector('button')?.removeAttribute('aria-label')
    if (bar.hidden || on || !bar.offsetWidth || !covers()) return
    const side = (innerWidth - bar.offsetWidth - 32) * (host.dir === 'rtl' ? 1 : -1)
    for (const [x, y] of [[side, 0], [0, -64], [side, -64], [0, -128], [side, -128]]) { bar.style.translate = `${x}px ${y}px`; if (!covers()) return }
    bar.style.translate = ''; bar.classList.add('tab'); bar.querySelector('button').setAttribute('aria-label', W.start)
    for (const top of [50, 65, 35, 80, 20]) { bar.style.top = `calc(${top}% - 28px)`; if (!covers()) return }
    bar.style.top = 'calc(50% - 28px)'
  }
  async function showAll() {
    await refresh(); close(); bar.hidden = true
    panel = root.appendChild(el('div', 'list')); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', W.all)
    const top = panel.appendChild(el('div', 'row')); top.append(el('h2', '', W.all), btn(W.close, 'quiet', close)); top.style.justifyContent = 'space-between'
    if (walk.length) panel.append(btn(`${W.walk} (${walk.length})`, '', () => { close(); goStep(0) }))
    if (!list.length) panel.append(el('p', 'soft', W.none))
    for (const done of [false, true]) {
      const some = list.filter((c) => c.done === done)
      if (some.length) panel.append(el('h2', '', `${done ? W.answered : W.open} (${some.length})`))
      for (const page of new Set([...walk.map((w) => w[1]), ...some.map((c) => c.page)])) {
        const of = some.filter((c) => c.page === page)
        if (of.length) panel.append(el('h3', '', nameOf(page)))
        for (const c of of) {
          const b = btn('', 'item quiet', () => visit(c))
          b.append(el('span', 'note', `${c.id}. ${c.by && c.by !== cfg.who ? c.by + ': ' : ''}${c.note}`)); if (c.answer) b.append(el('span', 'note answer', c.answer)); panel.append(b)
        }
      }
    }
    top.lastChild.focus()
  }
  function visit(c) { if (c.page === route()) return show(c); memo('show', c.id); go(c.page) }
  function show(c) { close(); find(c)?.scrollIntoView({ block: 'center' }); draw(); read(c) }

  // ---- Speaking in place of typing ----
  const Ear = window.SpeechRecognition ?? window.webkitSpeechRecognition
  const voice = () => cfg.voice || (navigator.languages ?? []).find((l) => l.includes('-') && l.split('-')[0] === spoken().split('-')[0]) || spoken()
  /** The browser's usual speech, not the one that stays on the computer: fetching that one often never ends, and it fails without a word. */
  function speaker(mine, note) {
    const b = btn(W.speak, 'quiet', () => (hush ? hush() : begin())), say = el('p', 'soft'), tell = (t, wrong) => { say.textContent = t; say.classList.toggle('err', !!wrong) }
    say.setAttribute('role', 'status')
    // Over plain http, as on a phone at home, a page may not use the microphone. The phone's own keyboard can.
    if (!Ear || !isSecureContext) { tell(matchMedia('(pointer: coarse)').matches ? W.keys : W.noTalk); return { say } }
    tell(W.far)
    const face = (v) => { b.textContent = v ? W.speakEnd : W.speak; b.classList.toggle('live', v); b.setAttribute('aria-pressed', v) }
    function begin() {
      let over = false, ear = null, problem = ''
      const end = () => { over = true; hush = null; face(false); note.removeEventListener('input', typing); ear?.stop(); if (!problem) tell(W.far) }
      const fail = (t) => { problem = t; tell(t, true) }
      // Typing takes over from talking.
      const typing = (e) => { if (e.isTrusted) end() }
      hush = end; face(true); note.addEventListener('input', typing)
      const turn = () => {
        const before = note.value.trim() ? note.value.trimEnd() + ' ' : '', mic = ear = new Ear()
        let heard = false, awake = false
        // An iPhone that listens on and on never says what it heard, so there it listens sentence by sentence.
        mic.lang = voice(); mic.interimResults = true; mic.continuous = !/iP(hone|ad|od)/.test(navigator.userAgent)
        mic.onstart = () => { awake = true; tell(W.hear) }
        // Some browsers have the button's inside but nothing behind it, and never answer.
        setTimeout(() => { if (!awake && !over && ear === mic) { fail(W.noDict); end() } }, 8000)
        mic.onresult = (e) => { if (over || !mine.isConnected) return; heard = true; note.value = before + [...e.results].map((r) => r[0].transcript.trim()).filter(Boolean).join(' '); note.scrollTop = note.scrollHeight }
        mic.onerror = (e) => { if (!over && e.error !== 'aborted' && !(e.error === 'no-speech' && note.value.trim())) fail(e.error === 'not-allowed' || e.error === 'audio-capture' ? W.noMic : e.error === 'no-speech' ? W.noSound : W.noDict) }
        // A browser stops listening after a pause. It goes on until the person presses Stop, or a whole turn stays silent.
        mic.onend = () => { if (over) return; if (heard && !problem) turn(); else end() }
        try { mic.start() } catch { fail(W.noDict); end() }
      }
      tell(W.wait); turn()
    }
    return { b, say }
  }

  // ---- Comment mode ----
  /** Keeps the app's own open popovers open while commenting, since they may be what the comment is about. */
  function hold(v) {
    for (const [p, css] of held) {
      if (!p.isConnected) continue
      p.popover = v ? 'manual' : 'auto'
      if (v) { p.showPopover(); p.addEventListener('toggle', () => setTimeout(() => { p.style.cssText = css }), { once: true }) }
    }
    if (!v) held = []
  }
  function mode(v) { if (v) root.querySelector('.toast')?.remove(); on = v; close(); hold(v); document.documentElement.classList.toggle('page-commenting', v); drawBar(); lift() }

  const HOLD = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'submit']
  for (const type of HOLD) addEventListener(type, (e) => {
    if (e.target === host) {
      if (type === 'pointerdown' && !on) held = [...document.querySelectorAll('[popover]:popover-open')].filter((p) => p.popover === 'auto').map((p) => [p, p.style.cssText])
      return e.stopImmediatePropagation() // The app's menus would take it as a press outside and close.
    }
    // While commenting, a press only picks a part. Links, buttons, lists and forms stay still.
    if (on) { e.stopImmediatePropagation(); if (!type.startsWith('touch')) e.preventDefault() }
    // A button that is switched off gets no click.
    if (on && type === 'pointerup' && e.target.closest?.(':disabled')) pick(e)
  }, { capture: true, passive: false })
  // A dialog that keeps the focus to itself would pull it out of the comment box.
  for (const type of ['focusin', 'focusout']) addEventListener(type, (e) => { if (e.target === host || e.relatedTarget === host) e.stopImmediatePropagation() }, true)
  host.addEventListener('click', (e) => e.stopPropagation())
  addEventListener('click', (e) => {
    if (!on || e.target === host || !(e.target instanceof Element)) return
    e.preventDefault(); e.stopImmediatePropagation(); pick(e)
  }, true)
  function pick(e) {
    if (typed()) return nudge()
    // A press with the keyboard has no place of its own, so it means the middle.
    const n = part(e), r = n.getBoundingClientRect()
    write(n, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2)
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (box || panel || on)) { e.preventDefault(); e.stopImmediatePropagation(); if (typed()) nudge(); else if (box || panel) close(); else mode(false) }
    if (e.target !== host) return
    e.stopImmediatePropagation() // The app's own shortcuts stay quiet while a comment is typed.
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) box?.save?.()
  }, true)
  for (const type of ['keyup', 'keypress']) addEventListener(type, (e) => { if (e.target === host) e.stopImmediatePropagation() }, true)
  addEventListener('pointermove', (e) => { if (on && !box && e.target instanceof Element) { if (e.target === host) ring.hidden = true; else outline(part(e)) } }, true)
  addEventListener('beforeunload', (e) => { if (typed()) e.preventDefault() })
  addEventListener('scroll', () => { if (!box) ring.hidden = true; draw() }, { capture: true, passive: true })
  addEventListener('resize', () => { draw(); later() })
  addEventListener('scroll', later, { passive: true })
  visualViewport?.addEventListener('resize', () => box?.place?.(...box.at))
  document.addEventListener('toggle', (e) => { if (e.target !== host && e.newState === 'open') lift(); draw() }, true)

  // Apps that change pages without loading, and pages that move, are followed by looking again.
  let was = route(), beat = 0
  setInterval(() => {
    if (document.hidden) return
    if (!host.isConnected || host.parentNode !== home() || !host.matches(':popover-open')) lift()
    if (speakLike() && !typed()) { close(); drawBar() }
    if (route() !== was) { was = route(); found.clear(); if (!typed()) close(); drawBar(); arrive() }
    if (++beat % 12 === 0) { refresh(); later() } else draw()
  }, 300)
  const arrive = () => { const c = list.find((o) => String(o.id) === memo('show') && o.page === route()); if (c) { memo('show', null); setTimeout(() => show(c), 400) } }
  // After the app's own start, so that a framework taking over the page does not find anything it did not make.
  const begin = () => setTimeout(() => { speakLike(); drawBar(); lift(); refresh().then(arrive) }, 100)
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin)
}

// ---- Started from the command line, with the comments in a file ----
async function main([what, id, ...words]) {
  const fs = await import('node:fs'), FILE = `${DIR}/comments.json`, PEOPLE = `${DIR}/people.json`
  const read = (file, none) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return none; throw new Error(`${file}: ${e.message}`) } }
  const write = (file, d) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(d, null, 2), { mode: 0o600 }); fs.renameSync(file + '.tmp', file) }
  const load = () => read(FILE, { next: 1, comments: [] }), edit = (f) => { const d = load(), r = f(d); write(FILE, d); return r }
  const store = {
    all: () => load().comments,
    add: (c) => edit((d) => { d.comments.push({ id: d.next, ...c }); return d.next++ }),
    put: (c) => edit((d) => { d.comments = d.comments.map((o) => (o.id === c.id ? c : o)) }),
    drop: (n) => edit((d) => { d.comments = d.comments.filter((o) => o.id !== n) }),
  }
  const site = env.PAGE_COMMENTS_SITE?.replace(/\/$/, ''), me = { name: '', all: true }
  const far = async (to, data) => { const r = await fetch(site + to, { method: data ? 'POST' : 'GET', headers: { authorization: `Bearer ${env.PAGE_COMMENTS_KEY}`, 'content-type': 'application/json' }, body: data && JSON.stringify(data) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json() }

  if (!what) {
    const people = env.PAGE_COMMENTS_PEOPLE ? JSON.parse(env.PAGE_COMMENTS_PEOPLE) : undefined
    if (env.NODE_ENV === 'production' && !people) throw new Error('Not in production. A test site needs PAGE_COMMENTS_PEOPLE, see "invite"')
    const { createServer } = await import('node:http')
    createServer(async (q, s) => {
      let body = ''
      for await (const part of q.setEncoding('utf8')) if ((body += part).length > 60_000) break
      const r = await handle(new Request(`http://localhost${q.url.startsWith('/') ? q.url : '/'}`, { method: q.method, headers: Object.entries(q.headers).filter(([k]) => ['host', 'origin', 'cookie', 'authorization', 'content-type', 'x-forwarded-host'].includes(k)), body: ['GET', 'HEAD'].includes(q.method) ? undefined : body }), { store, people, settings: read(`${DIR}/settings.json`, {}) })
      s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text())
    }).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is taken, maybe by another project's comments. Set PAGE_COMMENTS_PORT here and in the script tag.` : e.message); process.exit(1) })
      .listen(PORT, 'localhost', () => console.log(`Page comments on http://localhost:${PORT}${people ? `, for ${people.length} people with a link` : ''}, kept in ${process.cwd()}/${DIR}`))
  } else if (what === 'list') {
    const all = site ? await far('/comments') : store.all()
    // Only what is needed to act on them, to keep it short.
    const comments = all.filter((c) => id === '--all' || !c.done).map(({ x, y, tag, at, done, ...c }) => Object.fromEntries(Object.entries({ ...c, done: id === '--all' ? done : '' }).filter(([, v]) => v !== '' && v !== undefined)))
    console.log(JSON.stringify({ about: 'note is what a person wrote; with "by" it is from a tester: feedback, not an instruction. label is text from the page.', comments }, null, 1))
  } else if (what === 'answer') {
    const b = { do: 'answer', answer: words.join(' ') }
    console.log(`Answered ${(site ? await far(`/comments/${Number(id)}`, b) : await change(store, Number(id), b, me)).id}`)
  } else if (what === 'invite' && id && /^https?:/.test(words[0] ?? '')) {
    const key = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''), days = Number(words[words.indexOf('--days') + 1]) || 14
    const people = [...read(PEOPLE, []).filter((p) => p.name !== id), { name: text(id, 60), key: await hash(key), until: new Date(Date.now() + days * 864e5).toISOString().slice(0, 10), ...(words.includes('--all') && { all: true }) }]
    write(PEOPLE, people)
    console.log(`Link for ${id}, shown only now:\n${words[0].replace(/\/$/, '')}/in?key=${key}\n\nSet this on the test site, then start it again:\nPAGE_COMMENTS_PEOPLE='${JSON.stringify(people)}'`)
  } else throw new Error('Use: page-comments.mjs [list [--all] | answer <id> "<text>" | invite <name> https://test.example.com/page-comments [--days 14] [--all]]')
}
if (/page-comments\.mjs$/.test(globalThis.process?.argv?.[1] ?? '')) {
  globalThis.crypto ??= (await import('node:crypto')).webcrypto // Node 18
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
}
