(() => {
  "use strict";

  const config = {
    mode: "mock",
    scriptUrl: "",
    loadTimeoutMs: 10000,
    ...(window.SHOWCASE_EKYC_CONFIG || {}),
  };

  const root = document.documentElement;
  const body = document.body;
  const hero = document.querySelector("[data-hero]");
  const siteHeader = document.querySelector("#site-header");
  const mobileMenu = document.querySelector("#mobile-menu");
  const menuToggle = document.querySelector("#menu-toggle");
  const dialog = document.querySelector("#application-dialog");
  const dialogBody = dialog.querySelector(".application-body");
  const form = document.querySelector("#application-form");
  const agreement = document.querySelector("#agreement");
  const goToEkycButton = document.querySelector("#go-to-ekyc");
  const termsBox = document.querySelector("#terms-box");
  const scrollGuide = document.querySelector("#scroll-guide");
  const mockEkyc = document.querySelector("#mock-ekyc");
  const ekycStatus = document.querySelector("#ekyc-status");
  const ekycPayload = document.querySelector("#ekyc-payload");
  const simulateCompleteButton = document.querySelector("#simulate-complete");
  const restartDemoButton = document.querySelector("#restart-demo");
  const panels = [...dialog.querySelectorAll("[data-step-panel]")];
  const progressSteps = [...dialog.querySelectorAll("[data-progress-step]")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const fieldMessages = {
    fullName: "お名前を入力してください",
    fullNameKana: "フリガナを全角カタカナで入力してください",
    birthdate: "生年月日を入力してください",
    tel: "電話番号を10〜11桁の数字で入力してください",
    postalCode: "郵便番号を7桁の数字で入力してください",
    prefecture: "都道府県を選択してください",
    city: "市区町村を入力してください",
    streetAddress: "番地を入力してください",
    email: "正しいメールアドレスを入力してください",
    contractRoute: "電話番号の利用方法を選択してください",
    simType: "SIM種別を選択してください",
    paymentMethod: "お支払い方法を選択してください",
  };

  let applicationData = {};
  let vendorStarted = false;
  let scrollFrame = 0;
  let closeTimer = 0;
  let currentStep = 1;
  let formDirty = false;
  let menuReturnFocus = null;
  let heroOffset = 0;
  let heroDistance = 1;

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function updateHeroMetrics() {
    heroOffset = hero.offsetTop;
    heroDistance = Math.max(hero.offsetHeight - window.innerHeight, 1);
  }

  function updatePageMotion() {
    scrollFrame = 0;
    const scrollY = window.scrollY;
    const progress = reducedMotion.matches
      ? 0
      : clamp((scrollY - heroOffset) / heroDistance, 0, 1);

    root.style.setProperty("--hero-progress", progress.toFixed(4));
    siteHeader.classList.toggle("is-compact", scrollY > 32);
  }

  function requestPageMotion() {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(updatePageMotion);
  }

  function setupRevealMotion() {
    const revealTargets = document.querySelectorAll(".reveal, .proof-visual");
    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      revealTargets.forEach((target) => target.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.16, rootMargin: "0px 0px -8% 0px" },
    );

    revealTargets.forEach((target) => observer.observe(target));
  }

  function closeMobileMenu({ restoreFocus = true } = {}) {
    mobileMenu.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "メニューを開く");
    body.classList.remove("menu-open");
    if (restoreFocus && menuReturnFocus) menuReturnFocus.focus();
    menuReturnFocus = null;
  }

  function toggleMobileMenu() {
    const shouldOpen = mobileMenu.hidden;
    if (shouldOpen) menuReturnFocus = document.activeElement;
    mobileMenu.hidden = !shouldOpen;
    menuToggle.setAttribute("aria-expanded", String(shouldOpen));
    menuToggle.setAttribute("aria-label", shouldOpen ? "メニューを閉じる" : "メニューを開く");
    body.classList.toggle("menu-open", shouldOpen);
    if (shouldOpen) {
      mobileMenu.querySelector("a, button")?.focus();
    }
  }

  function setBirthdateLimit() {
    const today = new Date();
    form.elements.birthdate.max = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function normalizeValue(input) {
    const value = input.value.trim();
    if (
      ["fullName", "fullNameKana", "city", "streetAddress", "building"].includes(input.name)
    ) {
      return value.replace(/\u3000/g, " ").replace(/\s+/g, " ");
    }
    if (input.name === "tel") {
      return value.replace(/[^0-9]/g, "");
    }
    if (input.name === "postalCode") {
      return value.replace(/[^0-9]/g, "");
    }
    return value;
  }

  function setFieldError(input, message = "") {
    if (!input?.name) return;
    const output = form.querySelector(`[data-error-for="${input.name}"]`);
    const hint = input.closest(".field")?.querySelector(".field-hint");
    input.setAttribute("aria-invalid", message ? "true" : "false");
    const descriptions = [];

    if (hint) {
      if (!hint.id) hint.id = `hint-${input.name}`;
      descriptions.push(hint.id);
    }
    if (!output) {
      if (descriptions.length) input.setAttribute("aria-describedby", descriptions.join(" "));
      return;
    }

    output.textContent = message;
    if (!output.id) output.id = `error-${input.name}`;
    if (message) descriptions.push(output.id);
    if (descriptions.length) input.setAttribute("aria-describedby", descriptions.join(" "));
    else input.removeAttribute("aria-describedby");
  }

  function validateField(input) {
    if (
      !input.name ||
      input.disabled ||
      input.type === "radio" ||
      input.closest("[hidden]") ||
      (input.offsetParent === null && dialog.open)
    ) {
      return true;
    }

    input.value = normalizeValue(input);
    let message = "";

    if (input.validity.valueMissing) {
      message = fieldMessages[input.name] || "この項目を入力してください";
    } else if (
      input.validity.typeMismatch ||
      input.validity.patternMismatch ||
      input.validity.rangeOverflow ||
      input.validity.rangeUnderflow
    ) {
      message = fieldMessages[input.name] || "入力内容を確認してください";
    }

    setFieldError(input, message);
    return !message;
  }

  function validateForm() {
    const fields = [
      ...form.querySelectorAll("input:not([type='radio']):not([type='hidden']), select"),
    ];
    const invalidFields = fields.filter((input) => !validateField(input));
    if (!invalidFields.length) return true;

    invalidFields[0].focus();
    invalidFields[0].scrollIntoView({
      behavior: reducedMotion.matches ? "auto" : "smooth",
      block: "center",
    });
    return false;
  }

  function readApplicationData() {
    const data = {};
    new FormData(form).forEach((value, key) => {
      data[key] = typeof value === "string" ? value.trim() : value;
    });
    return data;
  }

  function updateProgress(step) {
    progressSteps.forEach((item) => {
      const itemStep = Number(item.dataset.progressStep);
      const isActive = itemStep === step;
      item.classList.toggle("is-active", isActive);
      item.classList.toggle("is-complete", itemStep < step || step === 4);
      if (isActive) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  }

  function showStep(step, { focus = true } = {}) {
    currentStep = step;
    panels.forEach((panel) => {
      const isActive = Number(panel.dataset.stepPanel) === step;
      panel.hidden = !isActive;
      panel.classList.toggle("is-active", isActive);
    });
    updateProgress(step);
    dialogBody.scrollTo({ top: 0, behavior: "auto" });

    if (focus) {
      const heading = dialog.querySelector(`[data-step-panel="${step}"] h2`);
      if (heading) {
        heading.tabIndex = -1;
        if (heading.id) dialog.setAttribute("aria-labelledby", heading.id);
        window.setTimeout(() => heading.focus({ preventScroll: true }), 100);
      }
    }
  }

  function openApplication() {
    closeMobileMenu({ restoreFocus: false });
    window.clearTimeout(closeTimer);
    dialog.classList.remove("is-closing");
    if (!dialog.open) dialog.showModal();
    body.classList.add("dialog-open");
    showStep(1);
  }

  function finishClosingDialog() {
    if (dialog.open) dialog.close();
    dialog.classList.remove("is-closing");
    body.classList.remove("dialog-open");
  }

  function closeApplication({ force = false } = {}) {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
    if (
      !force &&
      formDirty &&
      currentStep < 4 &&
      !window.confirm("入力中の内容は保存されません。申込みデモを閉じますか？")
    ) {
      return;
    }
    if (reducedMotion.matches) {
      finishClosingDialog();
      return;
    }

    dialog.classList.add("is-closing");
    closeTimer = window.setTimeout(finishClosingDialog, 440);
  }

  function unlockAgreementIfRead() {
    const remaining = termsBox.scrollHeight - termsBox.scrollTop - termsBox.clientHeight;
    if (remaining > 20) return;

    scrollGuide.classList.add("is-read");
    scrollGuide.textContent = "✓ 最後までご確認いただきました";
  }

  function createPayload(data) {
    ekycPayload.replaceChildren();
    const safeFields = ["applicationRef", "termsVersion", "agreedAt"];
    safeFields.forEach((name) => {
      const value = data[name];
      if (!value) return;
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = String(value);
      ekycPayload.append(input);
    });
  }

  function setEkycStatus(message, type = "") {
    ekycStatus.textContent = message;
    ekycStatus.className = `ekyc-status${type ? ` is-${type}` : ""}`;
  }

  function isAllowedVendorUrl(url) {
    try {
      const parsed = new URL(url);
      return (
        parsed.protocol === "https:" &&
        parsed.hostname === "app.protechidchecker.com" &&
        /^\/apps\/org[\w-]+$/.test(parsed.pathname)
      );
    } catch {
      return false;
    }
  }

  function waitForPic(timeoutMs) {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        if (window.pic) {
          window.clearInterval(timer);
          resolve(window.pic);
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          window.clearInterval(timer);
          reject(new Error("本人確認サービスの初期化がタイムアウトしました"));
        }
      }, 250);
    });
  }

  function setupCompletionEvent() {
    document.addEventListener(
      "completed.pic",
      () => {
        setEkycStatus(
          "本人確認を受け付けました。本番ではサーバー側で結果を検証後、受付完了をご案内します。",
          "live",
        );
      },
      { once: true },
    );
  }

  async function startLiveEkyc() {
    if (vendorStarted) return;
    vendorStarted = true;

    if (!isAllowedVendorUrl(config.scriptUrl)) {
      vendorStarted = false;
      mockEkyc.hidden = false;
      setEkycStatus(
        "現在、本人確認サービスへ接続できません。時間をおいて再度お試しいただくか、サポート窓口へお問い合わせください。",
        "error",
      );
      return;
    }

    mockEkyc.hidden = true;
    setEkycStatus("本人確認サービスを安全に読み込んでいます…", "live");

    const existingScript = document.querySelector(`script[src="${config.scriptUrl}"]`);
    if (!existingScript) {
      const script = document.createElement("script");
      script.charset = "utf-8";
      script.src = config.scriptUrl;
      script.async = true;
      script.onerror = () => {
        vendorStarted = false;
        mockEkyc.hidden = false;
        setEkycStatus(
          "本人確認サービスを読み込めませんでした。通信環境を確認して再度お試しください。",
          "error",
        );
      };
      document.body.append(script);
    }

    try {
      await waitForPic(config.loadTimeoutMs);
      setupCompletionEvent();
      setEkycStatus("オンライン本人確認サービスに接続しました。", "live");
    } catch (error) {
      vendorStarted = false;
      mockEkyc.hidden = false;
      setEkycStatus(
        "本人確認サービスへの接続に時間がかかっています。通信環境を確認して再度お試しください。",
        "error",
      );
    }
  }

  function startEkyc() {
    applicationData.termsAgreement = agreement.checked ? "agreed" : "";
    applicationData.termsVersion = agreement.dataset.termsVersion || "";
    applicationData.agreedAt = new Date().toISOString();
    createPayload(applicationData);
    showStep(3);

    if (config.mode === "live") {
      startLiveEkyc();
      return;
    }

    mockEkyc.hidden = false;
    setEkycStatus(
      "現在はデモモードです。カメラは起動せず、eKYC提供元へ情報を送信しません。",
    );
  }

  function completeDemo() {
    const now = new Date();
    const referenceDate = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ];
    document.querySelector("#receipt-number").textContent =
      `DEMO-${referenceDate.join("")}-${Math.floor(1000 + Math.random() * 9000)}`;
    document.querySelector("#receipt-date").textContent = new Intl.DateTimeFormat("ja-JP", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(now);
    showStep(4);
  }

  function resetDemo() {
    form.reset();
    applicationData = {};
    vendorStarted = false;
    formDirty = false;
    agreement.checked = false;
    goToEkycButton.disabled = true;
    termsBox.scrollTop = 0;
    scrollGuide.className = "scroll-instruction";
    scrollGuide.innerHTML =
      '<span aria-hidden="true">↓</span>内容をご確認ください。最後まで読むと確認済み表示に変わります';
    ekycPayload.replaceChildren();
    setEkycStatus("");
    mockEkyc.hidden = false;
    form.querySelectorAll("input, select").forEach((input) => setFieldError(input));
    showStep(1);
  }

  document.querySelectorAll("[data-open-application]").forEach((button) => {
    button.addEventListener("click", openApplication);
  });

  document.querySelectorAll("[data-close-application]").forEach((button) => {
    button.addEventListener("click", () => closeApplication());
  });

  menuToggle.addEventListener("click", toggleMobileMenu);
  mobileMenu
    .querySelectorAll("a")
    .forEach((link) =>
      link.addEventListener("click", () => closeMobileMenu({ restoreFocus: false })),
    );

  document.addEventListener("keydown", (event) => {
    if (mobileMenu.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeMobileMenu();
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = [
      ...mobileMenu.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ];
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeApplication();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeApplication();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateForm()) return;

    applicationData = readApplicationData();
    applicationData.applicationRef =
      `DEMO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    document.querySelector("#summary-name").textContent = applicationData.fullName;
    document.querySelector("#summary-route").textContent = applicationData.contractRoute;
    document.querySelector("#summary-sim-type").textContent = applicationData.simType;
    document.querySelector("#summary-payment").textContent = applicationData.paymentMethod;
    document.querySelector("#summary-tel").textContent = applicationData.tel;
    document.querySelector("#summary-email").textContent = applicationData.email;
    document.querySelector("#summary-address").textContent = [
      `〒${applicationData.postalCode}`,
      `${applicationData.prefecture}${applicationData.city}${applicationData.streetAddress}`,
      applicationData.building,
    ]
      .filter(Boolean)
      .join(" ");
    agreement.checked = false;
    goToEkycButton.disabled = true;
    showStep(2);
    window.setTimeout(unlockAgreementIfRead, 0);
  });

  form.addEventListener(
    "blur",
    (event) => {
      if (event.target.matches("input:not([type='radio']), select")) validateField(event.target);
    },
    true,
  );

  form.addEventListener("input", (event) => {
    formDirty = true;
    if (
      event.target.matches("input:not([type='radio']), select") &&
      event.target.getAttribute("aria-invalid") === "true"
    ) {
      validateField(event.target);
    }
  });

  form.addEventListener("change", () => {
    formDirty = true;
  });

  termsBox.addEventListener("scroll", unlockAgreementIfRead, { passive: true });
  agreement.addEventListener("change", () => {
    goToEkycButton.disabled = !agreement.checked;
  });
  goToEkycButton.addEventListener("click", startEkyc);
  simulateCompleteButton.addEventListener("click", completeDemo);
  restartDemoButton.addEventListener("click", resetDemo);

  dialog.querySelectorAll("[data-back-to]").forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.backTo)));
  });

  window.addEventListener("scroll", requestPageMotion, { passive: true });
  window.addEventListener(
    "resize",
    () => {
      if (window.innerWidth > 880 && !mobileMenu.hidden) {
        closeMobileMenu({ restoreFocus: false });
      }
      updateHeroMetrics();
      requestPageMotion();
    },
    { passive: true },
  );

  window.addEventListener("beforeunload", (event) => {
    if (!formDirty || currentStep === 4) return;
    event.preventDefault();
    event.returnValue = "";
  });

  reducedMotion.addEventListener?.("change", requestPageMotion);

  setBirthdateLimit();
  showStep(1, { focus: false });
  setupRevealMotion();
  updateHeroMetrics();
  updatePageMotion();
  window.setTimeout(() => body.classList.add("is-ready"), 280);
})();
