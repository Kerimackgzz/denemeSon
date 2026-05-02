(function () {
  const trCurrency = new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0
  });
  const trNumber = new Intl.NumberFormat("tr-TR");

  function formatCurrency(value) {
    return trCurrency.format(Number(value || 0));
  }

  function formatNumber(value) {
    return trNumber.format(Number(value || 0));
  }

  function formatDate(value) {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
  }

  function debounce(callback, wait = 120) {
    let timer;
    return (...args) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => callback(...args), wait);
    };
  }

  function getQueryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function isoDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function isDateBefore(left, right) {
    const leftDate = isoDate(left);
    const rightDate = isoDate(right);
    return Boolean(leftDate && rightDate && leftDate < rightDate);
  }

  function isContractDateRangeValid(start, end) {
    const startDate = isoDate(start);
    const endDate = isoDate(end);
    return !(startDate && endDate && startDate > endDate);
  }

  function contractStatus(company = {}) {
    if (company.contractEnd && isDateBefore(company.contractEnd, todayIso())) return "Süresi Doldu";
    return company.status || "Aktif";
  }

  function contractStatusClass(status) {
    if (status === "Aktif") return "badge-success";
    if (status === "Süresi Doldu") return "badge-danger";
    return "badge-warning";
  }

  function healthScore(company = {}) {
    const score = Number(company.score);
    if (Number.isFinite(score)) return Math.max(0, Math.min(100, Math.round(score)));
    const revenue = Number(company.actualTurnover || company.estimatedTurnover || 0);
    const debt = Number(company.contractValue || 0);
    if (!revenue) return 65;
    return Math.max(30, Math.min(95, Math.round(85 - (debt / revenue) * 100)));
  }

  function healthClass(score) {
    if (score >= 75) return "health-good";
    if (score >= 55) return "health-mid";
    return "health-bad";
  }

  window.Utils = {
    formatCurrency,
    formatNumber,
    formatDate,
    debounce,
    getQueryParam,
    isoDate,
    todayIso,
    isDateBefore,
    isContractDateRangeValid,
    contractStatus,
    contractStatusClass,
    healthScore,
    healthClass
  };
})();
