(function () {
  function renderMarkdown(target, markdown) {
    const node = typeof target === "string" ? document.querySelector(target) : target;
    if (!node) return;
    node.innerHTML = window.marked ? window.marked.parse(markdown) : markdown;
    node.querySelectorAll("h2").forEach((heading) => {
      const text = heading.textContent.toLocaleLowerCase("tr-TR");
      const wrapper = document.createElement("section");
      wrapper.className = "user-card p-4";
      if (text.includes("güçlü")) wrapper.classList.add("border-emerald-200");
      if (text.includes("zayıf")) wrapper.classList.add("border-amber-200");
      if (text.includes("risk")) wrapper.classList.add("border-red-200");
      heading.parentNode.insertBefore(wrapper, heading);
      let cursor = heading;
      while (cursor && !(cursor !== heading && cursor.tagName === "H2")) {
        const next = cursor.nextSibling;
        wrapper.appendChild(cursor);
        cursor = next;
      }
    });
    const footer = document.createElement("p");
    footer.className = "mt-4 text-xs font-semibold text-text-secondary flex items-center gap-1.5";
    footer.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 8v4l2 2"/><circle cx="18" cy="6" r="3"/></svg>Bu rapor Yapay Zeka (qwen:latest) tarafından üretilmiştir ve bilgi amaçlıdır; gerçek mali veri içermez.';
    node.appendChild(footer);
  }

  function loading(target, message = "AI raporu hazırlanıyor...") {
    const node = typeof target === "string" ? document.querySelector(target) : target;
    if (!node) return;
    node.innerHTML = `<div class="skeleton h-7"></div><div class="skeleton mt-3 h-24"></div><p class="mt-4 flex items-center gap-3 font-black text-primary-dark"><span class="spinner"></span>${message}</p>`;
  }

  window.AiAnalysis = { renderMarkdown, loading };
})();
