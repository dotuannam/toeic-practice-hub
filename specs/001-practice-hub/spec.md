# Feature Specification: TOEIC PRACTICE HUB (Super Admin Portal)

## 1. Access Control
- Upon visiting `TOEIC PRACTICE HUB`, the entire application is gated by `#superLockScreen`.
- Unlocking requires the Super Admin passcode (`isSuperAdminPasscode` on Google Apps Script `Code.gs` v4.3). Standard child-page admin passcodes are rejected by the Hub, while the Super Admin passcode works across both the Hub and all child webpages.

## 2. Core Capabilities
1. **TOEIC Parts Launchpad (Part 1 – Part 7)**:
   - Displays all 7 TOEIC exam parts grouped under **Listening (Part 1–4)** and **Reading (Part 5–7)**.
   - Clicking a Part or webpage link opens the corresponding live webpage directly, copies the student link, or jumps to its Admin controls.
   - Supports adding/editing/removing webpage entries dynamically in `_AppConfig` as well as automatic `catalog.js` registration when new tests/pages are created.
2. **Unified & Per-Page Scoreboard**:
   - Aggregates live student submissions across all TOEIC Sheet tabs (`Name`, `Test`, `Score`, `Percentage`, `Duration`, `Timestamp`), with Part/Webpage/Test/Name filters, direct Google Sheet tab deep-links (`#gid=...`), and UTF-8 CSV export.
3. **Centralized Sequential Test Unlocker & Email Notification Control**:
   - Remotely unlock/lock sequential tests (`Test 1..N`) for all multi-test webpages via `_AppConfig`.
   - Toggle submission email notifications ON/OFF and configure recipient emails per webpage or across all webpages in bulk, plus 1-click test email.
4. **Universal Teacher Review & 5-Color Highlighter**:
   - Dynamically loads any registered webpage's `data.js` (resolving relative image assets) so the Super Admin can inspect full passages, graphics, photos, questions, reveal answer keys, and highlight with 5 vivid colors on `#FFFFFF` / `#000000` right inside the Hub.
