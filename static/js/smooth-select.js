/* Smooth dropdown for the news editor's native <select>s, in the Správa look: the panel grows out of its trigger,
   options slide in one after another, and a highlight with a left bar glides to the hovered or keyboard option
   (resting on the selected one). The native select stays the source of truth, hidden but still in the form:
   its value (also when set from code), option texts (data-i18n), disabled state and form reset are mirrored, and
   picking an option sets it and fires input + change. Keyboard and screen readers follow the select-only combobox
   pattern (focus stays on the trigger, aria-activedescendant points at the option). Styles: "smooth dropdown" in site.css.
   Shared code: identical in maltezskyrad and maltezskamladez. */
(function () {
  var root = document.getElementById("news-app");
  if (!root || !window.MutationObserver) return;
  var P = HTMLSelectElement.prototype, VAL = Object.getOwnPropertyDescriptor(P, "value"), IDX = Object.getOwnPropertyDescriptor(P, "selectedIndex");
  var CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var uid = 0, all = [], current = null;
  var fold = function (s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
  var ev = function (el, t) { el.dispatchEvent(new Event(t, { bubbles: true })); };

  // moves the highlight onto the highlighted (else the selected) option; the first placement jumps and fades in with its
  // option, later moves glide; when the highlight clears it waits a moment before sliding back, so it never snaps
  function glide(ind) {
    var list = ind.parentElement, shown = false, back = 0;
    var checked = function () { return list.querySelector(".sdd-opt[data-state=checked]"); };
    var move = function (o) {
      if (!o) { ind.style.opacity = "0"; shown = false; return; }
      if (!shown) { ind.style.transition = "none"; ind.style.setProperty("--i", o.style.getPropertyValue("--i") || "0"); }
      ind.style.transform = "translateY(" + o.offsetTop + "px)"; ind.style.height = o.offsetHeight + "px"; ind.style.opacity = "1";
      if (!shown) { void ind.offsetHeight; ind.style.transition = ""; shown = true; }
    };
    var place = function () {
      clearTimeout(back);
      var hi = list.querySelector(".sdd-opt[data-highlighted]");
      if (hi || !shown) return move(hi || checked());
      back = setTimeout(function () { move(checked()); }, 160);
    };
    new MutationObserver(place).observe(list, { subtree: true, attributes: true, attributeFilter: ["data-highlighted", "data-state"] });
    place();
  }

  function enhance(sel) {
    if (sel.sdd || sel.multiple || sel.size > 1) return;
    var id = "sdd" + ++uid, btn = document.createElement("button"), val = document.createElement("span");
    var pop = null, cur = -1, last = "", buf = "", bufT = 0, swallow = false;
    btn.type = "button"; btn.id = id; btn.className = ("sdd " + sel.className).trim();
    [].forEach.call(sel.attributes, function (a) { if (a.name.indexOf("data-") === 0) btn.setAttribute(a.name, a.value); });
    btn.setAttribute("role", "combobox"); btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", id + "-list");
    val.className = "sdd-v"; btn.appendChild(val); btn.insertAdjacentHTML("beforeend", CHEVRON);
    // the name: the select's own aria-label, else the caption of its <label> (a span the editor relabels, or plain text)
    var lab = sel.closest("label"), cap = lab && lab.firstElementChild !== sel ? lab.firstElementChild : null;
    if (sel.getAttribute("aria-label") || !lab) btn.setAttribute("aria-label", sel.getAttribute("aria-label") || "");
    else if (cap) { cap.id = cap.id || id + "-label"; btn.setAttribute("aria-labelledby", cap.id); }
    else btn.setAttribute("aria-label", [].filter.call(lab.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join(" ").trim());
    sel.parentNode.insertBefore(btn, sel);  // first in the label, so a click on the caption opens it
    sel.style.display = "none";

    function sync() {
      var texts = [].map.call(sel.options, function (o) { return o.text; }), key = texts.join("\n") + "|" + sel.selectedIndex + "|" + sel.disabled + "|" + (sel.getAttribute("aria-label") || "");
      if (key === last) return;
      last = key; val.textContent = "";
      // every option is laid in the same cell, only the selected one visible: the trigger is as wide as the widest, like a select
      texts.forEach(function (t, i) { var s = document.createElement("span"); s.textContent = t; if (i === sel.selectedIndex) s.className = "on"; val.appendChild(s); });
      btn.disabled = sel.disabled;
      if (sel.getAttribute("aria-label")) btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
      if (sel.disabled && pop) close();
    }
    // code that sets .value / .selectedIndex (e.g. the saved settings) is mirrored at once
    [["value", VAL], ["selectedIndex", IDX]].forEach(function (p) {
      Object.defineProperty(sel, p[0], { configurable: true, get: function () { return p[1].get.call(sel); }, set: function (v) { p[1].set.call(sel, v); sync(); } });
    });
    new MutationObserver(sync).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "aria-label", "selected"] });
    sel.addEventListener("change", sync);
    if (sel.form) sel.form.addEventListener("reset", function () { setTimeout(sync); });

    function opts() { return pop ? pop.querySelectorAll(".sdd-opt") : []; }
    function hi(i) {
      var o = opts();
      [].forEach.call(o, function (d) { d.removeAttribute("data-highlighted"); });
      cur = i;
      if (i < 0 || !o[i]) { btn.removeAttribute("aria-activedescendant"); return; }
      var d = o[i]; d.setAttribute("data-highlighted", ""); btn.setAttribute("aria-activedescendant", d.id);
      if (d.offsetTop < pop.scrollTop) pop.scrollTop = d.offsetTop;
      else if (d.offsetTop + d.offsetHeight > pop.scrollTop + pop.clientHeight) pop.scrollTop = d.offsetTop + d.offsetHeight - pop.clientHeight;
    }
    function place() {
      var r = btn.getBoundingClientRect(), vh = window.innerHeight, vw = document.documentElement.clientWidth, below = vh - r.bottom - 12, above = r.top - 12;
      pop.style.minWidth = r.width + "px"; pop.style.maxHeight = "";
      var up = Math.min(pop.offsetHeight, 320) > below && above > below;
      pop.style.maxHeight = Math.max(120, Math.min(320, up ? above : below)) + "px";
      pop.style.top = up ? "" : r.bottom + 4 + "px"; pop.style.bottom = up ? vh - r.top + 4 + "px" : "";
      var end = r.left + pop.offsetWidth > vw - 8;
      pop.style.left = Math.max(8, end ? r.right - pop.offsetWidth : r.left) + "px";
      pop.setAttribute("data-side", up ? "top" : "bottom");
      if (end) pop.setAttribute("data-align", "end"); else pop.removeAttribute("data-align");
      pop.style.setProperty("--tw", r.width + "px"); pop.style.setProperty("--th", r.height + "px");
    }
    function outside(e) { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); }
    function moved(e) { if (pop && e.target !== pop) place(); }
    function show(at) {
      if (sel.disabled || pop) return;
      if (current) current();
      pop = document.createElement("div"); pop.className = "sdd-pop"; pop.id = id + "-list"; pop.setAttribute("role", "listbox");
      if (btn.getAttribute("aria-labelledby")) pop.setAttribute("aria-labelledby", btn.getAttribute("aria-labelledby")); else pop.setAttribute("aria-label", btn.getAttribute("aria-label"));
      var ind = document.createElement("span"); ind.className = "sdd-glide"; ind.setAttribute("aria-hidden", "true"); pop.appendChild(ind);
      [].forEach.call(sel.options, function (o, i) {
        var d = document.createElement("div"), on = i === sel.selectedIndex;
        d.className = "sdd-opt"; d.id = id + "-" + i; d.textContent = o.text; d.style.setProperty("--i", String(Math.min(i, 12)));
        d.setAttribute("role", "option"); d.setAttribute("aria-selected", String(on)); if (on) d.setAttribute("data-state", "checked");
        if (o.disabled) d.setAttribute("aria-disabled", "true");
        pop.appendChild(d);
      });
      pop.addEventListener("mousedown", function (e) { e.preventDefault(); });  // focus stays on the trigger
      pop.addEventListener("mousemove", function (e) { var d = e.target.closest(".sdd-opt"); if (d && !d.hasAttribute("aria-disabled")) { var i = [].indexOf.call(opts(), d); if (i !== cur) hi(i); } });
      pop.addEventListener("mouseleave", function () { hi(-1); });
      pop.addEventListener("click", function (e) { var d = e.target.closest(".sdd-opt"); if (d && !d.hasAttribute("aria-disabled")) pick([].indexOf.call(opts(), d)); });
      root.appendChild(pop);
      place(); glide(ind);
      pop.setAttribute("data-state", "open"); btn.setAttribute("aria-expanded", "true");
      hi(at == null ? sel.selectedIndex : at);
      document.addEventListener("mousedown", outside, true); document.addEventListener("touchstart", outside, true);
      window.addEventListener("resize", moved); window.addEventListener("scroll", moved, true);
      current = close; btn.focus();
    }
    function close() {
      if (!pop) return;
      var p = pop; pop = null; cur = -1; current = null; buf = "";
      p.setAttribute("data-state", "closed"); setTimeout(function () { p.remove(); }, 130);
      btn.setAttribute("aria-expanded", "false"); btn.removeAttribute("aria-activedescendant");
      document.removeEventListener("mousedown", outside, true); document.removeEventListener("touchstart", outside, true);
      window.removeEventListener("resize", moved); window.removeEventListener("scroll", moved, true);
    }
    function pick(i) {
      close();
      if (i < 0 || i === sel.selectedIndex || sel.options[i].disabled) return;
      IDX.set.call(sel, i); sync(); ev(sel, "input"); ev(sel, "change");
    }
    function step(from, d) {
      var n = sel.options.length;
      for (var i = from + d; i >= 0 && i < n; i += d) if (!sel.options[i].disabled) return i;
      return from;
    }
    // typeahead: letters jump to the next option starting with them (accents ignored); a repeated letter cycles
    function type(ch) {
      clearTimeout(bufT); bufT = setTimeout(function () { buf = ""; }, 700);
      buf += fold(ch);
      var q = buf.split("").every(function (c) { return c === buf[0]; }) ? buf[0] : buf, n = sel.options.length, start = cur < 0 ? sel.selectedIndex : cur;
      for (var k = q.length === 1 ? 1 : 0; k <= n; k++) {
        var i = ((start + k) % n + n) % n, o = sel.options[i];
        if (!o.disabled && fold(o.text.trim()).indexOf(q) === 0) return hi(i);
      }
    }
    btn.addEventListener("click", function () { if (swallow) return; if (pop) close(); else show(); });
    btn.addEventListener("keyup", function () { if (swallow) setTimeout(function () { swallow = false; }); });
    btn.addEventListener("keydown", function (e) {
      var k = e.key, n = sel.options.length, printable = k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (!pop) {
        if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); show(); }
        else if (k === "Home" || k === "End") { e.preventDefault(); show(k === "Home" ? step(-1, 1) : step(n, -1)); }
        else if (printable && k !== " ") { e.preventDefault(); show(); type(k); }
        return;  // Enter and Space open it through the button's own click
      }
      if (k === "ArrowDown") hi(cur < 0 ? Math.max(sel.selectedIndex, step(-1, 1)) : step(cur, 1));
      else if (k === "ArrowUp") hi(cur < 0 ? Math.max(sel.selectedIndex, step(-1, 1)) : step(cur, -1));
      else if (k === "Home") hi(step(-1, 1));
      else if (k === "End") hi(step(n, -1));
      else if (k === "PageDown") hi(Math.min(n - 1, Math.max(cur, 0) + 8));
      else if (k === "PageUp") hi(Math.max(0, cur - 8));
      else if (k === "Escape") close();
      else if (k === "Tab") { close(); return; }
      else if (k === "Enter" || (k === " " && !buf)) { swallow = true; pick(cur); }
      else if (printable) type(k);
      else return;
      e.preventDefault();
    });
    sel.sdd = { sync: sync, close: close };
    all.push(sel);
    sync();
  }

  // selects already on the page and those the editor adds later (the role picker in each row of the user list)
  function scan() {
    all = all.filter(function (s) { return s.isConnected; });
    all.forEach(function (s) { s.sdd.sync(); });
    root.querySelectorAll("select").forEach(enhance);
  }
  new MutationObserver(scan).observe(root, { childList: true, subtree: true });
  scan();
})();
