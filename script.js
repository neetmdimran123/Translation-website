// =============================================
// QuickTranslate – Language Translator Script
// Uses free translation APIs with smart fallback
// =============================================

// List of supported languages (code + display name)
const LANGUAGES = [
  { code: "ar", name: "Arabic" },
  { code: "bn", name: "Bengali" },
  { code: "zh-CN", name: "Chinese (Simplified)" },
  { code: "zh-TW", name: "Chinese (Traditional)" },
  { code: "nl", name: "Dutch" },
  { code: "en", name: "English" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "el", name: "Greek" },
  { code: "he", name: "Hebrew" },
  { code: "hi", name: "Hindi" },
  { code: "id", name: "Indonesian" },
  { code: "it", name: "Italian" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "pl", name: "Polish" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "es", name: "Spanish" },
  { code: "sv", name: "Swedish" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "th", name: "Thai" },
  { code: "tr", name: "Turkish" },
  { code: "uk", name: "Ukrainian" },
  { code: "ur", name: "Urdu" },
  { code: "vi", name: "Vietnamese" }
];

const GOOGLE_API_URL = "https://translate.googleapis.com/translate_a/single";
const MYMEMORY_API_URL = "https://api.mymemory.translated.net/get";
const MAX_CHARS = 500;
const REQUEST_TIMEOUT_MS = 12000;

// DOM Elements
const sourceLangSelect = document.getElementById("source-lang");
const targetLangSelect = document.getElementById("target-lang");
const swapBtn = document.getElementById("swap-btn");
const sourceText = document.getElementById("source-text");
const targetText = document.getElementById("target-text");
const charCount = document.getElementById("char-count");
const detectedBadge = document.getElementById("detected-badge");
const loadingIndicator = document.getElementById("loading-indicator");
const translateBtn = document.getElementById("translate-btn");
const translateBtnText = document.getElementById("translate-btn-text");
const translateIcon = document.getElementById("translate-icon");
const btnSpinner = document.getElementById("btn-spinner");
const clearBtn = document.getElementById("clear-btn");
const copyBtn = document.getElementById("copy-btn");
const copyBtnText = document.getElementById("copy-btn-text");
const copyIcon = document.getElementById("copy-icon");
const copyStatus = document.getElementById("copy-status");
const errorBox = document.getElementById("error-box");
const errorMessage = document.getElementById("error-message");
const dismissErrorBtn = document.getElementById("dismiss-error-btn");

// SVG icon markup for Copy button states
const COPY_ICON_SVG = `
  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
`;

const CHECK_ICON_SVG = `
  <polyline points="20 6 9 17 4 12" />
`;

// App State
let activeController = null;
let copyResetTimer = null;
let lastDetectedLang = null;

/**
 * Populate source and target language dropdowns.
 */
function populateLanguageDropdowns() {
  // Add "Auto Detect" option to source language dropdown only
  const autoOption = document.createElement("option");
  autoOption.value = "autodetect";
  autoOption.textContent = "Auto Detect";
  sourceLangSelect.appendChild(autoOption);

  LANGUAGES.forEach(({ code, name }) => {
    const sourceOption = document.createElement("option");
    sourceOption.value = code;
    sourceOption.textContent = name;
    sourceLangSelect.appendChild(sourceOption);

    const targetOption = document.createElement("option");
    targetOption.value = code;
    targetOption.textContent = name;
    targetLangSelect.appendChild(targetOption);
  });

  // Set sensible default languages
  sourceLangSelect.value = "en";
  targetLangSelect.value = "es";
}

/**
 * Update the character count indicator below the source text box.
 */
function updateCharCount() {
  const count = sourceText.value.length;
  charCount.textContent = `${count} / ${MAX_CHARS}`;
  charCount.classList.toggle("limit-reached", count >= MAX_CHARS);
}

/**
 * Show an error message inside the alert banner.
 */
function showError(message) {
  errorMessage.textContent = message;
  errorBox.classList.remove("hidden");
}

/**
 * Hide the error alert banner.
 */
function hideError() {
  errorMessage.textContent = "";
  errorBox.classList.add("hidden");
}

/**
 * Hide the detected language badge.
 */
function clearDetectedBadge() {
  lastDetectedLang = null;
  detectedBadge.textContent = "";
  detectedBadge.classList.add("hidden");
}

/**
 * Toggle loading state on the button and target panel.
 */
