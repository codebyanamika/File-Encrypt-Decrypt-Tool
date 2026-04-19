const fileInput = document.getElementById("fileInput");
const passwordInput = document.getElementById("passwordInput");
const confirmPasswordInput = document.getElementById("confirmPasswordInput");
const confirmPasswordGroup = document.getElementById("confirmPasswordGroup");
const togglePasswordButton = document.getElementById("togglePasswordButton");
const actionButton = document.getElementById("actionButton");
const statusText = document.getElementById("statusText");
const resultInfo = document.getElementById("resultInfo");
const fileNameText = document.getElementById("fileName");
const fileHint = document.getElementById("fileHint");
const dropZone = document.getElementById("dropZone");
const passwordStrengthBar = document.getElementById("passwordStrengthBar");
const passwordStrengthText = document.getElementById("passwordStrengthText");
const modeButtons = document.querySelectorAll(".mode-btn");

let currentMode = "encrypt";
let selectedFile = null;
let isWorking = false;

function setStatus(message, type = "") {
  statusText.textContent = message;
  statusText.className = "status-text";
  if (type) {
    statusText.classList.add(type);
  }
}

function setResultInfo(message = "") {
  resultInfo.textContent = message;
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function estimateProcessingSeconds(file) {
  if (!file) return 0;
  const fixedKeyWork = 1.1;
  const ioWork = file.size / (18 * 1024 * 1024);
  return Math.max(1, Math.ceil(fixedKeyWork + ioWork));
}

function passwordScore(password) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(5, score);
}

function updatePasswordStrengthUI() {
  const password = passwordInput.value;
  const score = passwordScore(password);
  const widths = [12, 24, 45, 68, 85, 100];
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong", "Excellent"];
  const colors = ["#d35f4d", "#d35f4d", "#c08a1e", "#c08a1e", "#2e8d66", "#2e8d66"];

  passwordStrengthBar.style.width = `${widths[score]}%`;
  passwordStrengthBar.style.backgroundColor = colors[score];
  passwordStrengthText.textContent = `Password strength: ${labels[score]}`;
}

function updateActionButtonState() {
  const hasPassword = passwordInput.value.trim().length > 0;
  const confirmOk = currentMode === "decrypt" || passwordInput.value === confirmPasswordInput.value;
  const minLengthOk = passwordInput.value.trim().length >= 8;
  actionButton.disabled = !selectedFile || !hasPassword || !confirmOk || !minLengthOk || isWorking;
}

function updateButtonLabel() {
  actionButton.textContent = currentMode === "encrypt" ? "Encrypt File" : "Decrypt File";
}

function updateModeVisibility() {
  const encryptMode = currentMode === "encrypt";
  confirmPasswordGroup.style.display = encryptMode ? "grid" : "none";
}

function updateFileHint() {
  if (!selectedFile) {
    fileHint.textContent = "";
    return;
  }

  const sizeText = formatBytes(selectedFile.size);
  const eta = estimateProcessingSeconds(selectedFile);
  let hint = `${sizeText} • Approx ${eta}s processing time`;

  if (selectedFile.size > 200 * 1024 * 1024) {
    hint = `${hint} • Large file: keep this tab open until done.`;
  }

  const lowerName = selectedFile.name.toLowerCase();
  if (currentMode === "decrypt" && !lowerName.endsWith(".enc")) {
    hint = `${hint} • Warning: file may not be encrypted format.`;
  }

  if (currentMode === "encrypt" && lowerName.endsWith(".enc")) {
    hint = `${hint} • File already has .enc extension.`;
  }

  fileHint.textContent = hint;
}

function setMode(mode) {
  if (isWorking) return;
  currentMode = mode;

  for (const button of modeButtons) {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  }

  updateButtonLabel();
  updateModeVisibility();
  updateFileHint();
  setStatus("");
  setResultInfo("");
  updateActionButtonState();
}

