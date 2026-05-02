(function () {
  const defaults = {
    success: "Başarılı",
    error: "Hata",
    warning: "Uyarı",
    info: "Bilgi"
  };

  function container() {
    let node = document.querySelector(".toast-container");
    if (!node) {
      node = document.createElement("div");
      node.className = "toast-container";
      document.body.appendChild(node);
    }
    return node;
  }

  function show(message, options = {}) {
    const type = options.type || "info";
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.innerHTML = `
      <span aria-hidden="true">${type === "success" ? "✓" : type === "error" ? "!" : type === "warning" ? "!" : "i"}</span>
      <div><strong>${options.title || defaults[type] || defaults.info}</strong><p>${message}</p></div>
      <button class="toast-close" type="button" aria-label="Kapat">×</button>
    `;
    toast.querySelector(".toast-close").addEventListener("click", () => toast.remove());
    container().appendChild(toast);
    window.setTimeout(() => toast.remove(), options.duration || 3200);
    return toast;
  }

  window.Toast = { show };
})();
