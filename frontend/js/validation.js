(function () {
  const messages = {
    required: "Bu alan zorunlu.",
    email: "Geçerli bir e-posta girin.",
    password: "Şifre en az 6 karakter olmalı.",
    taxNo: "Vergi no 10 haneli olmalı.",
    phone: "Geçerli bir telefon girin."
  };

  function fieldWrap(input) {
    return input.closest("[data-field]") || input.parentElement;
  }

  function clearError(input) {
    const wrap = fieldWrap(input);
    input.removeAttribute("aria-invalid");
    wrap?.querySelector(".field-error")?.remove();
  }

  function setError(input, message) {
    const wrap = fieldWrap(input);
    clearError(input);
    input.setAttribute("aria-invalid", "true");
    if (!wrap) return;
    const error = document.createElement("p");
    error.className = "field-error";
    error.textContent = message;
    wrap.appendChild(error);
  }

  function isValidRule(input, rule) {
    const value = String(input.value || "").trim();
    if (rule === "required") return value.length > 0;
    if (!value) return true;
    if (rule === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    if (rule === "password") return value.length >= 6;
    if (rule === "taxNo") return /^\d{10}$/.test(value);
    if (rule === "phone") return value.replace(/\D/g, "").length >= 10;
    return true;
  }

  function validateInput(input) {
    const rules = (input.dataset.validate || "").split("|").filter(Boolean);
    clearError(input);
    for (const rule of rules) {
      if (!isValidRule(input, rule)) {
        setError(input, messages[rule] || "Bu alanı kontrol edin.");
        return false;
      }
    }
    return true;
  }

  function validateForm(form) {
    const inputs = Array.from(form.querySelectorAll("[data-validate]"));
    const ok = inputs.every(validateInput);
    if (!ok) inputs.find((input) => input.getAttribute("aria-invalid") === "true")?.focus();
    return ok;
  }

  function bind(selector) {
    const form = typeof selector === "string" ? document.querySelector(selector) : selector;
    if (!form) return;
    form.querySelectorAll("[data-validate]").forEach((input) => {
      input.addEventListener("blur", () => validateInput(input));
      input.addEventListener("input", () => {
        if (input.getAttribute("aria-invalid") === "true") validateInput(input);
      });
    });
  }

  window.Validation = { bind, validateForm };
})();
