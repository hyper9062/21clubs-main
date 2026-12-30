/* Adds the "Withdrawal Amount" heading and the quick-amount chips to the UPI
   (C2C) withdrawal panel, so it matches the BANK CARD panel that ships them. */
(function () {
  var SCOPE = "7dcfb9e1";
  var CHIPS = [200, 500, 1000, 3000, 5000, 10000, 20000, 50000];
  var TITLE = "Withdrawal Amount";
  var chipBusy = false;

  function clearActive(panel) {
    var items = panel.querySelectorAll(".Withdraw__content-paymoney__money-list__item.active");
    for (var i = 0; i < items.length; i++) items[i].classList.remove("active");
  }

  function short(v) {
    return v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "K" : String(v);
  }

  function el(tag, cls, attr, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attr) n.setAttribute(attr, "");
    if (text != null) n.textContent = text;
    return n;
  }

  function setAmount(input, v) {
    var proto = window.HTMLInputElement && window.HTMLInputElement.prototype;
    var desc = proto && Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(input, String(v));
    else input.value = String(v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function build() {
    var wrap = el("div", "Withdraw__content-paymoney", "data-v-" + SCOPE);
    var head = el("div", "Withdraw__content-paymoney__title", "data-v-" + SCOPE);
    head.appendChild(el("p", null, null, TITLE));
    wrap.appendChild(head);
    var list = el("div", "Withdraw__content-paymoney__money-list", "data-v-" + SCOPE);
    CHIPS.forEach(function (v) {
      var item = el("div", "Withdraw__content-paymoney__money-list__item", "data-v-" + SCOPE);
      item.appendChild(el("div", "amount", "data-v-" + SCOPE, short(v)));
      item.addEventListener("click", function () {
        var panel = item.closest(".c2cWithdraw__C");
        var input = panel && panel.querySelector(".c2cWithdraw__C-input input");
        if (!input) return;
        var items = item.parentElement.querySelectorAll(".Withdraw__content-paymoney__money-list__item");
        for (var i = 0; i < items.length; i++) items[i].classList.remove("active");
        item.classList.add("active");
        chipBusy = true;
        setAmount(input, v);
        chipBusy = false;
      });
      list.appendChild(item);
    });
    wrap.appendChild(list);
    return wrap;
  }

  function clearZero(panel) {
    if (panel.getAttribute("data-g21-cleared")) return;
    var input = panel.querySelector(".c2cWithdraw__C-input input");
    if (!input) return;
    if (document.activeElement === input) return;
    if (String(input.value).replace(/[^\d]/g, "") !== "0") return;
    panel.setAttribute("data-g21-cleared", "1");
    /* the component starts its model at 0, which hides the placeholder; show the
       empty field the BANK CARD panel shows instead */
    setAmount(input, "");
  }

  function apply() {
    var panel = document.querySelector(".c2cWithdraw__C");
    if (!panel) return;
    if (panel.querySelector(".Withdraw__content-paymoney")) return;
    var anchor = panel.querySelector(".c2cWithdraw__C-input");
    if (!anchor) return;
    panel.insertBefore(build(), anchor);
    var input = panel.querySelector(".c2cWithdraw__C-input input");
    if (input) {
      /* typing or pressing All means no quick chip is the current amount */
      input.addEventListener("input", function () {
        if (!chipBusy) clearActive(panel);
      });
    }
    var all = panel.querySelector(".can-withdraw > div");
    if (all) {
      all.addEventListener("click", function () {
        clearActive(panel);
      });
    }
    clearZero(panel);
  }

  function boot() {
    apply();
    var queued = false;
    var obs = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      setTimeout(function () {
        queued = false;
        apply();
      }, 60);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setInterval(apply, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
