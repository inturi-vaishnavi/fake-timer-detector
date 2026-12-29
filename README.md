# Fake Timer Detector

A Chrome browser extension designed to identify potentially deceptive countdown timers and misleading urgency tactics on e-commerce websites.

## Overview

E-commerce websites sometimes use countdown timers and urgency messages to pressure customers into making quick purchasing decisions. Some of these tactics may be misleading, particularly when timers repeatedly reset or display inconsistent countdown behaviour.

Fake Timer Detector aims to identify these suspicious patterns and help users make more informed purchasing decisions.

## Planned Features

- **Countdown Timer Detection:** Identify countdown timers displayed on webpages.
- **Urgency Phrase Detection:** Recognize phrases such as "Limited Time Offer", "Offer Ends Soon" and "Only 5 Minutes Left".
- **Timer Behaviour Monitoring:** Monitor countdown changes and identify unexpected resets or increases.
- **Suspicious Pattern Detection:** Flag potentially misleading countdown behaviour.
- **Browser Popup:** Display detection results through a simple Chrome extension interface.

## Technology Stack

- HTML
- CSS
- JavaScript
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
└── README.md
```

## Installation

1. Clone this repository.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable Developer Mode.
4. Click **Load unpacked**.
5. Select the project folder.
6. The extension will appear in your Chrome extensions list.

## Project Status

Currently under development.

## Disclaimer

The extension identifies potentially suspicious timer behaviour. A countdown timer or urgency message alone does not establish that a website is deceptive. Detection results should be treated as indicators rather than definitive proof.

## Future Scope

- Improve detection accuracy.
- Identify additional dark patterns on e-commerce websites.
- Expand detection to misleading discounts and hidden charges.
- Develop a more comprehensive website transparency checker.

## Author

Developed as an independent software project.
