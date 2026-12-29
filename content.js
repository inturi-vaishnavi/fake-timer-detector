(() => {
  const SKIPPED_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION",
    "TEMPLATE",
    "SVG",
    "CANVAS"
  ]);

  const URGENCY_PATTERN =
    /\b(?:limited\s+time\s+offer|hurry\s+up|offer\s+ends\s+soon|only\s+(?:a\s+)?few\s+left|sale\s+ends\s+today|don['’]?t\s+miss\s+out|last\s+chance)\b/i;

  const TEXT_DURATION_PATTERN =
    /\b(?:\d{1,2}\s*(?:hours?|hrs?|hr)\b(?:\s*(?:and\s*)?\d{1,2}\s*(?:minutes?|mins?|min|seconds?|secs?|sec)\b){0,2}|(?:\d{1,2}\s*(?:minutes?|mins?|min)\b(?:\s*(?:and\s*)?\d{1,2}\s*(?:seconds?|secs?|sec)\b)?|(?:\d{1,2}\s*(?:seconds?|secs?|sec)\b)))/i;

  const COLON_DURATION_PATTERN = /\b(?:\d{1,2}:){1,2}\d{2}\b/g;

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

    const ariaHidden = element.getAttribute("aria-hidden");
    if (ariaHidden === "true") {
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

    const parentText = normalizeText(element.parentElement?.innerText || element.parentElement?.textContent);
    if (parentText) {
      return parentText.length > 120 ? `${parentText.slice(0, 117)}...` : parentText;
    }

    const label = normalizeText(element.getAttribute("aria-label") || element.getAttribute("title"));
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

    if (/\b(?:am|pm)\b/i.test(surrounding) || /\b(?:phone|tel|telephone)\b/i.test(surrounding)) {
      return false;
    }

    const lower = surrounding.toLowerCase();
    if (/(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(\d{2,4}[/-]\d{1,2}[/-]\d{1,2})/.test(lower)) {
      return false;
    }

    // Two-part matches are suspicious for e-commerce only when timer or urgency
    // context is present, or when the leading value is unusually countdown-like.
    if (parts.length === 2) {
      if (/^0\d:[0-5]\d$/.test(match)) {
        return true;
      }

      return hasDurationContext(surrounding) ||
        /(?:timer|countdown|deal|flash|sale|offer)/i.test(surrounding);
    }

    if (hasClockContext(surrounding) && !hasDurationContext(surrounding)) {
      return false;
    }

    return true;
  }

  function isLikelyTextDurationMatch(match, surrounding) {
    if (/\b(?:ago|before|read|walk|drive|flight|delivery)\b/i.test(surrounding)) {
      return false;
    }
    return true;
  }

  function scanPage() {
    const countdownTimers = [];
    const urgencyPhrases = [];
    const seen = new Set();

    if (!document.body) {
      return { countdownTimers, urgencyPhrases };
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

      const urgencyMatches = new Set();
      let urgencyMatch;
      const urgencyRegex = new RegWithFlags(URGENCY_PATTERN);
      while ((urgencyMatch = urgencyRegex.exec(text))) {
        urgencyMatches.add(normalizeText(urgencyMatch[0]));
      }

      for (const matchedText of urgencyMatches) {
        const snippet = surroundingText(parent);
        const key = `urgency|${matchedText.toLowerCase()}|${parent.tagName.toLowerCase()}|${snippet}`;
        if (!seen.has(key)) {
          seen.add(key);
          urgencyPhrases.push({
            detectedText: matchedText,
            category: "Urgency Phrase",
            tagName: parent.tagName.toLowerCase(),
            snippet
          });
        }
      }

      const colonMatches = new Set();
      let colonMatch;
      const colonRegex = new RegExp(COLON_DURATION_PATTERN.source, "gi");
      while ((colonMatch = colonRegex.exec(text)) !== null) {
        const candidate = colonMatch[0];
        if (isLikelyClockMatch(candidate, combinedContext)) {
          colonMatches.add(candidate);
        }
      }

      for (const matchedText of colonMatches) {
        const snippet = surroundingText(parent);
        const key = `timer|${matchedText}|${parent.tagName.toLowerCase()}|${snippet}`;
        if (!seen.has(key)) {
          seen.add(key);
          countdownTimers.push({
            detectedText: matchedText,
            category: "Countdown Timer",
            tagName: parent.tagName.toLowerCase(),
            snippet
          });
        }
      }

      if (!colonMatches.size) {
        const textMatch = text.match(TEXT_DURATION_PATTERN);
        if (textMatch) {
          const matchedText = normalizeText(textMatch[0]);
          if (isLikelyTextDurationMatch(matchedText, combinedContext)) {
            const snippet = surroundingText(parent);
            const key = `timer|${matchedText.toLowerCase()}|${parent.tagName.toLowerCase()}|${snippet}`;
            if (!seen.has(key)) {
              seen.add(key);
              countdownTimers.push({
                detectedText: matchedText,
                category: "Countdown Timer",
                tagName: parent.tagName.toLowerCase(),
                snippet
              });
            }
          }
        }
      }
    }

    return { countdownTimers, urgencyPhrases };
  }

  function RegWithFlags(pattern) {
    return new RegExp(pattern.source, "gi");
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.action !== "scan") {
      return false;
    }

    try {
      sendResponse(scanPage());
    } catch (error) {
      sendResponse({ countdownTimers: [], urgencyPhrases: [], error: "Scan failed" });
    }
    return true;
  });
})();