function setLoading(isLoading) {
  translateBtn.disabled = isLoading;
  translateBtnText.textContent = isLoading ? "Translating..." : "Translate";
  btnSpinner.classList.toggle("hidden", !isLoading);
  translateIcon.classList.toggle("hidden", isLoading);
  loadingIndicator.classList.toggle("hidden", !isLoading);
}

/**
 * Reset the Copy button back to its default appearance.
 */
function resetCopyFeedback() {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
  copyBtn.classList.remove("copied");
  copyBtnText.textContent = "Copy";
  copyIcon.innerHTML = COPY_ICON_SVG;
  copyStatus.textContent = "";
}

/**
 * Primary translator: returns accurate machine translations and supports auto-detection.
 */
async function fetchPrimaryTranslation(text, sourceLang, targetLang, signal) {
  const sl = sourceLang === "autodetect" ? "auto" : sourceLang;
  const url =
    `${GOOGLE_API_URL}?client=gtx` +
    `&sl=${encodeURIComponent(sl)}` +
    `&tl=${encodeURIComponent(targetLang)}` +
    `&dt=t&q=${encodeURIComponent(text)}`;

  const response = await fetch(url, { signal });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Too many translation requests right now. Please wait a moment and try again.");
    }
    throw new Error(`Translation service returned an error (${response.status}).`);
  }

  const data = await response.json();

  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error("Received an unexpected response from the translation service.");
  }

  const translatedText = data[0]
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === "string" ? segment[0] : ""))
    .join("");

  if (!translatedText.trim()) {
    throw new Error("No translation was returned. Please try again with different text.");
  }

  return {
    translatedText,
    detectedLanguage: typeof data[2] === "string" ? data[2] : null
  };
}

/**
 * Fallback translator: MyMemory API (used if the primary service is unavailable).
 */
async function fetchMyMemoryTranslation(text, sourceLang, targetLang, signal) {
  const langPair = `${sourceLang}|${targetLang}`;
  const url = `${MYMEMORY_API_URL}?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`;

  const response = await fetch(url, { signal });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Too many translation requests right now. Please wait a moment and try again.");
    }
    throw new Error(`Translation service returned an error (${response.status}). Please try again.`);
  }

  const data = await response.json();

  if (!data || !data.responseData) {
    throw new Error("Received an unexpected response from the translation service.");
  }

  const statusCode = Number(data.responseStatus);
  if (statusCode && statusCode !== 200) {
    const details = data.responseDetails || "Unable to complete translation right now.";
    throw new Error(details);
  }

  const translatedText = data.responseData.translatedText;

  if (typeof translatedText !== "string" || !translatedText.trim()) {
    throw new Error("No translation was returned. Please try again with different text.");
  }

  if (translatedText.toUpperCase().includes("MYMEMORY WARNING")) {
    throw new Error("Daily free translation limit reached. Please try again later.");
  }

  return {
    translatedText,
    detectedLanguage: data.responseData.detectedLanguage || null
  };
}

/**
 * Translate text using the primary free translation API with MyMemory fallback.
 */
async function translateText() {
  const text = sourceText.value.trim();
  const sourceLang = sourceLangSelect.value;
  const targetLang = targetLangSelect.value;

  hideError();
  resetCopyFeedback();

  // Validate input
  if (!text) {
    showError("Please enter some text to translate.");
    sourceText.focus();
    return;
  }

  if (sourceLang === targetLang) {
    showError("Source and target languages cannot be the same. Please choose a different language.");
    return;
  }

  if (!navigator.onLine) {
    showError("You appear to be offline. Please check your internet connection and try again.");
    return;
  }

  // Cancel any previous in-flight request
  if (activeController) {
    activeController.abort();
  }

  const controller = new AbortController();
  activeController = controller;
  const timeoutId = setTimeout(() => controller.abort("timeout"), REQUEST_TIMEOUT_MS);

  setLoading(true);
  clearDetectedBadge();

  try {
    let result;

    try {
      result = await fetchPrimaryTranslation(text, sourceLang, targetLang, controller.signal);
    } catch (primaryError) {
      // Stop immediately if cancelled or timed out
      if (primaryError.name === "AbortError" || controller.signal.aborted) {
        throw primaryError;
      }
      // Fall back to MyMemory API if the primary service fails
      result = await fetchMyMemoryTranslation(text, sourceLang, targetLang, controller.signal);
    }

    targetText.value = result.translatedText;

    // Show detected language badge when using Auto Detect
    if (sourceLang === "autodetect" && result.detectedLanguage) {
      const detectedCode = result.detectedLanguage;
      const baseDetected = detectedCode.toLowerCase().split("-")[0];
      const matched = LANGUAGES.find(
        (lang) =>
          lang.code.toLowerCase() === detectedCode.toLowerCase() ||
          lang.code.toLowerCase() === baseDetected
      );

      if (matched) {
        lastDetectedLang = matched.code;
        detectedBadge.textContent = `Detected: ${matched.name}`;
        detectedBadge.classList.remove("hidden");
      }
    }
  } catch (error) {
    // Ignore aborts triggered by Clear or a newer request
    if (error.name === "AbortError" || controller.signal.aborted) {
      if (controller.signal.reason === "timeout") {
        showError("The translation request timed out. Please check your connection and try again.");
      }
      return;
    }

    const message =
      error.name === "TypeError"
        ? "Could not reach the translation service. Please check your internet connection."
        : error.message || "Translation failed. Please try again.";

    showError(message);
  } finally {
    clearTimeout(timeoutId);
    if (activeController === controller) {
      activeController = null;
      setLoading(false);
    }
  }
}

