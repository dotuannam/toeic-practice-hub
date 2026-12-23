# Project Constitution: TOEIC PRACTICE HUB

## 1. Purpose & Security Principles
- Provide a centralized, Super-Admin-only master portal (`TOEIC PRACTICE HUB`) aggregating all TOEIC Listening (Part 1–4) and Reading (Part 5–7) practice webpages.
- **Full-Page Server-Authenticated Lock**: The entire portal is locked behind the Super Admin passcode verified strictly server-side on Google Apps Script (`Code.gs` v4.3 via salted SHA-256). Zero passcodes or passcode hashes are stored anywhere in frontend files.
- **Auto-Updatable Catalog**: Combines static `catalog.js` (auto-updated via `register-to-hub.js` in the `toeic-web-quiz` skill whenever new webpages are created) with live cloud catalog entries stored in `_AppConfig` on Google Sheets.

## 2. Tech Stack
- Vanilla HTML5, CSS3, ES2020 JavaScript deployed on GitHub Pages (`.nojekyll`).
- Shared Google Apps Script Web App v4.3 (`hubOverview`, `setConfig`, `setEmailConfig`, `setBatchEmailConfig`, `testEmail`, `saveHubCatalog`).
