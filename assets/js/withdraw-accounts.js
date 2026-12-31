/* Payout-account rules on the withdraw page.
   One account per section (bank card / UPI / USDT per chain) and, right below
   the saved account, a "Change account" link. Changing mails a confirmation
   link to the account's mailbox: opening it clears the old details so a
   different account can be added. The UPI "Add" tile on the stock page routes
   to an empty page; this sends it to the real UPI form instead. */
(function () {
  var API = "https://mynujxhukzcfhsrreqiw.supabase.co/functions/v1/g21games";
  var ID = "acct-tools-21";
  var TOAST_ID = "acct-toast-21";
  var ROUTE = "#/wallet/Withdraw";
  var lastSig = "";
  var busy = false;

  var KIND = {
    "BANK CARD": { kind: "bank", label: "bank card", add: "#/wallet/Withdraw/AddBankCard?fromV=Withdraw" },
    UPI: { kind: "upi", label: "UPI", add: "#/wallet/Withdraw/AddUpi?fromV=Withdraw" },
    USDT: { kind: "usdt", label: "USDT", add: "#/wallet/Withdraw/AddUSDT?fromV=Withdraw" }
  };

  function tok() {
    try { return localStorage.getItem("token") || ""; } catch (e) { return ""; }
  }
  function onWithdraw() {
    return location.hash.indexOf(ROUTE) === 0 && location.hash.indexOf(ROUTE + "/") !== 0;
  }
  function activeWay() {
    var ways = document.querySelectorAll(".withdrawWay > div");
    for (var i = 0; i < ways.length; i++)
      if (ways[i].classList.contains("select")) return (ways[i].textContent || "").trim();
    return "";
  }
  // the USDT section lists one row per chain; the visible row is the one the
  // change request should target
  function activeNet() {
    var row = document.querySelector(".bankInfo .bankInfoItem.usdt");
    var name = row ? (row.textContent || "").toUpperCase() : "";
    if (name.indexOf("BEP") >= 0) return 42;
    if (name.indexOf("TRC") >= 0) return 36;
    return 0;
  }
  function accountBox(kind) {
    if (kind === "upi") {
      var u = document.querySelector(".c2cUpi");
      return u && !u.classList.contains("noUpi") ? u : null;
    }
    var items = document.querySelectorAll(".bankInfo .bankInfoItem");
    if (!items.length) return null;
    // the bank card section and the USDT section share .bankInfo
    var usdt = !!document.querySelector(".bankInfo .bankInfoItem.usdt");
    if (kind === "usdt" && !usdt) return null;
    if (kind === "bank" && usdt) return null;
    return document.querySelector(".bankInfo");
  }

  function toast(msg, bad) {
    var old = document.getElementById(TOAST_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var n = document.createElement("div");
    n.id = TOAST_ID;
    n.textContent = msg;
    n.style.cssText =
      "position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:99999;max-width:86vw;" +
      "padding:12px 16px;border-radius:11px;font:600 14px/1.45 -apple-system,Roboto,Inter,Arial,sans-serif;" +
      "text-align:center;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.45);" +
      "background:" + (bad ? "#b91c1c" : "#1f2937") + ";";
    document.body.appendChild(n);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 4200);
  }

  function sheet(kindInfo, onConfirm) {
    var wrap = document.createElement("div");
    wrap.style.cssText =
      "position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.55);display:flex;" +
      "align-items:flex-end;justify-content:center;";
    var card = document.createElement("div");
    card.style.cssText =
      "width:100%;max-width:460px;background:#fff;border-radius:16px 16px 0 0;padding:20px 18px 18px;" +
      "font-family:-apple-system,Roboto,Inter,Arial,sans-serif;box-sizing:border-box;";
    card.innerHTML =
      '<div style="font:700 16.5px/1.3 inherit;color:#14171f;margin-bottom:6px">Change ' +
      kindInfo.label + " account</div>" +
      '<div style="font:400 13.5px/1.6 inherit;color:#5c6472">We will mail a confirmation link to the ' +
      "address on your account. Opening it removes the current " + kindInfo.label +
      " details, then you can add a different one. Only one is allowed at a time.</div>" +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<button data-a="no" style="flex:1;padding:13px;border-radius:10px;border:1px solid #d7dbe2;' +
      'background:#f6f7f9;color:#2a2f38;font:700 14.5px inherit">Cancel</button>' +
      '<button data-a="yes" style="flex:1.4;padding:13px;border-radius:10px;border:0;' +
      'background:#e64340;color:#fff;font:700 14.5px inherit">Send link</button></div>';
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    function close() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    wrap.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    wrap.addEventListener("click", function (e) {
      e.stopPropagation();
      if (e.target === wrap) close();
    });
    card.querySelector('[data-a="no"]').addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    card.querySelector('[data-a="yes"]').addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      // keep the overlay up for a beat: removing it inside the click lets the
      // same tap fall through to the page and navigate away
      var b = e.currentTarget;
      b.disabled = true;
      b.textContent = "Sending…";
      onConfirm();
      setTimeout(close, 220);
    });
  }

  function paint() {
    if (!onWithdraw()) { lastSig = ""; return; }
    var way = activeWay();
    var info = KIND[way];
    if (!info) return;
    var net = info.kind === "usdt" ? activeNet() : 0;
    var box = accountBox(info.kind);
    var has = !!box;
    var sig = [way, net, has].join("|");
    if (sig === lastSig && document.getElementById(ID)) return;
    lastSig = sig;

    var old = document.getElementById(ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);

    // one account per section: once one is saved the page must not offer to add
    // another, so the stock "add" tile goes away
    var adds = document.querySelectorAll(".addWithdrawType");
    for (var i = 0; i < adds.length; i++) {
      var tile = adds[i];
      if (has && tile.parentNode) tile.parentNode.removeChild(tile);
    }

    // no account yet: the stock UPI tile leads to an empty page, so point it at
    // the real form instead of adding a second button
    if (!has) {
      var none = document.querySelector(".c2cUpi.noUpi");
      if (none && !none.getAttribute("data-acct-route")) {
        none.setAttribute("data-acct-route", "1");
        none.addEventListener(
          "click",
          function (e) {
            e.preventDefault();
            e.stopPropagation();
            location.hash = info.add;
          },
          true
        );
      }
      return;
    }

    // nothing else to draw: the withdraw page only shows the saved account.
    // Changing it is a customer-care task now (Support -> Change Withdrawal
    // Account opens Telegram), so no "Change account" control appears here on
    // the bank, UPI or USDT channel.
  }

  /* ---- the account pages (BankCard / Upi / USDT) ---- */
  // these pages carry an "add another account" row; the app allows one account
  // per section, so that row becomes "Change account" once one exists
  var acctCache = { at: 0, rows: [] };
  var pageSig = "";
  var pageBusy = false;

  function pageKind() {
    var h = location.hash;
    if (h.indexOf("#/wallet/Withdraw/BankCard") === 0) return { kind: "bank", label: "bank card" };
    if (h.indexOf("#/wallet/Withdraw/Upi") === 0 && h.indexOf("/AddUpi") < 0)
      return { kind: "upi", label: "UPI" };
    if (h.indexOf("#/wallet/Withdraw/USDT") === 0 && h.indexOf("/AddUSDT") < 0)
      return { kind: "usdt", label: "USDT" };
    return null;
  }
  function pageAccountId() {
    var q = location.hash.split("?")[1] || "";
    var m = /(?:^|&)bid=(\d+)/.exec(q);
    return m ? Number(m[1]) : 0;
  }
  function loadAccounts() {
    if (Date.now() - acctCache.at < 10000) return Promise.resolve(acctCache.rows);
    return fetch(API + "/api/webapi/getWithdrawals", {
      method: "POST",
      headers: { "Content-Type": "application/json", "g21-token": tok() },
      body: "{}"
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var rows = (j && j.data && j.data.withdrawalslist) || [];
        acctCache = { at: Date.now(), rows: rows };
        return rows;
      })
      .catch(function () { return acctCache.rows || []; });
  }
  function hasAccount(rows, kind) {
    return rows.some(function (x) {
      var t = Number(x.withType);
      if (kind === "bank") return t === 1;
      if (kind === "upi") return t === 2 || t === 20;
      return t === 3;
    });
  }
  function addNodes() {
    var list = [];
    var tiles = document.querySelectorAll(".addWithdrawType");
    for (var i = 0; i < tiles.length; i++) list.push(tiles[i]);
    var b = document.querySelector(".upi_C-addbtn");
    if (b) list.push(b);
    return list;
  }
  function paintAccountPage() {
    var info = pageKind();
    if (!info) { pageSig = ""; return; }
    var nodes = addNodes();
    var id = pageAccountId();
    var sig = info.kind + "|" + id + "|" + nodes.length + "|" + location.hash;
    if (sig === pageSig && document.getElementById("acct-page-change")) return;
    pageSig = sig;
    if (!nodes.length) return;
    if (pageBusy) return;
    pageBusy = true;
    loadAccounts().then(function (rows) {
      pageBusy = false;
      if (!hasAccount(rows, info.kind)) return; // still allowed to add the first one
      // one account per section: no second "add" tile on the account page. A
      // replacement goes through customer care (Telegram), not this page.
      var current = addNodes();
      for (var i = 0; i < current.length; i++) {
        var n = current[i];
        if (n.parentNode) n.parentNode.removeChild(n);
      }
    });
  }

  function tick() {
    try {
      if (onWithdraw()) paint();
      else paintAccountPage();
    } catch (e) { /* never break the page */ }
  }
  window.addEventListener("hashchange", function () { lastSig = ""; setTimeout(tick, 400); });
  setInterval(tick, 700);
  setTimeout(tick, 1200);
})();
