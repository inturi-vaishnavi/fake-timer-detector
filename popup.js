document.addEventListener("DOMContentLoaded", () => {
  const status = document.querySelector(".status");
  const statusText = status?.querySelector("span:last-child");
  const timerCount = document.getElementById("timer-count");
  const urgencyCount = document.getElementById("urgency-count");
  const monitoredCount = document.getElementById("monitored-count");
  const suspiciousCount = document.getElementById("suspicious-count");
  const emptyMessage = document.getElementById("empty-message");
  const detectionList = document.getElementById("detection-list");
  const behaviorEmpty = document.getElementById("behavior-empty");
  const behaviorList = document.getElementById("behavior-list");

  if (status) {
    status.setAttribute("aria-label", "Scanning this page");
  }

  function renderResults(response) {
    const timers = Array.isArray(response?.countdownTimers) ? response.countdownTimers : [];
    const urgency = Array.isArray(response?.urgencyPhrases) ? response.urgencyPhrases : [];
    const behaviorHistory = Array.isArray(response?.behaviorHistory)
      ? response.behaviorHistory
      : [];
    const results = timers.concat(urgency);

    timerCount.textContent = String(timers.length);
    urgencyCount.textContent = String(urgency.length);
    monitoredCount.textContent = String(
      Number.isInteger(response?.timersMonitored) ? response.timersMonitored : 0
    );
    suspiciousCount.textContent = String(
      Number.isInteger(response?.suspiciousEvents)
        ? response.suspiciousEvents
        : behaviorHistory.length
    );
    detectionList.replaceChildren();

    if (statusText) {
      statusText.textContent = "Scan complete";
    }
    if (status) {
      status.setAttribute("aria-label", "Scan complete");
    }

    if (results.length === 0) {
      emptyMessage.hidden = false;
      emptyMessage.textContent =
        behaviorHistory.length > 0
          ? "No static timer or urgency patterns detected"
          : "No suspicious patterns detected";
    } else {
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

    behaviorList.replaceChildren();
    if (behaviorHistory.length === 0) {
      behaviorEmpty.hidden = false;
      behaviorEmpty.textContent = "No suspicious behaviour events yet";
    } else {
      behaviorEmpty.hidden = true;
      for (const event of behaviorHistory) {
        const item = document.createElement("article");
        item.className = "detection-item";

        const label = document.createElement("strong");
        label.textContent = event.type || "Suspicious timer behaviour";

        const values = document.createElement("span");
        values.className = "detection-meta";
        values.textContent =
          `Previous: ${formatSeconds(event.previousValue)} · ` +
          `Current: ${formatSeconds(event.currentValue)} · ${event.timerId || "Unknown timer"}`;

        const explanation = document.createElement("span");
        explanation.className = "detection-snippet";
        explanation.textContent =
          event.explanation || "An unusual timer update was observed.";

        item.append(label, values, explanation);
        behaviorList.appendChild(item);
      }
    }
  }

  function formatSeconds(value) {
    if (!Number.isFinite(value) || value < 0) {
      return "Unknown";
    }
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = value % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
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
    monitoredCount.textContent = "0";
    suspiciousCount.textContent = "0";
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
