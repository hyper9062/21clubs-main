/* 21 Clubs - auth UI layer
 * Adds: Google sign-in / sign-up, email field on registration, email password reset.
 * Talks to the g21games edge function (Supabase Auth under the hood).
 * Must load after window.CONFIG (see index.html). */
(function () {
  if (window.__g21AuthLoaded) return
  window.__g21AuthLoaded = true

  var CFG = window.CONFIG || {}
  var EDGE = CFG.VITE_API_URL || 'https://mynujxhukzcfhsrreqiw.supabase.co/functions/v1/g21games'
  var SUPA = EDGE.replace(/\/functions\/v1\/.*$/, '')
  var SITE = location.origin

  /* The dial-code widgets on the account screen read this straight from
     localStorage. Phone sign-ups set it; the e-mail flow did not, so it stayed
     null and the account page crashed half-way through rendering. */
  try {
    if (!localStorage.getItem('numberType')) localStorage.setItem('numberType', '+91')
  } catch (e) {}

  /* The in-app lottery games (WinGo / K3 / 5D / Trx / Bingo / 4D) come from the
     ar-lottery SDK, which takes its API host from localStorage. Point it at our
     edge so the game screens read the same wallet and the same draws. */
  try {
    /* the SDK keeps every key as {"value":...,"expires":-1}; a plain string
       makes its JSON.parse throw and the game screen dies in setup */
    var arSet = function (k, v) {
      var cur = null
      try { cur = JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { cur = null }
      if (cur && cur.value === v) return
      localStorage.setItem(k, JSON.stringify({ value: v, expires: -1 }))
    }
    arSet('ar_api', EDGE)
    arSet('ar_api_json', EDGE + '/api/draw')
    if (!localStorage.getItem('ar_skin')) arSet('ar_skin', 'red')
    if (!localStorage.getItem('ar_lang')) arSet('ar_lang', 'en')
  } catch (e) {}

  /* If Supabase ever falls back to the Site URL it appends ?code=... to the root.
     Forward that to the real callback page so the exchange still happens here. */
  if (/[?&]code=/.test(location.search) && !/[?&]gs=/.test(location.search) &&
      !/auth-callback\.html/.test(location.pathname)) {
    location.replace('/auth-callback.html' + location.search)
    return
  }

  /* ---------------- styles ---------------- */
  var css = document.createElement('style')
  css.id = 'g21-auth-css'
  css.textContent = [
    '#g21-google-wrap{margin-top:14px}',
    '.g21-or{display:flex;align-items:center;gap:10px;color:#a8a8a8;font-size:12px;margin:0 0 12px}',
    '.g21-or i{flex:1;height:1px;background:#ececec}',
    '#g21-google-btn{width:100%;height:46px;display:flex;align-items:center;justify-content:center;gap:10px;',
    '  border-radius:12px;border:1px solid #e4e4e4;background:#fff;',
    '  color:#2f2f2f;font-size:14.5px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '#g21-google-btn:active{background:#f7f7f7}',
    '.g21-field{margin:16px 0 22px}',
    '.g21-field label{display:block;font-size:12.5px;color:#8f8f8f;margin:0 0 8px}',
    '.g21-field input{width:100%;height:46px;border-radius:12px;border:1px solid #e4e4e4;',
    '  background:#fff;color:#222;padding:0 14px;font-size:15px;outline:none;box-sizing:border-box}',
    '.g21-field input:focus{border-color:#f0554f;box-shadow:0 0 0 3px rgba(240,85,79,.12)}',
    '#g21-reg-google{margin:18px 0 4px;width:100%;height:44px;display:flex;align-items:center;justify-content:center;gap:9px;',
    '  border-radius:12px;border:1px solid #e4e4e4;background:#fff;color:#3a3a3a;font-size:14px;font-weight:500;cursor:pointer}',
    '.g21-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:99999;max-width:88vw;',
    '  background:rgba(24,24,24,.96);color:#fff;border-radius:12px;',
    '  padding:11px 15px;font:13.5px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;',
    '  box-shadow:0 10px 30px rgba(0,0,0,.35);opacity:0;transition:opacity .2s,transform .2s}',
    '.g21-toast.on{opacity:1;transform:translateX(-50%) translateY(-6px)}',
    '.g21-modal-bg{position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:22px}',
    '.g21-modal{width:100%;max-width:360px;background:#fff;border-radius:16px;padding:20px 16px 16px;box-shadow:0 20px 60px rgba(0,0,0,.3)}',
    '.g21-modal h3{margin:0 0 4px;font-size:17px;color:#1f1f1f;font-weight:600}',
    '.g21-modal p{margin:0 0 14px;font-size:12.5px;color:#8a8a8a;line-height:1.45}',
    '.g21-modal .g21-field{margin:0 0 14px}',
    '.g21-modal button{width:100%;height:44px;border:0;border-radius:11px;font-size:14.5px;font-weight:600;cursor:pointer;',
    '  background:linear-gradient(180deg,#f0554f,#d02b26);color:#fff;margin-top:8px}',
    '.g21-modal button.ghost{background:#fff;border:1px solid #e4e4e4;color:#555;font-weight:500}',
    '.g21-modal button:disabled{opacity:.6}',
    '.g21-g-head{text-align:center;margin:2px 0 12px}',
    '.g21-g-ava{width:54px;height:54px;border-radius:50%;object-fit:cover;border:1px solid #eee;margin:0 auto 8px;display:block}',
    '.g21-g-ava-ph{display:flex;align-items:center;justify-content:center;background:#f5f5f5}',
    '.g21-g-ema{font-size:12.5px;color:#8f8f8f;word-break:break-all}',
    '.g21-phone{display:flex;align-items:stretch}',
    '.g21-phone .g21-prefix{display:flex;align-items:center;padding:0 12px;border:1px solid #e4e4e4;border-right:0;',
    '  background:#fafafa;color:#555;font-size:14.5px;border-radius:12px 0 0 12px}',
    '.g21-phone input{border-radius:0 12px 12px 0 !important}',
    '.g21-field .opt{color:#b8b8b8;font-size:11.5px}'
  ].join('')
  if (!document.getElementById('g21-auth-css')) document.head.appendChild(css)

  var G_LOGO = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">' +
    '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v7.8h12.6c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.5-10.3 6.5-16.9z"/>' +
    '<path fill="#FBBC05" d="M10.4 28.7A14.6 14.6 0 0 1 9.6 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z"/>' +
    '<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.6-5.8l-7.6-5.9c-2.1 1.4-4.8 2.4-8 2.4-6.4 0-11.7-3.7-13.6-8.9l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>'

  function el(tag, cls, html) {
    var e = document.createElement(tag)
    if (cls) e.className = cls
    if (html != null) e.innerHTML = html
    return e
  }

  function toast(msg, ms) {
    var t = el('div', 'g21-toast')
    t.textContent = msg
    document.body.appendChild(t)
    var life = ms || 2800
    requestAnimationFrame(function () { t.classList.add('on') })
    setTimeout(function () { t.classList.remove('on') }, life)
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t) }, life + 500)
  }

  function api(path, body) {
    return fetch(EDGE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json() })
  }

  function goGoogle() {
    // Google opens in a popup; the callback page hands the identity back
    // through localStorage (same origin), and tick() opens the on-site modal.
    var redirect = SITE + '/auth-callback.html'
    api('/api/webapi/GoogleLogin', { redirect: redirect }).then(function (r) {
      var url = r && r.data && r.data.url
      if (!url) { toast((r && r.msg) || 'Could not start Google sign-in'); return }
      try { if (r.data.state) localStorage.setItem('g21_google_gs', r.data.state) } catch (e) {}
      var w = window.open(redirect, 'g21-google', 'width=480,height=760,menubar=no,toolbar=no,location=no,status=no')
      window.__g21GWin = w || null
      if (w) {
        try { w.location.replace(url) } catch (e) { location.href = url }
      } else {
        // popup blocked: full-page fallback, the callback page completes the flow there
        location.href = url
      }
    }).catch(function () { toast('Network error, please try again') })
  }

  /* -------- Google on-site modal (phone + referral) -------- */
  function openGoogleModal(p) {
    if (document.getElementById('g21-google-modal')) return
    var invite = ''
    try {
      var sp = new URLSearchParams(location.search)
      invite = sp.get('invitecode') || sp.get('ref') || sp.get('referral') || ''
    } catch (e) {}
    var bg = el('div', 'g21-modal-bg')
    var m = el('div', 'g21-modal')
    m.id = 'g21-google-modal'
    m.innerHTML =
      '<div class="g21-g-head">' +
      (p.avatar ? '<img class="g21-g-ava" src="' + p.avatar + '" alt="">' : '<div class="g21-g-ava g21-g-ava-ph">' + G_LOGO + '</div>') +
      '<div class="g21-g-ema">' + (p.email || 'Google account') + '</div>' +
      '</div>' +
      '<h3>Connect your account</h3>' +
      '<p>Add your mobile number to continue. It is used for login and withdrawals.</p>' +
      '<div class="g21-field"><label>Phone number</label>' +
      '<div class="g21-phone"><span class="g21-prefix">+91</span>' +
      '<input id="g21-g-phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="Please enter the phone number"></div></div>' +
      '<div class="g21-field"><label>Referral code <span class="opt">(optional)</span></label>' +
      '<input id="g21-g-ref" type="text" autocomplete="off" placeholder="e.g. G123456" value="' + (invite || '') + '"></div>' +
      '<button id="g21-g-go">Continue</button>' +
      '<button class="ghost" id="g21-g-cancel">Cancel</button>'
    bg.appendChild(m)
    document.body.appendChild(bg)
    var close = function () { if (bg.parentNode) bg.parentNode.removeChild(bg) }
    bg.addEventListener('click', function (e) { if (e.target === bg) close() })
    m.querySelector('#g21-g-cancel').addEventListener('click', close)
    var go = m.querySelector('#g21-g-go')
    go.addEventListener('click', function () {
      var phone = (m.querySelector('#g21-g-phone').value || '').replace(/\D/g, '')
      if (phone.length < 10 || phone.length > 13) { toast('Enter a valid mobile number'); return }
      var ref = (m.querySelector('#g21-g-ref').value || '').trim()
      go.disabled = true
      go.textContent = 'Connecting...'
      var body = { number: phone, referral: ref }
      if (p.state) body.state = p.state
      if (p.legacyAt) body.accessToken = p.legacyAt
      api('/api/webapi/GoogleComplete', body).then(function (r) {
        if (r && r.code === 0 && r.data && r.data.token) { close(); finishLogin(r.data.token, phone) }
        else {
          go.disabled = false
          go.textContent = 'Connecting...'
          toast((r && r.msg) || 'Could not complete sign in')
        }
      }).catch(function () {
        go.disabled = false
        go.textContent = 'Connecting...'
        toast('Network error, please try again')
      })
    })
    setTimeout(function () { m.querySelector('#g21-g-phone').focus() }, 80)
  }

  function finishLogin(token, phone) {
    try {
      localStorage.setItem('token', token)
      localStorage.setItem('tokenHeader', 'g21-token')
      localStorage.setItem('refreshToken', '')
      localStorage.setItem('number', phone || String(token).replace(/^g21\./, ''))
      localStorage.setItem('isToLogin', '1')
      localStorage.setItem('ar_token', JSON.stringify({ value: token, expires: -1 }))
    } catch (e) {}
    location.hash = '#/'
    location.reload()
  }

  // pick up a handoff left by auth-callback.html (popup completed)
  function checkHandoff() {
    var pending = null, donep = null
    try {
      var p = localStorage.getItem('g21_google_pending')
      if (p) pending = JSON.parse(p)
      var d = localStorage.getItem('g21_google_done')
      if (d) donep = JSON.parse(d)
    } catch (e) {}
    if (pending || donep) {
      // close the Google popup from the opener (reliable even when self-close is blocked)
      var w = window.__g21GWin
      if (w) {
        try { w.postMessage('g21-close', '*') } catch (e) {}
        try { w.close() } catch (e) {}
        window.__g21GWin = null
      }
    }
    if (pending) {
      try { localStorage.removeItem('g21_google_pending') } catch (e) {}
      openGoogleModal(pending)
    } else if (donep) {
      try { localStorage.removeItem('g21_google_done') } catch (e) {}
      finishLogin(donep.token)
    }
  }

  /* ---------------- forgot password ----------------
     Resets are handled by a person: the login link opens the customer care
     page (the same one the support button loads), and its "Forgot Password"
     row opens the official Telegram chat.
     The old SMS dialog the app ships is killed, and the e-mail reset form this
     file used to draw is gone with it. */
  var SUPPORT_PAGE = '/support?from=forgot'

  document.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest || !t.closest('.signIn__container-forget')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    location.href = SUPPORT_PAGE
  }, true)

  /* ---- no page-specific UI is injected: the login/register pages ship as-is ---- */
  /* Chrome pops its "check your passwords" warning when a known-leaked password is
     typed into what it thinks is a new login form. These fields are not something
     the browser should autofill or police, so they are marked that way. */
  function hardenAuthForms() {
    var i, list = document.querySelectorAll('input[type=password]')
    for (i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-g21-hardened') === '1') continue
      list[i].setAttribute('data-g21-hardened', '1')
      list[i].setAttribute('autocomplete', 'new-password')
      list[i].setAttribute('data-lpignore', 'true')
      list[i].setAttribute('data-1p-ignore', 'true')
      list[i].setAttribute('data-bwignore', 'true')
    }
    list = document.querySelectorAll('input[type=text], input[type=tel]')
    for (i = 0; i < list.length; i++) {
      var ph = list[i].getAttribute('placeholder') || ''
      if (!/phone|number|code|invit/i.test(ph)) continue
      if (list[i].getAttribute('data-g21-hardened') === '1') continue
      list[i].setAttribute('data-g21-hardened', '1')
      list[i].setAttribute('autocomplete', 'off')
      list[i].setAttribute('data-lpignore', 'true')
    }
    list = document.querySelectorAll('form')
    for (i = 0; i < list.length; i++) list[i].setAttribute('autocomplete', 'off')
  }

  /* The XoSo record screens parse `sessionStorage.xosoList` before their first
     paint; arriving there without visiting the lottery page first leaves it
     empty and the parse throws, blanking the whole view. */
  function seedLotteryCache() {
    try {
      if (!sessionStorage.getItem('xosoList')) {
        sessionStorage.setItem('xosoList', JSON.stringify({ areInfos: [] }))
      }
    } catch (e) {}
  }

  /* ---------------- activity guide popover ----------------
     The activity page renders a guide bubble ("Complete weekly/daily tasks…")
     with its overlay click disabled, so on this build it stays on top of the
     panel forever and swallows taps. The server flag that should retire it is
     not honoured, so it is closed here. */
  function dismissActivityGuide() {
    if (location.hash.indexOf('#/activity') !== 0) {
      document.documentElement.classList.remove('g21-guided')
      return
    }
    if (!document.getElementById('g21-guide-css')) {
      var st = document.createElement('style')
      st.id = 'g21-guide-css'
      st.textContent =
        'html.g21-guided .arPopover{display:none!important}' +
        'html.g21-guided .van-overlay{opacity:0!important;pointer-events:none!important}'
      document.head.appendChild(st)
    }
    var pops = document.querySelectorAll('.arPopover')
    var found = false
    for (var i = 0; i < pops.length; i++) {
      if (/Complete weekly|Complete weekly\/daily|rich rewards/i.test(pops[i].textContent || '')) {
        found = true
        break
      }
    }
    if (found) document.documentElement.classList.add('g21-guided')
  }

  /* The saas-lottery pages (/#/saasLottery/*) compute the win/lose detail from a
     client-side history snapshot taken *before* the round ends, so their result
     banner and result row never populate. The legacy /#/home/AllLotteryGames/*
     pages ask the server for the settled order, so they render correctly. Bounce
     any saas route the visitor lands on over to the equivalent legacy page. */
  // saas gameCode -> [legacy game name, interval typeId]
  var SAAS_TYPE = {
    WinGo_30S: ['WinGo', 30], WinGo_1M: ['WinGo', 1], WinGo_3M: ['WinGo', 2], WinGo_5M: ['WinGo', 3], WinGo_10M: ['WinGo', 4],
    K3_1M: ['K3', 9], K3_3M: ['K3', 10], K3_5M: ['K3', 11], K3_10M: ['K3', 12],
    D5_1M: ['5D', 5], D5_3M: ['5D', 6], D5_5M: ['5D', 7], D5_10M: ['5D', 8],
    TrxWinGo_1M: ['WinTrx', 13], TrxWinGo_3M: ['WinTrx', 14], TrxWinGo_5M: ['WinTrx', 15], TrxWinGo_10M: ['WinTrx', 16]
  }
  var SAAS_FAMILY_DEFAULT = { WinGo: ['WinGo', 30], K3: ['K3', 9], D5: ['5D', 5], TrxWinGo: ['WinTrx', 13], WinTrx: ['WinTrx', 13] }
  function redirectToLegacy() {
    var h = location.hash || ''
    var m = h.match(/^#\/saasLottery\/([A-Za-z0-9]+)(?:\?([^#]*))?/)
    if (!m) return
    var q = m[2] || ''
    var gc = (q.match(/gameCode=([A-Za-z0-9_]+)/) || [])[1] || ''
    var target = SAAS_TYPE[gc] || SAAS_FAMILY_DEFAULT[m[1]]
    if (!target) return
    var to = '#/home/AllLotteryGames/' + target[0] + '?typeId=' + target[1]
    if (h !== to) location.replace(to)
  }

  /* 21 CLUB brand: the start page and the game headers still point at the
     91Club artwork by hash, so re-aim them at the new transparent files.
     The <img> swap survives any CSS content trickery and every browser. */
  var BRAND_LOCKUP = '/assets/png/brand-lockup.png'
  var BRAND_ICON = '/assets/img/brand-icon-512.png'
  function brandStartPage() {
    var logo = document.querySelector('.start-page img.logo')
    if (logo && logo.getAttribute('src') !== BRAND_LOCKUP) logo.setAttribute('src', BRAND_LOCKUP)
    var dice = document.querySelector('.start-page div.dice')
    if (dice) dice.style.backgroundImage = "url('" + BRAND_ICON + "')"
  }

  function tick() {
    // a submit that never came back must not lock the forms for the rest of the session
    try { if (submitting && submittingAt && Date.now() - submittingAt > 20000) endSubmit() } catch (e) {}
    // each step on its own: one bad page must not stop the others from running
    var steps = [
      installBrandCss,
      brandStartPage,
      redirectToLegacy,
      dismissActivityGuide,
      installLotteryOnlyStyle,
      checkHandoff,
      markInstalled,
      hydrateUser,
      hardenAuthForms,
      seedLotteryCache,
      enhanceDownload,
      installEmailOnlyAuth
    ]
    for (var s = 0; s < steps.length; s++) {
      try { steps[s]() } catch (e) {}
    }
  }

  /* ---------------- login and register without the slide captcha ----------------
     The site's own submit opens a "Hold and slide" captcha before calling the API.
     We never open it: the button calls the login/register API directly and stores
     the session the same way the app does. */
  function storeSession(data, phone) {
    try {
      localStorage.setItem('token', data.token)
      localStorage.setItem('tokenHeader', data.tokenHeader || '')
      localStorage.setItem('refreshToken', data.refreshToken || '')
      localStorage.setItem('isToLogin', '1')
      localStorage.setItem('number', phone)
      localStorage.setItem('numberType', '+91')
      localStorage.setItem('ar_token', JSON.stringify({ value: data.token, expires: -1 }))
    } catch (e) {}
  }

  function phoneOfToken(token) {
    return String(token || '').replace(/^g21\./, '')
  }

  function afterLogin(token, phone) {
    storeSession({ token: token, tokenHeader: '', refreshToken: 'g21r.' + phone }, phone)
    var target = '#/'
    try {
      var q = location.hash.split('?')[1] || ''
      var sp = new URLSearchParams(q)
      var r = sp.get('redirect')
      if (r) target = '#' + (r.charAt(0) === '/' ? r : '/' + r)
    } catch (e) {}
    location.hash = target
    // pull the profile once so the first paint already knows the avatar and balance
    fetch(EDGE + '/api/webapi/GetUserInfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'g21-token': token },
      body: '{}'
    })
      .then(function (r) { return r.json() })
      .then(function (r) {
        if (r && r.code === 0 && r.data) applyUserInfo(r.data)
      })
      .catch(function () {})
      .then(function () { setTimeout(function () { location.reload() }, 60) })
  }

  function visible(el) {
    if (!el) return false
    if (el.disabled) return false
    var r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }

  // The password box is the same input whether or not the eye icon is showing it:
  // the toggle only rewrites type to "text". Matching on type alone made the form
  // handlers bail out silently, which is why a visible password "did nothing".
  function isPwBox(i) {
    if (!i || i.tagName !== 'INPUT' || i.type === 'hidden') return false
    if (i.type === 'password') return true
    var s = fieldText(i)
    // the confirmation-code box says "confirmation code": it is not a password
    if (/code|verif|otp|invit/.test(s)) return false
    return /password|pwd|confirm|re-?\s?enter/.test(s)
  }

  function fieldText(i) {
    return ((i.getAttribute('placeholder') || '') + ' ' + (i.getAttribute('name') || '')).toLowerCase()
  }

  var submitting = false
  var submittingAt = 0

  function beginSubmit() { submitting = true; submittingAt = Date.now() }
  function endSubmit() { submitting = false; submittingAt = 0 }

  function submitLogin(fromRoot) {
    // the page mounts the phone and the e-mail form at once; the hidden one is
    // not the form the player is typing in, so start from the button's own form
    var root = fromRoot
    if (!root || root.getClientRects().length === 0) {
      var roots = [].slice.call(document.querySelectorAll('.signIn__container'))
      root = roots.filter(function (r) { return r.getClientRects().length > 0 })[0] || roots[0]
    }
    if (!root || submitting) return
    var all = [].slice.call(root.querySelectorAll('input')).filter(visible)
    var idEl = all.filter(function (i) {
      return !isPwBox(i) && /phone|email|account|user|number/.test(fieldText(i))
    })[0]
    var pwEl = all.filter(isPwBox)[0]
    if (!pwEl && !idEl) return
    var id = idEl ? (idEl.value || '').trim() : ''
    var pwd = pwEl ? (pwEl.value || '') : ''
    if (!id) { toast('Please enter the phone number or email'); return }
    if (!pwd) { toast('Please enter the password'); return }
    beginSubmit()
    var btn = root.querySelector('.signIn__container-button button')
    var label = btn ? btn.textContent : ''
    if (btn) { btn.disabled = true; btn.textContent = 'Logging in...' }
    api('/api/webapi/Login', { username: id, pwd: pwd }).then(function (r) {
      if (r && r.code === 0 && r.data && r.data.token) {
        rememberLogin(root, id, pwd)
        afterLogin(r.data.token, phoneOfToken(r.data.token) || id.replace(/\D/g, ''))
        return
      }
      endSubmit()
      if (btn) { btn.disabled = false; btn.textContent = label }
      toast((r && r.msg) || 'Phone number or password is incorrect')
    }).catch(function () {
      endSubmit()
      if (btn) { btn.disabled = false; btn.textContent = label }
      toast('Network error, please try again')
    })
  }

  /* The site keeps the last number and, if "Remember password" is ticked, the
     password itself in localStorage and puts them back on the next visit. The
     submit button is ours, so the store's own remember() never ran; this writes
     the same two keys it reads. */
  function rememberLogin(root, id, pwd) {
    try {
      var box = root.querySelector('.van-checkbox__icon--checked')
      var keep = !!box
      var isMail = id.indexOf('@') > 0
      var type = isMail ? 'email' : 'mobile'
      var cc = ''
      var label = root.querySelector('input[placeholder="+91"], .phoneInput__container, [class*=area]')
      var txt = label ? String(label.textContent || '') + ' ' + String(label.value || '') : ''
      var m = txt.match(/\+\s?(\d{1,4})/)
      if (m) cc = m[1]
      if (!cc) cc = (localStorage.getItem('numberType') || '91').replace(/\D/g, '')
      localStorage.setItem('remember', keep ? pwd : '')
      localStorage.setItem('ar_account_' + type, JSON.stringify({
        email: isMail ? id : '',
        numberType: isMail ? '' : cc,
        number: isMail ? '' : id.replace(/\D/g, ''),
        password: keep ? pwd : '',
        logintype: type
      }))
    } catch (e) {}
  }

  function submitRegister() {
    // the phone and the e-mail tabs are two mounted forms; work on the one on screen
    var roots = [].slice.call(document.querySelectorAll('.register__container'))
    var root = roots.filter(function (r) { return r.getClientRects().length > 0 })[0] || roots[0]
    if (!root || submitting) return
    // the reset page mounts the same markup; only signup is ours to send
    if (location.hash.indexOf('#/register') !== 0) return
    var all = [].slice.call(root.querySelectorAll('input')).filter(visible)
    var tel = all.filter(function (i) {
      return !isPwBox(i) && /phone|mobile|tel/.test(fieldText(i)) && !/code|invit/.test(fieldText(i))
    })[0]
    var mail = all.filter(function (i) { return /e-?mail/.test(fieldText(i)) })[0]
    // the eye icon swaps a password box to type=text; look at what the box is, not
    // at its current type, or a visible password hides the whole form from us
    var pws = all.filter(isPwBox)
    var invite = all.filter(function (i) { return /invit|optional/.test(fieldText(i)) })[0]
    // the 6-digit box sits in the verify container; never mistake the invite field
    // (its label says "Invitation code") for it
    var codeBox =
      all.filter(function (i) {
        return i.closest('.verifyInput__container, [class*=verifyInput]') && !/invit/.test(fieldText(i))
      })[0] ||
      all.filter(function (i) {
        return !/invit/.test(fieldText(i)) && (i.maxLength === 6 || /code|verif/.test(fieldText(i)))
      })[0]
    // nothing identifiable on screen: let the site's own form try
    if ((!tel && !mail) || !pws.length) return
    var phone = tel ? (tel.value || '').replace(/\D/g, '') : ''
    var email = mail ? (mail.value || '').trim() : ''
    var pwd = pws[0].value || ''
    if (tel && phone.length < 8) { toast('Please enter the phone number'); return }
    // the register form no longer carries an e-mail box: a phone signup gets the
    // per-phone mailbox on the server, and only a typed address is validated
    if (!tel && !email) { toast('Please enter your email address'); return }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast('Please enter a valid email address'); return }
    if (!/^(?=.*[A-Za-z])(?=.*\d)[\x21-\x7E]{8,30}$/.test(pwd)) {
      toast('Password must be 8-30 characters and include letters and numbers')
      return
    }
    if (pws[1] && pwd !== (pws[1].value || '')) { toast('The two passwords do not match'); return }
    var code = codeBox ? (codeBox.value || '').replace(/\D/g, '') : ''
    // the code is optional now (phone codes are off, mail is the only channel);
    // a half-typed code is still a mistake worth stopping
    if (codeBox && code.length > 0 && code.length !== 6) { toast('Enter the 6-digit code or leave it blank'); return }
    var agreed = root.querySelector('.van-checkbox__icon--checked')
    var hasAgree = !!root.querySelector('.van-checkbox')
    if (hasAgree && !agreed) { toast('Please read and agree to the Privacy Agreement'); return }
    beginSubmit()
    // the first non-login button on this screen is the code "Send" button; the
    // signup button is the last one, outside the code field
    var btns = [].slice.call(root.querySelectorAll('button')).filter(function (b) {
      return !b.classList.contains('login') && !b.closest('.verifyInput__container, [class*=verifyInput]')
    })
    var btn = btns[btns.length - 1] || root.querySelector('button:not(.login)')
    var label = btn ? btn.textContent : ''
    if (btn) { btn.disabled = true; btn.textContent = 'Registering...' }
    var body = tel
      ? { username: phone, number: phone, email: email, pwd: pwd, registerType: 'mobile' }
      : { username: email, email: email, pwd: pwd, registerType: 'email' }
    if (code) body.smsvcode = code
    if (invite && invite.value) body.invitecode = invite.value.trim()
    api('/api/webapi/Register', body).then(function (r) {
      if (r && r.code === 0 && r.data && r.data.token) { afterLogin(r.data.token, phoneOfToken(r.data.token) || phone); return }
      endSubmit()
      if (btn) { btn.disabled = false; btn.textContent = label }
      if (r && r.data && r.data.needVerify) {
        toast('Verification link sent to ' + (r.data.email || email) + '. Open it to finish signing in.', 9000)
        return
      }
      if (r && r.data && r.data.needCode) {
        var dest = r.data.target || email || phone
        toast('A 6-digit code was mailed to ' + dest + ' - enter it below')
        if (codeBox) { try { codeBox.focus() } catch (e) {} }
        return
      }
      toast((r && r.msg) || 'Could not create the account')
    }).catch(function () {
      endSubmit()
      if (btn) { btn.disabled = false; btn.textContent = label }
      toast('Network error, please try again')
    })
  }

  /* ---------------- deposits ----------------
      The recharge page creates a PENDING ("To Be Paid") order through the app's
      own CreateThirdRechargeOrderV3 (UPI-QR and both USDT tabs). Nothing is
      credited on that call: the backend answers with submitUrl pointing at the
      hosted payment page (/upi-pay, /usdt-pay), which shows the
      QR/address, runs the 30-minute countdown and settles the order only when
      the user submits the UTR or confirms the transfer. No shortcut here —
      intercepting the click to credit the wallet directly was the old
      auto-deposit and has been removed. */

  /* ---------------- "Add to Desktop" ₹28 ----------------
     The reward is real only if the site is on the home screen. We tell the backend
     the moment the browser reports a standalone launch or an accepted install, and
     the ₹28 dialog then appears on the next settings refresh (paid once). */
  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true
    } catch (e) {}
    return navigator.standalone === true
  }

  var installMarked = false
  var deferredPrompt = null
  window.addEventListener('beforeinstallprompt', function (e) {
    // keep the browser prompt for our own "Quick installation" button
    e.preventDefault()
    deferredPrompt = e
  })

  /* The profile lives in a localStorage-backed store that starts empty on every
     boot. A resumed session therefore showed "UID |" with no nickname, avatar
     or balance until something else filled it, and the old "write then reload"
     trick lost the write because the still-empty live store flushed over it
     before the reload. Feeding the store through a storage event keeps the
     account screen and the header correct without reloading the page. */
  function applyUserInfo(data) {
    if (!data || !data.userId) return
    // the account screen's dial-code widgets read this key directly; an e-mail
    // account never wrote it, so the whole lower half of the page failed to
    // render with "Cannot read properties of null (reading 'replace')"
    try {
      if (!localStorage.getItem('numberType')) localStorage.setItem('numberType', '+91')
    } catch (e) {}
    var json
    try { json = JSON.stringify(data) } catch (e) { return }
    var old = ''
    try { old = localStorage.getItem('userInfo') || '' } catch (e) {}
    try { localStorage.setItem('userInfo', json) } catch (e) {}
    try {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'userInfo',
          newValue: json,
          oldValue: old,
          storageArea: localStorage
        })
      )
    } catch (e) {}
  }

  function hydrateUser() {
    var token = localStorage.getItem('token') || ''
    if (!token || token === 'null') return
    var ui = {}
    try { ui = JSON.parse(localStorage.getItem('userInfo') || '{}') } catch (e) {}
    if (ui && ui.userId) return
    fetch(EDGE + '/api/webapi/GetUserInfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'g21-token': token },
      body: '{}'
    }).then(function (r) { return r.json() }).then(function (r) {
      if (!r || r.code !== 0 || !r.data) return
      applyUserInfo(r.data)
    }).catch(function () {})
  }

  function markInstalled(force) {
    if (installMarked && !force) return
    var token = localStorage.getItem('token') || ''
    if (!token || token === 'null') return
    // without force the browser has to report the local ("standalone") launch
    if (!force && isStandalone() === false) return
    installMarked = true
    return fetch(EDGE + '/api/webapi/MarkAppInstalled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'g21-token': token },
      body: '{}'
    }).catch(function () {})
  }

  /* ---------------- quick installation ----------------
     The download page offers a full APK and a private list; the phone only needs
     "add to home screen", so the full installation card is hidden and the quick
     card runs the browser's own install prompt. The ?28 is paid once per account
     and only after the site really lands on the home screen. */
  function installDownloadCss() {
    if (document.getElementById('g21-download-css')) return
    var st = document.createElement('style')
    st.id = 'g21-download-css'
    st.textContent = '.download-center .btn2{display:none!important}'
    document.head.appendChild(st)
  }

  function isIos() {
    var ua = navigator.userAgent || ''
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  }

  function startHomeScreenInstall() {
    if (isStandalone()) {
      toast('21 Clubs is already on your home screen')
      return
    }
    if (deferredPrompt) {
      var ev = deferredPrompt
      deferredPrompt = null
      try { ev.prompt() } catch (e) { toast('Open the browser menu and tap "Add to Home screen"'); return }
      if (ev.userChoice) {
        ev.userChoice.then(function (res) {
          if (res && res.outcome === 'accepted') {
            markInstalled(true)
            toast('Added to your home screen, open it from the icon for the reward')
            setTimeout(function () { location.reload() }, 1400)
          } else {
            toast('Installation cancelled')
          }
        }).catch(function () {})
      }
      return
    }
    if (isIos()) { toast('Tap Share, then "Add to Home Screen"'); return }
    toast('Open the browser menu and tap "Add to Home screen"')
  }

  function enhanceDownload() {
    installDownloadCss()
    var btn = document.querySelector('.download-center .btn1')
    if (!btn || btn.getAttribute('data-g21-install') === '1') return
    btn.setAttribute('data-g21-install', '1')
    btn.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopImmediatePropagation()
      startHomeScreenInstall()
    }, true)
  }

  var workerStarted = false
  function registerWorker() {
    if (workerStarted || !('serviceWorker' in navigator)) return
    workerStarted = true
    navigator.serviceWorker.register('/g21-sw.js').catch(function () {})
  }

  window.addEventListener('appinstalled', function () {
    var token = localStorage.getItem('token') || ''
    if (!token || token === 'null') return
    installMarked = true
    fetch(EDGE + '/api/webapi/MarkAppInstalled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'g21-token': token },
      body: '{}'
    }).then(function () {
      setTimeout(function () { location.reload() }, 800)
    }).catch(function () {})
  })

  document.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return
    var loginBtn = t.closest('.signIn__container-button button')
    if (loginBtn) {
      if (loginBtn.classList.contains('register')) return // goes to the register page
      e.preventDefault()
      e.stopImmediatePropagation()
      submitLogin(loginBtn.closest('.signIn__container'))
      return
    }
    var resetBtn = t.closest('.rpwd__C .register__container button')
    if (resetBtn) {
      // the small Send button inside the code field asks for an SMS
      if (resetBtn.closest('.verifyInput__container')) return
      e.preventDefault()
      e.stopImmediatePropagation()
      submitReset()
      return
    }
    var regBtn = t.closest('.register__container button')
    if (regBtn) {
      if (regBtn.classList.contains('login')) return
      // the small Send button inside the code field asks for an SMS, not a signup
      if (regBtn.closest('.verifyInput__container')) return
      // the forgot-password screen reuses the same form classes; leave it alone
      if (location.hash.indexOf('#/register') !== 0) return
      e.preventDefault()
      e.stopImmediatePropagation()
      submitRegister()
    }
  }, true)

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target || e.target.tagName !== 'INPUT') return
    var t = e.target
    if (t.closest('.signIn__container')) {
      e.preventDefault()
      e.stopImmediatePropagation()
      submitLogin(t.closest('.signIn__container'))
    } else if (t.closest('.register__container')) {
      if (location.hash.indexOf('#/register') !== 0) return
      e.preventDefault()
      e.stopImmediatePropagation()
      submitRegister()
    }
  }, true)

  /* ---------------- logged-out game click -> event rewards dialog ----------------
     Same markup the live site queues (classes/CSS already ship in the bundle), shown
     when a visitor without a session taps a lottery tile. */
  var EVENT_DIALOG =
    '<div data-v-55c359df="" class="dialog-queue-host__overlay"></div>' +
    '<div data-v-55c359df="" class="dialog-queue-host__content">' +
    '<div data-v-427bbc7e="" data-v-55c359df="" class="event-rewards-login-dialog" role="document" aria-labelledby="event-rewards-login-title" dialog-id="home-event-rewards-login">' +
    '<div data-v-427bbc7e="" class="event-rewards-login-dialog__panel" aria-hidden="true"><div data-v-427bbc7e="" class="event-rewards-login-dialog__panel-mask"></div></div>' +
    '<img data-v-427bbc7e="" class="event-rewards-login-dialog__gift" src="/assets/png/gift-Q7IYrFBN.png" alt="">' +
    '<div data-v-427bbc7e="" class="event-rewards-login-dialog__title-wrap">' +
    '<span data-v-427bbc7e="" class="event-rewards-login-dialog__title-decor" aria-hidden="true"></span>' +
    '<h2 data-v-427bbc7e="" id="event-rewards-login-title" class="event-rewards-login-dialog__title">Event Rewards</h2>' +
    '<span data-v-427bbc7e="" class="event-rewards-login-dialog__title-decor event-rewards-login-dialog__title-decor--right" aria-hidden="true"></span>' +
    '</div>' +
    '<p data-v-427bbc7e="" class="event-rewards-login-dialog__description"><span data-v-427bbc7e="">Log in to participate in the </span>' +
    '<span data-v-427bbc7e="" class="event-rewards-login-dialog__highlight">event rewards</span>' +
    '<span data-v-427bbc7e=""> and unlock all 8 exclusive rewards</span></p>' +
    '<button data-v-427bbc7e="" type="button" class="event-rewards-login-dialog__primary">Log in now to participate</button>' +
    '<button data-v-427bbc7e="" type="button" class="event-rewards-login-dialog__secondary">Don\'t log in yet, continue browsing</button>' +
    '</div></div>'

  function hasSession() {
    try { return !!localStorage.getItem('token') } catch (e) { return false }
  }

  function closeEventDialog() {
    var host = document.querySelector('.dialog-queue-host')
    if (host && host.getAttribute('data-g21') === '1') host.parentNode.removeChild(host)
    document.body.style.overflow = ''
  }

  /* the dialog's own style chunk is lazy-loaded on the live site when it mounts */
  function ensureEventDialogCss() {
    if (document.querySelector('link[data-g21-event-dialog]')) return
    var link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = '/assets/css/EventRewardsLoginDialog-C5u11J0y.css'
    link.setAttribute('data-g21-event-dialog', '1')
    document.head.appendChild(link)
  }

  function openEventDialog() {
    if (document.querySelector('.dialog-queue-host')) return
    ensureEventDialogCss()
    var host = document.createElement('div')
    host.setAttribute('data-v-55c359df', '')
    host.className = 'dialog-queue-host dialog-queue-host--bottom'
    host.setAttribute('role', 'dialog')
    host.setAttribute('aria-modal', 'true')
    host.setAttribute('tabindex', '-1')
    host.setAttribute('style', 'z-index: 3900;')
    host.setAttribute('data-g21', '1')
    host.innerHTML = EVENT_DIALOG
    var path = location.hash.replace(/^#/, '') || '/'
    host.querySelector('.event-rewards-login-dialog__primary').addEventListener('click', function () {
      closeEventDialog()
      location.hash = '#/login?redirect=' + encodeURIComponent(path)
    })
    host.querySelector('.event-rewards-login-dialog__secondary').addEventListener('click', closeEventDialog)
    document.body.appendChild(host)
    document.body.style.overflow = 'hidden'
    host.querySelector('.event-rewards-login-dialog').setAttribute('data-g21-open', '1')
  }

  document.addEventListener('click', function (e) {
    if (hasSession()) return
    var t = e.target
    if (!t || !t.closest) return
    var gated = false
    // home: game banner, recommended games row, lottery tiles
    if (t.closest('.lottery .b')) gated = true
    else if (t.closest('.lobbyItem .van-swipe .b-item')) gated = true
    else if (t.closest('.van-swipe-item')) gated = true
    // Account tab (5th in the bottom bar) on every page
    var tab = t.closest('.tabbar__container-item')
    if (tab) {
      var tabs = document.querySelectorAll('.tabbar__container-item')
      gated = tabs[tabs.length - 1] === tab
    }
    if (!gated) return
    e.preventDefault()
    e.stopImmediatePropagation()
    openEventDialog()
  }, true)

  /* ---------------- one-time codes ----------------
     Register, password reset, bank card and e-mail binding each have their own code
     field and their own endpoint. While no SMS or mail provider is connected the
     backend answers with the code it generated; this shows it and fills the field so
     the flow can be used and tested. Once a provider key is set the response has no
     demoCode and nothing happens here. */
  function applyOtpPayload(j) {
    var d = j && j.data
    if (!d || !d.demoCode) return
    toast('Demo code: ' + d.demoCode)
    var boxes = [].slice.call(document.querySelectorAll('input')).filter(function (i) {
      var ph = (i.getAttribute('placeholder') || '').toLowerCase()
      return i.offsetParent !== null && (i.maxLength === 6 || /code/.test(ph))
    })
    var box = boxes[boxes.length - 1]
    if (!box || box.value === d.demoCode) return
    // the site's forms validate their own model, which only updates when the value is
    // written through the native setter and an input event follows
    try {
      var proto = box.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      setter.call(box, d.demoCode)
      box.dispatchEvent(new Event('input', { bubbles: true }))
      box.dispatchEvent(new Event('change', { bubbles: true }))
    } catch (e) {
      box.value = d.demoCode
      box.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }

  function installOtpHook() {
    if (window.__g21Otp) return
    window.__g21Otp = true
    // the app talks to its API through fetch, older screens through XHR, so watch both
    var orig = window.fetch
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || ''
      var p = orig.apply(this, arguments)
      if (!/VerifyCode|OtpSend|SmsVerifyCode/i.test(url)) return p
      return p.then(function (res) {
        try {
          res.clone().json().then(applyOtpPayload).catch(function () {})
        } catch (e) {}
        return res
      })
    }
    var open = XMLHttpRequest.prototype.open
    var send = XMLHttpRequest.prototype.send
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__g21Url = String(url || '')
      return open.apply(this, arguments)
    }
    XMLHttpRequest.prototype.send = function () {
      var xhr = this
      if (/VerifyCode|OtpSend|SmsVerifyCode/i.test(xhr.__g21Url || '')) {
        xhr.addEventListener('load', function () {
          // axios asks for responseType "json", where responseText throws
          var body = xhr.response
          if (typeof body === 'string') {
            try { body = JSON.parse(body) } catch (e) { return }
          }
          applyOtpPayload(body)
        })
      }
      return send.apply(this, arguments)
    }
  }

  /* ---------------- no visible scrollbars ----------------
     Every page still scrolls with a finger or the wheel; only the grey scrollbar
     itself is hidden, which is how the phone build of the site looks. */
  function installScrollStyle() {
    if (document.getElementById('g21-scroll-css')) return
    var st = document.createElement('style')
    st.id = 'g21-scroll-css'
    st.textContent =
      'html,body,*{-ms-overflow-style:none!important;scrollbar-width:none!important}' +
      '*::-webkit-scrollbar,html::-webkit-scrollbar,body::-webkit-scrollbar{width:0!important;height:0!important;display:none!important;background:transparent!important}' +
      '*::-webkit-scrollbar-thumb,*::-webkit-scrollbar-track{display:none!important;background:transparent!important}'
    document.head.appendChild(st)
  }

  /* ---------------- 21 CLUB brand override ----------------
     The 91Club artwork is served by immutable-cache hashed assets, so a
     same-file swap never reaches returning visitors. Instead re-aim every
     logo surface at fresh files:
       - start page: the 9-ball dice -> 21 icon, the 91 CLUB lockup img -> 21 CLUB lockup
       - game headers (K3 / WinGo / WinTrx / FD / NewVietnam / navbar): white 21 CLUB wordmark
     The <img> swap also happens in brandStartPage() for browsers without
     CSS content support; this style makes the change instant. */
  // the user's exact 1000210911 wordmark, unmodified (2048x768, drawn to fill
  // the .headLogo box 1:1), used on every header surface:
  var BRAND_HEADLOGO = '/assets/png/brand-headlogo-direct.png'
  var BRAND_HEADLOGO_COLOR = '/assets/png/brand-headlogo-direct.png'
  function installBrandCss() {
    if (document.getElementById('g21-brand-css')) return
    var st = document.createElement('style')
    st.id = 'g21-brand-css'
    st.textContent =
      '[class*="__C-head-logo"]{background-image:url(' + BRAND_HEADLOGO + ')!important}' +
      '.headLogo{background-image:url(' + BRAND_HEADLOGO_COLOR + ')!important}' +
      '.start-page div .dice{background-image:url(' + BRAND_ICON + ')!important;background-size:contain!important}' +
      '.start-page img.logo{content:url(' + BRAND_LOCKUP + ');width:3.38667rem}'
    document.head.appendChild(st)
  }

  /* ---------------- lottery only ----------------
     The lobby is trimmed to the one product that actually runs here. Slots,
     Card, Fishing, Casino, Sports, the Recommended Games cards and the Super
     Jackpot banner are hidden; the Lottery card and the winners strip stay.
     Pure CSS so a re-render cannot bring them back. */
  function installLotteryOnlyStyle() {
    if (document.getElementById('g21-trim-css')) return
    var st = document.createElement('style')
    st.id = 'g21-trim-css'
    st.textContent =
      '.game .nav > *:not(.lobby){display:none!important}' +
      '.lobby > .lobbyItem{display:none!important}' +
      '.lobby > .homeNav{display:none!important}'
    document.head.appendChild(st)
  }

  /* ---------------- e-mail only on the signup and reset screens ----------------
     Phone verification is switched off for now, so the phone tab on Register and
     on Forgot password is removed and the e-mail tab is picked for the visitor.
     The tabs belong to the site's own markup; only the phone one is hidden. */
  function installEmailOnlyAuth() {
    var pages = ['.resgister__C', '.rpwd__C']
    for (var p = 0; p < pages.length; p++) {
      var root = document.querySelector(pages[p])
      if (!root) continue
      var tabs = [].slice.call(root.querySelectorAll('.tab'))
      var mailTab = null
      for (var i = 0; i < tabs.length; i++) {
        var txt = tabs[i].textContent || ''
        var isMail = /e-?mail/i.test(txt)
        if (!isMail && /phone|mobile|number/i.test(txt)) {
          if (tabs[i].style.display !== 'none') tabs[i].style.display = 'none'
        }
        if (isMail && !mailTab) mailTab = tabs[i]
      }
      if (mailTab && tabs.length && mailTab.className.indexOf('active') < 0) mailTab.click()
    }
  }

  /* ---------------- forgot password ----------------
     Same reason as signup: the page validates its own model while the button is
     ours, so the form values are read from the screen and the reset is posted
     directly. The screen itself is untouched. */
  function submitReset() {
    var roots = [].slice.call(document.querySelectorAll('.rpwd__C .register__container'))
    var root = roots.filter(function (r) { return r.getClientRects().length > 0 })[0]
    if (!root || submitting) return
    var all = [].slice.call(root.querySelectorAll('input')).filter(visible)
    var mail = all.filter(function (i) { return /e-?mail/.test(fieldText(i)) })[0]
    var tel = all.filter(function (i) { return !isPwBox(i) && /phone|mobile|tel/.test(fieldText(i)) })[0]
    var codeBox = all.filter(function (i) {
      return !/invit/.test(fieldText(i)) && (i.maxLength === 6 || /code|verif/.test(fieldText(i)))
    })[0]
    var pws = all.filter(isPwBox)
    if (!pws.length) return
    var target = mail ? String(mail.value || '').trim() : tel ? String(tel.value || '').replace(/\D/g, '') : ''
    var isMail = !!mail && !tel
    if (!target) { toast(isMail ? 'Please enter your email' : 'Please enter the phone number'); return }

    // ---- step 1: ask for the reset link (no code any more) ----
    // the page asks for the new password here as well, but the password is
    // only applied once the mailed link is opened, so the code field is not
    // required any more: the screen sends the link and lets the player pick
    // the new password on the reset page the link opens.
    if (!window.__g21ResetRequested) {
      window.__g21ResetRequested = true
      beginSubmit()
      var btn0 = root.querySelector('.register__container-button button') || root.querySelector('button')
      var label0 = btn0 ? btn0.textContent : ''
      if (btn0) { btn0.disabled = true; btn0.textContent = 'Sending...' }
      function fail0(msg) {
        endSubmit()
        window.__g21ResetRequested = false
        if (btn0) { btn0.disabled = false; btn0.textContent = label0 }
        toast(msg || 'Could not send the reset link')
      }
      api('/api/webapi/ForgetPassword', { email: target, username: target }).then(function (r) {
        if (r && r.code === 0) {
          endSubmit()
          if (btn0) { btn0.disabled = false; btn0.textContent = label0 }
          window.__g21ResetRequested = false
          toast('Reset link sent to ' + target + ' - open it to set a new password', 6000)
          return
        }
        fail0((r && r.msg) || 'Could not send the reset link')
      }).catch(function () { fail0('Network error, please try again') })
      return
    }

    // ---- step 2: the player already opened the link (token in the url) ----
    var code = codeBox ? String(codeBox.value || '').replace(/\D/g, '') : ''
    var token = ''
    try {
      var hs = new URLSearchParams(location.hash.replace(/^#/, ''))
      token = hs.get('token') || hs.get('resetToken') || ''
      if (!token) {
        var sp = new URLSearchParams(location.search)
        token = sp.get('token') || sp.get('resetToken') || ''
      }
    } catch (e) {}
    if (!token && code.length !== 6) {
      toast('Open the reset link from your email to continue')
      return
    }
    var pwd = pws[0].value || ''
    if (!/^(?=.*[A-Za-z])(?=.*\d)[\x21-\x7E]{8,30}$/.test(pwd)) {
      toast('Password must be 8-30 characters and include letters and numbers')
      return
    }
    if (pws[1] && pwd !== (pws[1].value || '')) { toast('The two passwords do not match'); return }
    var agree = root.querySelector('.van-checkbox')
    if (agree && !agree.querySelector('.van-checkbox__icon--checked')) {
      toast('Please read and agree to the Privacy Agreement')
      return
    }
    beginSubmit()
    var btn = root.querySelector('.register__container-button button') || root.querySelector('button')
    var label = btn ? btn.textContent : ''
    if (btn) { btn.disabled = true; btn.textContent = 'Resetting...' }
    function done(ok, msg) {
      endSubmit()
      if (btn) { btn.disabled = false; btn.textContent = label }
      if (!ok) { toast(msg || 'Could not reset the password'); return }
      toast('Password changed, please sign in')
      setTimeout(function () { location.hash = '#/login' }, 900)
    }
    api('/api/webapi/ResetPassword', {
      username: target,
      password: pwd,
      smsvcode: token ? '' : code,
      resetToken: token,
      type: isMail ? 'email' : 'mobile'
    }).then(function (r) {
      done(r && r.code === 0, r && r.msg)
    }).catch(function () { done(false, 'Network error, please try again') })
  }

  /* ---------------- game page back arrow ----------------
     The lottery page's top-left arrow runs the router's own go(-1). When the game
     was opened straight from a tile that entry is the same route, so the click
     only pauses the round and nothing navigates. If the arrow leaves the page on
     the same route, go home instead. */
  function watchBackArrow() {
    if (window.__g21Back) return
    window.__g21Back = true
    document.addEventListener(
      'click',
      function (e) {
        var t = e.target
        if (!t || !t.closest) return
        if (e.clientY > 150) return
        var btn = t.closest('[class], [aria-label]')
        if (!btn) return
        var sig = ((btn.getAttribute('class') || '') + ' ' + (btn.getAttribute('aria-label') || '')).toLowerCase()
        if (!/(^|[\s_-])(back|goback|go-back)([\s_-]|$)|arrow-left|arrowleft/.test(sig)) return
        if (!/game|lottery/i.test(location.hash)) return
        var from = location.hash
        setTimeout(function () {
          if (location.hash !== from) return
          if (document.querySelector('.van-dialog, .dialog-queue-host__content')) return
          location.hash = '#/'
        }, 900)
      },
      true
    )
  }

  /* ---------------- keep injected node in sync with the SPA ---------------- */
  installOtpHook()
  installScrollStyle()
  registerWorker()
  watchBackArrow()
  var obs = new MutationObserver(function () { tick() })
  document.addEventListener('DOMContentLoaded', function () {
    obs.observe(document.body, { childList: true, subtree: true })
    tick()
  })
  window.addEventListener('hashchange', function () { setTimeout(tick, 60) })
  setInterval(tick, 400)
})()
