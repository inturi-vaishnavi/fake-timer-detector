document.addEventListener("DOMContentLoaded", () => {
  const status = document.querySelector(".status");
  const statusText = status?.querySelector("span:last-child");
  const timerCount = document.getElementById("timer-count");
  const urgencyCount = document.getElementById("urgency-count");
  const emptyMessage = document.getElementById("empty-message");
  const detectionList = document.getElementById("detection-list");

  if (status) {
    status.setAttribute("aria-label", "Scanning this page");
  }

  function renderResults(response) {
    const timers = Array.isArray(response?.countdownTimers) ? response.countdownTimers : [];
    const urgency = Array.isArray(response?.urgencyPhrases) ? response.urgencyPhrases : [];
    const results = timers.concat(urgency);

    timerCount.textContent = String(timers.length);
    urgencyCount.textContent = String(urgency.length);
    detectionList.replaceChildren();

    if (statusText) {
      statusText.textContent = "Scan complete";
    }
    if (status) {
      status.setAttribute("aria-label", "Scan complete");
    }

    if (results.length === 0) {
      emptyMessage.hidden = false;
      emptyMessage.textContent = "No suspicious patterns detected";
      return;
    }

    emptyMessage.hidden = true;
    for (const result of results) {
      const item = document.createElement("article");
      item.className = "detection-item";

      const label = document.createElement("strong");
      label.textContent = "Potentially misleading pattern";

      const meta = document.createElement("span");
      meta.className = "detection-meta";
      meta.textContent = `${result.category || "Unknown"} · <${result.tagName || "unknown"}>`;

      const detected = document.createElement("span");
      detected.className = "detection-snippet";
      detected.textContent = `Detected: ${result.detectedText || "Unknown text"}`;

      const snippet = document.createElement("span");
      snippet.className = "detection-snippet";
      snippet.textContent = `Context: ${result.snippet || "No surrounding text available"}`;

      item.append(label, meta, detected, snippet);
      detectionList.appendChild(item);
    }
  }

  function showUnavailable() {
    if (statusText) {
      statusText.textContent = "Scan unavailable";
    }
    if (status) {
      status.setAttribute("aria-label", "Scan unavailable");
    }
    timerCount.textContent = "0";
    urgencyCount.textContent = "0";
    emptyMessage.hidden = false;
    emptyMessage.textContent =
      "This page cannot be scanned. Reload the page or open an HTTP or HTTPS page.";
  }

  if (!chrome?.tabs || !chrome.runtime) {
    showUnavailable();
    return;
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = Array.isArray(tabs) ? tabs[0] : null;
    if (!tab?.id) {
      showUnavailable();
      return;
    }

    chrome.tabs.sendMessage(tab.id, { action: "scan" }, (response) => {
      if (chrome.runtime.lastError) {
        showUnavailable();
        return;
      }

      if (!response) {
        showUnavailable();
        return;
      }

      renderResults(response);
    });
  });
});