/**
 * Swap the source and target languages (and their text boxes).
 */
function swapLanguages() {
  hideError();
  resetCopyFeedback();

  const currentSource = sourceLangSelect.value;
  const currentTarget = targetLangSelect.value;

  // Handle swapping when source is set to "Auto Detect"
  if (currentSource === "autodetect") {
    const newTarget =
      lastDetectedLang && lastDetectedLang !== currentTarget
        ? lastDetectedLang
        : currentTarget !== "en"
          ? "en"
          : null;

    if (!newTarget) {
      showError("Please select a specific source language before swapping.");
      return;
    }

    sourceLangSelect.value = currentTarget;
    targetLangSelect.value = newTarget;
  } else {
    sourceLangSelect.value = currentTarget;
    targetLangSelect.value = currentSource;
  }

  // Swap the text inside both boxes
  const tempText = sourceText.value;
  sourceText.value = targetText.value;
  targetText.value = tempText;

  clearDetectedBadge();
  updateCharCount();

  // Trigger smooth rotation animation on the swap button
  swapBtn.classList.toggle("rotated");
}

/**
 * Clear both text boxes and reset status messages.
 */
function clearAll() {
  if (activeController) {
    activeController.abort("clear");
    activeController = null;
    setLoading(false);
  }

  sourceText.value = "";
  targetText.value = "";
  updateCharCount();
  clearDetectedBadge();
  hideError();
  resetCopyFeedback();
  sourceText.focus();
}

/**
 * Copy translated text to the clipboard with a fallback for older browsers.
 */
async function copyTranslatedText() {
  const textToCopy = targetText.value;

  if (!textToCopy.trim()) {
    showError("Nothing to copy yet. Translate some text first.");
    return;
  }

  hideError();

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(textToCopy);
    } else {
      // Fallback copy method for file:// URLs or non-HTTPS contexts
      const tempTextarea = document.createElement("textarea");
      tempTextarea.value = textToCopy;
      tempTextarea.setAttribute("readonly", "");
      tempTextarea.style.position = "fixed";
      tempTextarea.style.opacity = "0";
      document.body.appendChild(tempTextarea);
      tempTextarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(tempTextarea);

      if (!copied) {
        throw new Error("Copy command failed.");
      }
    }

    // Show visual confirmation
    resetCopyFeedback();
    copyBtn.classList.add("copied");
    copyBtnText.textContent = "Copied!";
    copyIcon.innerHTML = CHECK_ICON_SVG;
    copyStatus.textContent = "Copied to clipboard";

    copyResetTimer = setTimeout(resetCopyFeedback, 2200);
  } catch {
    showError("Could not copy text automatically. Please select the text and copy it manually.");
  }
}

// =============================================
// Event Listeners
// =============================================
translateBtn.addEventListener("click", translateText);
swapBtn.addEventListener("click", swapLanguages);
clearBtn.addEventListener("click", clearAll);
copyBtn.addEventListener("click", copyTranslatedText);
dismissErrorBtn.addEventListener("click", hideError);

sourceText.addEventListener("input", () => {
  updateCharCount();
  if (!errorBox.classList.contains("hidden")) {
    hideError();
  }
});

// Keyboard shortcut: Ctrl + Enter (or Cmd + Enter on Mac) to translate
sourceText.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    translateText();
  }
});

sourceLangSelect.addEventListener("change", () => {
  clearDetectedBadge();
  hideError();
});

targetLangSelect.addEventListener("change", hideError);

// Initialize App
populateLanguageDropdowns();
updateCharCount();
