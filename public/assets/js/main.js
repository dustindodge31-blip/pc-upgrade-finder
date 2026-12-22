/* PC Upgrade Finder: homepage interactions.
 * Plain JavaScript, no dependencies, no network requests.
 * Every demo here runs on fictional sample data or the visitor's own inputs.
 * None of it is real product, price or compatibility data.
 */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* Build an element with text content (never innerHTML for dynamic values). */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatUSD(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }

  /* ---------- Footer year ---------- */
  var year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Header: scrolled state ---------- */
  var header = $(".site-header");
  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile navigation ---------- */
  var toggle = $(".nav-toggle");
  var nav = $("#site-nav");
  function setNav(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  }
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      setNav(toggle.getAttribute("aria-expanded") !== "true");
    });
    $$("a", nav).forEach(function (a) {
      a.addEventListener("click", function () { setNav(false); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setNav(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (!nav.contains(e.target) && !toggle.contains(e.target)) setNav(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 820) setNav(false);
    });
  }

  /* ---------- Hero scan line travel distance ---------- */
  var board = $(".scan-board");
  function sizeScan() {
    if (board) board.style.setProperty("--scan-h", board.clientHeight + "px");
  }
  sizeScan();
  window.addEventListener("resize", sizeScan);

  /* ---------- Range inputs: filled track ---------- */
  function paintRange(input) {
    var min = Number(input.min) || 0;
    var max = Number(input.max) || 100;
    var pct = ((Number(input.value) - min) / (max - min)) * 100;
    input.style.setProperty("--pct", pct + "%");
  }
  $$('input[type="range"]').forEach(function (r) {
    paintRange(r);
    r.addEventListener("input", function () { paintRange(r); });
  });

  /* ---------- Tabs (WAI-ARIA tabs pattern, manual activation by click, arrows move + activate) ---------- */
  $$("[data-tabs]").forEach(function (root) {
    var tabs = $$('[role="tab"]', root);
    function activate(tab, focus) {
      tabs.forEach(function (t) {
        var selected = t === tab;
        t.setAttribute("aria-selected", String(selected));
        t.tabIndex = selected ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !selected;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { activate(tab, false); });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          activate(next, true);
        }
      });
    });
  });

  /* ---------- Demo 1: compatibility (fictional sample parts) ---------- */
  var SAMPLE = {
    cpu: {
      A: { name: "Sample CPU A", socket: "Alpha", mem: ["DDR5"] },
      B: { name: "Sample CPU B", socket: "Beta", mem: ["DDR4", "DDR5"] }
    },
    board: {
      X: { name: "Sample Board X", socket: "Alpha", mem: ["DDR5"] },
      Y: { name: "Sample Board Y", socket: "Beta", mem: ["DDR4"] }
    }
  };

  var compatForm = $("#compat-form");
  var compatList = $("#compat-results");
  var compatSummary = $("#compat-summary");

  function resultItem(pass, title, detail) {
    var li = el("li", "result " + (pass ? "is-pass" : "is-fail"));
    var ico = el("span", "result-ico", pass ? "\u2713" : "\u2715");
    ico.setAttribute("aria-hidden", "true");
    var body = el("div", "result-body");
    var strong = el("strong", null, title);
    var status = el("span", "visually-hidden", pass ? "Pass: " : "Conflict: ");
    strong.insertBefore(status, strong.firstChild);
    body.appendChild(strong);
    body.appendChild(el("span", null, detail));
    li.appendChild(ico);
    li.appendChild(body);
    return li;
  }

  function runCompat() {
    if (!compatForm) return;
    var cpu = SAMPLE.cpu[compatForm.cpu.value];
    var mb = SAMPLE.board[compatForm.board.value];
    var ram = compatForm.ram.value;
    var gpuLen = Number(compatForm.gpu.value);
    var caseMax = Number(compatForm["case"].value);

    var checks = [];
    var socketOk = cpu.socket === mb.socket;
    checks.push([socketOk, "CPU socket",
      cpu.name + " uses Socket " + cpu.socket + "; " + mb.name + " has Socket " + mb.socket + "."]);

    var boardMemOk = mb.mem.indexOf(ram) !== -1;
    checks.push([boardMemOk, "Memory on motherboard",
      mb.name + " supports " + mb.mem.join(" / ") + "; selected kit is " + ram + "."]);

    var cpuMemOk = cpu.mem.indexOf(ram) !== -1;
    checks.push([cpuMemOk, "Memory on processor",
      cpu.name + " supports " + cpu.mem.join(" / ") + "; selected kit is " + ram + "."]);

    var fitOk = gpuLen <= caseMax;
    var gap = caseMax - gpuLen;
    checks.push([fitOk, "GPU clearance",
      gpuLen + " mm card in a case that fits up to " + caseMax + " mm" +
      (fitOk ? " (" + gap + " mm to spare)." : " (" + Math.abs(gap) + " mm too long).")]);

    compatList.textContent = "";
    var conflicts = 0;
    checks.forEach(function (c) {
      if (!c[0]) conflicts++;
      compatList.appendChild(resultItem(c[0], c[1], c[2]));
    });

    compatSummary.textContent = "";
    var lead = el("strong", null, conflicts === 0 ? "No conflicts in this demo combination. " :
      conflicts + (conflicts === 1 ? " conflict" : " conflicts") + " found in this demo combination. ");
    compatSummary.appendChild(lead);
    compatSummary.appendChild(document.createTextNode("Sample parts are fictional; this isn't a real compatibility result."));
  }
  if (compatForm) {
    compatForm.addEventListener("change", runCompat);
    compatForm.addEventListener("submit", function (e) { e.preventDefault(); });
    runCompat();
  }

  /* ---------- Demo 2: power supply sizing (user inputs + simple demo rule) ---------- */
  var powerForm = $("#power-form");
  var HEADROOM = 1.4;   // demo rule: +40%
  var ROUND_TO = 50;    // demo rule: round up to next 50 W

  function runPower() {
    if (!powerForm) return;
    var cpuW = Number(powerForm.cpu.value);
    var gpuW = Number(powerForm.gpu.value);
    var otherW = Number(powerForm.other.value);
    var current = Number(powerForm.current.value) || 0;

    $("#p-cpu-out").textContent = cpuW + " W";
    $("#p-gpu-out").textContent = gpuW + " W";
    $("#p-other-out").textContent = otherW + " W";

    var total = cpuW + gpuW + otherW;
    var suggest = Math.ceil((total * HEADROOM) / ROUND_TO) * ROUND_TO;

    $("#p-total").textContent = total + " W";
    $("#p-suggest").textContent = suggest + " W";

    var meter = $("#p-meter");
    var summary = $("#p-summary");
    summary.textContent = "";

    if (current) {
      var load = total / current;
      meter.style.width = Math.min(100, load * 100).toFixed(1) + "%";
      var warn = current < suggest;
      meter.classList.toggle("is-warn", warn);
      summary.appendChild(el("strong", null,
        "Estimated load: " + Math.round(load * 100) + "% of a " + current + " W unit. "));
      summary.appendChild(document.createTextNode(warn
        ? "That's below the demo rule's " + suggest + " W, so the finder would flag it for a closer look."
        : "That meets the demo rule's " + suggest + " W."));
    } else {
      meter.style.width = Math.min(100, (total / suggest) * 100).toFixed(1) + "%";
      meter.classList.remove("is-warn");
      summary.appendChild(el("strong", null, "Demo only. "));
      summary.appendChild(document.createTextNode(
        "Pick your current PSU to compare it, and always check your parts' official specifications."));
    }
  }
  if (powerForm) {
    powerForm.addEventListener("input", runPower);
    powerForm.addEventListener("change", runPower);
    powerForm.addEventListener("submit", function (e) { e.preventDefault(); });
    runPower();
  }

  /* ---------- Demo 3: budget split (user's budget × user's weights) ---------- */
  var budgetForm = $("#budget-form");
  var PARTS = [
    { key: "gpu", label: "Graphics card" },
    { key: "cpu", label: "Processor" },
    { key: "ram", label: "Memory" },
    { key: "storage", label: "Storage" }
  ];

  function runBudget() {
    if (!budgetForm) return;
    var total = Number(budgetForm.total.value);
    $("#b-total-out").textContent = formatUSD(total);

    var weights = PARTS.map(function (p) {
      var w = Number(budgetForm[p.key].value);
      $("#w-" + p.key + "-out").textContent = String(w);
      return w;
    });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);

    var bar = $("#b-bar");
    var legend = $("#b-legend");
    bar.textContent = "";
    legend.textContent = "";

    PARTS.forEach(function (p, i) {
      var share = sum ? weights[i] / sum : 0;
      var seg = el("span", "c-" + p.key);
      seg.style.flexGrow = String(share);
      bar.appendChild(seg);

      var li = el("li", weights[i] === 0 ? "is-skip" : "");
      var sw = el("span", "swatch c-" + p.key);
      sw.setAttribute("aria-hidden", "true");
      li.appendChild(sw);
      li.appendChild(el("span", null, p.label));
      li.appendChild(el("span", "amt",
        weights[i] === 0 ? "Skipped" : formatUSD(total * share) + " (" + Math.round(share * 100) + "%)"));
      legend.appendChild(li);
    });

    var note = el("li", "split-note", sum
      ? "Demo only: your budget divided by your weights. No prices or products are involved."
      : "Set at least one weight above 0 to see a split.");
    legend.appendChild(note);
  }
  if (budgetForm) {
    budgetForm.addEventListener("input", runBudget);
    budgetForm.addEventListener("submit", function (e) { e.preventDefault(); });
    runBudget();
  }

  /* ---------- Find My Upgrade brief (stays in the browser, nothing sent) ---------- */
  var findForm = $("#find-form");
  var findResult = $("#find-result");

  if (findForm && findResult) {
    var budgetInput = findForm.budget;
    var budgetHint = $("#f-budget-hint");
    var hintDefault = budgetHint ? budgetHint.textContent : "";

    budgetInput.addEventListener("input", function () {
      budgetInput.removeAttribute("aria-invalid");
      if (budgetHint) budgetHint.textContent = hintDefault;
    });

    findForm.addEventListener("submit", function (e) {
      e.preventDefault();

      var raw = budgetInput.value.trim();
      var budget = raw === "" ? null : Number(raw);
      if (raw !== "" && (!isFinite(budget) || budget < 50 || budget > 10000)) {
        budgetInput.setAttribute("aria-invalid", "true");
        if (budgetHint) budgetHint.textContent = "Enter a budget between $50 and $10,000, or leave it blank.";
        budgetInput.focus();
        return;
      }

      var use = (findForm.querySelector('input[name="use"]:checked') || {}).value || "Not specified";
      var slow = $$('input[name="slow"]:checked', findForm).map(function (c) { return c.value; });
      var res = findForm.res.value;

      findResult.textContent = "";
      var h = el("h3", null, "Your upgrade brief ");
      h.appendChild(el("span", "badge badge-demo", "Concept demo"));
      findResult.appendChild(h);

      var dl = el("dl");
      [
        ["Main use", use],
        ["Feels slow", slow.length ? slow.join(", ") : "Nothing selected"],
        ["Target", res],
        ["Budget", budget === null ? "Not set" : formatUSD(budget)]
      ].forEach(function (row) {
        dl.appendChild(el("dt", null, row[0]));
        dl.appendChild(el("dd", null, row[1]));
      });
      findResult.appendChild(dl);

      findResult.appendChild(el("p", null,
        "This brief is a concept demo and doesn't check any parts. " +
        "To check your PC and see upgrade plans, use the compatibility finder. Nothing was sent or saved."));
      var go = el("a", "btn btn-primary btn-sm", "Open the compatibility finder");
      go.href = "finder/";
      findResult.appendChild(go);

      findResult.hidden = false;
      findResult.focus();
    });
  }
})();
