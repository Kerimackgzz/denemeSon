(function () {
  function init() {
    const requiredRole = document.body.dataset.requiresRole;
    if (requiredRole && !window.Auth?.requireAuth(requiredRole)) return;
    window.Auth?.bindCommon?.();
    window.Auth?.checkApprovalGate?.();

    const current = window.location.pathname.split("/").pop();
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      link.classList.toggle("is-active", href.endsWith(current));
    });
    window.lucide?.createIcons?.();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
