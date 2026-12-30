/* 21 CLUBS — Operator Console (single-page, no build step) */
(function () {
  "use strict";

  var API = "https://eegwskvmsiyecrjilldb.supabase.co/functions/v1/g21games";
  var LS = { token: "g21a_token", user: "g21a_user", role: "g21a_role", page: "g21a_page", theme: "g21a_theme" };

  /* ---------------- api ---------------- */
  // short-lived read cache: hopping between pages (or back and forth on a
  // filter) paints from memory instead of waiting on the edge function. Any
  // write clears it, so money data is never shown stale after an action.
  var apiCache = new Map();
  var CACHE_TTL = 15000;
  var NO_CACHE = /^(me|login|logout|verify|player-by-phone|password\/request|password\/verify)$/;
  var IS_WRITE = /(^|\/)(set|update|create|delete|adjust|open|customResult|override|deposit|refresh|hide-player|unhide-player|promote|demote|request|verify)$/;
  async function call(act, body) {
    var key = act + "|" + JSON.stringify(body || {});
    if (!NO_CACHE.test(act)) {
      var hit = apiCache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL) return hit.data;
    }
    var res = await fetch(API + "/api/adminsite/" + act, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": store(LS.token) || ""
      },
      body: JSON.stringify(body || {})
    });
    var json = await res.json().catch(function () { return null; });
    if (!json) throw new Error("bad response (" + res.status + ")");
    if (json.code !== 0) {
      // a live session killed elsewhere (another phone signed in) must not sit
      // in a dead shell showing "token expired" on every click
      if (json.code === 4 && act !== "login" && act !== "logout")
        sessionEnded("Signed in on another device - this session was closed");
      var e = new Error(json.msg || "request failed");
      e.code = json.code;
      throw e;
    }
    if (IS_WRITE.test(act)) apiCache.clear();
    else if (!NO_CACHE.test(act)) apiCache.set(key, { at: Date.now(), data: json.data });
    return json.data;
  }
  // always hits the network (used right after a mutation)
  async function callFresh(act, body) {
    apiCache.delete(act + "|" + JSON.stringify(body || {}));
    return call(act, body);
  }
  function store(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setStore(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }

  /* ---------------- session ---------------- */
  var me = null;
  var PAGES = ["dashboard", "deposits", "users", "accounts", "transfer", "transfers", "verify", "pay", "withdrawals", "bets", "requests", "giftcodes", "settings", "admins", "promote", "demote", "hide"];
  var PAGE_TITLES = {
    dashboard: "Dashboard",
    deposits: "Gateway History",
    users: "User's List",
    accounts: "User's Accounts",
    transfer: "Funds Transfer",
    transfers: "Transfer History",
    verify: "Verify Deposits",
    pay: "Confirm Withdraw",
    withdrawals: "Withdraw History",
    bets: "Bet History",
    requests: "Custom Result",
    giftcodes: "Gift Codes",
    settings: "Settings",
    admins: "Admins",
    promote: "Promote Admins",
    demote: "Demote Owners",
    hide: "Hide Player"
  };
  function savedPage() {
    var p = store(LS.page);
    if (p && PAGES.indexOf(p) >= 0) {
      // operator accounts and the hide-player desk belong to the owner; a
      // stored owner-only page must not open for an admin
      if ((p === "admins" || p === "promote" || p === "hide") && store(LS.role) !== "owner") return "dashboard";
      // demoting an owner is keeper21's section alone
      if (p === "demote" && store(LS.user) !== "keeper21") return "dashboard";
      return p;
    }
    return "dashboard";
  }
  // owner-only areas disappear from the sidebar entirely
  function applyRole(role, username) {
    var owner = role === "owner";
    var nav = document.getElementById("nav-admins");
    if (nav) nav.hidden = !owner;
    var navHide = document.getElementById("nav-hide");
    if (navHide) navHide.hidden = !owner;
    var navPromote = document.getElementById("nav-promote");
    if (navPromote) navPromote.hidden = !owner;
    // demoting an owner belongs to keeper21 and nobody else
    var navDemote = document.getElementById("nav-demote");
    if (navDemote) navDemote.hidden = String(username || "") !== "keeper21";
    return owner;
  }
  // a mailed password link lands here as /?pwreset=<token>: the token alone
  // applies the new password, so the link is consumed and stripped from the
  // address bar before anything else runs
  async function applyPasswordReset() {
    var m = /[?&]pwreset=([a-f0-9]{32,96})/.exec(location.search);
    if (!m) return false;
    var token = m[1];
    try {
      var rest = location.search.replace(/[?&]pwreset=[a-f0-9]+/, "").replace(/^\?$/, "");
      history.replaceState(null, "", location.pathname + rest + location.hash);
    } catch (e) {}
    showLogin();
    var box = document.getElementById("login-error");
    if (box) { box.className = "login-error"; box.hidden = false; box.textContent = "Confirming the new password…"; }
    try {
      var r = await callFresh("password/verify", { token: token });
      if (box) {
        box.className = "login-error ok";
        box.hidden = false;
        box.textContent =
          "Password changed for " + (r.username || "the account") +
          ". Sign in with the new password — every old session was closed.";
      }
    } catch (e) {
      if (box) {
        box.className = "login-error";
        box.hidden = false;
        box.textContent = e.message || "this link cannot be used";
      }
    }
    return true;
  }
  async function boot() {
    startClock();
    if (await applyPasswordReset()) return;
    if (store(LS.token)) {
      // show the app shell straight away so a refresh never flashes the
      // login screen while the session is being verified
      enterAppShell();
      try {
        me = await call("me");
        enterApp();
        return;
      } catch (e) { /* fall through to login */ }
      setStore(LS.token, null); setStore(LS.user, null); setStore(LS.role, null); setStore(LS.page, null);
    }
    showLogin();
  }

  function showLogin() {
    document.getElementById("app-view").hidden = true;
    document.getElementById("login-view").style.display = "flex";
    // the previous operator's name must not sit in the form for the next one:
    // wipe the fields and stop the browser offering a saved password
    var u = document.getElementById("login-user");
    var p = document.getElementById("login-pass");
    if (u) u.value = "";
    if (p) p.value = "";
  }
  // the server just told us this token is gone because the same account signed
  // in somewhere else: clear everything and land on the login card at once
  var sessionEndedShown = false;
  function sessionEnded(msg) {
    var wasOpen = !!me;
    if (sessionEndedShown) return;
    sessionEndedShown = true;
    setStore(LS.token, null); setStore(LS.user, null); setStore(LS.role, null); setStore(LS.page, null);
    me = null;
    apiCache.clear();
    if (crTimer) { clearInterval(crTimer); crTimer = null; }
    renderChain = Promise.resolve();
    closeModal();
    var pc = document.getElementById("page-content");
    if (pc) pc.innerHTML = "";
    showLogin();
    if (wasOpen) toast(msg || "Session ended", "warn");
  }
  function enterAppShell() {
    document.getElementById("login-view").style.display = "none";
    document.getElementById("app-view").hidden = false;
    document.getElementById("me-name").textContent = store(LS.user) || "…";
    var role = store(LS.role) || "";
    document.getElementById("me-role").textContent = role || "…";
    document.getElementById("me-role").className = "pill " + (role === "owner" ? "pill-amber" : "pill-blue");
    applyRole(role, store(LS.user));
    var p = savedPage();
    state.page = p;
    document.getElementById("page-title").textContent = PAGE_TITLES[p] || p;
    document.querySelectorAll(".nav-item").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-page") === p);
    });
    document.getElementById("page-content").innerHTML = '<div class="empty">Loading…</div>';
  }
  function enterApp() {
    document.getElementById("login-view").style.display = "none";
    document.getElementById("app-view").hidden = false;
    document.getElementById("me-name").textContent = me.username;
    document.getElementById("me-role").textContent = me.role;
    document.getElementById("me-role").className = "pill " + (me.role === "owner" ? "pill-amber" : "pill-blue");
    applyRole(me.role, me.username);
    setPage(savedPage());
    drawerToggle(false);
  }

  // signing out must feel instant: the screen flips to the login card in the
  // same click, and the round-trip that kills the server session runs behind it
  var loggingOut = false;
  function doLogout() {
    if (loggingOut) return;
    loggingOut = true;
    // start the request while the token is still stored (call() builds its
    // headers synchronously), then wipe the local session without waiting
    if (store(LS.token)) call("logout").catch(function () {}).then(doneLogout, doneLogout);
    else doneLogout();
    setStore(LS.token, null); setStore(LS.user, null); setStore(LS.role, null); setStore(LS.page, null);
    me = null;
    apiCache.clear();
    if (crTimer) { clearInterval(crTimer); crTimer = null; }
    renderChain = Promise.resolve();
    closeModal();
    var pc = document.getElementById("page-content");
    if (pc) pc.innerHTML = "";
    showLogin();
    toast("Signed out", "ok");
  }
  function doneLogout() { loggingOut = false; }

  /* ---------------- chrome ---------------- */
  function drawerToggle(open) {
    document.getElementById("app-view").classList.toggle("drawer-open", open);
  }

  function startClock() {
    var el = document.getElementById("clock");
    var tick = function () {
      var d = new Date(Date.now() + 19800000); // UTC+5:30 = IST, same boundary the platform uses
      el.textContent = d.toISOString().slice(0, 10) + " " + d.toTimeString().slice(0, 8) + " IST";
    };
    tick();
    setInterval(tick, 1000);
  }

  function toast(msg, kind) {
    var box = document.getElementById("toasts");
    var t = document.createElement("div");
    t.className = "toast " + (kind || "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.style.opacity = "0"; t.style.transition = "opacity .4s"; }, 2600);
    setTimeout(function () { t.remove(); }, 3100);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function inr(n) {
    var v = Number(n || 0);
    return "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtT(s) {
    if (!s) return "—";
    var d = new Date(s);
    if (isNaN(d)) return String(s).slice(0, 16);
    return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) + " IST";
  }

  function modal(title, bodyHtml, footHtml) {
    var root = document.getElementById("modal-root");
    root.innerHTML =
      '<div class="modal">' +
      '<div class="modal-head"><h3>' + title + '</h3><button class="modal-x" data-close>×</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      (footHtml ? '<div class="modal-foot">' + footHtml + "</div>" : "") +
      "</div>";
    root.hidden = false;
    root.addEventListener("click", function (e) {
      if (e.target === root || e.target.hasAttribute("data-close")) closeModal();
    });
  }
  function closeModal() {
    var root = document.getElementById("modal-root");
    root.hidden = true;
    root.innerHTML = "";
  }
  // the panel's own confirm box (Cancel + a red or blue Confirm) for the
  // destructive and role-changing actions; the browser confirm() is too quiet
  // for deleting a player
  function askConfirm(title, bodyText, confirmLabel, onYes, danger) {
    modal(
      title,
      '<div style="line-height:1.55">' + bodyText + "</div>",
      '<button class="btn btn-mute" id="cf-cancel">Cancel</button>' +
      '<button class="btn ' + (danger ? "btn-red" : "btn-primary") + '" id="cf-ok">' + confirmLabel + "</button>"
    );
    document.getElementById("cf-cancel").addEventListener("click", closeModal);
    document.getElementById("cf-ok").addEventListener("click", function () {
      this.disabled = true;
      closeModal();
      onYes();
    });
  }

  /* ---------------- pages ---------------- */
  var state = { page: "dashboard" };

  // renders are serialised: a slow page (the dashboard is the first one after
  // login) must never land after another page has been opened and overwrite it.
  // A page that was superseded while it waited in the queue is skipped, so
  // clicking through the sidebar quickly never feels stuck.
  var renderChain = Promise.resolve();
  var renderSeq = 0;
  function setPage(p) {
    if (!me) return;
    state.page = p;
    setStore(LS.page, p);
    document.getElementById("page-title").textContent = PAGE_TITLES[p] || p;
    document.querySelectorAll(".nav-item").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-page") === p);
    });
    var my = ++renderSeq;
    var c = document.getElementById("page-content");
    c.innerHTML = '<div class="empty">Loading…</div>';
    renderChain = renderChain.then(function () {
      if (my !== renderSeq) return; // a newer page is already on its way
      return render(p, c);
    });
  }

  async function render(p, el) {
    // a page that was queued before a sign-out must not paint into a dead app
    if (!me) return;
    // a board countdown must not keep ticking after its page is gone
    if (crTimer) { clearInterval(crTimer); crTimer = null; }
    try {
      // belt and braces: the owner-only pages cannot be entered by typing them
      if ((p === "admins" || p === "promote" || p === "hide") && me && me.role !== "owner") {
        setPage("dashboard");
        return;
      }
      // demoting an owner is keeper21's section alone
      if (p === "demote" && me && me.username !== "keeper21") {
        setPage("dashboard");
        return;
      }
      if (p === "dashboard") await pageDashboard(el);
      else if (p === "users") await pageUsers(el);
      else if (p === "accounts") await pageAccounts(el);
      else if (p === "deposits") await pageDeposits(el);
      else if (p === "withdrawals") await pageWithdrawals(el);
      else if (p === "transfer") await pageTransfer(el);
      else if (p === "transfers") await pageTransfers(el);
      else if (p === "verify") await pageVerify(el);
      else if (p === "pay") await pagePayout(el);
      else if (p === "bets") await pageBets(el);
      else if (p === "requests") await pageRequests(el);
      else if (p === "giftcodes") await pageGiftCodes(el);
      else if (p === "settings") await pageSettings(el);
      else if (p === "admins") await pageAdmins(el);
      else if (p === "promote") await pagePromote(el);
      else if (p === "demote") await pageDemote(el);
      else if (p === "hide") await pageHide(el);
    } catch (e) {
      if (e.code === 4 && state.page) { doLogout(); return; }
      el.innerHTML = '<div class="empty">Could not load: ' + esc(e.message) + "</div>";
    }
  }

  async function pageDashboard(el) {
    var d = await call("dashboard");
    var ic = {
      users: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20.5c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/></svg>',
      depToday: '<svg viewBox="0 0 24 24"><path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 19.5h14"/></svg>',
      depAll: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><line x1="2.5" y1="10" x2="21.5" y2="10"/></svg>',
      wdToday: '<svg viewBox="0 0 24 24"><path d="M12 20V9M8 13l4-4 4 4"/><path d="M5 4.5h14"/></svg>',
      wdAll: '<svg viewBox="0 0 24 24"><path d="M3 9.5h18M6 9.5V7A1.5 1.5 0 0 1 7.5 5.5h9A1.5 1.5 0 0 1 18 7v2.5M4.5 9.5l1 9.5h13l1-9.5"/></svg>',
      usdt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.6"/><path d="M12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20M6.5 6.5l1.8 1.8M15.7 15.7l1.8 1.8M17.5 6.5l-1.8 1.8M8.3 15.7l-1.8 1.8"/></svg>'
    };
    var usdtTime = "";
    if (d.usdt.lastScan) {
      var t = fmtT(d.usdt.lastScan);
      usdtTime = t.indexOf(",") >= 0 ? t.slice(t.indexOf(",") + 1).replace(" IST", "") : t;
    }
    var cards = [
      { l: "All Members", v: d.users.count, s: ic.users, c: "" },
      { l: "Total Deposit Today", v: inr(d.depositsToday.completed), s: ic.depToday, c: "s-green" },
      { l: "Overall Deposit", v: inr(d.depositsAllTime), s: ic.depAll, c: "" },
      { l: "Total Withdraw Today", v: inr(d.withdrawalsToday.total), s: ic.wdToday, c: "s-amber" },
      { l: "Overall Withdraw", v: inr(d.withdrawalsAllTime), s: ic.wdAll, c: "" },
      { l: "USDT Watcher", v: d.usdt.lastScan ? "Live · " + usdtTime : "Idle", s: ic.usdt, c: d.usdt.lastScan ? "s-green" : "s-amber" }
    ];
    el.innerHTML =
      '<div class="stat-grid">' +
      cards.map(function (c) {
        return '<div class="stat ' + c.c + '"><div class="stat-ico">' + c.s + '</div><div class="stat-label">' + c.l + '</div><div class="stat-value">' + c.v + "</div></div>";
      }).join("") +
      "</div>";
  }

  /* ---------- users ---------- */
  var usersQ = { page: 1, q: "" };
  var usersCol = "mobile"; // accounts are mobile-only: the contact column is the phone number
  var usersDetail = null; // set -> the "View User Details" section is showing
  async function pageUsers(el) {
    if (usersDetail) { pageUsersDetail(el); return; }
    var d = await call("users", usersQ);
    var pages = Math.max(1, Math.ceil(d.total / 25));
    var byPhone = {};
    d.list.forEach(function (u) { byPhone[u.phone] = u; });
    el.innerHTML =
      '<div class="card">' +
      '<div class="card-head"><span class="card-title">All users — richest first</span><div class="toolbar">' +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="u-search" placeholder="Search phone or UID…" value="' + esc(usersQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th class='num'>SR</th><th>Join date</th><th class='num'>Wallet</th>" +
      "<th>Mobile</th>" +
      "<th>Password</th><th class='num'>Need Bet</th><th style='text-align:right'>Actions</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (u, i) {
        var sr = (usersQ.page - 1) * 25 + i + 1;
        var contact = "<span class='moblink' data-more='" + esc(u.phone) + "'>" + esc(u.phone) + "</span>";
        return "<tr>" +
          "<td class='num sub'>" + sr + "</td>" +
          "<td>" + esc(u.addTime || "—") + "</td>" +
          "<td class='num'><b>" + inr(u.balance) + "</b></td>" +
          "<td class='mono'>" + contact + "</td>" +
          "<td class='mono u-pwd'>" + (u.password ? esc(u.password) : "—") + "</td>" +
          "<td class='num'>" + (Number(u.needBet) > 0
            ? "<b>" + inr(u.needBet) + "</b>"
            : "<span class='sub-inline'>0</span>") + "</td>" +
          "<td style='text-align:right;white-space:nowrap'>" +
          "<button class='btn btn-blue btn-sm' data-viewmore='" + esc(u.phone) + "'>View More</button>" +
          "</td></tr>";
      }).join("") : '<tr><td colspan="7"><div class="empty">No users found</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, usersQ.page, pages, "users") +
      "</div>";
    var go = function () {
      usersDetail = null;
      usersQ.q = document.getElementById("u-search").value.trim();
      usersQ.page = 1;
      render("users", document.getElementById("page-content"));
    };
    var uTimer = null;
    el.querySelector("#u-search").addEventListener("input", function () {
      if (uTimer) clearTimeout(uTimer);
      uTimer = setTimeout(go, 240);
    });
    el.querySelector("#u-search").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { if (uTimer) clearTimeout(uTimer); go(); }
    });
    el.querySelectorAll("[data-viewmore]").forEach(function (b) {
      b.addEventListener("click", function () {
        var u = byPhone[b.getAttribute("data-viewmore")];
        if (!u) return;
        usersDetail = { phone: u.phone, mobile: u.phone, wallet: u.balance, password: u.password, active: u.active, join: u.addTime, uid: u.uid, needBet: u.needBet, needBetPinned: u.needBetPinned };
        render("users", document.getElementById("page-content"));
      });
    });
    el.querySelectorAll(".moblink").forEach(function (td) {
      td.addEventListener("click", function () {
        var u = byPhone[td.getAttribute("data-more")];
        openMobChooser(u.phone);
      });
    });
    bindPager(el, usersQ, pages);
  }
  // mobile cell -> overlay with the number; accounts are mobile-only now, so
  // there is no second contact option
  function openMobChooser(phone) {
    var body =
      '<div class="chooser-result">' +
      "<span class='chooser-label'>Mobile</span>" +
      '<div class="mono chooser-val">' + esc(phone) + "</div>" +
      "</div>" +
      '<div class="chooser-opts">' +
      '<button class="btn btn-blue btn-sm" id="ch-mob">Mobile</button>' +
      "</div>";
    modal("Contact — " + phone, body, '<button class="btn btn-mute btn-sm" data-close>Close</button>');
    document.getElementById("ch-mob").addEventListener("click", function () { closeModal(); openMobChooser(phone); });
  }
  // the "View User Details" section: not part of the list, its own screen
  function pageUsersDetail(el) {
    var u = usersDetail;
    el.innerHTML =
      '<div class="card"><div class="card-head">' +
      "<span class='card-title'>View User Details</span>" +
      '<button class="btn btn-mute btn-sm" id="u-back">← User’s List</button>' +
      "</div>" +
      '<div class="card-body">' +
      '<div class="detail-sub mono">' + (u.uid ? "ID " + esc(u.uid) + " · " : "") + "joined " + esc(u.join || "—") + "</div>" +
      '<div class="detail-grid">' +
      '<label class="field"><span>Mobile</span><input id="ud-mobile" class="mono" value="' + esc(u.mobile) + '" autocomplete="off"/></label>' +
      '<label class="field"><span>Wallet</span><input id="ud-wallet" class="mono" type="number" step="0.01" min="0" value="' + esc(u.wallet) + '"/></label>' +
      '<label class="field"><span>Password</span><input id="ud-password" class="mono" value="' + esc(u.password) + '" autocomplete="off"/></label>' +
      '<label class="field"><span>Need bet to withdraw</span><input id="ud-needbet" class="mono" type="number" min="0" step="1" value="' + esc(u.needBet == null ? "" : u.needBet) + '" placeholder="auto"/></label>' +
      "</div>" +
      '<div class="hint" id="ud-needbet-hint">' + (u.needBetPinned == null
        ? "Automatic: deposits minus stakes (" + inr(u.needBet || 0) + " still to bet). It falls with every bet and grows with every new deposit. Type a number to pin an extra target on top; it counts down with the bets, empty clears it."
        : "Pinned at " + inr(u.needBetPinned) + " — the pinned part counts down with the user's bets. Clear the box to remove the pin.") + "</div>" +
      '<div class="detail-checks">' +
      '<label class="ck"><input type="checkbox" id="ud-active"' + (u.active ? " checked" : "") + '/><span>Active</span></label>' +
      '<label class="ck"><input type="checkbox" id="ud-deactive"' + (u.active ? "" : " checked") + '/><span>Deactive</span></label>' +
      "</div>" +
      '<div class="hint" id="ud-status">Active — the account can sign in and use the site. Deactive ends every live session and blocks login.</div>' +
      '<div class="detail-actions" style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn btn-green" id="ud-update">Update</button>' +
      '<button class="btn btn-red" id="ud-delete">Delete user</button>' +
      "</div>" +
      "</div></div>";
    var ckA = el.querySelector("#ud-active");
    var ckD = el.querySelector("#ud-deactive");
    ckA.addEventListener("change", function () { if (ckA.checked) ckD.checked = false; });
    ckD.addEventListener("change", function () { if (ckD.checked) ckA.checked = false; });
    el.querySelector("#u-back").addEventListener("click", function () {
      usersDetail = null;
      render("users", document.getElementById("page-content"));
    });
    el.querySelector("#ud-update").addEventListener("click", async function () {
      var btn = this;
      var status = el.querySelector("#ud-status");
      var orig = usersDetail.phone;
      var b = {
        phone: orig,
        mobile: el.querySelector("#ud-mobile").value.trim(),
        wallet: Number(el.querySelector("#ud-wallet").value),
        password: el.querySelector("#ud-password").value,
        needBet: el.querySelector("#ud-needbet").value.trim(),
        active: ckA.checked
      };
      if (b.mobile.length < 8) { status.textContent = "Enter a valid mobile number."; status.className = "hint danger"; return; }
      if (!(b.wallet >= 0)) { status.textContent = "Wallet must be zero or more."; status.className = "hint danger"; return; }
      btn.disabled = true;
      btn.textContent = "updating";
      status.textContent = "";
      status.className = "hint";
      try {
        var r = await call("users/update", b);
        var one = { phone: r.phone, balance: r.balance, active: r.active };
        usersDetail.phone = one.phone;
        el.querySelector("#ud-mobile").value = one.phone;
        el.querySelector("#ud-wallet").value = one.balance;
        ckA.checked = one.active;
        ckD.checked = !one.active;
        btn.textContent = "updated";
        status.textContent = "All changes saved." + (b.mobile !== orig ? " The account now lives on " + one.phone + "; the user signs in again with the new mobile." : "");
        // keep the turnover hint truthful after a save
        var nb = el.querySelector("#ud-needbet").value.trim();
        usersDetail.needBet = nb === "" ? 0 : Number(nb);
        usersDetail.needBetPinned = nb === "" ? null : Number(nb);
        var nh = el.querySelector("#ud-needbet-hint");
        if (nh) nh.textContent = nb === ""
          ? "Automatic: deposits minus stakes. Type a number to pin it, 0 unlocks withdrawals, empty restores the automatic figure."
          : "Pinned at " + inr(Number(nb)) + ". Clear the box to go back to the automatic figure.";
        toast("User " + one.phone + " updated", "ok");
        // the list underneath is stale now, so drop its cached read
        apiCache.clear();
        setTimeout(function () {
          btn.textContent = "Update";
          btn.disabled = false;
        }, 2200);
      } catch (e) {
        btn.textContent = "Update";
        btn.disabled = false;
        status.textContent = e.message;
        status.className = "hint danger";
      }
    });
    var delBtn = el.querySelector("#ud-delete");
    if (delBtn)
      delBtn.addEventListener("click", function () {
        var phone = usersDetail.phone;
        askConfirm(
          "Delete user",
          "Are you sure you want to delete this user?<br>" +
          "<b class='mono'>" + esc(phone) + "</b> is removed from the panel, the wallet, the deposit and bet history, the payout accounts and the sign-in e-mail on the main site. This cannot be undone.",
          "Confirm delete",
          function () {
            delBtn.disabled = true;
            delBtn.textContent = "deleting…";
            callFresh("users/delete", { phone: phone })
              .then(function () {
                toast("User " + phone + " deleted", "ok");
                apiCache.clear();
                usersDetail = null;
                render("users", document.getElementById("page-content"));
              })
              .catch(function (e) {
                delBtn.disabled = false;
                delBtn.textContent = "Delete user";
                var st = el.querySelector("#ud-status");
                st.textContent = e.message;
                st.className = "hint danger";
              });
          },
          true
        );
      });
  }

  /* ---------- user's accounts (saved payout credentials) ---------- */
  // Every player in one list: lifetime deposited, lifetime withdrawn, which
  // payout sections they have, and an Info screen where an admin can read and
  // rewrite any saved UPI / card / USDT detail, or delete it.
  var accQ = { page: 1, q: "" };
  var accDetail = null; // { phone } while the detail screen is open
  var accTab = 0; // 0 bank, 1 upi, 2 usdt
  var ACC_TABS = [
    { kind: "upi", label: "UPI" },
    { kind: "bank", label: "Bank card" },
    { kind: "usdt", label: "USDT" }
  ];
  async function pageAccounts(el) {
    if (accDetail) { pageAccountsDetail(el); return; }
    var d = await call("accounts", accQ);
    var pages = Math.max(1, Math.ceil(Math.max(1, d.total) / 25));
    el.innerHTML =
      '<div class="card">' +
      '<div class="card-head"><span class="card-title">User’s Accounts — money in, money out and saved payout details</span><div class="toolbar">' +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="a-search" placeholder="Phone or UID…" value="' + esc(accQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th class='num'>SR</th><th>User ID</th><th>Contact</th><th class='num'>Deposited</th><th class='num'>Withdrawn</th>" +
      "<th>Type</th><th style='text-align:right'>Info</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (x, i) {
        var sr = (accQ.page - 1) * 25 + i + 1;
        return "<tr>" +
          "<td class='num sub'>" + sr + "</td>" +
          "<td class='mono'>" + esc(x.uid || "—") + "</td>" +
          "<td class='mono'>" + esc(x.phone) + "</td>" +
          "<td class='num'><b>" + inr(x.deposited) + "</b></td>" +
          "<td class='num'><b>" + inr(x.withdrawn) + "</b></td>" +
          "<td>" + (x.accounts
            ? "<span class='pill pill-gray'>" + esc(x.types) + "</span>"
            : "<span class='sub-inline'>none</span>") + "</td>" +
          "<td style='text-align:right'><button class='btn btn-blue btn-sm' data-acct='" + esc(x.phone) + "'>Info</button></td>" +
          "</tr>";
      }).join("") : '<tr><td colspan="7"><div class="empty">No users found</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, accQ.page, pages) +
      "</div>";
    var go = function () {
      accQ.q = document.getElementById("a-search").value.trim();
      accQ.page = 1;
      render("accounts", document.getElementById("page-content"));
    };
    var aTimer = null;
    el.querySelector("#a-search").addEventListener("input", function () {
      if (aTimer) clearTimeout(aTimer);
      aTimer = setTimeout(go, 240);
    });
    el.querySelector("#a-search").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { if (aTimer) clearTimeout(aTimer); go(); }
    });
    el.querySelectorAll("[data-acct]").forEach(function (b) {
      b.addEventListener("click", function () {
        accDetail = { phone: b.getAttribute("data-acct") };
        accTab = 0;
        render("accounts", document.getElementById("page-content"));
      });
    });
    bindPager(el, accQ, pages);
  }
  function acctInput(card, key, label, value, placeholder) {
    return '<label class="field"><span>' + label + "</span>" +
      '<input class="mono" data-f="' + key + '" value="' + esc(value || "") +
      '" placeholder="' + esc(placeholder || "") + '" autocomplete="off"/></label>';
  }
  function acctCard(a, kind) {
    var id = a ? a.id : 0;
    var body = "";
    var head = a
      ? '<div class="acct-card-head"><span>' + (kind === "usdt" && a.net ? esc(a.net) : "Saved") + "</span>" +
        '<span class="sub-inline">' + esc(a.createdAt || "") + "</span></div>"
      : '<div class="acct-card-head"><span>Add a new one</span><span class="sub-inline">empty</span></div>';
    if (kind === "bank") {
      body =
        '<div class="detail-grid">' +
        acctInput(a, "bankName", "Bank name", a && a.bankName, "HDFC Bank") +
        acctInput(a, "name", "Holder name", a && a.name, "as printed in the passbook") +
        acctInput(a, "accountNo", "Account number", a && a.accountNo, "digits only") +
        acctInput(a, "ifsc", "IFSC", a && a.ifsc, "SBIN0001234") +
        "</div>";
    } else if (kind === "upi") {
      body =
        '<div class="detail-grid">' +
        acctInput(a, "name", "Holder name", a && a.name, "account holder") +
        acctInput(a, "accountNo", "UPI ID", a && a.accountNo, "name@okhdfcbank") +
        "</div>";
    } else {
      body =
        '<div class="detail-grid">' +
        '<label class="field"><span>Network</span><select data-f="net" class="mono">' +
        '<option value="TRC20"' + (a && a.net === "BEP20" ? "" : " selected") + ">TRC20</option>" +
        '<option value="BEP20"' + (a && a.net === "BEP20" ? " selected" : "") + ">BEP20</option>" +
        "</select></label>" +
        acctInput(a, "usdtAddress", "USDT address", a && a.usdtAddress, "T… or 0x…") +
        acctInput(a, "alias", "Alias", a && a.alias, "name on the address") +
        "</div>";
    }
    return '<div class="acct-card" data-id="' + id + '" data-kind="' + kind + '">' + head + body +
      '<div class="acct-actions">' +
      '<button class="btn ' + (a ? "btn-green" : "btn-blue") + ' btn-sm" data-save="1">' + (a ? "Update" : "Add") + "</button>" +
      (a ? '<button class="btn btn-red btn-sm" data-del="1">Delete</button>' : "") +
      "</div></div>";
  }
  async function pageAccountsDetail(el) {
    var phone = accDetail.phone;
    var d = await call("accounts/one", { phone: phone });
    var slides = ACC_TABS.map(function (t, i) {
      var rows = d.accounts.filter(function (a) { return a.kind === t.kind; });
      var html = rows.map(function (a) { return acctCard(a, t.kind); }).join("");
      if (!rows.length) html = acctCard(null, t.kind);
      return '<section class="acct-slide" data-slide="' + i + '">' +
        '<div class="acct-slide-head">' + t.label + "</div>" + html + "</section>";
    }).join("");
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">User’s Account</span>' +
      '<button class="btn btn-mute btn-sm" id="a-back">← Accounts list</button></div>' +
      '<div class="card-body">' +
      '<div class="acct-head">' +
      '<div class="acct-uid mono">UID ' + esc(d.user.uid || "—") + "</div>" +
      '<div class="acct-phone mono">' + esc(d.user.phone) + "</div>" +
      '<div class="acct-sub">Balance ' + inr(d.user.balance) + " · joined " + esc(d.user.joined || "—") + "</div>" +
      "</div>" +
      '<div class="acct-tabs">' +
      ACC_TABS.map(function (t, i) {
        return '<button class="acct-tab' + (i === accTab ? " active" : "") + '" data-tab="' + i + '">' + t.label + "</button>";
      }).join("") +
      "</div>" +
      '<div class="acct-slider" id="acct-slider">' + slides + "</div>" +
      "</div></div>";
    el.querySelector("#a-back").addEventListener("click", function () {
      accDetail = null;
      render("accounts", document.getElementById("page-content"));
    });
    var slider = el.querySelector("#acct-slider");
    var setTab = function (i, scroll) {
      accTab = i;
      el.querySelectorAll(".acct-tab").forEach(function (b) {
        b.classList.toggle("active", Number(b.getAttribute("data-tab")) === i);
      });
      if (scroll) slider.scrollTo({ left: i * slider.clientWidth, behavior: "smooth" });
    };
    el.querySelectorAll(".acct-tab").forEach(function (b) {
      b.addEventListener("click", function () { setTab(Number(b.getAttribute("data-tab")), true); });
    });
    slider.addEventListener("scroll", function () {
      if (!slider.clientWidth) return;
      var i = Math.round(slider.scrollLeft / slider.clientWidth);
      if (i !== accTab) setTab(i, false);
    });
    // open where the operator left off
    slider.scrollLeft = accTab * slider.clientWidth;
    slider.addEventListener("click", function (e) {
      var save = e.target.closest("[data-save]");
      var del = e.target.closest("[data-del]");
      if (!save && !del) return;
      var card = e.target.closest(".acct-card");
      if (!card) return;
      var id = Number(card.getAttribute("data-id")) || 0;
      var kind = card.getAttribute("data-kind");
      if (del) {
        modal(
          "Delete this " + (kind === "bank" ? "bank card" : kind.toUpperCase()) + "?",
          "<div class='hint'>The details are removed from the player's withdraw page at once. They (or you) can add a new one afterwards.</div>",
          '<button class="btn btn-mute btn-sm" data-close>Cancel</button>' +
          '<button class="btn btn-red btn-sm" id="ac-del-ok">Delete</button>'
        );
        document.getElementById("ac-del-ok").addEventListener("click", async function () {
          var b = this;
          b.disabled = true;
          b.textContent = "Deleting…";
          try {
            await call("accounts/delete", { phone: phone, id: id });
            apiCache.clear();
            closeModal();
            toast("Account deleted", "ok");
            render("accounts", document.getElementById("page-content"));
          } catch (err) {
            b.disabled = false;
            b.textContent = "Delete";
            toast(err.message, "err");
          }
        });
        return;
      }
      var payload = { phone: phone, kind: kind, id: id };
      card.querySelectorAll("[data-f]").forEach(function (field) {
        payload[field.getAttribute("data-f")] = field.value.trim();
      });
      save.disabled = true;
      save.textContent = "Saving…";
      call("accounts/save", payload)
        .then(function () {
          apiCache.clear();
          toast(id ? "Account updated" : "Account added", "ok");
          render("accounts", document.getElementById("page-content"));
        })
        .catch(function (err) {
          save.disabled = false;
          save.textContent = id ? "Update" : "Add";
          toast(err.message, "err");
        });
    });
  }

  /* ---------- gateway history / deposit ledger ---------- */
  var depQ = { page: 1, q: "" };
  async function pageDeposits(el) {
    var d = await call("deposits", depQ);
    var pages = Math.max(1, Math.ceil(d.total / 25));
    var typePill = function (t) {
      // an admin session must never learn that a row came from the owner
      if (t === "Owner" && me && me.role !== "owner") t = "Admin";
      if (t === "Admin") return "<span class='pill pill-blue'>Admin</span>";
      if (t === "Owner") return "<span class='pill pill-amber'>Owner</span>";
      return "<span class='pill pill-gray'>" + esc(t) + "</span>";
    };
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Deposit ledger — deposits and fund transfers</span><div class="toolbar">' +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="d-search" placeholder="Phone or order no…" value="' + esc(depQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th class='num'>SR</th><th>User ID</th><th>Mobile</th><th>Type</th><th>Order No / Remarks</th><th class='num'>Amount</th><th>Action Date</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (x, i) {
        var sr = (depQ.page - 1) * 25 + i + 1;
        return "<tr>" +
          "<td class='num sub'>" + sr + "</td>" +
          "<td class='mono'>" + esc(x.uid || "—") + "</td>" +
          "<td class='mono'>" + esc(x.phone) + "</td>" +
          "<td>" + typePill(x.type) + "</td>" +
          "<td class='mono'>" + esc(x.orderNo || "—") +
          (x.remarks ? "<span class='rmk'>" + esc(x.remarks) + "</span>" : "") +
          "</td>" +
          "<td class='num'><b>" + inr(x.amount) + "</b></td>" +
          "<td>" + esc(x.date) + "</td></tr>";
      }).join("") : '<tr><td colspan="7"><div class="empty">No deposits yet</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, depQ.page, pages, "deposits") +
      "</div>";
    bindTable(el, depQ, "d-", function () {}, pages);
  }
  function bindTable(el, q, prefix, onAction, pages) {
    // no Filter button: a pick applies at once, typing applies after a short
    // pause, Enter applies immediately
    var apply = function () {
      var sEl = el.querySelector("#" + prefix + "search");
      if (sEl) q.q = sEl.value.trim();
      var stEl = el.querySelector("#" + prefix + "state");
      if (stEl) q.state = stEl.value !== "" ? Number(stEl.value) : null;
      var pEl = el.querySelector("#" + prefix + "pay");
      if (pEl) q.payId = pEl.value === "" ? null : Number(pEl.value);
      q.page = 1;
      render(state.page, document.getElementById("page-content"));
    };
    var timer = null;
    var later = function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(apply, 240);
    };
    var sEl = el.querySelector("#" + prefix + "search");
    if (sEl) {
      sEl.addEventListener("input", later);
      sEl.addEventListener("keydown", function (e) { if (e.key === "Enter") { if (timer) clearTimeout(timer); apply(); } });
    }
    el.querySelectorAll(".filter, #" + prefix + "state, #" + prefix + "pay").forEach(function (s) {
      s.addEventListener("change", apply);
    });
    el.querySelectorAll("button[data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
        onAction(b.getAttribute("data-act"), b.getAttribute("data-no"), b);
      });
    });
    bindPager(el, q, pages);
  }
  function bindPager(el, q, pages) {
    var pv = el.querySelector(".pg-prev");
    var nx = el.querySelector(".pg-next");
    if (pv) pv.addEventListener("click", function () { q.page = Math.max(1, q.page - 1); render(state.page, document.getElementById("page-content")); });
    if (nx) nx.addEventListener("click", function () { q.page = Math.min(pages, q.page + 1); render(state.page, document.getElementById("page-content")); });
  }
  function pagesOf(q) { return 9999; }
  function pager(total, page, pages, which) {
    if (which === "users") pages = Math.max(1, Math.ceil(total / 25));
    if (which === "deposits") pages = Math.max(1, Math.ceil(total / 25));
    if (which === "withdrawals") pages = Math.max(1, Math.ceil(total / 25));
    return '<div class="pager"><span class="info">' + total + " record" + (total === 1 ? "" : "s") + " · page " + page + " of " + pages +
      '</span><span class="btns"><button class="btn btn-mute btn-sm pg-prev"' + (page <= 1 ? " disabled" : "") + ">← Prev</button>" +
      '<button class="btn btn-mute btn-sm pg-next"' + (page >= pages ? " disabled" : "") + ">Next →</button></span></div>";
  }

  /* ---------- withdrawals ---------- */
  var wdQ = { page: 1, state: null, q: "" };
  var WD_STATE = {
    0: { t: "Pending", c: "pill-amber" },
    1: { t: "Paid", c: "pill-green" },
    2: { t: "Rejected", c: "pill-red" },
    3: { t: "Processing", c: "pill-blue" },
    4: { t: "Completed", c: "pill-green" },
    5: { t: "Rejected", c: "pill-red" },
    6: { t: "Cancelled", c: "pill-gray" },
    7: { t: "Rejected", c: "pill-red" },
    8: { t: "Completed", c: "pill-green" },
    10: { t: "Rejected", c: "pill-red" }
  };
  async function pageWithdrawals(el) {
    // one choice = one group: Paid covers the states a payout ends in (paid /
    // completed), Rejected covers every rejection code
    var groups = { 1: [1, 4, 8], 2: [2, 5, 7, 10] };
    var d = await call("withdrawals", {
      page: wdQ.page,
      q: wdQ.q,
      state: wdQ.state,
      states: wdQ.state != null && groups[wdQ.state] ? groups[wdQ.state] : null
    });
    var pages = Math.max(1, Math.ceil(d.total / 25));
    var wOpt = function (v, label) {
      return "<option value='" + v + "'" + (String(wdQ.state == null ? "" : wdQ.state) === v ? " selected" : "") + ">" + label + "</option>";
    };
    el.innerHTML =
      '<div class="card">' +
      '<div class="card-head"><span class="card-title">Withdrawal orders</span><div class="toolbar">' +
      '<select class="filter" id="w-state">' + wOpt("", "All states") + wOpt("1", "Paid") + wOpt("2", "Rejected") + "</select>" +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="w-search" placeholder="Phone or order no…" value="' + esc(wdQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Order</th><th>Phone</th><th class='num'>Amount</th><th>Type</th><th>State</th><th>Account</th><th>Payout info</th><th>Remarks</th><th>Created</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (x) {
        var st = WD_STATE[x.state] || { t: "State " + x.state, c: "pill-gray" };
        return "<tr>" +
          "<td class='mono'>" + esc(x.orderNo) + "</td>" +
          "<td class='mono'>" + esc(x.phone) + "</td>" +
          "<td class='num'><b>" + inr(x.amount) + "</b></td>" +
          "<td>" + esc(x.type) + "</td>" +
          "<td><span class='pill " + st.c + "'>" + st.t + "</span></td>" +
          "<td class='mono wrapany'>" + (esc(x.account) || "—") + "</td>" +
          "<td class='mono wrapany'>" + (x.remark ? esc(x.remark) : "—") + "</td>" +
          "<td>" + (x.processedRemarks ? "<span class='rmk-inline'>" + esc(x.processedRemarks) + "</span>" : "—") + "</td>" +
          "<td>" + esc(x.addTime || "—") + "</td></tr>";
      }).join("") : '<tr><td colspan="9"><div class="empty">No withdrawals match</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, wdQ.page, pages, "withdrawals") +
      "</div>";
    // read-only ledger: paying and rejecting lives in the Confirm Withdraw desk
    bindTable(el, wdQ, "w-", function () {}, pages);
  }

  /* ---------- funds transfer (single-user adjust) ---------- */
  async function pageTransfer(el) {
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Funds Transfer</span></div><div class="card-body">' +
      '<div class="tf-form">' +
      '<label class="field"><span>Mobile number</span><input id="tf-phone" class="mono" placeholder="user mobile" autocomplete="off"/></label>' +
      '<label class="field"><span>Join date</span><input id="tf-join" class="mono" readonly value=""/></label>' +
      '<label class="field"><span>Transfer amount (₹)</span><input id="tf-amt" class="mono" type="number" step="0.01" placeholder="positive to add, negative to deduct"/></label>' +
      '<label class="field"><span>Confirm amount</span><input id="tf-amt2" class="mono" type="number" step="0.01" placeholder="repeat the amount"/></label>' +
      '<label class="field"><span>Remark</span><input id="tf-note" maxlength="120" placeholder="optional"/></label>' +
      '<button class="btn btn-green" id="tf-ok">Transfer Funds</button>' +
      "</div>" +
      '<div class="hint" id="tf-status"></div>' +
      '<div class="hint">Negative amounts deduct from the wallet; a debit larger than the balance settles at zero. Every move is logged in Transfer History and reflected in User’s List.</div>' +
      "</div></div>";
    var phoneEl = document.getElementById("tf-phone");
    var joinEl = document.getElementById("tf-join");
    var autoTimer = null;
    phoneEl.addEventListener("input", function () {
      var v = phoneEl.value.trim();
      if (autoTimer) clearTimeout(autoTimer);
      if (v.length !== 10) { joinEl.value = ""; return; }
      autoTimer = setTimeout(async function () {
        autoTimer = null;
        try {
          var r = await call("users/one", { phone: v });
          joinEl.value = r.join || "";
        } catch (e) { joinEl.value = ""; }
      }, 350);
    });
    document.getElementById("tf-ok").addEventListener("click", function () {
      var phone = phoneEl.value.trim();
      var amt = Number(document.getElementById("tf-amt").value);
      var amt2 = Number(document.getElementById("tf-amt2").value);
      var note = document.getElementById("tf-note").value.trim();
      var st = document.getElementById("tf-status");
      if (!phone) { st.textContent = "Enter the mobile number."; st.className = "hint danger"; return; }
      if (!amt || !isFinite(amt)) { st.textContent = "Enter a non-zero amount."; st.className = "hint danger"; return; }
      if (amt !== amt2) { st.textContent = "Amount and confirm amount do not match."; st.className = "hint danger"; return; }
      call("adjust", { phone: phone, amount: amt, note: note })
        .then(function (r) {
          st.textContent = "Transfer logged · wallet now " + inr(r.balance) +
            (r.applied !== amt ? " (debit clamped at zero, applied " + inr(r.applied) + ")" : "");
          st.className = "hint";
          document.getElementById("tf-amt").value = "";
          document.getElementById("tf-amt2").value = "";
          document.getElementById("tf-note").value = "";
          toast("Transfer logged for " + r.phone, "ok");
        })
        .catch(function (e) { st.textContent = e.message; st.className = "hint danger"; });
    });
  }

  /* ---------- transfer history ---------- */
  var trQ = { page: 1, q: "" };
  async function pageTransfers(el) {
    var d = await call("transfers", trQ);
    var pages = Math.max(1, Math.ceil(Math.max(1, d.total) / 25));
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Transfer log</span><div class="toolbar">' +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="tr-search" placeholder="Phone involved…" value="' + esc(trQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th class='num'>SR</th><th>Mobile</th><th class='num'>Amount transferred</th><th class='num'>Available balance</th><th>Remarks</th><th>Action date</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (x) {
        var signed = (x.amount < 0 ? "−" : "+") + inr(Math.abs(x.amount));
        return "<tr>" +
          "<td class='num sub'>" + x.id + "</td>" +
          "<td class='mono'>" + esc(x.to) + "</td>" +
          "<td class='num " + (x.amount < 0 ? "neg" : "pos") + "'><b>" + signed + "</b></td>" +
          "<td class='num'>" + (x.avail == null ? "—" : inr(x.avail)) + "</td>" +
          "<td>" + (x.note ? "<span class='rmk-inline'>" + esc(x.note) + "</span>" : "—") + "</td>" +
          "<td>" + esc(x.time) + "</td></tr>";
      }).join("") : '<tr><td colspan="6"><div class="empty">No transfers yet</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, trQ.page, pages, "transfers") +
      "</div>";
    bindTable(el, trQ, "tr-", function () {}, pages);
  }

  /* ---------- verify deposits (UPI card deck) ---------- */
  var VERIFY_TABS = [
    { id: 2, label: "UPI-QR", icon: "/21clubsadmin/img/upi-qr.png" },
    { id: 13, label: "UPI2-QR", icon: "/21clubsadmin/img/upi2-qr.png" }
  ];
  var verifyTab = 2;
  var verifyCache = {}; // payId -> last payload, so a re-visit switches instantly
  var verifySeq = 0;
  function tabIndex(id) {
    for (var i = 0; i < VERIFY_TABS.length; i++) if (VERIFY_TABS[i].id === id) return i;
    return 0;
  }
  async function pageVerify(el) {
    var seq = ++verifySeq;
    buildVerifyShell(el);
    positionIndicator(el, false);
    var had = !!verifyCache[verifyTab];
    if (had) paintVerify(el, null);
    else el.querySelector(".v-deck").innerHTML = '<div class="v-empty">Loading queue…</div>';
    try {
      var d = await call("verify", { payId: verifyTab });
      verifyCache[verifyTab] = d;
      if (seq !== verifySeq) return;
      paintVerify(el, had ? null : "in", 1);
      positionIndicator(el, false);
    } catch (e) {
      toast(e.message, "err");
    }
  }
  function buildVerifyShell(el) {
    el.innerHTML =
      '<div class="card verify-card"><div class="card-body">' +
      '<div class="v-tabs"><span class="v-ind"></span>' +
      VERIFY_TABS.map(function (t, i) {
        return '<button class="v-tab' + (t.id === verifyTab ? " active" : "") + '" data-pay="' + t.id + '" data-i="' + i + '">' +
          '<img src="' + t.icon + '" alt=""/><span>' + t.label + "</span></button>";
      }).join("") +
      "</div>" +
      '<div class="v-counters"></div>' +
      '<div class="v-deck"></div>' +
      '<div class="v-actions-slot"></div>' +
      "</div></div>";
    el.querySelectorAll(".v-tab").forEach(function (t) {
      t.addEventListener("click", function () {
        var id = Number(t.getAttribute("data-pay"));
        if (id !== verifyTab) switchVerifyTab(el, id);
      });
    });
  }
  // the red pill under the tabs: measured from the live tab, then animated
  function positionIndicator(el, animate) {
    var rail = el.querySelector(".v-tabs");
    var ind = rail && rail.querySelector(".v-ind");
    var active = rail && rail.querySelector(".v-tab.active");
    if (!ind) return;
    if (!active) { ind.style.opacity = "0"; return; }
    if (!animate) ind.style.transition = "none";
    ind.style.opacity = "1";
    ind.style.width = active.offsetWidth + "px";
    ind.style.transform = "translateX(" + active.offsetLeft + "px)";
    if (!animate) {
      void ind.offsetWidth; // commit the jump before transitions come back
      ind.style.transition = "";
    }
  }
  function switchVerifyTab(el, id) {
    var dir = tabIndex(id) > tabIndex(verifyTab) ? 1 : -1;
    verifyTab = id;
    el.querySelectorAll(".v-tab").forEach(function (t) {
      t.classList.toggle("active", Number(t.getAttribute("data-pay")) === id);
    });
    positionIndicator(el, true);
    var deck = el.querySelector(".v-deck");
    var act = el.querySelector(".v-actions-slot");
    if (!deck) return;
    deck.classList.remove("slide-in-left", "slide-in-right", "deck-in");
    deck.classList.add(dir > 0 ? "slide-out-left" : "slide-out-right");
    if (act) act.style.opacity = "0";
    var turn = function () {
      if (verifyTab !== id) return;
      deck.classList.remove("slide-out-left", "slide-out-right");
      if (act) act.style.opacity = "1";
      if (verifyCache[id]) {
        paintVerify(el, "in", dir);
        return;
      }
      deck.innerHTML = '<div class="v-empty">Loading queue…</div>';
      deck.classList.add(dir > 0 ? "slide-in-right" : "slide-in-left");
      call("verify", { payId: id })
        .then(function (d) {
          verifyCache[id] = d;
          if (verifyTab !== id) return;
          paintVerify(el, "in", dir);
          positionIndicator(el, false);
        })
        .catch(function (e) {
          deck.classList.remove("slide-in-left", "slide-in-right");
          deck.innerHTML = '<div class="v-empty">' + esc(e.message) + "</div>";
        });
    };
    setTimeout(turn, 180);
  }
  function paintVerify(el, motion, dir) {
    var d = verifyCache[verifyTab];
    if (!d) return;
    var pending = d.pending || [];
    var tab = VERIFY_TABS[tabIndex(verifyTab)];
    var left = Math.round(pending.reduce(function (s, x) { return s + Number(x.amount || 0); }, 0) * 100) / 100;
    var counters = el.querySelector(".v-counters");
    if (counters)
      counters.innerHTML =
        '<div class="v-counter"><span class="vc-label">Left to verify</span><span class="vc-val">' + inr(left) + " <em>" + pending.length + "</em></span></div>" +
        '<div class="v-counter v-ok"><span class="vc-label">Accepted today</span><span class="vc-val">' + inr(d.acceptedToday.amount) + " <em>" + d.acceptedToday.count + "</em></span></div>" +
        '<div class="v-counter v-no"><span class="vc-label">Rejected today</span><span class="vc-val">' + inr(d.rejectedToday.amount) + " <em>" + d.rejectedToday.count + "</em></span></div>";
    var deck = el.querySelector(".v-deck");
    if (!deck) return;
    deck.innerHTML = pending.length
      ? pending.slice(0, 3).map(function (x, i) {
          return '<div class="v-card' + (i === 0 ? " front" : " back" + i) + '">' +
            '<div class="vcard-top"><img class="vcard-ico" src="' + tab.icon + '" alt=""/><span class="sub">requested ' + esc(x.addTime || "") + "</span></div>" +
            '<div class="vcard-row"><span>User ID</span><b class="mono">' + (x.uid ? esc(x.uid) : "—") + "</b></div>" +
            '<div class="vcard-row"><span>Mobile</span><b class="mono">' + esc(x.phone) + "</b></div>" +
            '<div class="vcard-row"><span>UTR ID</span><b class="mono">' + (x.utr ? esc(x.utr) : "—") + "</b></div>" +
            '<div class="vcard-row vcard-amt"><span>Amount requested</span><b>' + inr(x.amount) + "</b></div>" +
            "</div>";
        }).join("")
      : '<div class="v-empty">No pending ' + esc(tab.label) + " requests — queue is clear.</div>";
    var act = el.querySelector(".v-actions-slot");
    if (act)
      act.innerHTML = pending.length
        ? '<div class="v-actions">' +
          '<button class="btn btn-red v-btn" id="v-reject">Reject</button>' +
          '<button class="btn btn-green v-btn" id="v-approve">Approve</button>' +
          "</div>"
        : "";
    if (pending.length) {
      var front = pending[0];
      el.querySelector("#v-approve").addEventListener("click", function () { settleVerify(el, front, true); });
      el.querySelector("#v-reject").addEventListener("click", function () { settleVerify(el, front, false); });
    }
    if (motion === "in") {
      void deck.offsetWidth;
      deck.classList.add(dir > 0 ? "slide-in-right" : "slide-in-left");
      setTimeout(function () { deck.classList.remove("slide-in-left", "slide-in-right"); }, 340);
    } else if (motion === "after") {
      deck.classList.add("deck-in");
      setTimeout(function () { deck.classList.remove("deck-in"); }, 340);
    }
  }
  // Approve/Reject both open a remarks overlay first (optional); settling
  // slides the front card off and the next one rides in from behind.
  function settleVerify(el, front, approve) {
    modal(
      (approve ? "Approve" : "Reject") + " " + front.orderNo,
      "<div class='hint'>" +
      (approve
        ? "The order completes and " + inr(front.amount) + " is credited to " + front.phone + "."
        : "The order fails; the player sees it as rejected in their history.") +
      "</div>" +
      '<label class="field"><span>Remarks (optional)</span><textarea id="vr-remark" rows="3" maxlength="120" placeholder="shown after the order number in the player’s deposit history"></textarea></label>',
      '<button class="btn btn-mute btn-sm" data-close>Cancel</button>' +
      '<button class="btn ' + (approve ? "btn-green" : "btn-red") + ' btn-sm" id="vr-ok">' + (approve ? "Approve" : "Reject") + "</button>"
    );
    var okBtn = document.getElementById("vr-ok");
    okBtn.addEventListener("click", async function () {
      okBtn.disabled = true;
      okBtn.textContent = "Working…";
      try {
        var remarks = document.getElementById("vr-remark").value.trim();
        await call("deposits/set", { orderNo: front.orderNo, state: approve ? 1 : 2, remarks: remarks });
        closeModal();
        var card = el.querySelector(".v-card.front");
        if (card) card.classList.add(approve ? "out-right" : "out-left");
        toast((approve ? "Approved " : "Rejected ") + front.orderNo, "ok");
        setTimeout(async function () {
          if (state.page !== "verify") return;
          try {
            var d = await call("verify", { payId: verifyTab });
            if (state.page !== "verify") return;
            verifyCache[verifyTab] = d;
            paintVerify(el, "after");
          } catch (e) {}
        }, 320);
      } catch (e) {
        okBtn.disabled = false;
        okBtn.textContent = approve ? "Approve" : "Reject";
        toast(e.message, "err");
      }
    });
  }

  /* ---------- confirm withdraw (payout desk) ---------- */
  var PAY_TABS = [
    { id: "bank", label: "Bank" },
    { id: "upi", label: "UPI" },
    { id: "trc", label: "USDT-TRC" },
    { id: "bep", label: "USDT-BEP" }
  ];
  var payTab = "bank";
  var payCache = {};
  var paySeq = 0;
  function payTabIndex(id) {
    for (var i = 0; i < PAY_TABS.length; i++) if (PAY_TABS[i].id === id) return i;
    return 0;
  }
  async function pagePayout(el) {
    var seq = ++paySeq;
    buildPayShell(el);
    positionPayIndicator(el, false);
    var had = !!payCache[payTab];
    if (had) paintPay(el, null);
    else el.querySelector(".v-deck").innerHTML = '<div class="v-empty">Loading queue…</div>';
    try {
      var d = await call("confirmWithdraw", { channel: payTab });
      payCache[payTab] = d;
      if (seq !== paySeq) return;
      paintPay(el, had ? null : "in", 1);
      positionPayIndicator(el, false);
    } catch (e) {
      toast(e.message, "err");
    }
  }
  function buildPayShell(el) {
    el.innerHTML =
      '<div class="card verify-card"><div class="card-body">' +
      '<div class="v-tabs v-tabs-4"><span class="v-ind"></span>' +
      PAY_TABS.map(function (t) {
        return '<button class="v-tab' + (t.id === payTab ? " active" : "") + '" data-pay="' + t.id + '">' +
          "<span>" + t.label + "</span></button>";
      }).join("") +
      "</div>" +
      '<div class="v-counters"></div>' +
      '<div class="v-deck"></div>' +
      '<div class="v-actions-slot"></div>' +
      "</div></div>";
    el.querySelectorAll(".v-tab").forEach(function (t) {
      t.addEventListener("click", function () {
        var id = t.getAttribute("data-pay");
        if (id !== payTab) switchPayTab(el, id);
      });
    });
  }
  function positionPayIndicator(el, animate) {
    var rail = el.querySelector(".v-tabs");
    var ind = rail && rail.querySelector(".v-ind");
    var active = rail && rail.querySelector(".v-tab.active");
    if (!ind) return;
    if (!active) { ind.style.opacity = "0"; return; }
    if (!animate) ind.style.transition = "none";
    ind.style.opacity = "1";
    ind.style.width = active.offsetWidth + "px";
    ind.style.transform = "translateX(" + active.offsetLeft + "px)";
    if (!animate) {
      void ind.offsetWidth;
      ind.style.transition = "";
    }
  }
  function switchPayTab(el, id) {
    var dir = payTabIndex(id) > payTabIndex(payTab) ? 1 : -1;
    payTab = id;
    el.querySelectorAll(".v-tab").forEach(function (t) {
      t.classList.toggle("active", t.getAttribute("data-pay") === id);
    });
    positionPayIndicator(el, true);
    var deck = el.querySelector(".v-deck");
    var act = el.querySelector(".v-actions-slot");
    if (!deck) return;
    deck.classList.remove("slide-in-left", "slide-in-right", "deck-in");
    deck.classList.add(dir > 0 ? "slide-out-left" : "slide-out-right");
    if (act) act.style.opacity = "0";
    setTimeout(function () {
      if (payTab !== id) return;
      deck.classList.remove("slide-out-left", "slide-out-right");
      if (act) act.style.opacity = "1";
      if (payCache[id]) { paintPay(el, "in", dir); return; }
      deck.innerHTML = '<div class="v-empty">Loading queue…</div>';
      deck.classList.add(dir > 0 ? "slide-in-right" : "slide-in-left");
      call("confirmWithdraw", { channel: id })
        .then(function (d) {
          payCache[id] = d;
          if (payTab !== id) return;
          paintPay(el, "in", dir);
          positionPayIndicator(el, false);
        })
        .catch(function (e) {
          deck.classList.remove("slide-in-left", "slide-in-right");
          deck.innerHTML = '<div class="v-empty">' + esc(e.message) + "</div>";
        });
    }, 180);
  }
  function paintPay(el, motion, dir) {
    var d = payCache[payTab];
    if (!d) return;
    var pending = d.pending || [];
    var tab = PAY_TABS[payTabIndex(payTab)];
    var left = Math.round(pending.reduce(function (s, x) { return s + Number(x.amount || 0); }, 0) * 100) / 100;
    var counters = el.querySelector(".v-counters");
    if (counters)
      counters.innerHTML =
        '<div class="v-counter"><span class="vc-label">Left to pay</span><span class="vc-val">' + inr(left) + " <em>" + pending.length + "</em></span></div>" +
        '<div class="v-counter v-ok"><span class="vc-label">Paid today</span><span class="vc-val">' + inr(d.acceptedToday.amount) + " <em>" + d.acceptedToday.count + "</em></span></div>" +
        '<div class="v-counter v-no"><span class="vc-label">Rejected today</span><span class="vc-val">' + inr(d.rejectedToday.amount) + " <em>" + d.rejectedToday.count + "</em></span></div>";
    var deck = el.querySelector(".v-deck");
    if (!deck) return;
    deck.innerHTML = pending.length
      ? pending.slice(0, 3).map(function (x, i) {
          var addr = "";
          for (var k = 0; k < x.fields.length; k++)
            if (x.fields[k].label === "USDT address") addr = x.fields[k].value;
          return '<div class="v-card' + (i === 0 ? " front" : " back" + i) + '">' +
            '<div class="vcard-top"><span class="vchan">' + esc(tab.label) + '</span><span class="sub">requested ' + esc(x.addTime || "") + "</span></div>" +
            (x.hasAccount === false
              ? '<div class="v-warn">No saved payout account — the player must add one before this can be paid.</div>'
              : "") +
            '<div class="vcard-row"><span>User ID</span><b class="mono">' + (x.uid ? esc(x.uid) : "—") + "</b></div>" +
            '<div class="vcard-row"><span>Mobile</span><b class="mono">' + esc(x.phone) + "</b></div>" +
            '<div class="vcard-row"><span>Order</span><b class="mono">' + esc(x.orderNo) + "</b></div>" +
            x.fields.map(function (f) {
              if (f.tap === "alias") {
                // the alias itself stays behind the tap: the row only says
                // "USDT alias" and a View link, so the player's text is never
                // printed next to it
                var al = f.value || "";
                var tapAttrs = ' data-alias="' + esc(al) + '" data-addr="' + esc(addr) + '"';
                return '<div class="vcard-row alias-row"><span class="alias-tap"' + tapAttrs + ">" +
                  esc(f.label || "USDT alias") + "</span>" +
                  (al
                    ? '<b class="alias-open alias-tap"' + tapAttrs + ">View</b>"
                    : '<b class="alias-none">none saved</b>') +
                  "</div>";
              }
              if (!String(f.value == null ? "" : f.value).trim())
                return '<div class="vcard-row"><span>' + esc(f.label) + '</span><b class="mono v-miss">missing</b></div>';
              return '<div class="vcard-row"><span>' + esc(f.label) + "</span><b class='mono'>" + esc(f.value) + "</b></div>";
            }).join("") +
            '<div class="vcard-row vcard-amt"><span>Amount</span><b>' + inr(x.amount) + "</b></div>" +
            "</div>";
        }).join("")
      : '<div class="v-empty">No pending ' + esc(tab.label) + " payouts — queue is clear.</div>";
    var act = el.querySelector(".v-actions-slot");
    if (act)
      act.innerHTML = pending.length
        ? '<div class="v-actions">' +
          '<button class="btn btn-red v-btn" id="p-reject">Reject</button>' +
          '<button class="btn btn-green v-btn" id="p-approve">Mark paid</button>' +
          "</div>"
        : "";
    el.querySelectorAll(".alias-tap").forEach(function (b) {
      b.addEventListener("click", function () {
        modal(
          "USDT alias",
          "<div class='hint'>The alias this player saved for the payout address.</div>" +
          "<div class='chooser-result'><div class='mono chooser-val'>" + esc(b.getAttribute("data-alias") || "no alias") + "</div>" +
          "<div class='chooser-alt'>Address <b class='mono'>" + esc(b.getAttribute("data-addr") || "") + "</b></div></div>",
          '<button class="btn btn-mute btn-sm" data-close>Close</button>'
        );
      });
    });
    if (pending.length) {
      var front = pending[0];
      el.querySelector("#p-approve").addEventListener("click", function () { settlePayout(el, front, true); });
      el.querySelector("#p-reject").addEventListener("click", function () { settlePayout(el, front, false); });
    }
    if (motion === "in") {
      void deck.offsetWidth;
      deck.classList.add(dir > 0 ? "slide-in-right" : "slide-in-left");
      setTimeout(function () { deck.classList.remove("slide-in-left", "slide-in-right"); }, 340);
    } else if (motion === "after") {
      deck.classList.add("deck-in");
      setTimeout(function () { deck.classList.remove("deck-in"); }, 340);
    }
  }
  function settlePayout(el, front, approve) {
    // a payout can only be sent somewhere the details exist: if the saved card
    // is missing its IFSC (or UPI id), say so in the confirmation instead of
    // letting the money leave for an account nobody can read
    var holes = (front.fields || []).filter(function (f) {
      return !String(f.value == null ? "" : f.value).trim();
    }).map(function (f) { return f.label; });
    var warnHtml = approve && holes.length
      ? '<div class="v-warn">This account is missing ' + esc(holes.join(", ")) +
        ". Check with the player before paying.</div>"
      : "";
    modal(
      (approve ? "Mark paid · " : "Reject · ") + front.orderNo,
      warnHtml + "<div class='hint'>" +
      (approve
        ? inr(front.amount) + " leaves the platform for " + front.phone + ". UPI payouts land on Completed instantly."
        : inr(front.amount) + " is refunded to the player's wallet.") +
      "</div>" +
      '<label class="field"><span>Remarks (optional)</span><textarea id="pr-remark" rows="3" maxlength="120" placeholder="shown next to the order in Withdraw History"></textarea></label>',
      '<button class="btn btn-mute btn-sm" data-close>Cancel</button>' +
      '<button class="btn ' + (approve ? "btn-green" : "btn-red") + ' btn-sm" id="pr-ok">' + (approve ? "Mark paid" : "Reject") + "</button>"
    );
    var okBtn = document.getElementById("pr-ok");
    okBtn.addEventListener("click", async function () {
      okBtn.disabled = true;
      okBtn.textContent = "Working…";
      try {
        var remarks = document.getElementById("pr-remark").value.trim();
        await call("withdrawals/set", { orderNo: front.orderNo, state: approve ? 1 : 2, remarks: remarks });
        closeModal();
        var card = el.querySelector(".v-card.front");
        if (card) card.classList.add(approve ? "out-right" : "out-left");
        toast((approve ? "Marked paid: " : "Rejected: ") + front.orderNo, "ok");
        setTimeout(async function () {
          if (state.page !== "pay") return;
          try {
            var d = await call("confirmWithdraw", { channel: payTab });
            if (state.page !== "pay") return;
            payCache[payTab] = d;
            paintPay(el, "after");
          } catch (e) {}
        }, 320);
      } catch (e) {
        okBtn.disabled = false;
        okBtn.textContent = approve ? "Mark paid" : "Reject";
        toast(e.message, "err");
      }
    });
  }

  /* ---------- bet history ---------- */
  var GAMES = ["WinGo_30S", "WinGo_1M", "K3_1M", "D5_1M", "MotoRace_1M", "TrxWinGo_1M", "Bingo18_1M", "4D", "dice", "chicken"];
  var betQ = { page: 1, kind: "all", res: "all", q: "", game: "" };
  async function pageBets(el) {
    var d = await call("bets", betQ);
    var pages = Math.max(1, Math.ceil(d.total / 30));
    var opt = function (v, label, cur) { return "<option value='" + v + "' " + (cur === v ? "selected" : "") + ">" + label + "</option>"; };
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Bet history</span><div class="toolbar">' +
      '<select class="filter" id="b-kind">' + opt("all", "All games", betQ.kind) + opt("lottery", "Lottery", betQ.kind) + opt("mini", "Mini games", betQ.kind) + "</select>" +
      '<select class="filter" id="b-res">' + opt("all", "All results", betQ.res) + opt("win", "Win", betQ.res) + opt("loss", "Loss", betQ.res) + opt("open", "Open", betQ.res) + "</select>" +
      '<select class="filter" id="b-game">' + opt("", "All games", betQ.game) + GAMES.map(function (g) { return opt(g, g, betQ.game); }).join("") + "</select>" +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="b-search" placeholder="Phone…" value="' + esc(betQ.q) + '"/></div>' +
      "</div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Time (IST)</th><th>Game</th><th>Phone</th><th>Issue</th><th>Bet</th><th class='num'>Stake</th><th>Result</th><th>Outcome</th>" +
      "</tr></thead><tbody>" +
      (d.list.length ? d.list.map(function (x) {
        var outcome;
        if (x.open) outcome = '<span class="pill pill-amber">open</span>';
        else if (x.win) outcome = '<span class="pill pill-green">+' + inr(x.profit) + "</span>";
        else outcome = '<span class="pill pill-red">-' + inr(Math.abs(x.profit)) + "</span>";
        return "<tr>" +
          "<td class='mono'>" + esc(x.time || "—") + "</td>" +
          "<td>" + esc(x.game) + (x.kind === "mini" ? '<span class="sub">mini</span>' : "") + "</td>" +
          "<td class='mono'>" + esc(x.phone) + "</td>" +
          "<td class='mono'>" + esc(x.issue || "—") + "</td>" +
          "<td>" + esc(x.bet || "—") + "</td>" +
          "<td class='num'><b>" + inr(x.stake) + "</b></td>" +
          "<td class='mono'>" + esc(x.result || "—") + "</td>" +
          "<td>" + outcome + "</td></tr>";
      }).join("") : '<tr><td colspan="8"><div class="empty">No bets match</div></td></tr>') +
      "</tbody></table></div>" +
      pager(d.total, betQ.page, pages, "bets") +
      "</div>";
    var apply = function () {
      betQ.kind = el.querySelector("#b-kind").value;
      betQ.res = el.querySelector("#b-res").value;
      betQ.game = el.querySelector("#b-game").value;
      betQ.q = el.querySelector("#b-search").value.trim();
      betQ.page = 1;
      render("bets", document.getElementById("page-content"));
    };
    var bTimer = null;
    el.querySelector("#b-search").addEventListener("input", function () {
      if (bTimer) clearTimeout(bTimer);
      bTimer = setTimeout(apply, 240);
    });
    el.querySelector("#b-search").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { if (bTimer) clearTimeout(bTimer); apply(); }
    });
    el.querySelectorAll(".filter").forEach(function (s) { s.addEventListener("change", apply); });
    bindPager(el, betQ, pages);
  }

  /* ---------- custom result: WinGo + K3, live number book, suggestion, override ---------- */
  // One board read paints both games at once; switching a game or a duration is
  // pure DOM. The book under each round is the money players put on every number
  // (and on colour / size / parity), the suggestion is the number carrying the
  // least, and the change button writes that outcome for settlement to pay on.
  var crState = { board: null, at: 0, skew: 0, game: "WinGo", durs: {}, busy: false };
  var crTimer = null;
  var crHost = null;
  var CR_GAMES = { WinGo: 1, K3: 1 };

  function crSlot(r) { return r.code + "|" + r.issue; }
  function crFmtLeft(ms) {
    if (!(ms > 0)) return "00:00";
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s -= m * 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function crGroups() {
    return (crState.board ? crState.board.groups : []).filter(function (g) { return CR_GAMES[g.key]; });
  }
  function crPct(p) {
    if (!(p > 0)) return "0%";
    return (p >= 10 ? Math.round(p) : p.toFixed(1)) + "%";
  }
  function crChip(g) {
    return "<button type='button' class='cr-game" + (g.key === crState.game ? " on" : "") + "' data-g='" + esc(g.key) + "'>" +
      "<span class='cr-game-name'>" + esc(g.name) + "</span>" +
      "<span class='cr-game-meta'>" + (g.players ? g.players + " playing" : "idle") + "</span></button>";
  }
  // ---------------- a drawn number's colour / size / parity ----------------
  function crColorsOf(n) {
    n = Number(n);
    if (n === 0) return ["red", "violet"];
    if (n === 5) return ["green", "violet"];
    return n % 2 === 1 ? ["green"] : ["red"];
  }
  function crDotClass(n) {
    n = Number(n);
    if (n === 0) return "rv";
    if (n === 5) return "gv";
    return n % 2 === 1 ? "g" : "r";
  }
  function crBallHtml(d) {
    var n = Number(d);
    var cls = n === 0 ? "cr-red cr-violet" : n === 5 ? "cr-green cr-violet" : n % 2 ? "cr-green" : "cr-red";
    return "<div class='cr-ball " + cls + "'>" + n + "</div>";
  }
  function crNumTags(d) {
    var n = Number(d);
    var cols = crColorsOf(n).map(function (c) { return "<span class='pill cr-pill-" + c + "'>" + c.toUpperCase() + "</span>"; }).join("");
    return "<span class='pill " + (n >= 5 ? "pill-green" : "pill-red") + "'>" + (n >= 5 ? "BIG" : "SMALL") + "</span>" +
      "<span class='pill pill-amber'>" + (n % 2 ? "ODD" : "EVEN") + "</span>" + cols;
  }
  function crDiceHtml(digits) {
    return "<div class='cr-dice'>" + (digits || []).map(function (x) { return "<span class='cr-die'>" + Number(x) + "</span>"; }).join("") + "</div>";
  }
  function crSumTags(sum) {
    sum = Number(sum);
    return "<span class='pill pill-blue'>SUM " + sum + "</span>" +
      "<span class='pill " + (sum >= 11 ? "pill-green" : "pill-red") + "'>" + (sum >= 11 ? "BIG" : "SMALL") + "</span>" +
      "<span class='pill pill-amber'>" + (sum % 2 ? "ODD" : "EVEN") + "</span>";
  }
  function crOutcome(key, d) {
    var digits = (d && d.digits ? d.digits : []).map(Number);
    if (key === "K3") {
      var sum = digits.reduce(function (a, b) { return a + b; }, 0);
      return crDiceHtml(digits) + "<div class='cr-tags'>" + crSumTags(sum) + "</div>";
    }
    return crBallHtml(digits[0]) + "<div class='cr-tags'>" + crNumTags(digits[0]) + "</div>";
  }
  function crStatsHtml(r) {
    return "<div class='cr-stat'><span>Players</span><b>" + r.players + "</b></div>" +
      "<div class='cr-stat'><span>Bets</span><b>" + r.bets + "</b></div>" +
      "<div class='cr-stat'><span>Stake</span><b>" + inr(r.stake) + "</b></div>";
  }
  // ---------------- the book: what money is on what ----------------
  function crAgg(r, t) {
    var o = { amount: {}, bets: {}, total: 0, count: 0 };
    (r.votes || []).forEach(function (v) {
      if (String(v.t) !== t) return;
      var k = String(v.b == null ? "" : v.b).toLowerCase();
      o.amount[k] = (o.amount[k] || 0) + Number(v.s || 0);
      o.bets[k] = (o.bets[k] || 0) + Number(v.n || 0);
      o.total += Number(v.s || 0);
      o.count += Number(v.n || 0);
    });
    return o;
  }
  function crBookRows(key, r) {
    if (key === "K3") {
      var s = crAgg(r, "SumNum"), rows = [];
      for (var n = 3; n <= 18; n++) rows.push({ label: String(n), dot: "", amount: s.amount[String(n)] || 0, bets: s.bets[String(n)] || 0 });
      return { rows: rows, total: s.total, count: s.count };
    }
    var a = crAgg(r, "Num"), rows2 = [];
    for (var d = 0; d <= 9; d++) rows2.push({ label: String(d), dot: crDotClass(d), amount: a.amount[String(d)] || 0, bets: a.bets[String(d)] || 0 });
    return { rows: rows2, total: a.total, count: a.count };
  }
  // the number the house would rather see: own money + its colour + a fifth of
  // its size and parity market (each of those covers five numbers)
  function crLeast(key, r) {
    var votes = r.votes || [];
    var total = 0;
    votes.forEach(function (v) { total += Number(v.s || 0); });
    if (!total) return null;
    if (key === "K3") {
      var sums = crAgg(r, "SumNum"), size = crAgg(r, "SumBigSmall"), par = crAgg(r, "SumOddEven");
      // a sum that only lands on a triple also pays the combo tickets, so it is
      // never a cheap outcome while any combo money is on the round
      var combos = crOther(r, key).stake;
      var best2 = null;
      for (var n = 3; n <= 18; n++) {
        var sizeM = size.amount[n >= 11 ? "big" : "small"] || 0;
        var parM = par.amount[n % 2 ? "odd" : "even"] || 0;
        var dice = crTripleFor(n);
        // a repeated die pays the 2-same tickets, a triple also pays any-triple
        var repeat = dice[0] === dice[1] || dice[1] === dice[2] || dice[0] === dice[2];
        var triple = dice[0] === dice[1] && dice[1] === dice[2];
        var cost2 = (sums.amount[String(n)] || 0) + sizeM / 8 + parM / 9 + (repeat ? combos : 0);
        if (!best2 || cost2 < best2.cost)
          best2 = { value: String(n), cost: cost2, own: sums.amount[String(n)] || 0, sizeMoney: sizeM, parMoney: parM, dice: dice, triple: triple, combos: repeat ? combos : 0 };
      }
      return best2;
    }
    var num = crAgg(r, "Num"), col = crAgg(r, "Color"), sz = crAgg(r, "BigSmall"), pr = crAgg(r, "OddEven");
    var best = null;
    for (var d = 0; d <= 9; d++) {
      var cols = crColorsOf(d), colMoney = 0;
      cols.forEach(function (c) { colMoney += col.amount[c] || 0; });
      var sizeMoney = sz.amount[d >= 5 ? "big" : "small"] || 0;
      var parMoney = pr.amount[d % 2 ? "odd" : "even"] || 0;
      var cost = (num.amount[String(d)] || 0) + colMoney + sizeMoney / 5 + parMoney / 5;
      if (!best || cost < best.cost)
        best = { value: String(d), cost: cost, own: num.amount[String(d)] || 0, colMoney: colMoney, sizeMoney: sizeMoney, parMoney: parMoney, colors: cols };
    }
    return best;
  }
  // a triple that adds up to the sum; distinct dice first, triples only when forced
  function crTripleFor(sum) {
    var best = null, bestScore = 99;
    for (var a = 1; a <= 6; a++) {
      for (var b = 1; b <= 6; b++) {
        var c = sum - a - b;
        if (c < 1 || c > 6) continue;
        var score = (a === b ? 1 : 0) + (b === c ? 1 : 0) + (a === c ? 1 : 0);
        if (score < bestScore) { bestScore = score; best = [a, b, c]; }
      }
    }
    return best || [1, 1, 1];
  }
  function crBookHtml(key, r) {
    var b = crBookRows(key, r);
    var least = crLeast(key, r);
    var rows = b.rows.map(function (x) {
      var p = b.total ? (x.amount / b.total) * 100 : 0;
      var isLeast = least && b.total > 0 && least.value === x.label;
      return "<tr class='" + (isLeast ? "least" : "") + (x.amount ? "" : " zero") + "'>" +
        "<td class='cr-td-n'>" + (x.dot ? "<i class='cr-cdot " + x.dot + "'></i>" : "") + "<b>" + x.label + "</b>" + (isLeast ? "<span class='cr-tag'>least</span>" : "") + "</td>" +
        "<td class='num'>" + x.bets + "</td>" +
        "<td class='num'>" + inr(x.amount) + "</td>" +
        "<td class='bar'><i style='width:" + p.toFixed(1) + "%'></i></td></tr>";
    }).join("");
    return "<div class='cr-book-head'><span>" + (key === "K3" ? "SUM BOOK 3–18" : "NUMBER BOOK 0–9") + "</span>" +
      "<b>" + inr(b.total) + " · " + b.count + " bet" + (b.count === 1 ? "" : "s") + "</b></div>" +
      "<table class='cr-tbl'><thead><tr><th>" + (key === "K3" ? "Sum" : "Number") + "</th><th class='num'>Bets</th><th class='num'>Bet amount</th><th></th></tr></thead><tbody>" + rows + "</tbody></table>";
  }
  function crMktRows(key, r) {
    var defs = key === "K3"
      ? [["Size", "big", "SumBigSmall", "Big"], ["Size", "small", "SumBigSmall", "Small"],
         ["Parity", "odd", "SumOddEven", "Odd"], ["Parity", "even", "SumOddEven", "Even"]]
      : [["Colour", "red", "Color", "Red"], ["Colour", "green", "Color", "Green"], ["Colour", "violet", "Color", "Violet"],
         ["Size", "big", "BigSmall", "Big"], ["Size", "small", "BigSmall", "Small"],
         ["Parity", "odd", "OddEven", "Odd"], ["Parity", "even", "OddEven", "Even"]];
    var agg = {};
    defs.forEach(function (d) { agg[d[2]] = agg[d[2]] || crAgg(r, d[2]); });
    return defs.map(function (d) {
      var a = agg[d[2]];
      return { group: d[0], label: d[3], bets: a.bets[d[1]] || 0, amount: a.amount[d[1]] || 0, total: a.total };
    });
  }
  function crOther(r, key) {
    var known = key === "K3"
      ? { SumNum: 1, SumBigSmall: 1, SumOddEven: 1 }
      : { Num: 1, Color: 1, BigSmall: 1, OddEven: 1 };
    var stake = 0, bets = 0;
    (r.votes || []).forEach(function (v) {
      if (known[String(v.t)]) return;
      stake += Number(v.s || 0);
      bets += Number(v.n || 0);
    });
    return { stake: stake, bets: bets };
  }
  function crMktsHtml(key, r) {
    var rows = crMktRows(key, r);
    var body = rows.map(function (x) {
      return "<tr><td class='cr-mk'>" + x.group + "</td><td>" + x.label + "</td>" +
        "<td class='num'>" + x.bets + "</td>" +
        "<td class='num'>" + inr(x.amount) + "</td></tr>";
    }).join("");
    var other = crOther(r, key);
    var extra = (other.stake || other.bets)
      ? "<div class='cr-other'>combos · same / different / near: <b>" + inr(other.stake) + "</b> · " + other.bets + " bet" + (other.bets === 1 ? "" : "s") + "</div>"
      : "";
    return "<div class='cr-book-head'><span>" + (key === "K3" ? "SIZE · PARITY" : "COLOUR · SIZE · PARITY") + "</span></div>" +
      "<table class='cr-tbl cr-tbl-sm'><thead><tr><th>Market</th><th>Option</th><th class='num'>Bets</th><th class='num'>Bet amount</th></tr></thead><tbody>" + body + "</tbody></table>" + extra;
  }
  function crRecHtml(key, r) {
    var rec = crLeast(key, r);
    if (!rec) return "<div class='cr-rec-empty'>No open bets on this round yet — the suggestion appears the moment players bet.</div>";
    var body, applyVal, cta;
    if (key === "K3") {
      var d3 = rec.dice || [1, 1, 1];
      var triple = d3[0] === d3[1] && d3[1] === d3[2];
      applyVal = d3.join(",");
      cta = "sum " + rec.value;
      body = "<div class='cr-rec-row'><div class='cr-rec-ball'>" + crDiceHtml(d3) + "</div>" +
        "<div class='cr-rec-txt'><div class='cr-rec-num'>SUM " + rec.value + "</div>" +
        "<div class='cr-rec-sub'>least money riding on it</div>" +
        "<div class='cr-rec-chips'><span class='pill " + (Number(rec.value) >= 11 ? "pill-green" : "pill-red") + "'>" + (Number(rec.value) >= 11 ? "BIG" : "SMALL") + "</span>" +
        "<span class='pill pill-amber'>" + (Number(rec.value) % 2 ? "ODD" : "EVEN") + "</span>" +
        (triple ? "<span class='pill pill-red'>TRIPLE</span>" : "") + "</div></div></div>" +
        "<div class='cr-rec-why'>on it <b>" + inr(rec.own) + "</b> · size <b>" + inr(rec.sizeMoney) + "</b> · parity <b>" + inr(rec.parMoney) + "</b>" +
        (rec.combos ? " · combos <b>" + inr(rec.combos) + "</b>" : "") + "</div>";
    } else {
      applyVal = rec.value;
      cta = rec.value;
      body = "<div class='cr-rec-row'><div class='cr-rec-ball'>" + crBallHtml(rec.value) + "</div>" +
        "<div class='cr-rec-txt'><div class='cr-rec-num'>" + rec.value + "</div>" +
        "<div class='cr-rec-sub'>least money riding on it</div>" +
        "<div class='cr-rec-chips'>" + crNumTags(Number(rec.value)) + "</div></div></div>" +
        "<div class='cr-rec-why'>on it <b>" + inr(rec.own) + "</b> · colour <b>" + inr(rec.colMoney) + "</b> · size <b>" + inr(rec.sizeMoney) + "</b> · parity <b>" + inr(rec.parMoney) + "</b></div>";
    }
    return "<div class='cr-rec-head'><span>SUGGESTION</span><span class='cr-rec-tag'>least chosen</span></div>" + body +
      "<button type='button' class='btn btn-blue btn-sm cr-apply' data-apply='" + esc(applyVal) + "'>Change outcome to " + esc(cta) + "</button>";
  }
  // ---------------- manual editor ----------------
  function crPad(d) {
    d = Number(d);
    return "<div class='cr-pad'>" + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) {
      return "<button type='button' class='cr-pick" + (n === d ? " on" : "") + "' data-val='" + n + "'>" +
        "<i class='cr-cdot " + crDotClass(n) + "'></i>" + n + "</button>";
    }).join("") + "</div>";
  }
  function crDicePreviewHtml(digits) {
    digits = (digits || []).map(Number);
    var sum = digits.reduce(function (a, b) { return a + b; }, 0);
    return crDiceHtml(digits) + "<div class='cr-tags'>" + crSumTags(sum) + "</div>";
  }
  function crDiceSel(digits) {
    digits = (digits || []).map(Number);
    return "<div class='cr-prev'>" + crDicePreviewHtml(digits) + "</div>" +
      "<div class='cr-pad'>" + [0, 1, 2].map(function (i) {
        return "<select class='cr-sel' data-i='" + i + "'>" + [1, 2, 3, 4, 5, 6].map(function (n) {
          return "<option value='" + n + "'" + (digits[i] === n ? " selected" : "") + ">" + n + "</option>";
        }).join("") + "</select>";
      }).join("") + "</div>";
  }
  function crEditor(key, r) {
    var body = key === "K3" ? crDiceSel(r.draw.digits) : crPad(r.draw.digits[0]);
    return "<div class='cr-edit'>" +
      "<div class='cr-edit-head'><span class='cr-edit-title'>" + (key === "K3" ? "Or pick the dice" : "Or pick the number") + "</span></div>" +
      body +
      "<div class='cr-actions'>" +
      "<button type='button' class='btn btn-mute btn-sm cr-save'>Save outcome</button>" +
      "<button type='button' class='btn btn-ghost btn-sm cr-reset'" + (r.override ? "" : " hidden") + ">Reset</button>" +
      "</div></div>";
  }
  function crSel(key, r) {
    var d = (r.draw && r.draw.digits ? r.draw.digits : []).map(Number);
    return key === "K3" ? d.join(",") : String(d[0] == null ? "" : d[0]);
  }
  function crRound(g, r) {
    var key = g.key;
    return "<article class='cr-round' data-code='" + esc(r.code) + "' data-issue='" + esc(r.issue) + "' data-end='" + r.endAt + "' data-sel='" + esc(crSel(key, r)) + "'>" +
      "<div class='cr-round-head'>" +
      "<div class='cr-rh-left'><div class='cr-kicker'>ROUND " + esc(r.issue) + "</div>" +
      "<div class='cr-time'>draws in <b class='cr-left'>--:--</b></div></div>" +
      "<div class='cr-rh-right'><span class='cr-natural'>natural <b>" + esc(r.natural.premium || "—") + "</b></span>" +
      "<span class='cr-flags'>" + (r.override ? "<span class='pill pill-red'>CUSTOM</span>" : "<span class='pill pill-green'>NATURAL</span>") + "</span></div></div>" +
      "<div class='cr-main'>" +
      "<div class='cr-left-col'>" +
      "<div class='cr-outcome-row'><div class='cr-out'>" + crOutcome(key, r.draw) + "</div>" +
      "<div class='cr-stats'>" + crStatsHtml(r) + "</div></div>" +
      "<div class='cr-book'>" + crBookHtml(key, r) + "</div>" +
      "<div class='cr-mkts'>" + crMktsHtml(key, r) + "</div>" +
      "</div>" +
      "<div class='cr-right-col'>" +
      "<div class='cr-rec'>" + crRecHtml(key, r) + "</div>" +
      crEditor(key, r) +
      "</div>" +
      "</div></article>";
  }
  function crSection(g) {
    var want = crState.durs[g.key];
    var active = want ? g.rounds.filter(function (r) { return r.duration === want; })[0] : null;
    if (!active) active = g.rounds[0] || { code: "", issue: "" };
    var activeSlot = crSlot(active);
    var tabs = g.rounds.map(function (r) {
      return "<button type='button' class='cr-dur" + (crSlot(r) === activeSlot ? " active" : "") + "' data-dur='" + esc(r.duration) + "' data-slot='" + esc(crSlot(r)) + "'>" + esc(r.duration) + "</button>";
    }).join("");
    var slots = g.rounds.map(function (r) {
      return "<div class='cr-slot' data-slot='" + esc(crSlot(r)) + "'" + (crSlot(r) === activeSlot ? "" : " hidden") + ">" + crRound(g, r) + "</div>";
    }).join("");
    return "<section class='cr-sec' data-sec='" + esc(g.key) + "'" + (g.key === crState.game ? "" : " hidden") + ">" +
      "<div class='cr-sec-head'>" +
      "<span class='cr-sec-name'>" + esc(g.name) + "</span>" +
      "<span class='cr-sec-meta'>" + g.players + " playing · " + inr(g.stake) + " staked</span>" +
      "<div class='cr-durs'>" + tabs + "</div></div>" +
      slots +
      "</section>";
  }
  // ---------------- saving / resetting an outcome ----------------
  function crFindRound(art) {
    var sec = art.closest(".cr-sec");
    if (!sec || !crState.board) return null;
    var key = sec.getAttribute("data-sec");
    var g = crState.board.groups.filter(function (x) { return x.key === key; })[0];
    if (!g) return null;
    var code = art.getAttribute("data-code"), issue = art.getAttribute("data-issue");
    var r = g.rounds.filter(function (x) { return x.code === code && x.issue === issue; })[0];
    return r ? { key: key, r: r } : null;
  }
  function crSelOf(art) {
    var v = art.getAttribute("data-sel");
    if (v != null && v !== "") return v;
    var on = art.querySelector(".cr-pick.on");
    return on ? on.getAttribute("data-val") : "";
  }
  function crLocalDraw(key, sel, r) {
    if (key === "K3") {
      var d3 = String(sel).split(",").map(Number);
      return { number: "", premium: d3.join(","), color: "", sum: d3.reduce(function (a, b) { return a + b; }, 0), digits: d3 };
    }
    var n = Number(sel);
    return { number: String(n), premium: String(n), color: crColorsOf(n).join(","), sum: n, digits: [n] };
  }
  function crFlush(art, key, r) {
    crSetHtml(art.querySelector(".cr-out"), crOutcome(key, r.draw));
    crSetHtml(art.querySelector(".cr-flags"), r.override ? "<span class='pill pill-red'>CUSTOM</span>" : "<span class='pill pill-green'>NATURAL</span>");
    var reset = art.querySelector(".cr-reset");
    if (reset) reset.hidden = !r.override;
  }
  function crSyncEditor(art, key, r) {
    var d = (r.draw && r.draw.digits ? r.draw.digits : []).map(Number);
    if (key === "K3") {
      art.querySelectorAll(".cr-sel").forEach(function (s, i) { if (d[i] != null) s.value = String(d[i]); });
      var prev = art.querySelector(".cr-prev");
      if (prev) prev.innerHTML = crDicePreviewHtml(d);
      art.setAttribute("data-sel", d.join(","));
    } else {
      art.querySelectorAll(".cr-pick").forEach(function (b) { b.classList.toggle("on", Number(b.getAttribute("data-val")) === d[0]); });
      art.setAttribute("data-sel", String(d[0] == null ? "" : d[0]));
    }
  }
  async function crSave(art, clear) {
    var hit = crFindRound(art);
    if (!hit) return;
    var key = hit.key, r = hit.r;
    var sel = clear ? "" : crSelOf(art);
    if (!clear) {
      if (!sel) { toast("Pick an outcome first", "err"); return; }
      if (key === "WinGo" && !/^\d$/.test(String(sel))) { toast("Pick one number 0–9", "err"); return; }
      if (key === "K3" && !/^[1-6],[1-6],[1-6]$/.test(String(sel))) { toast("Pick all three dice", "err"); return; }
    }
    var before = { override: r.override, draw: r.draw };
    // paint the decision at once, then let the server confirm it
    r.override = clear ? "" : String(sel);
    r.draw = clear ? r.natural : crLocalDraw(key, sel, r);
    crFlush(art, key, r);
    art.classList.add("cr-saving");
    try {
      var res = await call("lottery/override", { game: r.code, issue: r.issue, result: clear ? "" : String(sel) });
      if (res && res.draw) r.draw = res.draw;
      crFlush(art, key, r);
      toast(clear ? "Back on the natural draw" : "Outcome set to " + (res && res.draw ? res.draw.premium : sel), "ok");
    } catch (ex) {
      r.override = before.override;
      r.draw = before.draw;
      crFlush(art, key, r);
      toast(ex.message, "err");
    }
    art.classList.remove("cr-saving");
    art.__savedAt = Date.now();
    crSyncEditor(art, key, r);
  }
  function crSelect(art, key, val) {
    art.setAttribute("data-sel", String(val));
    if (key === "K3") {
      var parts = String(val).split(",");
      art.querySelectorAll(".cr-sel").forEach(function (s, i) { if (parts[i] != null) s.value = String(parts[i]); });
      var prev = art.querySelector(".cr-prev");
      if (prev) prev.innerHTML = crDicePreviewHtml(parts.map(Number));
    } else {
      art.querySelectorAll(".cr-pick").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-val") === String(val)); });
    }
  }
  // ---------------- refresh without losing the operator's pick ----------------
  function crSetHtml(el, html) {
    if (!el || el.__h === html) return;
    el.__h = html;
    el.innerHTML = html;
  }
  function crPatchRound(art, g, r) {
    // a save just landed here: a board read already in flight may carry the old
    // override, so keep the operator's latest decision on screen
    if (art.__savedAt && Date.now() - art.__savedAt < 3000) return;
    art.setAttribute("data-end", r.endAt);
    crSetHtml(art.querySelector(".cr-out"), crOutcome(g.key, r.draw));
    crSetHtml(art.querySelector(".cr-flags"), r.override ? "<span class='pill pill-red'>CUSTOM</span>" : "<span class='pill pill-green'>NATURAL</span>");
    crSetHtml(art.querySelector(".cr-stats"), crStatsHtml(r));
    crSetHtml(art.querySelector(".cr-book"), crBookHtml(g.key, r));
    crSetHtml(art.querySelector(".cr-mkts"), crMktsHtml(g.key, r));
    crSetHtml(art.querySelector(".cr-rec"), crRecHtml(g.key, r));
    var nat = art.querySelector(".cr-natural b");
    if (nat) nat.textContent = r.natural.premium || "—";
    var reset = art.querySelector(".cr-reset");
    if (reset) reset.hidden = !r.override;
  }
  // Auto-lowest and Custom Result are mutually exclusive: the engine already
  // refuses an override while auto-lowest is on, and this paints the whole page
  // with the reason instead of a board whose save buttons would fail.
  function crAutoOverlay() {
    return '<div class="cr-lock">' +
      '<div class="cr-lock-in">' +
      '<span class="pill pill-amber">AUTO-LOWEST IS ON</span>' +
      '<h2>Custom Result is locked</h2>' +
      "<p>Every round is settling on the outcome that pays the least money. Picking a result by hand would fight that rule, so the board is closed while Auto-lowest is on.</p>" +
      "<p class='hint'>Rounds already drawn keep the result they paid on. Turn Auto-lowest off to choose round outcomes again.</p>" +
      '<div class="cr-lock-actions">' +
      '<button class="btn btn-primary" id="cr-unlock">Turn off Auto-lowest</button>' +
      '<button class="btn btn-mute" id="cr-goset">Open Settings</button>' +
      "</div></div></div>";
  }
  function crWireLock(el) {
    var off = document.getElementById("cr-unlock");
    if (off) off.addEventListener("click", function () {
      if (!confirm("Turn Auto-lowest off and unlock Custom Result?")) return;
      off.disabled = true;
      call("settings/set", { auto_lowest: false })
        .then(function () {
          toast("Auto-lowest off — Custom Result unlocked", "ok");
          crState.board = null;
          crState.at = 0;
          if (crTimer) { clearInterval(crTimer); crTimer = null; }
          pageRequests(el);
        })
        .catch(function (e) { off.disabled = false; toast(e.message, "err"); });
    });
    var go = document.getElementById("cr-goset");
    if (go) go.addEventListener("click", function () { setPage("settings"); });
  }
  function crPaintLock() {
    if (!crHost) return;
    crHost.innerHTML = crAutoOverlay();
    crWireLock(crHost);
    if (crTimer) { clearInterval(crTimer); crTimer = null; }
  }
  function crApplyBoard(b) {
    crState.board = b;
    crState.at = Date.now();
    crState.skew = Number(b.now) - Date.now();
    if (b && b.autoLowest) { crPaintLock(); return; }
    var chips = document.getElementById("cr-games");
    if (chips) crSetHtml(chips, crGroups().map(crChip).join(""));
    var host = document.getElementById("cr-sections");
    if (!host) return;
    crGroups().forEach(function (g) {
      var sec = host.querySelector(".cr-sec[data-sec='" + g.key + "']");
      if (!sec) { host.insertAdjacentHTML("beforeend", crSection(g)); return; }
      crSetHtml(sec.querySelector(".cr-sec-meta"), g.players + " playing · " + inr(g.stake) + " staked");
      var slots = Array.prototype.slice.call(sec.querySelectorAll(".cr-slot"));
      var same = slots.length === g.rounds.length && g.rounds.every(function (r, i) {
        return slots[i].getAttribute("data-slot") === crSlot(r);
      });
      if (!same) {
        // a new issue opened: rebuild this game only, on the same duration
        var tab = sec.querySelector(".cr-dur.active");
        if (tab) crState.durs[g.key] = tab.getAttribute("data-dur");
        var box = document.createElement("div");
        box.innerHTML = crSection(g);
        sec.parentNode.replaceChild(box.firstChild, sec);
        return;
      }
      g.rounds.forEach(function (r, i) {
        var art = slots[i].querySelector(".cr-round");
        if (art) crPatchRound(art, g, r);
      });
    });
  }
  async function crLoadFresh() {
    try {
      crApplyBoard(await callFresh("lottery/board", {}));
    } catch (e) {
      crState.at = Date.now();
      throw e;
    }
  }
  function crTick(el) {
    if (!crState.board || state.page !== "requests") return;
    var now = Date.now() + crState.skew;
    var due = false;
    el.querySelectorAll(".cr-round").forEach(function (art) {
      var end = Number(art.getAttribute("data-end")) || 0;
      var left = end - now;
      var out = art.querySelector(".cr-left");
      if (out) out.textContent = crFmtLeft(left);
      if (left <= 0 && end > 0 && art.offsetParent !== null) due = true;
    });
    var stamp = document.getElementById("cr-stamp");
    if (stamp) stamp.textContent = new Date(now).toLocaleTimeString("en-IN", { hour12: false });
    if (document.hidden) return;
    if (due && !crState.busy) {
      crState.busy = true;
      setTimeout(function () {
        crLoadFresh().catch(function () {}).then(function () { crState.busy = false; });
      }, 1200);
      return;
    }
    // the numbers move as players bet: a quiet poll keeps the book honest
    if (!crState.busy && Date.now() - crState.at > 6000) {
      crState.busy = true;
      crLoadFresh().catch(function () {}).then(function () { crState.busy = false; });
    }
  }
  function crShowSlot(sec, slot) {
    sec.querySelectorAll(".cr-slot").forEach(function (s) {
      var on = s.getAttribute("data-slot") === slot;
      s.hidden = !on;
      if (on) {
        s.classList.remove("cr-in");
        void s.offsetWidth;
        s.classList.add("cr-in");
      }
    });
  }
  function crWire(el) {
    el.addEventListener("click", function (e) {
      var t = e.target;
      var chip = t.closest(".cr-game");
      if (chip) {
        crState.game = chip.getAttribute("data-g");
        el.querySelectorAll(".cr-game").forEach(function (b) { b.classList.toggle("on", b === chip); });
        el.querySelectorAll(".cr-sec").forEach(function (s) {
          var on = s.getAttribute("data-sec") === crState.game;
          s.hidden = !on;
          if (on) { s.querySelectorAll(".cr-slot:not([hidden])").forEach(function (x) { x.classList.add("cr-in"); }); }
        });
        return;
      }
      var dur = t.closest(".cr-dur");
      if (dur) {
        var sec = dur.closest(".cr-sec");
        crState.durs[sec.getAttribute("data-sec")] = dur.getAttribute("data-dur");
        sec.querySelectorAll(".cr-dur").forEach(function (b) { b.classList.toggle("active", b === dur); });
        crShowSlot(sec, dur.getAttribute("data-slot"));
        return;
      }
      var art = t.closest(".cr-round");
      if (!art) return;
      var secEl = art.closest(".cr-sec");
      var key = secEl ? secEl.getAttribute("data-sec") : "";
      var applyBtn = t.closest(".cr-apply");
      if (applyBtn) {
        var val = applyBtn.getAttribute("data-apply") || "";
        if (!val) return;
        crSelect(art, key, val);
        crSave(art, false);
        return;
      }
      var pick = t.closest(".cr-pick");
      if (pick) {
        art.querySelectorAll(".cr-pick").forEach(function (b) { b.classList.toggle("on", b === pick); });
        art.setAttribute("data-sel", pick.getAttribute("data-val"));
        return;
      }
      if (t.closest(".cr-save")) { crSave(art, false); return; }
      if (t.closest(".cr-reset")) { crSave(art, true); return; }
    });
    el.addEventListener("change", function (e) {
      var s = e.target.closest(".cr-sel");
      if (!s) return;
      var art = s.closest(".cr-round");
      if (!art) return;
      var sels = [];
      art.querySelectorAll(".cr-sel").forEach(function (x) { sels.push(x.value); });
      var sel = sels.join(",");
      art.setAttribute("data-sel", sel);
      var prev = art.querySelector(".cr-prev");
      if (prev) prev.innerHTML = crDicePreviewHtml(sels.map(Number));
    });
  }
  async function pageRequests(el) {
    crHost = el;
    var cached = crState.board && Date.now() - crState.at < 20000;
    if (!cached) {
      el.innerHTML = '<div class="empty">Loading the boards…</div>';
      var b = await call("lottery/board");
      crState.board = b;
      crState.at = Date.now();
      crState.skew = Number(b.now) - Date.now();
    }
    if (crState.board && crState.board.autoLowest) { crPaintLock(); return; }
    var groups = crGroups();
    if (!groups.some(function (g) { return g.key === crState.game; })) crState.game = groups[0].key;
    el.innerHTML =
      '<div class="cr-top">' +
      '<div class="cr-games" id="cr-games">' + groups.map(crChip).join("") + "</div>" +
      '<div class="cr-live"><span class="cr-dot"></span>live board · <span id="cr-stamp"></span></div>' +
      "</div>" +
      '<div id="cr-sections">' + groups.map(crSection).join("") + "</div>";
    document.querySelectorAll("#cr-sections .cr-slot:not([hidden])").forEach(function (s) { s.classList.add("cr-in"); });
    crWire(el);
    crTick(el);
    if (crTimer) clearInterval(crTimer);
    crTimer = setInterval(function () { crTick(el); }, 1000);
    if (cached) crLoadFresh().catch(function () {});
  }
  function opt(v, label, cur) { return "<option value='" + v + "' " + (String(cur) === v ? "selected" : "") + ">" + label + "</option>"; }

  /* ---------- settings ---------- */
  async function pageSettings(el) {
    var d = await call("settings/get");
    var g = d.game || {};
    var dep = d.deposit || {};
    var depVals = {
      upi1: dep.upi1 || "",
      upi2: dep.upi2 || "",
      usdtTrc: dep.usdtTrc || "",
      usdtBep: dep.usdtBep || ""
    };
    var sw = function (on, id, onLabel, offLabel, clsOn, clsOff) {
      return "<button class='btn " + (on ? clsOn : clsOff) + " btn-sm' id='" + id + "'><span class='pill " + (on ? "pill-green" : "pill-red") + "' style='margin-right:8px'>" + (on ? "ON" : "OFF") + "</span>" + (on ? onLabel : offLabel) + "</button>";
    };
    var depTab = function (key, label, on) {
      return "<button type='button' class='dep-tab" + (on ? " on" : "") + "' data-dep='" + key + "'>" + label + "</button>";
    };
    var depField = function (key, label, placeholder, hint) {
      return "<label class='field'><span>" + label + "</span>" +
        "<input id='dep-" + key + "' autocomplete='off' spellcheck='false' value='" + esc(depVals[key]) + "' placeholder='" + placeholder + "'/></label>" +
        "<div class='hint'>" + hint + "</div>" +
        "<button class='btn btn-primary' data-save-dep='" + key + "'>Save " + label.split(" · ")[0] + "</button>";
    };
    el.innerHTML =
      '<div class="set-tabs" id="set-tabs">' +
      '<button type="button" class="set-tab on" data-set="switches">Switches</button>' +
      '<button type="button" class="set-tab" data-set="deposit">Change deposit information</button>' +
      '<button type="button" class="set-tab" data-set="password">Change password</button>' +
      "</div>" +
      '<div id="set-switches">' +
      '<div class="card"><div class="card-head"><span class="card-title">Auto-lowest outcomes</span>' +
      '<span class="pill ' + (g.auto_lowest ? "pill-green" : "pill-gray") + '" id="st-autolow-pill">' + (g.auto_lowest ? "ON" : "OFF") + "</span></div>" +
      '<div class="card-body">' +
      "<div style='display:flex;gap:14px;align-items:center;flex-wrap:wrap'>" +
      sw(g.auto_lowest, "st-autolow", "Auto-lowest ON — tap to turn off", "Auto-lowest OFF — tap to turn on", "btn-blue", "btn-mute") +
      "</div>" +
      "<p class='hint' style='margin-top:12px;max-width:780px'>Every round of every game settles on the outcome that pays out the <b>least money</b> from the bets actually placed on it — number, colour, big/small and odd/even markets all count. The winner is frozen when the round closes, so every player is paid on the same draw.</p>" +
      "<p class='hint warn' style='margin-top:8px'>While this is on, <b>Custom Result is locked</b>. Turn it off to pick round outcomes by hand.</p>" +
      "<p class='hint' style='margin-top:8px'>Changes apply from the next draw. Saving refreshes every open player app.</p>" +
      "</div></div>" +
      '<div class="card"><div class="card-head"><span class="card-title">Players</span></div><div class="card-body">' +
      "<div style='display:flex;gap:14px;align-items:center;flex-wrap:wrap'>" +
      "<button class='btn btn-red btn-sm' id='st-refresh'>Force-refresh all players</button>" +
      "</div>" +
      "<div class='hint danger' style='margin-top:10px'>This restarts every open app on the spot. A player who is in the middle of depositing or has money in process may lose that in-progress money — the reload does not protect open orders. Use it only when a setting must land immediately.</div>" +
      "<div class='hint' style='margin-top:10px'>Current build: <span class='mono'>" + esc(String(d.siteBuild || "—")) + "</span></div>" +
      "</div></div>" +
      "</div>" +
      '<div id="set-deposit" hidden>' +
      '<div class="card"><div class="card-head"><span class="card-title">Change deposit information</span><span class="pill pill-blue">4 channels</span></div>' +
      '<div class="card-body">' +
      "<p class='hint' style='margin:0 0 14px'>These are the accounts players pay into. Saving a section updates the QR code and the payment page for that channel, then refreshes every player app.</p>" +
      '<div class="dep-tabs" id="dep-tabs">' +
      depTab("upi1", "UPI-QR", true) + depTab("upi2", "UPI2-QR", false) + depTab("usdtTrc", "USDT-TRC", false) + depTab("usdtBep", "USDT-BEP", false) +
      "</div>" +
      '<div class="dep-view"><div class="dep-rail" id="dep-rail">' +
      "<section class='dep-pane'>" + depField("upi1", "UPI-QR · receiving UPI ID", "name@bank", "Printed on the UPI-QR QR code and its order page. Players copy this exact handle.") + "</section>" +
      "<section class='dep-pane'>" + depField("upi2", "UPI2-QR · receiving UPI ID", "name@bank", "Printed on the UPI2-QR QR code and its order page. Use a different handle from UPI-QR.") + "</section>" +
      "<section class='dep-pane'>" + depField("usdtTrc", "USDT-TRC · TRC20 address", "T…", "The TRON (TRC20) wallet the USDT-TRC tab and its QR print. It must start with T.") + "</section>" +
      "<section class='dep-pane'>" + depField("usdtBep", "USDT-BEP · BEP20 address", "0x…", "The BNB Chain (BEP20) wallet the USDT-BEP tab and its QR print. It must start with 0x.") + "</section>" +
      "</div></div>" +
      "<p class='hint' style='margin-top:16px'>A malformed ID or address is refused on the server, so a typo can never send players' money nowhere.</p>" +
      "</div></div>" +
      "</div>" +
      '<div id="set-password" hidden>' +
      '<div class="card"><div class="card-head"><span class="card-title">Change password</span>' +
      '<span class="pill ' + (me.role === "admin" ? "pill-blue" : "pill-gray") + '">' + (me.role === "admin" ? "verified by e-mail" : "admins only") + "</span></div>" +
      '<div class="card-body">' +
      (me.role === "admin"
        ? "<p class='hint' style='margin:0 0 14px'>Type the new password twice and press Update. A verification link goes to your e-mail; the password changes only after that link is opened, and the old one keeps working until then.</p>" +
          '<div class="pw-grid">' +
          '<label class="field"><span>New password</span><input id="pw-new" type="password" autocomplete="new-password" placeholder="min 8 characters"/></label>' +
          '<label class="field"><span>Confirm new password</span><input id="pw-confirm" type="password" autocomplete="new-password" placeholder="repeat it"/></label>' +
          "</div>" +
          '<div class="hint" id="pw-status"></div>' +
          '<button class="btn btn-primary" id="pw-ok" style="margin-top:10px">Update</button>'
        : "<p class='hint warn' style='margin:0'>This section is not made for you.</p>") +
      "</div></div></div>";

    // ---- settings tabs ----
    var setTabs = el.querySelectorAll(".set-tab");
    setTabs.forEach(function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-set");
        setTabs.forEach(function (x) { x.classList.toggle("on", x === b); });
        document.getElementById("set-switches").hidden = key !== "switches";
        document.getElementById("set-deposit").hidden = key !== "deposit";
        var setPw = document.getElementById("set-password");
        if (setPw) setPw.hidden = key !== "password";
      });
    });

    // ---- change password (admins; the owner sees a note instead) ----
    var pwOk = document.getElementById("pw-ok");
    if (pwOk) {
      var pwStatus = document.getElementById("pw-status");
      var say = function (msg, kind) {
        pwStatus.textContent = msg;
        pwStatus.className = "hint" + (kind ? " " + kind : "");
      };
      pwOk.addEventListener("click", function () {
        var a = document.getElementById("pw-new").value;
        var b = document.getElementById("pw-confirm").value;
        if (a.length < 8) { say("The new password must be at least 8 characters.", "danger"); return; }
        if (a !== b) { say("The two passwords do not match.", "danger"); return; }
        pwOk.disabled = true;
        pwOk.textContent = "Sending…";
        say("");
        call("password/request", { newPassword: a, confirmPassword: b })
          .then(function (r) {
            document.getElementById("pw-new").value = "";
            document.getElementById("pw-confirm").value = "";
            say("Verification link sent to your e-mail. The password changes the moment that link is opened.", "ok");
          })
          .catch(function (e) { say(e.message, "danger"); })
          .then(function () {
            pwOk.disabled = false;
            pwOk.textContent = "Update";
          });
      });
    }

    // ---- deposit slider ----
    var depOrder = ["upi1", "upi2", "usdtTrc", "usdtBep"];
    var depTabs = el.querySelectorAll(".dep-tab");
    var depRail = document.getElementById("dep-rail");
    var depIdx = 0;
    var depShow = function (key) {
      var i = Math.max(0, depOrder.indexOf(key));
      depIdx = i;
      depRail.style.transform = "translateX(-" + i * 100 + "%)";
      depTabs.forEach(function (t) { t.classList.toggle("on", t.getAttribute("data-dep") === key); });
    };
    depTabs.forEach(function (t) {
      t.addEventListener("click", function () { depShow(t.getAttribute("data-dep")); });
    });
    var upiRe = /^[A-Za-z0-9][A-Za-z0-9._-]{1,}@[A-Za-z]{2,}$/;
    var trcRe = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
    var bepRe = /^0x[0-9a-fA-F]{40}$/;
    el.querySelectorAll("[data-save-dep]").forEach(function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-save-dep");
        var input = document.getElementById("dep-" + key);
        var val = (input ? input.value : "").trim();
        var bad = "";
        if (key === "upi1" || key === "upi2") {
          if (!upiRe.test(val)) bad = "Enter a valid UPI ID like name@bank.";
        } else if (key === "usdtTrc") {
          if (!trcRe.test(val)) bad = "Enter a valid TRC20 address (starts with T, 34 characters).";
        } else if (!bepRe.test(val)) {
          bad = "Enter a valid BEP20 address (0x followed by 40 hex characters).";
        }
        if (bad) { toast(bad, "err"); return; }
        depVals[key] = val;
        b.disabled = true;
        call("settings/deposit", {
          upi1: depVals.upi1,
          upi2: depVals.upi2,
          usdtTrc: depVals.usdtTrc,
          usdtBep: depVals.usdtBep
        }).then(function (res) {
          depVals = res.deposit || depVals;
          toast("Saved — the channel and the player apps refresh now", "ok");
        }).catch(function (e) {
          toast(e.message, "err");
        }).then(function () { b.disabled = false; });
      });
    });

    document.getElementById("st-refresh").addEventListener("click", function () {
      var b = document.getElementById("st-refresh");
      b.disabled = true;
      call("settings/refresh")
        .then(function () { toast("Refresh signal sent to every player", "ok"); })
        .catch(function (e) { toast(e.message, "err"); })
        .then(function () { b.disabled = false; });
    });

    // switches flip the moment they're tapped; the request follows and rolls
    // back only if it fails
    var paintSw = function (on, id, onLabel, offLabel, clsOn, clsOff) {
      var b = document.getElementById(id);
      if (!b) return;
      b.className = "btn " + (on ? clsOn : clsOff) + " btn-sm";
      b.innerHTML = "<span class='pill " + (on ? "pill-green" : "pill-red") + "' style='margin-right:8px'>" + (on ? "ON" : "OFF") + "</span>" + (on ? onLabel : offLabel);
      var pill = document.getElementById("st-autolow-pill");
      if (pill && id === "st-autolow") {
        pill.className = "pill " + (on ? "pill-green" : "pill-gray");
        pill.textContent = on ? "ON" : "OFF";
      }
    };
    document.getElementById("st-autolow").addEventListener("click", function () {
      var on = !g.auto_lowest;
      g.auto_lowest = on;
      paintSw(on, "st-autolow", "Auto-lowest ON — tap to turn off", "Auto-lowest OFF — tap to turn on", "btn-blue", "btn-mute");
      call("settings/set", { auto_lowest: on })
        .then(function () { toast(on ? "Auto-lowest ON — Custom Result locked" : "Auto-lowest OFF — Custom Result unlocked", "ok"); })
        .catch(function (e) {
          g.auto_lowest = !on;
          paintSw(!on, "st-autolow", "Auto-lowest ON — tap to turn off", "Auto-lowest OFF — tap to turn on", "btn-blue", "btn-mute");
          toast(e.message, "err");
        });
    });
  }

  /* ---------- gift codes ---------- */
  // A code is claimable by many players. The panel activates a code with its
  // money amount, an optional deposit requirement and an optional user limit;
  // every claim is listed here and the code can be switched off at any time.
  async function pageGiftCodes(el) {
    var d = await call("giftcodes");
    var list = (d.list || []).slice().sort(function (a, b) {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return 0;
    });
    var activeCount = list.filter(function (g) { return g.active; }).length;
    el.innerHTML =
      '<div style="display:grid;grid-template-columns:380px 1fr;gap:16px;align-items:start" class="admins-grid">' +
      '<div class="card"><div class="card-head"><span class="card-title">Create gift code</span></div><div class="card-body">' +
      '<label class="field"><span>Gift code</span><input id="gc-code" autocomplete="off" spellcheck="false" placeholder="e.g. WELCOME100"/></label>' +
      '<label class="field"><span>Confirm gift code</span><input id="gc-code2" autocomplete="off" spellcheck="false" placeholder="type the same code again"/></label>' +
      '<label class="field"><span>Money amount</span><input id="gc-amount" inputmode="numeric" placeholder="e.g. 100"/></label>' +
      '<label class="field"><span>Recharge requirement</span><input id="gc-recharge" inputmode="numeric" placeholder="0 = anyone"/></label>' +
      '<label class="field"><span>User limit</span><input id="gc-limit" inputmode="numeric" placeholder="0 = unlimited"/></label>' +
      '<div class="hint">A player must have deposited at least the <b>recharge requirement</b> to claim, and each account can claim a code once. When the <b>user limit</b> is reached the code deactivates itself.</div>' +
      '<button class="btn btn-primary btn-block" id="gc-ok">Activate</button>' +
      "</div></div>" +
      '<div class="card"><div class="card-head"><span class="card-title">Gift codes</span>' +
      '<div class="toolbar"><span class="hint" style="margin:0">' + activeCount + " active / " + list.length + " total</span></div></div>" +
      '<div class="table-wrap" style="max-height:none"><table><thead><tr>' +
      "<th>Code</th><th>Amount</th><th>Recharge</th><th>Claims</th><th>Status</th><th>Created</th><th style='text-align:right'>Action</th>" +
      "</tr></thead><tbody>" +
      (list.length
        ? list.map(function (g) {
            var limit = g.userLimit > 0 ? " / " + g.userLimit : "";
            return "<tr>" +
              "<td class='mono'><b>" + esc(g.code) + "</b></td>" +
              "<td class='mono'>" + inr(g.amount) + "</td>" +
              "<td>" + (g.rechargeRequired > 0 ? inr(g.rechargeRequired) : "<span class='sub-inline'>anyone</span>") + "</td>" +
              "<td>" + g.claimed + limit + "</td>" +
              "<td><span class='pill " + (g.active ? "pill-green" : "pill-gray") + "'>" + (g.active ? "active" : "inactive") + "</span></td>" +
              "<td>" + esc(g.createTime || "-") + "</td>" +
              "<td style='text-align:right'>" +
              "<button class='btn " + (g.active ? "btn-red" : "btn-green") + " btn-sm' data-gc-toggle='" + (g.active ? "0" : "1") + "' data-gc-code='" + esc(g.code) + "'>" +
              (g.active ? "Deactivate" : "Activate") + "</button></td></tr>";
          }).join("")
        : "<tr><td colspan='7' class='empty'>No gift codes yet.</td></tr>") +
      "</tbody></table></div></div></div>";
    document.getElementById("gc-ok").addEventListener("click", async function () {
      var code = document.getElementById("gc-code").value.trim().toUpperCase();
      var code2 = document.getElementById("gc-code2").value.trim().toUpperCase();
      var amount = document.getElementById("gc-amount").value.trim();
      var recharge = document.getElementById("gc-recharge").value.trim();
      var limit = document.getElementById("gc-limit").value.trim();
      if (!code) return toast("Enter the gift code", "err");
      if (code !== code2) return toast("The two gift codes do not match", "err");
      if (!amount) return toast("Enter the money amount", "err");
      if (!confirm("Activate gift code " + code + " for ₹" + amount + "?")) return;
      var b = document.getElementById("gc-ok");
      b.disabled = true;
      try {
        await callFresh("giftcodes/create", {
          code: code,
          confirmCode: code2,
          amount: amount,
          rechargeRequired: recharge || 0,
          userLimit: limit || 0
        });
        toast("Gift code " + code + " is active", "ok");
        refresh();
      } catch (e) {
        b.disabled = false;
        toast(e.message, "err");
      }
    });
    el.querySelectorAll("[data-gc-toggle]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var code = b.getAttribute("data-gc-code");
        var active = b.getAttribute("data-gc-toggle") === "1";
        if (!confirm((active ? "Activate " : "Deactivate ") + code + "?" +
            (active ? "" : " Players will not be able to claim it while it is off."))) return;
        try {
          await callFresh("giftcodes/set", { code: code, active: active });
          toast(code + (active ? " is active" : " deactivated"), "ok");
          refresh();
        } catch (e) { toast(e.message, "err"); }
      });
    });
  }

  /* ---------- admins (view all; manage owner-only) ---------- */
  async function pageAdmins(el) {
    var d = await call("admins");
    var isOwner = me.role === "owner";
    el.innerHTML =
      '<div style="display:grid;grid-template-columns:380px 1fr;gap:16px;align-items:start" class="admins-grid">' +
      '<div class="card"><div class="card-head"><span class="card-title">Create account</span></div><div class="card-body">' +
      '<label class="field"><span>Username</span><input id="a-user" autocomplete="off" placeholder="4–32 letters/digits"/></label>' +
      '<label class="field"><span>Password</span><input id="a-pass" type="password" autocomplete="new-password" placeholder="min 8 characters"/></label>' +
      '<div class="hint">This page belongs to the <b>owner</b> accounts. New accounts are created as <b>admin</b> (day-to-day). Any owner may switch off an admin or their own account; <b>keeper21</b> is protected from everyone, and only keeper21 may switch off another owner.</div>' +
      '<button class="btn btn-primary btn-block" id="a-ok">Create</button>' +
      "</div></div>" +
      '<div class="card"><div class="card-head"><span class="card-title">Operator accounts</span></div>' +
      '<div class="table-wrap" style="max-height:none"><table><thead><tr>' +
      "<th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Last login</th><th style='text-align:right'>Actions</th>" +
      "</tr></thead><tbody>" +
      d.list.map(function (a) {
        var isRoot = a.role === "root" || a.username === "keeper21";
        // keeper21 is untouchable; another owner can only be switched off by
        // keeper21; everyone else (including your own account) is switchable
        var lockReason = isRoot
          ? "protected"
          : a.role === "owner" && a.username !== me.username && me.username !== "keeper21"
            ? "keeper21 only"
            : "";
        return "<tr>" +
          "<td class='mono'><b>" + esc(a.username) + "</b></td>" +
          "<td><span class='pill " + (a.role === "root" ? "pill-red" : a.role === "owner" ? "pill-amber" : "pill-blue") + "'>" + a.role + "</span></td>" +
          "<td><span class='pill " + (a.active ? "pill-green" : "pill-red") + "'>" + (a.active ? "active" : "disabled") + "</span></td>" +
          "<td>" + esc(a.addTime || "—") + "</td>" +
          "<td>" + esc(a.lastLogin || "never") + "</td>" +
          "<td style='text-align:right'>" + (lockReason
            ? "<span class='sub-inline'>" + lockReason + "</span>"
            : "<button class='btn " + (a.active ? "btn-red" : "btn-green") + " btn-sm' data-toggle='" + (a.active ? "0" : "1") + "' data-user='" + esc(a.username) + "'>" + (a.active ? "Deactivate" : "Activate") + "</button>") + "</td></tr>";
      }).join("") +
      "</tbody></table></div></div></div>";
    document.getElementById("a-ok").addEventListener("click", async function () {
      var u = document.getElementById("a-user").value.trim();
      var p = document.getElementById("a-pass").value;
      if (!confirm("Create admin account " + u + "?")) return;
      try { await call("admins/create", { username: u, password: p }); toast("Account created", "ok"); refresh(); }
      catch (e) { toast(e.message, "err"); }
    });
    el.querySelectorAll("[data-toggle]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var u = b.getAttribute("data-user");
        var active = b.getAttribute("data-toggle") === "1";
        var self = u === me.username;
        var warn = active
          ? ""
          : self
            ? " You will be signed out at once and only keeper21 can switch this account back on."
            : " All their sessions end immediately.";
        if (!confirm((active ? "Activate " : "Deactivate ") + u + "?" + warn)) return;
        try { await call("admins/set", { username: u, active: active }); toast("Updated", "ok"); refresh(); }
        catch (e) { toast(e.message, "err"); }
      });
    });
  }

  /* ---------- promote an admin to owner (owner only) ---------- */
  async function pagePromote(el) {
    var d = await call("admins");
    var admins = d.list.filter(function (a) { return a.role === "admin"; });
    var owners = d.list.filter(function (a) { return a.role === "owner" || a.role === "root"; });
    el.innerHTML =
      '<div style="display:grid;grid-template-columns:380px 1fr;gap:16px;align-items:start" class="admins-grid">' +
      '<div class="card"><div class="card-head"><span class="card-title">Promote an admin</span></div><div class="card-body">' +
      '<label class="field"><span>Username</span><input id="pm-user" autocomplete="off" placeholder="existing admin username"/></label>' +
      '<div class="hint">Typing a username and pressing <b>Promote</b> turns that admin into an <b>owner</b>. An owner sees the operator pages, can switch off admins and their own account. <b>keeper21</b> stays protected.</div>' +
      '<div class="hint" id="pm-status"></div>' +
      '<button class="btn btn-primary btn-block" id="pm-ok">Promote</button>' +
      "</div></div>" +
      '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">' +
      '<div class="card"><div class="card-head"><span class="card-title">Admins</span>' +
      '<div class="toolbar"><span class="hint" style="margin:0">' + admins.length + " promotable</span></div></div>" +
      '<div class="table-wrap" style="max-height:none"><table><thead><tr>' +
      "<th>Username</th><th>Status</th><th>Created</th><th>Last login</th><th style='text-align:right'>Action</th>" +
      "</tr></thead><tbody>" +
      (admins.length
        ? admins.map(function (a) {
            return "<tr>" +
              "<td class='mono'><b>" + esc(a.username) + "</b></td>" +
              "<td><span class='pill " + (a.active ? "pill-green" : "pill-red") + "'>" + (a.active ? "active" : "disabled") + "</span></td>" +
              "<td>" + esc(a.addTime || "—") + "</td>" +
              "<td>" + esc(a.lastLogin || "never") + "</td>" +
              "<td style='text-align:right'><button class='btn btn-sm' data-promote='" + esc(a.username) + "'>Promote</button></td></tr>";
          }).join("")
        : "<tr><td colspan='5' class='empty'>No admin accounts left.</td></tr>") +
      "</tbody></table></div></div>" +
      '<div class="card"><div class="card-head"><span class="card-title">Owners</span></div>' +
      '<div class="table-wrap" style="max-height:none"><table><thead><tr>' +
      "<th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Last login</th>" +
      "</tr></thead><tbody>" +
      owners.map(function (a) {
        return "<tr>" +
          "<td class='mono'><b>" + esc(a.username) + "</b></td>" +
          "<td><span class='pill " + (a.role === "root" ? "pill-red" : "pill-amber") + "'>" + a.role + "</span></td>" +
          "<td><span class='pill " + (a.active ? "pill-green" : "pill-red") + "'>" + (a.active ? "active" : "disabled") + "</span></td>" +
          "<td>" + esc(a.addTime || "—") + "</td>" +
          "<td>" + esc(a.lastLogin || "never") + "</td></tr>";
      }).join("") +
      "</tbody></table></div></div></div></div>";

    var status = document.getElementById("pm-status");
    function promote(username) {
      username = String(username || "").trim();
      if (!username) { status.className = "hint danger"; status.textContent = "Type an admin username first."; return; }
      askConfirm(
        "Promote to owner",
        "Are you sure you want to promote <b class='mono'>" + esc(username) + "</b> to owner?<br>" +
        "They get the operator pages at once, and their current sessions end right away.",
        "Confirm promote",
        function () {
          callFresh("admins/promote", { username: username })
            .then(function () {
              toast(username + " is now an owner", "ok");
              refresh();
            })
            .catch(function (e) {
              status.className = "hint danger";
              status.textContent = e.message;
            });
        },
        false
      );
    }
    document.getElementById("pm-ok").addEventListener("click", function () {
      promote(document.getElementById("pm-user").value);
    });
    el.querySelectorAll("[data-promote]").forEach(function (b) {
      b.addEventListener("click", function () { promote(b.getAttribute("data-promote")); });
    });
  }

  /* ---------- demote an owner back to admin (keeper21 only) ---------- */
  async function pageDemote(el) {
    var d = await call("admins");
    var owners = d.list.filter(function (a) { return a.role === "owner" || a.role === "root"; });
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Demote an owner</span>' +
      '<span class="pill pill-red">keeper21 only</span></div><div class="card-body">' +
      "<p class='hint' style='margin:0 0 14px'>Press <b>Demote</b> on an owner and that account goes back to <b>admin</b>: the owner pages, Promote Admins and the right to switch off other accounts disappear at once, and its open sessions are closed. The account itself stays usable — it just loses the owner badge.</p>" +
      "<div class='hint danger'>keeper21 is the root of the panel and cannot be demoted.</div>" +
      "</div></div>" +
      '<div class="card"><div class="card-head"><span class="card-title">Owners</span>' +
      '<div class="toolbar"><span class="hint" style="margin:0">' + owners.length + " owner account(s)</span></div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Last login</th><th style='text-align:right'>Action</th>" +
      "</tr></thead><tbody>" +
      (owners.length
        ? owners.map(function (a) {
            var root = a.username === "keeper21" || a.role === "root";
            return "<tr>" +
              "<td class='mono'><b>" + esc(a.username) + "</b></td>" +
              "<td><span class='pill " + (root ? "pill-red" : "pill-amber") + "'>" + a.role + "</span></td>" +
              "<td><span class='pill " + (a.active ? "pill-green" : "pill-red") + "'>" + (a.active ? "active" : "disabled") + "</span></td>" +
              "<td>" + esc(a.addTime || "-") + "</td>" +
              "<td>" + esc(a.lastLogin || "never") + "</td>" +
              "<td style='text-align:right'>" + (root
                ? "<span class='sub-inline'>protected</span>"
                : "<button class='btn btn-red btn-sm' data-demote='" + esc(a.username) + "'>Demote</button>") + "</td></tr>";
          }).join("")
        : "<tr><td colspan='6' class='empty'>No owner accounts left.</td></tr>") +
      "</tbody></table></div></div>";
    el.querySelectorAll("[data-demote]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var u = b.getAttribute("data-demote");
        if (!confirm("Demote " + u + " to an admin? Their owner pages and their open sessions end right away.")) return;
        try {
          await callFresh("admins/demote", { username: u });
          toast(u + " is now an admin", "ok");
          refresh();
        } catch (e) { toast(e.message, "err"); }
      });
    });
  }

  /* ---------- hide players (owner only) ---------- */
  // the owner parks a player here; that player disappears from every
  // admin-role view and action. Typing the full mobile number auto-fills the
  // user ID (locked) and the button flips between Hide/Unhide.
  async function pageHide(el) {
    var lookupTimer = null;
    var lastPhone = "";
    var info = null;
    el.innerHTML =
      '<div class="card"><div class="card-head"><span class="card-title">Hide a player</span></div><div class="card-body">' +
      '<label class="field"><span>Player mobile number</span><input id="hp-phone" autocomplete="off" inputmode="numeric" placeholder="10-digit mobile" maxlength="12"/></label>' +
      '<label class="field"><span>User ID</span><input id="hp-uid" readonly tabindex="-1" placeholder="auto-filled"/></label>' +
      '<div id="hp-meta" class="hint"></div>' +
      '<button class="btn btn-primary btn-block" id="hp-toggle" disabled>Hide player</button>' +
      '</div></div>' +
      '<div class="card"><div class="card-head"><span class="card-title">Hidden players</span>' +
      '<div class="toolbar"><span class="hint" style="margin:0">invisible to every admin — owner only</span></div></div>' +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Mobile</th><th>User ID</th><th>Name</th><th>Balance</th><th></th>" +
      "</tr></thead><tbody id=\"hp-list\"><tr><td colspan=\"5\" class=\"empty\">Loading…</td></tr></tbody></table></div></div>";

    var phoneIn = document.getElementById("hp-phone");
    var uidIn = document.getElementById("hp-uid");
    var meta = document.getElementById("hp-meta");
    var btn = document.getElementById("hp-toggle");

    function clearInfo() {
      uidIn.value = "";
      meta.textContent = "";
      info = null;
      btn.disabled = true;
      btn.textContent = "Hide player";
    }
    phoneIn.addEventListener("input", function () {
      var v = phoneIn.value.trim();
      if (!/^\d{10}$/.test(v)) { clearInfo(); return; }
      if (v === lastPhone && info) return;
      lastPhone = v;
      if (lookupTimer) clearTimeout(lookupTimer);
      lookupTimer = setTimeout(async function () {
        try {
          info = await call("player-by-phone", { phone: v });
          uidIn.value = info.uid || "—";
          meta.innerHTML =
            (info.nickname ? "<b>" + esc(info.nickname) + "</b> · " : "") +
            "Balance " + inr(info.balance) + " · " + (info.active ? "active" : "inactive") +
            (info.hidden ? ' <span class="pill pill-red" style="margin-left:6px">hidden</span>' : "");
          btn.disabled = false;
          btn.textContent = info.hidden ? "Unhide player" : "Hide player";
        } catch (e) {
          clearInfo();
          meta.textContent = e.message || "user not found";
        }
      }, 250);
    });

    async function refetch() {
      lastPhone = "";
      var v = phoneIn.value.trim();
      if (/^\d{10}$/.test(v)) phoneIn.dispatchEvent(new Event("input"));
      else clearInfo();
    }

    btn.addEventListener("click", async function () {
      if (!info) return;
      btn.disabled = true;
      try {
        var wasHidden = info.hidden;
        await call(wasHidden ? "unhide-player" : "hide-player", { phone: info.phone });
        toast(wasHidden ? "Player unhidden — visible to admins again" : "Player hidden from every admin view", "ok");
        refreshList();
        refetch();
      } catch (e) {
        toast(e.message, "err");
        btn.disabled = false;
      }
    });

    async function refreshList() {
      var box = document.getElementById("hp-list");
      if (!box || !box.parentNode) return;
      try {
        var d = await callFresh("hide-players");
        if (!box.parentNode) return;
        var rows = (d.list || []).map(function (u) {
          return "<tr>" +
            "<td>" + esc(u.phone) + "</td>" +
            "<td>" + esc(u.uid || "—") + "</td>" +
            "<td>" + esc(u.nickname || "—") + "</td>" +
            "<td>" + inr(u.balance) + "</td>" +
            '<td><button class="btn btn-sm btn-green" data-unhide="' + esc(u.phone) + '">Unhide</button></td>' +
            "</tr>";
        });
        box.innerHTML = rows.length ? rows.join("") : '<tr><td colspan="5" class="empty">No hidden players</td></tr>';
        box.parentNode.querySelectorAll("[data-unhide]").forEach(function (b) {
          b.addEventListener("click", async function () {
            var ph = b.getAttribute("data-unhide");
            b.disabled = true;
            try {
              await call("unhide-player", { phone: ph });
              toast("Player unhidden", "ok");
              refreshList();
              refetch();
            } catch (e) {
              toast(e.message, "err");
              b.disabled = false;
            }
          });
        });
      } catch (e) {
        box.innerHTML = '<tr><td colspan="6" class="empty">' + esc(e.message) + "</td></tr>";
      }
    }
    refreshList();
  }

  function refresh() { setPage(state.page); }

  /* ---------------- wiring ---------------- */
  document.getElementById("login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var u = document.getElementById("login-user").value.trim();
    var p = document.getElementById("login-pass").value;
    var err = document.getElementById("login-error");
    var btn = document.getElementById("login-btn");
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = "Signing in…";
    try {
      var r = await call("login", { username: u, password: p });
      setStore(LS.token, r.token);
      setStore(LS.user, r.username);
      setStore(LS.role, r.role);
      setStore(LS.page, null); // a fresh session always starts on the dashboard
      sessionEndedShown = false;
      me = { username: r.username, role: r.role };
      document.getElementById("login-pass").value = "";
      enterApp();
      toast("Welcome, " + r.username, "ok");
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });
  document.getElementById("logout-btn").addEventListener("click", doLogout);
  // dark is the default; the choice is kept for the next visit
  function themeNow() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function applyTheme(t) {
    t = t === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", t);
    setStore(LS.theme, t);
    var b = document.getElementById("theme-btn");
    if (b) {
      var goLight = t === "dark";
      b.setAttribute("aria-label", goLight ? "Switch to light mode" : "Switch to dark mode");
      b.setAttribute("title", goLight ? "Light mode" : "Dark mode");
    }
  }
  document.getElementById("theme-btn").addEventListener("click", function () {
    applyTheme(themeNow() === "light" ? "dark" : "light");
  });
  applyTheme(themeNow());
  document.getElementById("menu-btn").addEventListener("click", function () { drawerToggle(true); });
  document.getElementById("drawer-backdrop").addEventListener("click", function () { drawerToggle(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") drawerToggle(false); });
  document.querySelectorAll(".nav-item").forEach(function (b) {
    b.addEventListener("click", function () {
      setPage(b.getAttribute("data-page"));
      drawerToggle(false);
    });
  });

  boot();
})();
