# Fake Timer Detector

A Chrome browser extension that identifies potentially deceptive countdown timers and misleading urgency tactics on e-commerce websites.

## Overview

E-commerce websites sometimes use countdown timers and urgency-based messages to encourage customers to make quick purchasing decisions.

Some websites may use misleading techniques, such as repeatedly resetting countdown timers or displaying inconsistent time limits.

Fake Timer Detector monitors webpage content and identifies potentially suspicious countdown behaviour, helping users make more informed purchasing decisions.

## Features

- **Countdown Timer Detection:** Identifies common countdown formats, including MM:SS and HH:MM:SS.
- **Urgency Phrase Detection:** Recognizes phrases such as "Limited Time Offer", "Hurry Up" and "Last Chance".
- **Timer Behaviour Monitoring:** Tracks countdown changes and identifies unexpected increases or resets.
- **Dynamic Page Monitoring:** Uses MutationObserver to detect changes in webpage content.
- **Suspicious Pattern Identification:** Highlights potentially misleading timer behaviour.
- **Interactive Browser Popup:** Displays detection statistics and individual findings.
- **Rescan Functionality:** Allows users to scan the current webpage again.

## Technology Stack

- JavaScript
- HTML5
- CSS3
- Chrome Extension API (Manifest V3)
- MutationObserver

## Project Structure

```text
fake-timer-detector/
├── manifest.json
├── content.js
├── popup.html
├── popup.css
├── popup.js
├── test-page.html
└── README.md
```

## Installation

1. Clone this repository.
2. Open Google Chrome.
3. Navigate to `chrome://extensions`.
4. Enable Developer Mode.
5. Click **Load unpacked**.
6. Select the project directory.
7. The extension will appear in your browser.

## Usage

1. Open an e-commerce webpage.
2. Click the Fake Timer Detector extension icon.
3. Scan the current webpage.
4. Review the detected countdown timers and urgency phrases.
5. Check any warnings about unexpected timer behaviour.
6. Rescan the webpage when needed.

## Testing

A local test page is included to demonstrate different countdown scenarios.

It can be used to test:
- Normal countdown behaviour.
- Unexpected timer increases.
- Countdown resets.
- Repeated timer restarts.
- Urgency-related phrases.
- Pages without detectable countdowns.

## Limitations

- Not every countdown timer is deceptive.
- Some websites use dynamically rendered or custom timer implementations that may not be detected.
- Detection accuracy depends on webpage structure and timer behaviour.
- Suspicious patterns are indicators, not definitive proof of deceptive practices.

## Future Improvements

- Detection of hidden charges and misleading pricing.
- Identification of fake scarcity indicators.
- Broader dark pattern detection.
- Improved detection across dynamically rendered websites.

## Disclaimer

Fake Timer Detector is an educational browser extension designed to identify potentially misleading website patterns. It does not guarantee the detection of every deceptive practice.

## Author

Developed as an independent software project.