(function () {
  function updateLogos(theme) {
    document.querySelectorAll("[data-logo]").forEach((img) => {
      const base = img.dataset.logoBase || "";
      const type = img.dataset.logo;
      if (type === "full") {
        img.src = theme === "dark"
          ? base + "logo-fullKaranlik.png.png"
          : base + "logo-fullAcik.png.png";
      } else if (type === "icon") {
        img.src = theme === "dark"
          ? base + "logo-iconkaranlik.png.png"
          : base + "logo-iconaydinlik.png.png";
      }
    });
  }

  function apply(theme) {
    document.body.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("theme", theme);
    updateLogos(theme);
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
  }

  document.addEventListener("DOMContentLoaded", () => {
    apply(window.localStorage.getItem("theme") || "light");
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        apply(document.body.classList.contains("dark") ? "light" : "dark");
      });
    });
  });

  window.ThemeToggle = { apply };
})();
