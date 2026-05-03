(function () {
  function L(trValue, enValue) {
    return window.I18n?.l ? window.I18n.l(trValue, enValue) : trValue;
  }

  function getUser() {
    return JSON.parse(window.localStorage.getItem("authUser") || window.localStorage.getItem("user") || "null");
  }

  function setSession(data, remember) {
    const storage = remember ? window.localStorage : window.sessionStorage;
    storage.setItem("authToken", data.token);
    storage.setItem("authUser", JSON.stringify(data.user));
    storage.setItem("user", JSON.stringify(data.user));
    if (!remember) {
      window.localStorage.setItem("authToken", data.token);
      window.localStorage.setItem("authUser", JSON.stringify(data.user));
      window.localStorage.setItem("user", JSON.stringify(data.user));
    }
  }

  function clearSession() {
    window.localStorage.removeItem("authToken");
    window.localStorage.removeItem("authUser");
    window.localStorage.removeItem("user");
    window.sessionStorage.removeItem("authToken");
    window.sessionStorage.removeItem("authUser");
    window.sessionStorage.removeItem("user");
  }

  function roleHome(role) {
    return role === "admin" ? "admin/dashboard.html" : "user/dashboard.html";
  }

  function relativeToRoot(path) {
    const depth = window.location.pathname.includes("/admin/") || window.location.pathname.includes("/user/") ? "../" : "";
    return `${depth}${path}`;
  }

  function requireAuth(role) {
    const user = getUser();
    if (!user) {
      window.location.href = relativeToRoot("index.html");
      return false;
    }
    if (role && user.role !== role) {
      window.location.href = relativeToRoot("403.html");
      return false;
    }
    return true;
  }

  function refreshCurrentUser(nextUser) {
    window.localStorage.setItem("authUser", JSON.stringify(nextUser));
    window.localStorage.setItem("user", JSON.stringify(nextUser));
    window.sessionStorage.setItem("authUser", JSON.stringify(nextUser));
    window.sessionStorage.setItem("user", JSON.stringify(nextUser));
  }

  function hasFeatureAccess(featureKey) {
    const user = getUser();
    if (!user) return false;
    // localStorage'daki güncel veriyi önce al, MockData sadece yoksa fallback
    const fromStorage = user.unlockedFeatures || [];
    const stored = window.MockData?.users?.find((item) => item.id === user.id || item.email === user.email);
    const fromMock = stored?.unlockedFeatures || [];
    // İkisini birleştir — backend onayladıysa localStorage'da olur, MockData'da yoksa da çalışır
    const unlocked = Array.from(new Set([...fromStorage, ...fromMock]));
    return unlocked.includes(featureKey) || unlocked.includes("all_premium");
  }

  function unlockFeature(userId, featureKey) {
    const users = window.MockData?.users || [];
    const user = users.find((item) => item.id === userId || item.email === userId);
    if (!user) return false;
    user.unlockedFeatures = user.unlockedFeatures || [];
    if (!user.unlockedFeatures.includes(featureKey)) user.unlockedFeatures.push(featureKey);
    if (featureKey === "all_premium") {
      ["ai_analysis", "expert_opinion", "presentation"].forEach((item) => {
        if (!user.unlockedFeatures.includes(item)) user.unlockedFeatures.push(item);
      });
    }
    if (window.MockData?.save) window.MockData.save();
    const current = getUser();
    if (current && (current.id === user.id || current.email === user.email)) {
      refreshCurrentUser({ ...current, unlockedFeatures: user.unlockedFeatures });
    }
    return true;
  }

  function checkApprovalGate() {
    const user = getUser();
    if (!user || user.role !== "user") return true;
    const stored = window.MockData?.users?.find((item) => item.id === user.id || item.email === user.email);
    const approvalStatus = stored?.approvalStatus || user.approvalStatus;
    if (approvalStatus !== "pending") return true;

    const allowedPages = ["company-info.html", "notifications.html"];
    const currentPage = window.location.pathname.split("/").pop();
    if (!allowedPages.includes(currentPage)) {
      window.Toast?.show(L("Firmanız admin onayı bekliyor. Onaylanana kadar diğer sayfalara erişemezsiniz.", "Your company is waiting for admin approval. You cannot access other pages until it is approved."), { type: "warning" });
      window.location.href = "company-info.html";
      return false;
    }
    return true;
  }

  function redirectIfAuthed() {
    const user = getUser();
    if (user) window.location.href = roleHome(user.role);
  }

  async function handleLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!window.Validation.validateForm(form)) return;
    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span> ${L("Giriş yapılıyor", "Signing in")}`;
    try {
      const result = await window.Api.login({
        email: form.email.value.trim(),
        password: form.password.value
      });
      setSession(result, form.remember.checked);
      window.Toast.show(L("Rolünüze göre panele yönlendiriliyorsunuz.", "You are being redirected to the panel for your role."), { type: "success" });
      window.setTimeout(() => {
        window.location.href = roleHome(result.user.role);
      }, 450);
    } catch (error) {
      window.Toast.show(L("E-posta veya şifre hatalı", "Email or password is incorrect"), { type: "error" });
      button.disabled = false;
      button.textContent = L("Giriş Yap", "Sign In");
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!window.Validation.validateForm(form)) return;
    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span> ${L("Kayıt alınıyor", "Creating account")}`;
    try {
      await window.Api.register({
        fullName: form.fullName.value.trim(),
        email: form.email.value.trim(),
        password: form.password.value,
        companyName: form.companyName.value.trim(),
        taxNo: form.taxNo.value.trim(),
        phone: form.phone.value.trim()
      });
      window.Toast.show(L("Kaydınız alındı. Admin onayından sonra giriş yapabilirsiniz.", "Your registration has been received. You can sign in after admin approval."), { type: "success", duration: 5600 });
      window.setTimeout(() => {
        window.location.href = "index.html";
      }, 1500);
    } catch (error) {
      window.Toast.show(L("Kayıt gönderilemedi. Lütfen bilgileri kontrol edin.", "Registration could not be submitted. Please check the information."), { type: "error" });
      button.disabled = false;
      button.textContent = L("Hesap Oluştur", "Create Account");
    }
  }

  function bindCommon() {
    document.querySelectorAll("[data-logout]").forEach((button) => {
      button.addEventListener("click", () => {
        window.Api.log("auth.logout");
        clearSession();
        window.location.href = relativeToRoot("index.html");
      });
    });
    const user = getUser();
    document.querySelectorAll("[data-current-user]").forEach((node) => {
      node.textContent = user?.name || L("Misafir", "Guest");
    });
  }

  // Backend'den güncel kullanıcı verisini çekip localStorage'ı günceller.
  async function refreshSession() {
    try {
      const token = window.localStorage.getItem("authToken");
      if (!token) return false;
      const API_BASE = window.localStorage.getItem("apiBaseUrl") || "";
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return false;
      const freshUser = await res.json();
      if (freshUser && freshUser.email) {
        refreshCurrentUser(freshUser);
        return true;
      }
    } catch (e) {}
    return false;
  }

  window.Auth = { getUser, requireAuth, redirectIfAuthed, handleLogin, handleRegister, clearSession, bindCommon, hasFeatureAccess, unlockFeature, checkApprovalGate, refreshSession };
})();