function setSelectedFile(file) {
  selectedFile = file || null;
  fileNameText.textContent = selectedFile ? selectedFile.name : "No file selected";
  updateFileHint();
  updateActionButtonState();
}

function resetForm(options = {}) {
  const keepResult = Boolean(options.keepResult);
  selectedFile = null;
  fileInput.value = "";
  passwordInput.value = "";
  confirmPasswordInput.value = "";
  fileNameText.textContent = "No file selected";
  fileHint.textContent = "";
  if (!keepResult) {
    setResultInfo("");
  }
  updatePasswordStrengthUI();
  updateActionButtonState();
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

fileInput.addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  setSelectedFile(file || null);
  setStatus("");
  setResultInfo("");
});

passwordInput.addEventListener("input", () => {
  updatePasswordStrengthUI();
  updateActionButtonState();
  if (statusText.textContent) {
    setStatus("");
  }
  setResultInfo("");
});

confirmPasswordInput.addEventListener("input", () => {
  updateActionButtonState();
  if (currentMode === "encrypt" && confirmPasswordInput.value && confirmPasswordInput.value !== passwordInput.value) {
    setStatus("Passwords do not match.", "warning");
    return;
  }

  if (statusText.textContent === "Passwords do not match.") {
    setStatus("");
  }
});

togglePasswordButton.addEventListener("click", () => {
  const shouldShow = passwordInput.type === "password";
  passwordInput.type = shouldShow ? "text" : "password";
  confirmPasswordInput.type = shouldShow ? "text" : "password";
  togglePasswordButton.textContent = shouldShow ? "Hide" : "Show";
  togglePasswordButton.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
});

for (const button of modeButtons) {
  button.addEventListener("click", () => {
    setMode(button.dataset.mode);
  });
}

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropZone.classList.add("drag-over");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropZone.classList.remove("drag-over");
  });
});

dropZone.addEventListener("drop", (event) => {
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
  if (file) {
    setSelectedFile(file);
    setStatus("");
    setResultInfo("");
  }
});

dropZone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    fileInput.click();
  }
});

actionButton.addEventListener("click", async () => {
  if (!selectedFile || isWorking) return;

  const password = passwordInput.value.trim();
  if (!password) {
    setStatus("Enter a password to continue.", "error");
    return;
  }

  if (password.length < 8) {
    setStatus("Use at least 8 password characters.", "warning");
    return;
  }

  if (currentMode === "encrypt" && password !== confirmPasswordInput.value) {
    setStatus("Passwords do not match.", "error");
    return;
  }

  isWorking = true;
  updateActionButtonState();
  setResultInfo("");
  setStatus(currentMode === "encrypt" ? "Preparing encryption..." : "Preparing decryption...");

  try {
    const result =
      currentMode === "encrypt"
        ? await encryptFile(selectedFile, password, (message) => setStatus(message))
        : await decryptFile(selectedFile, password, (message) => setStatus(message));

    triggerDownload(result.blob, result.fileName);
    if (currentMode === "encrypt") {
      setStatus("Encryption complete. Download started.", "success");
    } else {
      setStatus("Decryption complete. Download started.", "success");
    }

    const metadataDetails =
      result.metadata && result.metadata.algorithm && result.metadata.kdf
        ? ` • ${result.metadata.algorithm} / ${result.metadata.kdf}`
        : "";

    setResultInfo(`Saved as ${result.fileName}. Keep your password safe.${metadataDetails}`);
    resetForm({ keepResult: true });
  } catch (error) {
    const message =
      error && typeof error.message === "string"
        ? error.message
        : currentMode === "encrypt"
          ? "Encryption failed. Try again."
          : "Decryption failed. Check your password or file.";
    setStatus(message, "error");
  } finally {
    isWorking = false;
    updateActionButtonState();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Ignore registration failures and continue with app usage.
    });
  });
}

updateButtonLabel();
updateModeVisibility();
updatePasswordStrengthUI();
updateActionButtonState();
