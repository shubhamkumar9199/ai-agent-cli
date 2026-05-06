(function () {
  const header = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");

  if (navToggle && header) {
    navToggle.addEventListener("click", function () {
      header.classList.toggle("menu-open");
    });
  }

  if (header) {
    const onScroll = function () {
      if (window.scrollY > 8) {
        header.classList.add("scrolled");
      } else {
        header.classList.remove("scrolled");
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  const anchors = document.querySelectorAll('a[href^="#"]');
  anchors.forEach(function (anchor) {
    anchor.addEventListener("click", function (e) {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (header && header.classList.contains("menu-open")) {
        header.classList.remove("menu-open");
      }
    });
  });
})();
