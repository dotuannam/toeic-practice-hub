# Technical Plan: TOEIC PRACTICE HUB

- **`config.js`**: `window.HUB_CONFIG` (shared `APPS_SCRIPT_URL`, `SPREADSHEET_ID`, zero passcode).
- **`catalog.js`**: `window.TOEIC_PARTS` (Part 1–7 definitions) + `window.TOEIC_CATALOG` (delimited by `@AUTO-CATALOG-START` / `@AUTO-CATALOG-END` for automated skill updates).
- **`index.html` & `styles.css`**: Full-screen Super Admin lock gate + 4-tab master dashboard (`🎯 Danh mục Part 1–7`, `📊 Bảng điểm Tổng hợp`, `🔓 Mở khóa Đề & 📧 Email`, `🖍️ Sửa bài & Highlight Đa Trang`) + modal for adding/editing cloud catalog entries.
- **`app.js`**: Super Admin session management, `hubOverview` batch sync, Part 1–7 interactive cards, unified scoreboard + CSV export, remote sequential test unlocking, per-page & bulk email notification management, and cloud catalog CRUD.
- **`hub-review.js` & `review-mode.css`**: Isolated multi-app `data.js` loader + universal 5-color Teacher Review & Highlighter engine supporting all TOEIC schemas (`part12_*`, `part34_*`, `part5_*`, `part7`, `part7_multi`).
