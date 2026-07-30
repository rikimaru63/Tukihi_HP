(() => {
  "use strict";

  const config = {
    mode: "mock",
    scriptUrl: "",
    loadTimeoutMs: 10000,
    ...(window.TSUKIHI_EKYC_CONFIG || {}),
  };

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
  const panels = [...document.querySelectorAll("[data-step-panel]")];
  const progressSteps = [...document.querySelectorAll("[data-progress-step]")];

  const fieldMessages = {
    procedureType: "お手続きの種類を選択してください",
    fullName: "お名前を入力してください",
    fullNameKana: "フリガナを全角カタカナで入力してください",
    birthdate: "生年月日を入力してください",
    tel: "電話番号を10〜11桁の数字で入力してください",
    address: "現住所を入力してください",
    email: "正しいメールアドレスを入力してください",
  };

  let applicationData = {};
  let vendorStarted = false;

  function normalizeValue(input) {
    const value = input.value.trim();
    if (["fullName", "fullNameKana", "address"].includes(input.name)) {
      return value.replace(/\u3000/g, " ").replace(/\s+/g, " ");
    }
    if (input.name === "tel") {
      return value.replace(/[‐‑‒–—―ー−\s]/g, "-");
    }
    return value;
  }

  function setMaxBirthdate() {
    const birthdate = form.elements.birthdate;
    const today = new Date();
    const maxDate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    birthdate.max = [
      maxDate.getFullYear(),
      String(maxDate.getMonth() + 1).padStart(2, "0"),
      String(maxDate.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function setFieldError(input, message = "") {
    const output = document.querySelector(`[data-error-for="${input.name}"]`);
    input.setAttribute("aria-invalid", message ? "true" : "false");
    if (output) {
      output.textContent = message;
      if (!output.id) output.id = `error-${input.name}`;
      if (message) input.setAttribute("aria-describedby", output.id);
      else input.removeAttribute("aria-describedby");
    }
  }

  function validateField(input) {
    input.value = normalizeValue(input);
    let message = "";

    if (input.validity.valueMissing) {
      message = fieldMessages[input.name] || "この項目を入力してください";
    } else if (input.validity.typeMismatch || input.validity.patternMismatch) {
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
    const fields = [...form.querySelectorAll("input, select")];
    const invalidFields = fields.filter((input) => !validateField(input));
    if (invalidFields.length) {
      invalidFields[0].focus();
      invalidFields[0].scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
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
      const active = itemStep === step;
      item.classList.toggle("is-active", active);
      item.classList.toggle("is-complete", itemStep < step || step === 4);
      if (active) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  }

  function showStep(step, { focus = true } = {}) {
    panels.forEach((panel) => {
      const active = Number(panel.dataset.stepPanel) === step;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    updateProgress(step);

    window.scrollTo({ top: 0, behavior: "smooth" });
    if (focus) {
      const heading = document.querySelector(`[data-step-panel="${step}"] h2`);
      if (heading) {
        heading.tabIndex = -1;
        window.setTimeout(() => heading.focus({ preventScroll: true }), 100);
      }
    }
  }

  function unlockAgreementIfRead() {
    const remaining = termsBox.scrollHeight - termsBox.scrollTop - termsBox.clientHeight;
    if (remaining <= 20) {
      agreement.disabled = false;
      scrollGuide.classList.add("is-read");
      scrollGuide.textContent = "✓ 最後までご確認いただきました";
    }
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
        "本番タグが未設定です。ekyc-config.js にショーケース社発行のつきひ用タグを設定してください。",
        "error",
      );
      return;
    }

    mockEkyc.hidden = true;
    setEkycStatus("本人確認サービスを安全に読み込んでいます…", "live");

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

    try {
      const pic = await waitForPic(config.loadTimeoutMs);
      pic.updateRedirectUrlParams({
        procedureType: applicationData.procedureType || "",
        email: applicationData.email || "",
        tel: applicationData.tel || "",
      });
      setupCompletionEvent(pic);
      setEkycStatus("ショーケース社の本人確認サービスに接続しました。", "live");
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
      "現在はデモモードです。カメラは起動せず、ショーケース社へ情報を送信しません。",
    );
  }

  function completeDemo() {
    const now = new Date();
    const stamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
      String(now.getHours()).padStart(2, "0"),
      String(now.getMinutes()).padStart(2, "0"),
    ];
    document.querySelector("#receipt-number").textContent =
      `DEMO-${stamp.slice(0, 3).join("")}-${Math.floor(1000 + Math.random() * 9000)}`;
    document.querySelector("#receipt-date").textContent =
      `${stamp[0]}年${stamp[1]}月${stamp[2]}日 ${stamp[3]}:${stamp[4]}`;
    showStep(4);
  }

  function resetDemo() {
    form.reset();
    applicationData = {};
    agreement.checked = false;
    agreement.disabled = true;
    goToEkycButton.disabled = true;
    termsBox.scrollTop = 0;
    scrollGuide.className = "scroll-guide";
    scrollGuide.innerHTML = '<span aria-hidden="true">↓</span>最後までスクロールすると同意できます';
    ekycPayload.replaceChildren();
    setEkycStatus("");
    [...form.querySelectorAll("input, select")].forEach((input) => setFieldError(input));
    showStep(1);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateForm()) return;
    applicationData = readApplicationData();
    showStep(2);
    window.setTimeout(unlockAgreementIfRead, 0);
  });

  form.addEventListener(
    "blur",
    (event) => {
      if (event.target.matches("input, select")) validateField(event.target);
    },
    true,
  );

  form.addEventListener("input", (event) => {
    if (event.target.matches("input, select") && event.target.getAttribute("aria-invalid") === "true") {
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

  document.querySelectorAll("[data-back-to]").forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.backTo)));
  });

  document.addEventListener("completed.pic", () => {
    if (config.mode !== "live") return;
    setEkycStatus("本人確認情報を受け付けました。完了画面へ移動します。", "live");
  });

  setMaxBirthdate();
  showStep(1, { focus: false });
})();
