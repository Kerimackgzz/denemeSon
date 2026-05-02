(function () {
  function logoName(base, dark, full) {
    if (full) return `${base}${dark ? "logo-fullKaranlik.png.png" : "logo-fullAcik.png.png"}`;
    return `${base}${dark ? "logo-iconkaranlik.png.png" : "logo-iconaydinlik.png.png"}`;
  }

  function apply(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.body.classList.toggle("dark", next === "dark");
    window.localStorage.setItem("theme", next);
    document.querySelectorAll("[data-logo]").forEach((img) => {
      img.src = logoName(img.dataset.logoBase || "", next === "dark", img.dataset.logo === "full");
    });
    document.querySelectorAll("[data-theme-toggle] i").forEach((icon) => {
      icon.setAttribute("data-lucide", next === "dark" ? "sun" : "moon");
    });
    window.lucide?.createIcons?.();
  }

  function toggle() {
    apply(document.body.classList.contains("dark") ? "light" : "dark");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => apply(window.localStorage.getItem("theme") || "light"));
  } else {
    apply(window.localStorage.getItem("theme") || "light");
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-theme-toggle]")) toggle();
  });

  window.ThemeToggle = { apply, toggle };
})();
