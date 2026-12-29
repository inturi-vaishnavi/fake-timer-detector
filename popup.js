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
  const rescanButton = document.getElementById("rescan-button");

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

  function renderResults(response) {
    const timers = Array.isArray(response?.countdownTimers)
      ? response.countdownTimers
      : [];
    const urgency = Array.isArray(response?.urgencyPhrases)
      ? response.urgencyPhrases
      : [];
    const behaviorHistory = Array.isArray(response?.behaviorHistory)
      ? response.behaviorHistory
      : [];
    const results = timers.concat(urgency);

    if (timerCount) {
      timerCount.textContent = String(timers.length);
    }
    if (urgencyCount) {
      urgencyCount.textContent = String(urgency.length);
    }
    if (monitoredCount) {
      monitoredCount.textContent = String(
        Number.isInteger(response?.timersMonitored)
          ? response.timersMonitored
          : 0
      );
    }
    if (suspiciousCount) {
      suspiciousCount.textContent = String(
        Number.isInteger(response?.suspiciousEvents)
          ? response.suspiciousEvents
          : behaviorHistory.length
      );
    }
    if (detectionList) {
      detectionList.replaceChildren();
    }

    if (statusText) {
      statusText.textContent = "Scan complete";
    }
    if (status) {
      status.setAttribute("aria-label", "Scan complete");
    }

    if (emptyMessage) {
      if (results.length === 0) {
        emptyMessage.hidden = false;
        emptyMessage.textContent = behaviorHistory.length > 0
          ? "No static timer or urgency patterns detected"
          : "No suspicious patterns detected";
      } else {
        emptyMessage.hidden = true;
      }
    }

    if (detectionList) {
      for (const result of results) {
        const item = document.createElement("article");
        item.className = "detection-item";

        const label = document.createElement("strong");
        label.textContent = "Potentially misleading pattern";

        const meta = document.createElement("span");
        meta.className = "detection-meta";
        meta.textContent =
          `${result.category || "Unknown"} · <${result.tagName || "unknown"}>`;

        const detected = document.createElement("span");
        detected.className = "detection-snippet";
        detected.textContent =
          `Detected: ${result.detectedText || "Unknown text"}`;

        const snippet = document.createElement("span");
        snippet.className = "detection-snippet";
        snippet.textContent =
          `Context: ${result.snippet || "No surrounding text available"}`;

        item.append(label, meta, detected, snippet);
        detectionList.appendChild(item);
      }
    }

    if (behaviorList) {
      behaviorList.replaceChildren();
    }
    if (behaviorEmpty) {
      if (behaviorHistory.length === 0) {
        behaviorEmpty.hidden = false;
        behaviorEmpty.textContent = "No suspicious behaviour events yet";
      } else {
        behaviorEmpty.hidden = true;
      }
    }

    if (behaviorList) {
      for (const event of behaviorHistory) {
        const item = document.createElement("article");
        item.className = "detection-item";

        const highSeverity =
          event.type === "Possible timer reset" ||
          event.type === "Repeated restart";
        item.classList.add(
          highSeverity ? "behavior-item-high" : "behavior-item-medium"
        );

        const label = document.createElement("strong");
        label.textContent = event.type || "Suspicious timer behaviour";

        const severity = document.createElement("span");
        severity.className = "severity-label";
        severity.textContent = highSeverity ? "High review priority" : "Review";

        const values = document.createElement("span");
        values.className = "detection-meta";
        values.textContent =
          `Previous: ${formatSeconds(event.previousValue)} · ` +
          `Current: ${formatSeconds(event.currentValue)} · ` +
          `${event.timerId || "Unknown timer"}`;

        const explanation = document.createElement("span");
        explanation.className = "detection-snippet";
        explanation.textContent =
          event.explanation || "An unusual timer update was observed.";

        item.append(label, severity, values, explanation);
        behaviorList.appendChild(item);
      }
    }

    if (rescanButton) {
      rescanButton.disabled = false;
      rescanButton.textContent = "Rescan this page";
    }
  }

  function showUnavailable() {
    if (statusText) {
      statusText.textContent = "Scan unavailable";
    }
    if (status) {
      status.setAttribute("aria-label", "Scan unavailable");
    }
    if (timerCount) timerCount.textContent = "0";
    if (urgencyCount) urgencyCount.textContent = "0";
    if (monitoredCount) monitoredCount.textContent = "0";
    if (suspiciousCount) suspiciousCount.textContent = "0";
    if (emptyMessage) {
      emptyMessage.hidden = false;
      emptyMessage.textContent =
        "This page cannot be scanned. Reload the page or open an HTTP or HTTPS page.";
    }
    if (behaviorEmpty) {
      behaviorEmpty.hidden = false;
      behaviorEmpty.textContent = "No behaviour history available";
    }
    if (rescanButton) {
      rescanButton.disabled = false;
      rescanButton.textContent = "Retry rescan";
    }
  }

  function requestScan() {
    if (!globalThis.chrome?.tabs || !globalThis.chrome?.runtime) {
      showUnavailable();
      return;
    }
    if (statusText) {
      statusText.textContent = "Scanning this page";
    }
    if (status) {
      status.setAttribute("aria-label", "Scanning this page");
    }
    if (rescanButton) {
      rescanButton.disabled = true;
      rescanButton.textContent = "Scanning...";
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = Array.isArray(tabs) ? tabs[0] : null;
      if (!tab?.id) {
        showUnavailable();
        return;
      }

      chrome.tabs.sendMessage(tab.id, { action: "scan" }, (response) => {
        if (chrome.runtime.lastError || !response) {
          showUnavailable();
          return;
        }
        renderResults(response);
      });
    });
  }

  if (rescanButton) {
    rescanButton.addEventListener("click", requestScan);
  }
  requestScan();
});
