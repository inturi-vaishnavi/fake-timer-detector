(() => {
  const SKIPPED_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT",
    "OPTION", "TEMPLATE", "SVG", "CANVAS"
  ]);

  const URGENCY_PATTERN =
    /\b(?:limited\s+time\s+offer|hurry\s+up|offer\s+ends\s+soon|only\s+(?:(?:a\s+)?few|\d+(?:\s+(?:minutes?|hours?|items?|products?))?)\s+left|sale\s+ends\s+today|don['’]?t\s+miss\s+out|last\s+chance)\b/i;
  const COLON_DURATION_PATTERN = /\b(?:\d{1,2}:){1,2}\d{2}\b/g;
  const TEXT_DURATION_PATTERN =
    /\b(?:\d{1,2}\s*(?:hours?|hrs?|hr)\b(?:\s*(?:and\s*)?\d{1,2}\s*(?:minutes?|mins?|min)\b)?(?:\s*(?:and\s*)?\d{1,2}\s*(?:seconds?|secs?|sec)\b)?|\d{1,2}\s*(?:minutes?|mins?|min)\b(?:\s*(?:and\s*)?\d{1,2}\s*(?:seconds?|secs?|sec)\b)?|\d{1,2}\s*(?:seconds?|secs?|sec)\b)/i;

  const timerRecords = new Map();
  const suspiciousHistory = [];
  let timerSequence = 0;
  let observationTimer = null;
  let mutationObserver = null;
  const MAX_HISTORY = 20;

  function normalizeText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function isSkippedElement(element) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) {
      return false;
    }
    if (SKIPPED_TAGS.has(element.tagName)) {
      return true;
    }
    if (element.getAttribute("aria-hidden") === "true") {
      return true;
    }
    const style = window.getComputedStyle(element);
    return style.display === "none" || style.visibility === "hidden";
  }

  function isInsideSkippedElement(element) {
    let current = element;
    while (current && current !== document.documentElement) {
      if (isSkippedElement(current)) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  function surroundingText(element) {
    if (!element) {
      return "";
    }
    const parentText = normalizeText(
      element.parentElement?.innerText || element.parentElement?.textContent
    );
    if (parentText) {
      return parentText.length > 120 ? `${parentText.slice(0, 117)}...` : parentText;
    }
    const label = normalizeText(
      element.getAttribute("aria-label") || element.getAttribute("title")
    );
    return label.length > 120 ? `${label.slice(0, 117)}...` : label;
  }

  function hasClockContext(text) {
    return /\b(?:clock|time|today at|local time|timestamp|date|published|updated|last seen|phone|tel)\b/i.test(text);
  }

  function hasDurationContext(text) {
    return /\b(?:expires?|ends?|left|remaining|only|hurry|limited|sale|offer|timer|countdown|deal|minutes?|seconds?|hours?)\b/i.test(text);
  }

  function isLikelyClockMatch(match, surrounding) {
    const parts = match.split(":").map(Number);
    if (parts.length === 2) {
      if (parts[0] > 59 || parts[1] > 59) {
        return false;
      }
    } else if (parts.length === 3) {
      if (parts[0] > 23 || parts[1] > 59 || parts[2] > 59) {
        return false;
      }
    }

    if (/\b(?:am|pm|phone|tel|telephone)\b/i.test(surrounding)) {
      return false;
    }
    if (/(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(\d{2,4}[/-]\d{1,2}[/-]\d{1,2})/.test(surrounding)) {
      return false;
    }

    if (parts.length === 2) {
      return hasDurationContext(surrounding);
    }

    if (hasClockContext(surrounding) && !hasDurationContext(surrounding)) {
      return false;
    }
    return true;
  }

  function isLikelyTextDurationContext(text) {
    return !/\b(?:ago|before|read|walk|drive|flight|delivery|published|updated)\b/i.test(text);
  }

  function parseDuration(text) {
    const colonMatch = text.match(COLON_DURATION_PATTERN);
    if (colonMatch) {
      const match = colonMatch[0];
      const parts = match.split(":").map(Number);
      if (parts.length === 2) {
        if (parts[0] > 59 || parts[1] > 59) {
          return null;
        }
        return { display: match, seconds: parts[0] * 60 + parts[1] };
      }
      if (parts.length === 3) {
        if (parts[0] > 23 || parts[1] > 59 || parts[2] > 59) {
          return null;
        }
        return {
          display: match,
          seconds: parts[0] * 3600 + parts[1] * 60 + parts[2]
        };
      }
    }

    const durationMatch = text.match(TEXT_DURATION_PATTERN);
    if (!durationMatch) {
      return null;
    }
    const fullMatch = durationMatch[0];
    const hoursMatch = fullMatch.match(/(\d{1,2})\s*(?:hours?|hrs?|hr)\b/i);
    const minutesMatch = fullMatch.match(/(\d{1,2})\s*(?:minutes?|mins?|min)\b/i);
    const secondsMatch = fullMatch.match(/(\d{1,2})\s*(?:seconds?|secs?|sec)\b/i);
    const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
    const minutes = minutesMatch ? Number(minutesMatch[1]) : 0;
    const seconds = secondsMatch ? Number(secondsMatch[1]) : 0;
    if (minutes > 59 || seconds > 59) {
      return null;
    }
    if (!hours && !minutes && !seconds) {
      return null;
    }
    return {
      display: normalizeText(fullMatch),
      seconds: hours * 3600 + minutes * 60 + seconds
    };
  }

  function addSuspiciousEvent(record, type, previousSeconds, currentSeconds, explanation) {
    const event = {
      timerId: record.id,
      type,
      previousValue: previousSeconds,
      currentValue: currentSeconds,
      detectedAt: Date.now(),
      explanation
    };
    suspiciousHistory.push(event);
    if (suspiciousHistory.length > MAX_HISTORY) {
      suspiciousHistory.shift();
    }
    record.flags.add(type);
  }

  function analyseTransition(record, previousSeconds, currentSeconds, now) {
    const elapsedSeconds = Math.max(
      0,
      (now - record.lastObservedUpdate) / 1000
    );
    record.lastObservedUpdate = now;

    if (previousSeconds === currentSeconds) {
      return;
    }

    if (currentSeconds > previousSeconds) {
      const increase = currentSeconds - previousSeconds;

      if (increase > 5) {
        addSuspiciousEvent(
          record,
          "Unexpected timer increase",
          previousSeconds,
          currentSeconds,
          `The timer increased by ${increase} seconds rather than continuing to decrease.`
        );
      }

      if (
        increase > 120 &&
        elapsedSeconds > 0 &&
        increase > (elapsedSeconds * 3) + 30
      ) {
        addSuspiciousEvent(
          record,
          "Inconsistent timer update",
          previousSeconds,
          currentSeconds,
          `The timer jumped up by ${increase} seconds in ${Math.round(elapsedSeconds)} seconds.`
        );
      }

      if (
        record.hadDecrease &&
        increase >= 60 &&
        increase >= previousSeconds * 0.5
      ) {
        addSuspiciousEvent(
          record,
          "Possible timer reset",
          previousSeconds,
          currentSeconds,
          `The timer jumped back by ${increase} seconds after previously decreasing.`
        );
      }

      if (record.zeroReached && currentSeconds > 0) {
        record.restarts += 1;
        addSuspiciousEvent(
          record,
          "Repeated restart",
          previousSeconds,
          currentSeconds,
          "The timer began counting down again after reaching zero."
        );
        record.zeroReached = false;
      }
    } else {
      const decrease = previousSeconds - currentSeconds;
      record.hadDecrease = true;

      if (elapsedSeconds > 0) {
        const reasonableDecrease =
          elapsedSeconds + 5;
        const irregularDecrease =
          decrease > 120 && decrease > reasonableDecrease * 3;

        if (irregularDecrease) {
          addSuspiciousEvent(
            record,
            "Inconsistent timer update",
            previousSeconds,
            currentSeconds,
            `The timer dropped by ${decrease} seconds in ${Math.round(elapsedSeconds)} seconds, which is unusually large.`
          );
        }
      }
    }

    if (currentSeconds === 0) {
      record.zeroReached = true;
    }
  }

  function registerTimer(element, displayText, seconds) {
    if (!element) {
      return null;
    }
    let record = timerRecords.get(element);
    const now = Date.now();

    if (!record) {
      timerSequence += 1;
      record = {
        id: `timer-${timerSequence}`,
        element,
        previousSeconds: seconds,
        currentSeconds: seconds,
        lastObservedUpdate: now,
        lastObservedAt: now,
        flags: new Set(),
        hadDecrease: false,
        zeroReached: seconds === 0,
        restarts: 0
      };
      timerRecords.set(element, record);
      element.dataset.fakeTimerDetectorId = record.id;
    } else {
      const previous = record.currentSeconds;
      record.previousSeconds = previous;
      record.currentSeconds = seconds;
      record.lastObservedAt = now;
      if (previous !== seconds) {
        analyseTransition(record, previous, seconds, now);
      }
    }
    record.displayText = displayText;
  }

  function scanTextNode(textNode) {
    const parent = textNode.parentElement;
    if (!parent || isInsideSkippedElement(parent)) {
      return;
    }

    const text = normalizeText(textNode.nodeValue);
    if (!text) {
      return;
    }
    const surrounding = surroundingText(parent);
    const combinedContext = `${text} ${surrounding}`;

    const duration = parseDuration(text);
    if (
      duration &&
      isLikelyClockMatch(duration.display, combinedContext) &&
      isLikelyTextDurationContext(combinedContext)
    ) {
      registerTimer(parent, duration.display, duration.seconds);
    }
  }

  function scanTextRoot(root) {
    if (!root || !root.ownerDocument) {
      return;
    }
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      null
    );
    let textNode;
    while ((textNode = walker.nextNode())) {
      scanTextNode(textNode);
    }
  }

  function scanPage() {
    const countdownTimers = [];
    const urgencyPhrases = [];
    const seen = new Set();

    if (!document.body) {
      return {
        countdownTimers,
        urgencyPhrases,
        timersMonitored: 0,
        suspiciousEvents: 0,
        behaviorHistory: []
      };
    }

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null
    );
    let textNode;
    while ((textNode = walker.nextNode())) {
      const parent = textNode.parentElement;
      if (!parent || isInsideSkippedElement(parent)) {
        continue;
      }

      const text = normalizeText(textNode.nodeValue);
      if (!text) {
        continue;
      }
      const surrounding = surroundingText(parent);
      const combinedContext = `${text} ${surrounding}`;

      const urgencyRegex = new RegExp(URGENCY_PATTERN.source, "gi");
      let urgencyMatch;
      while ((urgencyMatch = urgencyRegex.exec(text))) {
        const matchedText = normalizeText(urgencyMatch[0]);
        const key = `urgency|${matchedText.toLowerCase()}|${parent.tagName.toLowerCase()}|${surrounding}`;
        if (!seen.has(key)) {
          seen.add(key);
          urgencyPhrases.push({
            detectedText: matchedText,
            category: "Urgency Phrase",
            tagName: parent.tagName.toLowerCase(),
            snippet: surrounding
          });
        }
      }

      const colonRegex = new RegExp(COLON_DURATION_PATTERN.source, "gi");
      let colonMatch;
      while ((colonMatch = colonRegex.exec(text)) !== null) {
        const matchedText = colonMatch[0];
        if (isLikelyClockMatch(matchedText, combinedContext)) {
          const key = `timer|${matchedText}|${parent.tagName.toLowerCase()}|${surrounding}`;
          if (!seen.has(key)) {
            seen.add(key);
            countdownTimers.push({
              detectedText: matchedText,
              category: "Countdown Timer",
              tagName: parent.tagName.toLowerCase(),
              snippet: surrounding
            });
          }
        }
      }

      const duration = parseDuration(text);
      if (
        duration &&
        isLikelyClockMatch(duration.display, combinedContext) &&
        isLikelyTextDurationContext(combinedContext)
      ) {
        registerTimer(parent, duration.display, duration.seconds);
        if (!/\d{1,2}(?:\:)\d{2}(?:\:\d{2})?/.test(text)) {
          const key = `timer|${duration.display.toLowerCase()}|${parent.tagName.toLowerCase()}|${surrounding}`;
          if (!seen.has(key)) {
            seen.add(key);
            countdownTimers.push({
              detectedText: duration.display,
              category: "Countdown Timer",
              tagName: parent.tagName.toLowerCase(),
              snippet: surrounding
            });
          }
        }
      }
    }

    for (const [element, record] of timerRecords) {
      if (!element.isConnected) {
        timerRecords.delete(element);
        record.flags.clear();
      }
    }

    return {
      countdownTimers,
      urgencyPhrases,
      timersMonitored: timerRecords.size,
      suspiciousEvents: suspiciousHistory.length,
      behaviorHistory: suspiciousHistory.map((event) => ({ ...event }))
    };
  }

  function scheduleObserverScan(mutations) {
    const roots = new Set();
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        if (mutation.target?.parentElement) {
          roots.add(mutation.target.parentElement);
        }
      } else if (mutation.type === "childList") {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
            roots.add(node.parentElement);
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            roots.add(node);
          }
        }
        for (const node of mutation.removedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            timerRecords.delete(node);
          }
        }
      }
    }

    if (observationTimer) {
      window.clearTimeout(observationTimer);
    }
    observationTimer = window.setTimeout(() => {
      observationTimer = null;
      for (const [element, record] of timerRecords) {
        if (!element.isConnected) {
          timerRecords.delete(element);
          record.flags.clear();
        }
      }
      for (const root of roots) {
        if (root.isConnected && !isInsideSkippedElement(root)) {
          scanTextRoot(root);
        }
      }
    }, 250);
  }

  if (document.body) {
    mutationObserver = new MutationObserver(scheduleObserverScan);
    mutationObserver.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.action !== "scan") {
      return false;
    }
    try {
      sendResponse(scanPage());
    } catch (error) {
      sendResponse({
        countdownTimers: [],
        urgencyPhrases: [],
        timersMonitored: 0,
        suspiciousEvents: 0,
        behaviorHistory: [],
        error: "Scan failed"
      });
    }
    return true;
  });
})();
