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
  const corporateFields = document.querySelector("#corporate-fields");
  const simCount = document.querySelector("#simCount");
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
    organizationName: "法人名を入力してください",
    organizationNameKana: "法人名を全角カタカナで入力してください",
    fullName: "お名前を入力してください",
    fullNameKana: "フリガナを全角カタカナで入力してください",
    birthdate: "生年月日を入力してください",
    tel: "電話番号を10〜11桁の数字で入力してください",
    address: "現住所を入力してください",
    email: "正しいメールアドレスを入力してください",
    simCount: "希望回線数を1〜100の範囲で入力してください",
    paymentMethod: "お支払い方法を選択してください",
  };

  let applicationData = {};
  let vendorStarted = false;
  let scrollFrame = 0;
  let closeTimer = 0;

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function updatePageMotion() {
    scrollFrame = 0;
    const scrollY = window.scrollY;
    const distance = Math.max(hero.offsetHeight - window.innerHeight, 1);
    const progress = clamp((scrollY - hero.offsetTop) / distance, 0, 1);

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

  function closeMobileMenu() {
    mobileMenu.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
    body.classList.remove("menu-open");
  }

  function toggleMobileMenu() {
    const shouldOpen = mobileMenu.hidden;
    mobileMenu.hidden = !shouldOpen;
    menuToggle.setAttribute("aria-expanded", String(shouldOpen));
    body.classList.toggle("menu-open", shouldOpen);
    if (shouldOpen) {
      mobileMenu.querySelector("a, button")?.focus();
    }
  }

  function updateCorporateFields() {
    const isCorporate = form.elements.applicantType.value === "corporate";
    corporateFields.hidden = !isCorporate;
    ["organizationName", "organizationNameKana"].forEach((name) => {
      const input = form.elements[name];
      input.required = isCorporate;
      if (!isCorporate) setFieldError(input);
    });
  }

  function setMaxBirthdate() {
    const today = new Date();
    const maximum = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    form.elements.birthdate.max = [
      maximum.getFullYear(),
      String(maximum.getMonth() + 1).padStart(2, "0"),
      String(maximum.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function normalizeValue(input) {
    const value = input.value.trim();
    if (
      ["organizationName", "organizationNameKana", "fullName", "fullNameKana", "address"].includes(
        input.name,
      )
    ) {
      return value.replace(/\u3000/g, " ").replace(/\s+/g, " ");
    }
    if (input.name === "tel") {
      return value.replace(/[‐‑‒–—―ー−\s]/g, "-");
    }
    return value;
  }

  function setFieldError(input, message = "") {
    if (!input?.name) return;
    const output = form.querySelector(`[data-error-for="${input.name}"]`);
    input.setAttribute("aria-invalid", message ? "true" : "false");
    if (!output) return;

    output.textContent = message;
    if (!output.id) output.id = `error-${input.name}`;
    if (message) input.setAttribute("aria-describedby", output.id);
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
    } else if (input.name === "birthdate" && input.value) {
      const selected = new Date(`${input.value}T00:00:00`);
      const maximum = new Date(`${input.max}T00:00:00`);
      if (selected > maximum) message = "18歳以上の方が対象です";
    }

    setFieldError(input, message);
    return !message;
  }

  function validateForm() {
    const fields = [...form.querySelectorAll("input:not([type='radio']), select")];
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
        window.setTimeout(() => heading.focus({ preventScroll: true }), 100);
      }
    }
  }

  function openApplication() {
    closeMobileMenu();
    window.clearTimeout(closeTimer);
    dialog.classList.remove("is-closing");
    if (!dialog.open) dialog.showModal();
    body.classList.add("dialog-open");
    showStep(1, { focus: false });
    window.setTimeout(() => dialog.querySelector("#application-title")?.focus(), 100);
  }

  function finishClosingDialog() {
    if (dialog.open) dialog.close();
    dialog.classList.remove("is-closing");
    body.classList.remove("dialog-open");
  }

  function closeApplication() {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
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

    agreement.disabled = false;
    scrollGuide.classList.add("is-read");
    scrollGuide.textContent = "✓ 最後までご確認いただきました";
  }

  function createPayload(data) {
    ekycPayload.replaceChildren();
    Object.entries(data).forEach(([name, value]) => {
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
        if (window.pic && typeof window.pic.updateRedirectUrlParams === "function") {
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

  function setupCompletionEvent(pic) {
    document.addEventListener(
      "completed.pic",
      (event) => {
        const detail = event.detail || {};
        const ocr = Array.isArray(detail.ocr) ? detail.ocr[0] : detail.ocr;
        pic.updateRedirectUrlParams({
          id: detail.id || "",
          type: ocr?.type || "",
        });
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
        "本番タグが未設定です。ekyc-config.js にeKYC提供元から発行されたSHOWCASE用タグを設定してください。",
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
          "本人確認サービスを読み込めませんでした。タグ設定と公開URLを確認してください。",
          "error",
        );
      };
      document.body.append(script);
    }

    try {
      const pic = await waitForPic(config.loadTimeoutMs);
      pic.updateRedirectUrlParams({
        applicantType: applicationData.applicantType || "",
        organizationName: applicationData.organizationName || "",
        email: applicationData.email || "",
        tel: applicationData.tel || "",
        simCount: applicationData.simCount || "",
        paymentMethod: applicationData.paymentMethod || "",
      });
      setupCompletionEvent(pic);
      setEkycStatus("オンライン本人確認サービスに接続しました。", "live");
    } catch (error) {
      vendorStarted = false;
      mockEkyc.hidden = false;
      setEkycStatus(error.message, "error");
    }
  }

  function startEkyc() {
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
    const dateParts = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
      String(now.getHours()).padStart(2, "0"),
      String(now.getMinutes()).padStart(2, "0"),
    ];
    document.querySelector("#receipt-number").textContent =
      `DEMO-${dateParts.slice(0, 3).join("")}-${Math.floor(1000 + Math.random() * 9000)}`;
    document.querySelector("#receipt-date").textContent =
      `${dateParts[0]}年${dateParts[1]}月${dateParts[2]}日 ${dateParts[3]}:${dateParts[4]}`;
    showStep(4);
  }

  function resetDemo() {
    form.reset();
    applicationData = {};
    vendorStarted = false;
    agreement.checked = false;
    agreement.disabled = true;
    goToEkycButton.disabled = true;
    termsBox.scrollTop = 0;
    scrollGuide.className = "scroll-instruction";
    scrollGuide.innerHTML =
      '<span aria-hidden="true">↓</span>最後までスクロールしてご確認ください';
    ekycPayload.replaceChildren();
    setEkycStatus("");
    mockEkyc.hidden = false;
    form.querySelectorAll("input, select").forEach((input) => setFieldError(input));
    updateCorporateFields();
    showStep(1);
  }

  document.querySelectorAll("[data-open-application]").forEach((button) => {
    button.addEventListener("click", openApplication);
  });

  document.querySelectorAll("[data-close-application]").forEach((button) => {
    button.addEventListener("click", closeApplication);
  });

  menuToggle.addEventListener("click", toggleMobileMenu);
  mobileMenu.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMobileMenu));

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeApplication();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeApplication();
  });

  form.elements.applicantType.forEach((radio) => {
    radio.addEventListener("change", updateCorporateFields);
  });

  document.querySelectorAll("[data-count-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const adjustment = button.dataset.countAction === "plus" ? 1 : -1;
      simCount.value = String(clamp((Number(simCount.value) || 1) + adjustment, 1, 100));
      simCount.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateForm()) return;

    applicationData = readApplicationData();
    document.querySelector("#summary-name").textContent =
      applicationData.applicantType === "corporate"
        ? applicationData.organizationName
        : applicationData.fullName;
    document.querySelector("#summary-count").textContent = `${applicationData.simCount}回線`;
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
    if (
      event.target.matches("input:not([type='radio']), select") &&
      event.target.getAttribute("aria-invalid") === "true"
    ) {
      validateField(event.target);
    }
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

  document.addEventListener("completed.pic", () => {
    if (config.mode !== "live") return;
    setEkycStatus("本人確認情報を受け付けました。完了画面へ移動します。", "live");
  });

  window.addEventListener("scroll", requestPageMotion, { passive: true });
  window.addEventListener("resize", requestPageMotion, { passive: true });

  setMaxBirthdate();
  updateCorporateFields();
  showStep(1, { focus: false });
  setupRevealMotion();
  updatePageMotion();
  window.setTimeout(() => body.classList.add("is-ready"), 280);
})();
