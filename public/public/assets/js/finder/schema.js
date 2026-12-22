// PC Upgrade Finder emergency fallback: this script was withdrawn and the compatibility finder is temporarily unavailable.
// It deliberately exports nothing, so an older script that imports from it stops before it runs.
// If an older finder page loads it, it replaces the page content with a notice. No network requests.
(function () {
  if (typeof document === "undefined") return;
  function show() {
    var main = document.querySelector("main") || document.body;
    if (!main || main.getAttribute("data-fallback") === "shown") return;
    var box = document.createElement("div");
    box.className = "container";
    var h = document.createElement("h1");
    h.className = "section-title";
    h.textContent = "Finder temporarily unavailable";
    var p = document.createElement("p");
    p.className = "section-lede";
    p.textContent = "The compatibility finder is offline while we fix a problem. It isn't giving compatibility results or upgrade recommendations right now.";
    var a = document.createElement("a");
    a.className = "btn btn-primary btn-lg";
    a.href = "/";
    a.textContent = "Back to home";
    box.append(h, p, a);
    main.className = "notfound";
    main.setAttribute("data-fallback", "shown");
    main.replaceChildren(box);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();
})();
