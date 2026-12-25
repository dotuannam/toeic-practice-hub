/* ==========================================================================
   TOEIC PRACTICE HUB — Super Admin Controller
   Security:
     - Full-page lock gate on entry; zero passcodes or hashes stored in frontend.
     - Verified strictly via Google Apps Script v4.3 `action: "hubOverview"`
       (isSuperAdminPasscode). Session passcode lives ONLY in private closure
       memory and is wiped immediately on Lock.
   ========================================================================== */
(() => {
  const CFG = window.HUB_CONFIG || {};
  const PARTS_DEF = window.TOEIC_PARTS || [];
  const BASE_CATALOG = window.TOEIC_CATALOG || [];
  const STORAGE_KEY_SYNC_URL = CFG.SYNC_URL_STORAGE_KEY || "toeic_practice_hub_apps_script_url";
  const SPREADSHEET_ID = CFG.SPREADSHEET_ID || "1XXzjtG_wcGkewVJnswNJz_WLQqipMdx0dIQKAyr1S1c";

  // Private closure state (never persisted to Web Storage)
  let superUnlocked = false;
  let superSessionPasscode = "";

  // Live Cloud State
  let customCatalog = [];
  let sheetsData = {};
  let unlockedConfigs = {};
  let gradingConfigs = {};
  let ownerEmail = "";
  let questionStatsSupported = true;
  const SHARED_GAS_V44_CODE = `// Google Apps Script Web App v4.4 — Dùng chung cho toàn bộ hệ thống TOEIC Web Quiz & TOEIC PRACTICE HUB:
//   - Phân quyền 2 cấp hoàn toàn ở phía máy chủ bằng SHA-256 có salt (KHÔNG lưu bất kỳ mật khẩu nào ở frontend):
//       + Super Admin (TOEIC PRACTICE HUB): Mở khóa trang tổng hợp & có toàn quyền trên tất cả các trang con.
//       + Page Admin: Mở khóa quản trị trên từng trang bài tập con.
//   - Phân luồng dữ liệu theo từng tab (?sheet=...) + đồng bộ mở khóa đề, danh mục Hub & cấu hình Email qua tab "_AppConfig".
//   - API tổng hợp "hubOverview", "setBatchEmailConfig", "saveHubCatalog" giúp TOEIC PRACTICE HUB tải/điều khiển toàn hệ thống tức thì.
//   - Tự động lưu cột Duration (Thời lượng làm bài), Details (chi tiết đúng/sai từng câu) và gửi Email HTML chi tiết.
//   - Sử dụng LockService chống xung đột dữ liệu khi cả lớp bấm Nộp bài cùng lúc.

const BACKEND_VERSION = "4.4";
const DEFAULT_SHEET_NAME = "650_Mini test Part 7 Đơn_ 29Qs";
const CONFIG_SHEET_NAME = "_AppConfig";
const EMAIL_CFG_PREFIX = "email_notify_cfg::";
const HUB_CATALOG_CFG_KEY = "toeic_hub_custom_catalog_v1";

const PASSCODE_SALT = "toeic-admin-v4:";
const DEFAULT_PASSCODE_SHA256 = "b82fa24a24dd2ee388a17b259f398bffb9e5c3ce62923c0512e0df2d077d4bc7";

const SUPER_PASSCODE_SALT = "toeic-super-v4:";
const SUPER_ADMIN_PASSCODE_SHA256 = "214715f273f4f9bb144aa93c6f44cfe9e2b8fc9b97f550d9a8c732b1e09ac71d";

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function sha256Hex(input) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    input,
    Utilities.Charset.UTF_8
  );
  let hex = "";
  for (let i = 0; i < digest.length; i++) {
    hex += ("0" + (digest[i] & 0xff).toString(16)).slice(-2);
  }
  return hex;
}

function isSuperAdminPasscode(candidate) {
  const val = String(candidate || "").trim();
  if (!val) return false;
  const customSuper = PropertiesService.getScriptProperties().getProperty("SUPER_ADMIN_PASSCODE");
  if (customSuper) {
    return val === String(customSuper).trim();
  }
  return sha256Hex(SUPER_PASSCODE_SALT + val) === SUPER_ADMIN_PASSCODE_SHA256;
}

function isValidAdminPasscode(candidate) {
  const val = String(candidate || "").trim();
  if (!val) return false;
  if (isSuperAdminPasscode(val)) return true;
  const customProp = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSCODE");
  if (customProp) {
    return val === String(customProp).trim();
  }
  return sha256Hex(PASSCODE_SALT + val) === DEFAULT_PASSCODE_SHA256;
}

function isProtectedConfigKey_(key) {
  const k = String(key || "");
  return k.indexOf(EMAIL_CFG_PREFIX) === 0 || k === HUB_CATALOG_CFG_KEY;
}

function escapeHtmlServer_(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDurationVn_(sec) {
  const n = Math.max(0, Math.round(Number(sec || 0)));
  if (!n) return "—";
  const hrs = Math.floor(n / 3600);
  const mins = Math.floor((n % 3600) / 60);
  const secs = n % 60;
  const parts = [];
  if (hrs > 0) parts.push(hrs + " giờ");
  if (mins > 0 || hrs > 0) parts.push((hrs > 0 && mins < 10 ? "0" + mins : mins) + " phút");
  parts.push(((mins > 0 || hrs > 0) && secs < 10 ? "0" + secs : secs) + " giây");
  return parts.join(" ");
}

function encodeQuestionDetails_(details) {
  if (!Array.isArray(details) || details.length === 0) return "";
  const compact = [];
  for (let i = 0; i < details.length; i++) {
    const it = details[i];
    if (!it || typeof it !== "object") continue;
    const qNum = Number(it.q);
    if (!Number.isFinite(qNum) || qNum <= 0) continue;
    const chosen = it.chosen ? String(it.chosen).trim().toUpperCase() : "";
    const correct = it.correct ? String(it.correct).trim().toUpperCase() : "";
    const ok = it.isCorrect ? 1 : 0;
    compact.push([Math.round(qNum), chosen, correct, ok]);
  }
  return compact.length ? JSON.stringify(compact) : "";
}

function parseQuestionDetailsCell_(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || (trimmed[0] !== "[" && trimmed[0] !== "{")) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return null;
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const out = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (Array.isArray(entry)) {
      const qNum = Number(entry[0]);
      if (!Number.isFinite(qNum) || qNum <= 0) continue;
      const chosen = entry[1] ? String(entry[1]).trim().toUpperCase() : "";
      const correct = entry[2] ? String(entry[2]).trim().toUpperCase() : "";
      const ok = Number(entry[3]) === 1 ? 1 : 0;
      out.push([Math.round(qNum), chosen, correct, ok]);
    } else if (entry && typeof entry === "object") {
      const qNum = Number(entry.q);
      if (!Number.isFinite(qNum) || qNum <= 0) continue;
      const chosen = entry.chosen ? String(entry.chosen).trim().toUpperCase() : "";
      const correct = entry.correct ? String(entry.correct).trim().toUpperCase() : "";
      const ok = entry.isCorrect ? 1 : 0;
      out.push([Math.round(qNum), chosen, correct, ok]);
    }
  }
  return out.length ? out : null;
}

function getOrCreateSheet(sheetName, hasTestCol, hasDurationCol, hasDetailsCol) {
  const targetName = String(sheetName || DEFAULT_SHEET_NAME).trim() || DEFAULT_SHEET_NAME;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(targetName);
  if (!sheet) {
    sheet = ss.insertSheet(targetName);
  }
  if (sheet.getLastRow() === 0) {
    const header = ["ID", "Timestamp", "Name", "Score", "Total", "Percentage"];
    if (hasTestCol) header.push("Test");
    if (hasDurationCol) header.push("Duration");
    if (hasDetailsCol) header.push("Details");
    sheet.appendRow(header);
  }
  return sheet;
}

function getSheetColumnMap(sheet) {
  const map = { id: 0, timestamp: 1, name: 2, score: 3, total: 4, percentage: 5, test: -1, duration: -1, details: -1, maxCol: 6 };
  if (!sheet || sheet.getLastRow() === 0) return map;
  const lastCol = Math.max(1, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  map.maxCol = headers.length;
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || "").trim().toLowerCase();
    if (h === "id") map.id = c;
    else if (h === "timestamp") map.timestamp = c;
    else if (h === "name") map.name = c;
    else if (h === "score") map.score = c;
    else if (h === "total") map.total = c;
    else if (h === "percentage") map.percentage = c;
    else if (h === "test") map.test = c;
    else if (h === "duration" || h === "thời lượng" || h === "thoi luong") map.duration = c;
    else if (h === "details" || h === "questiondetails" || h === "chi tiết câu" || h === "chi tiet cau") map.details = c;
  }
  return map;
}

function readSheetResults_(sheet) {
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const colMap = getSheetColumnMap(sheet);
  const rows = sheet.getDataRange().getValues();
  const sheetTitle = sheet.getName();
  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const nameVal = r[colMap.name];
    if (!nameVal) continue;
    const item = {
      id: String(r[colMap.id] || ""),
      timestamp: normalizeTimestamp(r[colMap.timestamp]),
      name: String(nameVal),
      score: Number(r[colMap.score] || 0),
      total: Number(r[colMap.total] || 0),
      percentage: Number(r[colMap.percentage] || 0),
      sheet: sheetTitle,
      source: "Cloud"
    };
    if (colMap.test !== -1 && r[colMap.test]) {
      item.testTitle = String(r[colMap.test]);
    }
    if (colMap.duration !== -1 && r[colMap.duration]) {
      item.durationFormatted = String(r[colMap.duration]);
    }
    if (colMap.details !== -1 && r[colMap.details]) {
      const parsedDetails = parseQuestionDetailsCell_(r[colMap.details]);
      if (parsedDetails) item.qd = parsedDetails;
    }
    results.push(item);
  }
  return results.reverse();
}

function ensureColumn_(sheet, headerName) {
  const lastCol = Math.max(1, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const targetLower = headerName.toLowerCase();
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || "").trim().toLowerCase();
    if (
      h === targetLower ||
      (targetLower === "duration" && (h === "thời lượng" || h === "thoi luong")) ||
      (targetLower === "details" && (h === "questiondetails" || h === "chi tiết câu" || h === "chi tiet cau"))
    ) {
      return c;
    }
  }
  const newColIdx = headers.length;
  sheet.getRange(1, newColIdx + 1).setValue(headerName).setFontWeight("bold");
  return newColIdx;
}

function getConfigSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG_SHEET_NAME);
    sheet.appendRow(["Key", "Value", "UpdatedAt"]);
  }
  return sheet;
}

function readAllConfigMap_() {
  const sheet = getConfigSheet();
  const rows = sheet.getDataRange().getValues();
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    const k = String(rows[i][0] || "");
    if (!k) continue;
    try {
      out[k] = JSON.parse(rows[i][1]);
    } catch (err) {
      out[k] = rows[i][1];
    }
  }
  return out;
}

function readConfigValue(key) {
  const sheet = getConfigSheet();
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(key)) {
      try {
        return JSON.parse(rows[i][1]);
      } catch (err) {
        return rows[i][1];
      }
    }
  }
  return null;
}

function writeConfigValue(key, value) {
  const sheet = getConfigSheet();
  const rows = sheet.getDataRange().getValues();
  const serialized = JSON.stringify(value);
  const now = new Date().toISOString();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(key)) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[serialized, now]]);
      return;
    }
  }
  sheet.appendRow([String(key), serialized, now]);
}

function normalizeTimestamp(ts) {
  if (ts instanceof Date) {
    return ts.toISOString();
  }
  return String(ts || "");
}

function getDefaultAdminEmail_() {
  try {
    const eff = Session.getEffectiveUser().getEmail();
    if (eff) return String(eff).trim();
  } catch (e) {}
  try {
    const owner = SpreadsheetApp.getActiveSpreadsheet().getOwner();
    if (owner && owner.getEmail()) return String(owner.getEmail()).trim();
  } catch (e2) {}
  return "";
}

function resolveEmailConfigFromMap_(sheetName, cfgMap, ownerEmailOverride) {
  const key = EMAIL_CFG_PREFIX + sheetName;
  const saved = cfgMap ? cfgMap[key] : readConfigValue(key);
  const enabled = (saved && typeof saved.enabled === "boolean") ? saved.enabled : true;
  const recipient = (saved && typeof saved.recipient === "string") ? saved.recipient.trim() : "";
  const ownerEmail = ownerEmailOverride !== undefined ? ownerEmailOverride : getDefaultAdminEmail_();
  const effectiveRecipient = recipient || ownerEmail;
  return {
    enabled: enabled,
    recipient: recipient,
    ownerEmail: ownerEmail,
    effectiveRecipient: effectiveRecipient
  };
}

function resolveEmailConfig_(sheetName) {
  return resolveEmailConfigFromMap_(sheetName, null, undefined);
}

function buildHubOverviewPayload_(appsInput) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfgMap = readAllConfigMap_();
  const ownerEmail = getDefaultAdminEmail_();
  const customCatalog = Array.isArray(cfgMap[HUB_CATALOG_CFG_KEY]) ? cfgMap[HUB_CATALOG_CFG_KEY] : [];

  const requestedSheets = {};
  const requestedConfigKeys = {};
  const list = Array.isArray(appsInput) ? appsInput : [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i] || {};
    if (a.sheet) requestedSheets[String(a.sheet).trim()] = true;
    if (a.configKey) requestedConfigKeys[String(a.configKey).trim()] = true;
  }
  for (let j = 0; j < customCatalog.length; j++) {
    const c = customCatalog[j] || {};
    if (c.sheetName) requestedSheets[String(c.sheetName).trim()] = true;
    if (c.configKey) requestedConfigKeys[String(c.configKey).trim()] = true;
  }

  const allSheets = ss.getSheets();
  const sheetMetaByName = {};
  for (let s = 0; s < allSheets.length; s++) {
    const sh = allSheets[s];
    const nm = sh.getName();
    if (nm === CONFIG_SHEET_NAME) continue;
    sheetMetaByName[nm] = {
      sheetId: sh.getSheetId(),
      rowCount: Math.max(0, sh.getLastRow() - 1),
      sheetRef: sh
    };
  }

  const sheetsData = {};
  const sheetNamesToRead = Object.keys(requestedSheets);
  if (sheetNamesToRead.length === 0) {
    for (const nm in sheetMetaByName) {
      if (nm !== "Results") sheetNamesToRead.push(nm);
    }
  }

  for (let k = 0; k < sheetNamesToRead.length; k++) {
    const sName = sheetNamesToRead[k];
    if (!sName || sName === CONFIG_SHEET_NAME) continue;
    const meta = sheetMetaByName[sName];
    const results = meta ? readSheetResults_(meta.sheetRef) : [];
    sheetsData[sName] = {
      exists: Boolean(meta),
      sheetId: meta ? meta.sheetId : null,
      emailConfig: resolveEmailConfigFromMap_(sName, cfgMap, ownerEmail),
      results: results
    };
  }

  const unlockedConfigs = {};
  for (const ck in requestedConfigKeys) {
    if (!ck || isProtectedConfigKey_(ck)) continue;
    unlockedConfigs[ck] = Array.isArray(cfgMap[ck]) ? cfgMap[ck] : null;
  }

  const availableTabs = [];
  for (const tabName in sheetMetaByName) {
    availableTabs.push({
      title: tabName,
      sheetId: sheetMetaByName[tabName].sheetId,
      rowCount: sheetMetaByName[tabName].rowCount
    });
  }

  return {
    status: "ok",
    version: BACKEND_VERSION,
    superAdmin: true,
    multiTab: true,
    configSupported: true,
    emailNotifySupported: true,
    questionStatsSupported: true,
    ownerEmail: ownerEmail,
    spreadsheetId: ss.getId(),
    customCatalog: customCatalog,
    unlockedConfigs: unlockedConfigs,
    sheetsData: sheetsData,
    availableTabs: availableTabs
  };
}

function buildSubmissionEmail_(data, sheetName) {
  const name = String(data.name || "Học viên");
  const examTitle = String(data.examLabel || data.testTitle || sheetName);
  const score = Number(data.score || 0);
  const total = Number(data.total || 0);
  const wrongCount = Math.max(0, total - score);
  const percentage = data.percentage != null ? Number(data.percentage) : (total ? Math.round((score / total) * 100) : 0);
  const durationText = String(data.durationFormatted || "").trim() || formatDurationVn_(data.durationSeconds);

  let submittedTimeVN = "";
  try {
    const dt = data.timestamp ? new Date(data.timestamp) : new Date();
    submittedTimeVN = Utilities.formatDate(dt, "Asia/Ho_Chi_Minh", "HH:mm:ss dd/MM/yyyy");
  } catch (e) {
    submittedTimeVN = String(data.timestamp || new Date().toISOString());
  }

  const subParts = [];
  if (data.part1 != null && data.part2 != null) {
    subParts.push("Part 1: " + data.part1 + "/6 | Part 2: " + data.part2 + "/25");
  }
  if (data.part3 != null && data.part4 != null) {
    subParts.push("Part 3: " + data.part3 + "/39 | Part 4: " + data.part4 + "/30");
  }

  const details = Array.isArray(data.questionDetails) ? data.questionDetails : [];
  const rightList = [];
  const wrongList = [];
  const rowsHtml = [];
  const textLines = [];

  for (let i = 0; i < details.length; i++) {
    const item = details[i];
    const qNum = item.q != null ? item.q : (i + 1);
    const chosen = item.chosen ? String(item.chosen) : "Chưa chọn";
    const correct = item.correct ? String(item.correct) : "—";
    const ok = Boolean(item.isCorrect);

    if (ok) {
      rightList.push(String(qNum));
    } else {
      wrongList.push("Câu " + qNum + " (" + chosen + " → " + correct + ")");
    }

    const rowBg = ok ? "#f0fdf4" : "#fef2f2";
    const statusText = ok ? "✓ Đúng" : "✗ Sai";
    const statusColor = ok ? "#15803d" : "#b91c1c";

    rowsHtml.push(
      '<tr style="background:' + rowBg + ';">' +
        '<td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;">Câu ' + escapeHtmlServer_(qNum) + '</td>' +
        '<td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;color:' + statusColor + ';">' + statusText + '</td>' +
        '<td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;">' + escapeHtmlServer_(chosen) + '</td>' +
        '<td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;">' + escapeHtmlServer_(correct) + '</td>' +
      '</tr>'
    );
    textLines.push("  - Câu " + qNum + ": " + statusText + " | Chọn: " + chosen + " | Đáp án: " + correct);
  }

  const subject = "[TOEIC] Bài nộp mới: " + name + " (" + score + "/" + total + " - " + percentage + "%) — " + examTitle;

  const subPartsHtml = subParts.length
    ? '<p style="margin:6px 0 0;font-size:13px;color:#1e40af;font-weight:700;">' + escapeHtmlServer_(subParts.join(" • ")) + '</p>'
    : "";

  const detailsBlockHtml = details.length
    ? '<div style="margin-top:18px;">' +
        '<h3 style="margin:0 0 8px;font-size:15px;color:#0f172a;">Chi tiết Đúng / Sai từng câu (' + details.length + ' câu)</h3>' +
        '<p style="margin:0 0 10px;font-size:13px;color:#334155;">' +
          '<strong>Câu đúng (' + rightList.length + '):</strong> ' + (rightList.length ? escapeHtmlServer_(rightList.join(", ")) : "Không có") + '<br/>' +
          '<strong>Câu sai / bỏ trống (' + wrongList.length + '):</strong> ' + (wrongList.length ? escapeHtmlServer_(wrongList.join(", ")) : "Không có") +
        '</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #cbd5e1;">' +
          '<thead>' +
            '<tr style="background:#eff6ff;color:#1e3a8a;text-align:left;">' +
              '<th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Câu</th>' +
              '<th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Kết quả</th>' +
              '<th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Học viên chọn</th>' +
              '<th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Đáp án đúng</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml.join("") + '</tbody>' +
        '</table>' +
      '</div>'
    : '<p style="margin-top:14px;color:#64748b;font-size:13px;">(Không có dữ liệu chi tiết từng câu)</p>';

  const htmlBody =
    '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:680px;margin:0 auto;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">' +
      '<div style="background:#1e3a8a;color:#ffffff;padding:18px 22px;">' +
        '<div style="font-size:12px;letter-spacing:0.06em;opacity:0.85;font-weight:700;">THÔNG BÁO BÀI NỘP TOEIC</div>' +
        '<h2 style="margin:4px 0 0;font-size:19px;">' + escapeHtmlServer_(examTitle) + '</h2>' +
      '</div>' +
      '<div style="padding:20px 22px;">' +
        '<table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;">' +
          '<tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;width:42%;color:#475569;"><strong>Họ và tên học viên</strong></td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:800;font-size:15px;">' + escapeHtmlServer_(name) + '</td></tr>' +
          '<tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#475569;"><strong>Tổng điểm</strong></td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;"><strong style="color:#1d4ed8;font-size:16px;">' + score + ' / ' + total + ' (' + percentage + '%)</strong> — Đúng ' + score + ', Sai ' + wrongCount + subPartsHtml + '</td></tr>' +
          '<tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#475569;"><strong>Tổng thời lượng làm bài</strong></td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">⏱ ' + escapeHtmlServer_(durationText) + '</td></tr>' +
          '<tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#475569;"><strong>Thời gian nộp</strong></td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;">' + escapeHtmlServer_(submittedTimeVN) + '</td></tr>' +
          '<tr><td style="padding:9px 14px;color:#475569;"><strong>Tab Google Sheet</strong></td><td style="padding:9px 14px;"><code>' + escapeHtmlServer_(sheetName) + '</code></td></tr>' +
        '</table>' +
        detailsBlockHtml +
      '</div>' +
    '</div>';

  const plainBody = [
    "THONG BAO BAI NOP TOEIC: " + examTitle,
    "Ho ten hoc vien: " + name,
    "Tong diem: " + score + "/" + total + " (" + percentage + "%) - Dung: " + score + ", Sai: " + wrongCount,
    subParts.length ? "Chi tiet phan: " + subParts.join(" | ") : "",
    "Tong thoi luong lam bai: " + durationText,
    "Thoi gian nop: " + submittedTimeVN,
    "Tab Google Sheet: " + sheetName,
    "",
    "CHI TIET DUNG / SAI TUNG CAU:",
    textLines.join("\\n")
  ].filter(Boolean).join("\\n");

  return { subject: subject, htmlBody: htmlBody, plainBody: plainBody };
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "";
  if (action === "getConfig") {
    const key = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : "";
    if (isProtectedConfigKey_(key)) {
      return jsonResponse({ status: "unauthorized", message: "Protected config key" });
    }
    const val = readConfigValue(key);
    return jsonResponse({
      status: "ok",
      version: BACKEND_VERSION,
      multiTab: true,
      configSupported: true,
      emailNotifySupported: true,
      questionStatsSupported: true,
      key: key,
      value: val
    });
  }

  const providedPass = (e && e.parameter && e.parameter.passcode) ? e.parameter.passcode : "";
  if (action === "hubOverview") {
    if (!isSuperAdminPasscode(providedPass)) {
      return jsonResponse({ status: "unauthorized", message: "Super Admin passcode required" });
    }
    return jsonResponse(buildHubOverviewPayload_([]));
  }

  const requireSuper = (e && e.parameter && e.parameter.requireSuper === "1");
  if (requireSuper ? !isSuperAdminPasscode(providedPass) : !isValidAdminPasscode(providedPass)) {
    return jsonResponse({ status: "unauthorized", message: "Invalid passcode" });
  }

  const requestedSheet = (e && e.parameter && e.parameter.sheet) ? String(e.parameter.sheet).trim() : DEFAULT_SHEET_NAME;
  if (requestedSheet === CONFIG_SHEET_NAME) {
    return jsonResponse({ status: "error", message: "Reserved sheet name" });
  }

  const sheet = getOrCreateSheet(requestedSheet, false, false);
  const results = readSheetResults_(sheet);

  return jsonResponse({
    status: "ok",
    version: BACKEND_VERSION,
    superAdmin: isSuperAdminPasscode(providedPass),
    multiTab: true,
    configSupported: true,
    emailNotifySupported: true,
    questionStatsSupported: true,
    emailConfig: resolveEmailConfig_(sheet.getName()),
    sheet: sheet.getName(),
    results: results
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const data = JSON.parse(e.postData.contents);
    const targetSheet = String(data.sheet || (e && e.parameter && e.parameter.sheet) || DEFAULT_SHEET_NAME).trim() || DEFAULT_SHEET_NAME;

    if (data.action === "hubOverview") {
      if (!isSuperAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Super Admin passcode required" });
      }
      return jsonResponse(buildHubOverviewPayload_(data.apps));
    }

    if (data.action === "saveHubCatalog") {
      if (!isSuperAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Super Admin passcode required" });
      }
      const catalogList = Array.isArray(data.catalog) ? data.catalog : [];
      writeConfigValue(HUB_CATALOG_CFG_KEY, catalogList);
      return jsonResponse({
        status: "ok",
        version: BACKEND_VERSION,
        superAdmin: true,
        customCatalog: catalogList
      });
    }

    if (data.action === "setBatchEmailConfig") {
      if (!isSuperAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Super Admin passcode required" });
      }
      const recipientStr = String(data.recipient || "").trim();
      if (recipientStr && recipientStr.indexOf("@") === -1) {
        return jsonResponse({ status: "error", message: "Địa chỉ email không hợp lệ." });
      }
      const sheetsList = Array.isArray(data.sheets) ? data.sheets : [];
      const updated = {};
      for (let i = 0; i < sheetsList.length; i++) {
        const sName = String(sheetsList[i] || "").trim();
        if (!sName || sName === CONFIG_SHEET_NAME) continue;
        const prev = readConfigValue(EMAIL_CFG_PREFIX + sName);
        const nextRecipient = data.keepExistingRecipient
          ? ((prev && typeof prev.recipient === "string") ? prev.recipient : "")
          : recipientStr;
        writeConfigValue(EMAIL_CFG_PREFIX + sName, {
          enabled: Boolean(data.enabled),
          recipient: nextRecipient
        });
        updated[sName] = resolveEmailConfig_(sName);
      }
      return jsonResponse({
        status: "ok",
        version: BACKEND_VERSION,
        superAdmin: true,
        emailNotifySupported: true,
        updatedConfigs: updated
      });
    }

    if (data.action === "setConfig") {
      if (!isValidAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Invalid passcode" });
      }
      const cfgKey = String(data.key || "");
      if (cfgKey.indexOf(EMAIL_CFG_PREFIX) === 0) {
        return jsonResponse({ status: "error", message: "Use setEmailConfig" });
      }
      if (cfgKey === HUB_CATALOG_CFG_KEY && !isSuperAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Super Admin passcode required" });
      }
      writeConfigValue(cfgKey, data.value);
      return jsonResponse({
        status: "ok",
        version: BACKEND_VERSION,
        multiTab: true,
        configSupported: true,
        emailNotifySupported: true,
        questionStatsSupported: true,
        key: cfgKey,
        value: data.value
      });
    }

    if (data.action === "setEmailConfig") {
      if (!isValidAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Invalid passcode" });
      }
      const recipientStr = String(data.recipient || "").trim();
      if (recipientStr && recipientStr.indexOf("@") === -1) {
        return jsonResponse({ status: "error", message: "Địa chỉ email không hợp lệ." });
      }
      writeConfigValue(EMAIL_CFG_PREFIX + targetSheet, {
        enabled: Boolean(data.enabled),
        recipient: recipientStr
      });
      return jsonResponse({
        status: "ok",
        version: BACKEND_VERSION,
        multiTab: true,
        configSupported: true,
        emailNotifySupported: true,
        questionStatsSupported: true,
        emailConfig: resolveEmailConfig_(targetSheet)
      });
    }

    if (data.action === "testEmail") {
      if (!isValidAdminPasscode(data.passcode)) {
        return jsonResponse({ status: "unauthorized", message: "Invalid passcode" });
      }
      const cfg = resolveEmailConfig_(targetSheet);
      const dest = String(data.recipient || "").trim() || cfg.effectiveRecipient;
      if (!dest) {
        return jsonResponse({ status: "error", message: "Chưa có địa chỉ email người nhận." });
      }
      MailApp.sendEmail({
        to: dest,
        subject: "[TOEIC] Email kiểm tra thông báo nộp bài — " + targetSheet,
        body: "Hệ thống thông báo bài nộp TOEIC cho tab \\"" + targetSheet + "\\" đã được kết nối thành công.\\nNgười nhận: " + dest
      });
      return jsonResponse({ status: "ok", version: BACKEND_VERSION, sentTo: dest, emailNotifySupported: true, questionStatsSupported: true });
    }

    if (targetSheet === CONFIG_SHEET_NAME) {
      return jsonResponse({ status: "error", message: "Reserved sheet name" });
    }

    const wantsTestCol = Boolean(data.testTitle);
    const hasDuration = Boolean(data.durationFormatted || Number(data.durationSeconds || 0) > 0);
    const encodedDetails = encodeQuestionDetails_(data.questionDetails);
    const hasDetails = Boolean(encodedDetails);
    const sheet = getOrCreateSheet(targetSheet, wantsTestCol, hasDuration, hasDetails);
    if (wantsTestCol) ensureColumn_(sheet, "Test");
    if (hasDuration) ensureColumn_(sheet, "Duration");
    if (hasDetails) ensureColumn_(sheet, "Details");

    const colMap = getSheetColumnMap(sheet);
    const rowArr = [];
    for (let c = 0; c < colMap.maxCol; c++) rowArr.push("");

    rowArr[colMap.id] = data.id || Utilities.getUuid();
    rowArr[colMap.timestamp] = data.timestamp || new Date().toISOString();
    rowArr[colMap.name] = data.name || "Unknown";
    rowArr[colMap.score] = Number(data.score || 0);
    rowArr[colMap.total] = Number(data.total || 0);
    rowArr[colMap.percentage] = Number(data.percentage || 0);
    if (colMap.test !== -1) rowArr[colMap.test] = data.testTitle || "Test 1";
    if (colMap.duration !== -1) {
      rowArr[colMap.duration] = String(data.durationFormatted || formatDurationVn_(data.durationSeconds));
    }
    if (colMap.details !== -1 && encodedDetails) {
      rowArr[colMap.details] = encodedDetails;
    }

    sheet.appendRow(rowArr);

    let emailSent = false;
    let emailError = "";
    const emailCfg = resolveEmailConfig_(sheet.getName());
    if (emailCfg.enabled && emailCfg.effectiveRecipient) {
      try {
        const mail = buildSubmissionEmail_(data, sheet.getName());
        MailApp.sendEmail({
          to: emailCfg.effectiveRecipient,
          subject: mail.subject,
          body: mail.plainBody,
          htmlBody: mail.htmlBody
        });
        emailSent = true;
      } catch (mailErr) {
        emailError = mailErr && mailErr.message ? mailErr.message : String(mailErr);
      }
    }

    return jsonResponse({
      status: "ok",
      version: BACKEND_VERSION,
      multiTab: true,
      configSupported: true,
      emailNotifySupported: true,
      questionStatsSupported: true,
      emailSent: emailSent,
      emailError: emailError,
      sheet: sheet.getName()
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.message });
  } finally {
    lock.releaseLock();
  }
}
`;

  // UI Filter State
  let currentView = "parts"; // "parts" | "scores" | "analytics" | "controls" | "review"
  let selectedPartFilter = "ALL";

  // Lock Screen DOM
  const superLockScreen = document.getElementById("superLockScreen");
  const superLoginForm = document.getElementById("superLoginForm");
  const superPasscodeInput = document.getElementById("superPasscodeInput");
  const togglePassVisibilityBtn = document.getElementById("togglePassVisibilityBtn");
  const superLoginError = document.getElementById("superLoginError");
  const superLoginBtn = document.getElementById("superLoginBtn");
  const lockAppsScriptUrlInput = document.getElementById("lockAppsScriptUrlInput");
  const lockSaveUrlBtn = document.getElementById("lockSaveUrlBtn");

  // Workspace DOM
  const hubWorkspace = document.getElementById("hubWorkspace");
  const openMasterSheetLink = document.getElementById("openMasterSheetLink");
  const hubRefreshAllBtn = document.getElementById("hubRefreshAllBtn");
  const hubLockBtn = document.getElementById("hubLockBtn");
  const hubToast = document.getElementById("hubToast");

  const navPartsBtn = document.getElementById("navPartsBtn");
  const navScoresBtn = document.getElementById("navScoresBtn");
  const navAnalyticsBtn = document.getElementById("navAnalyticsBtn");
  const navControlsBtn = document.getElementById("navControlsBtn");
  const navReviewBtn = document.getElementById("navReviewBtn");

  const viewParts = document.getElementById("viewParts");
  const viewScores = document.getElementById("viewScores");
  const viewAnalytics = document.getElementById("viewAnalytics");
  const viewControls = document.getElementById("viewControls");
  const viewReview = document.getElementById("viewReview");

  // View 1 DOM (Parts & Apps)
  const kpiTotalApps = document.getElementById("kpiTotalApps");
  const kpiTotalTests = document.getElementById("kpiTotalTests");
  const kpiTotalSubmissions = document.getElementById("kpiTotalSubmissions");
  const kpiUniqueStudents = document.getElementById("kpiUniqueStudents");
  const kpiEmailActive = document.getElementById("kpiEmailActive");
  const kpiOwnerEmail = document.getElementById("kpiOwnerEmail");

  const listeningPartsGrid = document.getElementById("listeningPartsGrid");
  const readingPartsGrid = document.getElementById("readingPartsGrid");
  const appsCatalogSection = document.getElementById("appsCatalogSection");
  const activePartFilterLabel = document.getElementById("activePartFilterLabel");
  const partFilterPills = document.getElementById("partFilterPills");
  const catalogSearchInput = document.getElementById("catalogSearchInput");
  const hubAppsGrid = document.getElementById("hubAppsGrid");

  // View 2 DOM (Scores)
  const scoresRefreshBtn = document.getElementById("scoresRefreshBtn");
  const hubExportCsvBtn = document.getElementById("hubExportCsvBtn");
  const scoreStatCount = document.getElementById("scoreStatCount");
  const scoreStatStudents = document.getElementById("scoreStatStudents");
  const scoreStatAvgPct = document.getElementById("scoreStatAvgPct");
  const scoreStatMaxPct = document.getElementById("scoreStatMaxPct");
  const scoresPartFilter = document.getElementById("scoresPartFilter");
  const scoresAppFilter = document.getElementById("scoresAppFilter");
  const scoresTestFilter = document.getElementById("scoresTestFilter");
  const scoresSearchInput = document.getElementById("scoresSearchInput");
  const hubScoresTableBody = document.getElementById("hubScoresTableBody");

  // View 2B DOM (Most-Missed Questions Analytics)
  const analyticsRefreshBtn = document.getElementById("analyticsRefreshBtn");
  const analyticsCopySummaryBtn = document.getElementById("analyticsCopySummaryBtn");
  const analyticsExportCsvBtn = document.getElementById("analyticsExportCsvBtn");
  const hubAnalyticsUpgradeBanner = document.getElementById("hubAnalyticsUpgradeBanner");
  const hubCopyGasV44Btn = document.getElementById("hubCopyGasV44Btn");
  const analyticsStatDetailedSubs = document.getElementById("analyticsStatDetailedSubs");
  const analyticsStatTotalQs = document.getElementById("analyticsStatTotalQs");
  const analyticsStatHardest = document.getElementById("analyticsStatHardest");
  const analyticsStatHardestSub = document.getElementById("analyticsStatHardestSub");
  const analyticsStatAlertCount = document.getElementById("analyticsStatAlertCount");
  const hubAnalyticsAppSummaryStrip = document.getElementById("hubAnalyticsAppSummaryStrip");
  const analyticsPartFilter = document.getElementById("analyticsPartFilter");
  const analyticsAppFilter = document.getElementById("analyticsAppFilter");
  const analyticsTestFilter = document.getElementById("analyticsTestFilter");
  const analyticsMinAttemptsFilter = document.getElementById("analyticsMinAttemptsFilter");
  const analyticsLimitFilter = document.getElementById("analyticsLimitFilter");
  const analyticsSortFilter = document.getElementById("analyticsSortFilter");
  const hubAnalyticsTableBody = document.getElementById("hubAnalyticsTableBody");

  // View 3 DOM (Unlock, Grading & Email)
  const hubUnlockCardsContainer = document.getElementById("hubUnlockCardsContainer");
  const gradingPartFilter = document.getElementById("gradingPartFilter");
  const gradingSearchInput = document.getElementById("gradingSearchInput");
  const globalGradingModeSelect = document.getElementById("globalGradingModeSelect");
  const applyGlobalGradingBtn = document.getElementById("applyGlobalGradingBtn");
  const hubGradingCardsContainer = document.getElementById("hubGradingCardsContainer");
  const bulkEmailRecipientInput = document.getElementById("bulkEmailRecipientInput");
  const bulkEnableAllEmailBtn = document.getElementById("bulkEnableAllEmailBtn");
  const bulkDisableAllEmailBtn = document.getElementById("bulkDisableAllEmailBtn");
  const bulkApplyRecipientBtn = document.getElementById("bulkApplyRecipientBtn");
  const bulkEmailStatusMsg = document.getElementById("bulkEmailStatusMsg");
  const hubEmailCardsContainer = document.getElementById("hubEmailCardsContainer");

  // View 4 DOM (Universal Teacher Review)
  const hubReviewAppSelect = document.getElementById("hubReviewAppSelect");
  const hubReviewOpenLiveLink = document.getElementById("hubReviewOpenLiveLink");

  // Add/Edit Custom App Modal DOM
  const openAddAppModalBtn = document.getElementById("openAddAppModalBtn");
  const addAppModal = document.getElementById("addAppModal");
  const addAppModalTitle = document.getElementById("addAppModalTitle");
  const closeAddAppModalBtn = document.getElementById("closeAddAppModalBtn");
  const addAppForm = document.getElementById("addAppForm");
  const customAppEditId = document.getElementById("customAppEditId");
  const customAppTitle = document.getElementById("customAppTitle");
  const customAppSubtitle = document.getElementById("customAppSubtitle");
  const customAppUrl = document.getElementById("customAppUrl");
  const customAppSheetName = document.getElementById("customAppSheetName");
  const customAppRange = document.getElementById("customAppRange");
  const customAppQCount = document.getElementById("customAppQCount");
  const customAppTestCount = document.getElementById("customAppTestCount");
  const customAppConfigKey = document.getElementById("customAppConfigKey");
  const customAppFormError = document.getElementById("customAppFormError");

  if (openMasterSheetLink && CFG.SPREADSHEET_URL) {
    openMasterSheetLink.href = CFG.SPREADSHEET_URL;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getAppsScriptUrl() {
    return localStorage.getItem(STORAGE_KEY_SYNC_URL) || CFG.APPS_SCRIPT_URL || "";
  }

  if (lockAppsScriptUrlInput) {
    lockAppsScriptUrlInput.value = getAppsScriptUrl();
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!hubToast) return;
    hubToast.textContent = msg;
    hubToast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hubToast.classList.add("hidden"), 3200);
  }

  function getMergedCatalog() {
    const byId = new Map();
    BASE_CATALOG.forEach((item) => {
      byId.set(item.id, { ...item, isCustom: false });
    });
    (customCatalog || []).forEach((item) => {
      if (item && item.id) {
        const existing = byId.get(item.id);
        byId.set(item.id, { ...(existing || {}), ...item, isCustom: !existing });
      }
    });
    return Array.from(byId.values());
  }

  function buildSheetTabUrl(app) {
    const meta = sheetsData[app.sheetName];
    const gid = (meta && meta.sheetId != null) ? meta.sheetId : app.sheetGid;
    const base = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`;
    return gid != null ? `${base}?gid=${gid}#gid=${gid}` : base;
  }

  // ---------- Lock Screen & Super Admin Authentication ----------
  togglePassVisibilityBtn.addEventListener("click", () => {
    const isPwd = superPasscodeInput.type === "password";
    superPasscodeInput.type = isPwd ? "text" : "password";
    togglePassVisibilityBtn.textContent = isPwd ? "🙈" : "👁️";
  });

  lockSaveUrlBtn.addEventListener("click", () => {
    const val = (lockAppsScriptUrlInput.value || "").trim();
    if (val) localStorage.setItem(STORAGE_KEY_SYNC_URL, val);
    else localStorage.removeItem(STORAGE_KEY_SYNC_URL);
    lockAppsScriptUrlInput.value = getAppsScriptUrl();
    alert("Đã cập nhật URL máy chủ Google Apps Script.");
  });

  async function fetchHubOverview(passcodeToUse) {
    const baseUrl = getAppsScriptUrl();
    if (!baseUrl) {
      throw new Error("Chưa cấu hình URL Google Apps Script.");
    }
    const appsPayload = BASE_CATALOG.map((a) => ({
      id: a.id,
      sheet: a.sheetName,
      configKey: a.configKey || ""
    }));
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "hubOverview",
        passcode: passcodeToUse,
        apps: appsPayload
      })
    });
    const data = await res.json();
    return data;
  }

  function applyHubOverviewData(data) {
    customCatalog = Array.isArray(data.customCatalog) ? data.customCatalog : [];
    sheetsData = (data.sheetsData && typeof data.sheetsData === "object") ? data.sheetsData : {};
    unlockedConfigs = (data.unlockedConfigs && typeof data.unlockedConfigs === "object") ? data.unlockedConfigs : {};
    ownerEmail = String(data.ownerEmail || "");
    questionStatsSupported = Boolean(data.questionStatsSupported);
  }

  superLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const entered = superPasscodeInput.value.trim();
    if (!entered) return;

    superLoginError.classList.add("hidden");
    superLoginBtn.disabled = true;
    const origText = superLoginBtn.textContent;
    superLoginBtn.textContent = "Đang xác thực quyền Super Admin...";

    try {
      const data = await fetchHubOverview(entered);
      if (data && data.status === "ok" && data.superAdmin) {
        superUnlocked = true;
        superSessionPasscode = entered;
        superPasscodeInput.value = "";
        superPasscodeInput.type = "password";
        togglePassVisibilityBtn.textContent = "👁️";

        applyHubOverviewData(data);
        superLockScreen.classList.add("hidden");
        hubWorkspace.classList.remove("hidden");
        renderAllViews();
        fetchAllGradingConfigs();
      } else {
        superLoginError.textContent =
          "Mật khẩu không hợp lệ hoặc không có quyền Super Admin (mật khẩu trang con không thể mở Hub này).";
        superLoginError.classList.remove("hidden");
      }
    } catch (err) {
      superLoginError.textContent = `Lỗi kết nối máy chủ Google Apps Script: ${err.message}`;
      superLoginError.classList.remove("hidden");
    } finally {
      superLoginBtn.disabled = false;
      superLoginBtn.textContent = origText;
    }
  });

  function lockHubImmediately() {
    superUnlocked = false;
    superSessionPasscode = "";
    customCatalog = [];
    sheetsData = {};
    unlockedConfigs = {};
    gradingConfigs = {};
    ownerEmail = "";
    questionStatsSupported = true;

    listeningPartsGrid.innerHTML = "";
    readingPartsGrid.innerHTML = "";
    hubAppsGrid.innerHTML = "";
    hubScoresTableBody.innerHTML = "";
    if (hubAnalyticsTableBody) hubAnalyticsTableBody.innerHTML = "";
    if (hubAnalyticsAppSummaryStrip) hubAnalyticsAppSummaryStrip.innerHTML = "";
    hubUnlockCardsContainer.innerHTML = "";
    if (hubGradingCardsContainer) hubGradingCardsContainer.innerHTML = "";
    hubEmailCardsContainer.innerHTML = "";
    if (window.ToeicHubReview) window.ToeicHubReview.wipeOnLock();

    hubWorkspace.classList.add("hidden");
    addAppModal.classList.add("hidden");
    superLockScreen.classList.remove("hidden");
    superPasscodeInput.focus();
  }

  hubLockBtn.addEventListener("click", lockHubImmediately);

  async function refreshHubFromCloud(silentToast) {
    if (!superUnlocked || !superSessionPasscode) return;
    hubRefreshAllBtn.disabled = true;
    scoresRefreshBtn.disabled = true;
    const orig = hubRefreshAllBtn.textContent;
    hubRefreshAllBtn.textContent = "Đang đồng bộ...";
    try {
      const data = await fetchHubOverview(superSessionPasscode);
      if (data && data.status === "ok" && data.superAdmin) {
        applyHubOverviewData(data);
        renderAllViews(true);
        await fetchAllGradingConfigs();
        if (!silentToast) showToast("✓ Đã đồng bộ dữ liệu mới nhất từ Google Sheets!");
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Không thể kết nối Google Sheets lúc này.");
    } finally {
      hubRefreshAllBtn.disabled = false;
      scoresRefreshBtn.disabled = false;
      hubRefreshAllBtn.textContent = orig;
    }
  }

  hubRefreshAllBtn.addEventListener("click", () => refreshHubFromCloud(false));
  scoresRefreshBtn.addEventListener("click", () => refreshHubFromCloud(false));

  // ---------- View Navigation ----------
  function switchView(viewName) {
    if (!superUnlocked) return;
    currentView = viewName;
    const navMap = [
      { id: "parts", btn: navPartsBtn, panel: viewParts },
      { id: "scores", btn: navScoresBtn, panel: viewScores },
      { id: "analytics", btn: navAnalyticsBtn, panel: viewAnalytics },
      { id: "controls", btn: navControlsBtn, panel: viewControls },
      { id: "review", btn: navReviewBtn, panel: viewReview }
    ];
    navMap.forEach((it) => {
      const active = it.id === viewName;
      if (it.btn) it.btn.classList.toggle("active", active);
      if (it.panel) it.panel.classList.toggle("hidden", !active);
    });

    if (viewName === "review") {
      ensureReviewLoaded();
    }
  }

  navPartsBtn.addEventListener("click", () => switchView("parts"));
  navScoresBtn.addEventListener("click", () => switchView("scores"));
  if (navAnalyticsBtn) navAnalyticsBtn.addEventListener("click", () => switchView("analytics"));
  navControlsBtn.addEventListener("click", () => switchView("controls"));
  navReviewBtn.addEventListener("click", () => switchView("review"));

  // ---------- Render Master Views ----------
  function getAppResults(app) {
    const meta = sheetsData[app.sheetName];
    return meta && Array.isArray(meta.results) ? meta.results : [];
  }

  function getAppUnlockedSet(app) {
    if (!app.configKey) return new Set(["test1"]);
    const saved = unlockedConfigs[app.configKey];
    if (Array.isArray(saved) && saved.length > 0) {
      const s = new Set(saved);
      s.add("test1");
      return s;
    }
    return new Set(["test1"]);
  }

  function getAppEmailConfig(app) {
    const meta = sheetsData[app.sheetName];
    if (meta && meta.emailConfig) return meta.emailConfig;
    return { enabled: true, recipient: "", ownerEmail, effectiveRecipient: ownerEmail };
  }

  function renderAllViews(preserveReviewState) {
    if (!superUnlocked) return;
    renderGlobalKpis();
    renderToeicPartsGrid();
    renderPartFilterPills();
    renderAppsCatalogGrid();
    populateScoreFilters();
    renderUnifiedScoreboard();
    populateAnalyticsFilters();
    renderHubAnalytics();
    renderRemoteUnlockManagers();
    renderGradingControlCenter();
    renderEmailControlCenter();
    populateReviewAppSelector(preserveReviewState);
  }

  function renderGlobalKpis() {
    const apps = getMergedCatalog();
    const totalTests = apps.reduce((sum, a) => sum + Number(a.testCount || 1), 0);
    let totalSubs = 0;
    const studentSet = new Set();
    let emailOnCount = 0;

    apps.forEach((a) => {
      const rows = getAppResults(a);
      totalSubs += rows.length;
      rows.forEach((r) => {
        const nm = String(r.name || "").trim().toLowerCase();
        if (nm) studentSet.add(nm);
      });
      if (getAppEmailConfig(a).enabled) emailOnCount++;
    });

    kpiTotalApps.textContent = String(apps.length);
    kpiTotalTests.textContent = `${totalTests} đề`;
    kpiTotalSubmissions.textContent = String(totalSubs);
    kpiUniqueStudents.textContent = `${studentSet.size} học viên đã nộp`;
    kpiEmailActive.textContent = `${emailOnCount} / ${apps.length} BẬT`;
    kpiOwnerEmail.textContent = ownerEmail ? `Mặc định: ${ownerEmail}` : "Google Sheets Cloud";
  }

  function renderToeicPartsGrid() {
    const apps = getMergedCatalog();
    listeningPartsGrid.innerHTML = "";
    readingPartsGrid.innerHTML = "";

    PARTS_DEF.forEach((part) => {
      const matchingApps = apps.filter((a) => Array.isArray(a.parts) && a.parts.includes(part.id));
      const testsInPart = matchingApps.reduce((s, a) => s + Number(a.testCount || 1), 0);
      const subsInPart = matchingApps.reduce((s, a) => s + getAppResults(a).length, 0);

      const card = document.createElement("div");
      card.className = `part-card${selectedPartFilter === part.id ? " is-selected" : ""}`;

      const top = document.createElement("div");
      top.className = "part-card-top";
      top.title =
        matchingApps.length === 1
          ? `Bấm để lọc hoặc mở ${matchingApps[0].title}`
          : `Bấm để lọc ${matchingApps.length} webpage của ${part.title}`;
      top.innerHTML = `
        <div class="part-card-head">
          <span class="part-badge">${part.icon} ${escapeHtml(part.title)}</span>
          <span class="part-range-tag">${escapeHtml(part.defaultRange)}</span>
        </div>
        <div class="part-en-name">${escapeHtml(part.name)}</div>
        <div class="part-vn-name">${escapeHtml(part.vnName)}</div>
        <div class="part-stats-line">
          ${matchingApps.length} webpage • ${testsInPart} đề • ${subsInPart} lượt nộp
        </div>
      `;

      top.addEventListener("click", () => {
        selectedPartFilter = selectedPartFilter === part.id ? "ALL" : part.id;
        renderToeicPartsGrid();
        renderPartFilterPills();
        renderAppsCatalogGrid();
        appsCatalogSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      card.appendChild(top);

      const linksBox = document.createElement("div");
      linksBox.className = "part-direct-links";
      if (matchingApps.length === 0) {
        const emptySpan = document.createElement("span");
        emptySpan.className = "muted";
        emptySpan.style.fontSize = "0.8rem";
        emptySpan.textContent = "Chưa có webpage cho phần này";
        linksBox.appendChild(emptySpan);
      } else {
        matchingApps.forEach((app) => {
          const a = document.createElement("a");
          a.className = "part-direct-link";
          a.href = app.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.title = `Mở webpage: ${app.title}`;
          a.innerHTML = `
            <span>${escapeHtml(app.title)}</span>
            <span class="part-direct-arrow">&nearr;</span>
          `;
          linksBox.appendChild(a);
        });
      }
      card.appendChild(linksBox);

      if (part.section === "LISTENING") listeningPartsGrid.appendChild(card);
      else readingPartsGrid.appendChild(card);
    });
  }

  function renderPartFilterPills() {
    partFilterPills.innerHTML = "";
    const allOpts = [{ id: "ALL", label: "Tất cả (Part 1–7)" }, ...PARTS_DEF.map((p) => ({ id: p.id, label: p.title }))];
    allOpts.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `part-pill-btn${selectedPartFilter === opt.id ? " active" : ""}`;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        selectedPartFilter = opt.id;
        renderToeicPartsGrid();
        renderPartFilterPills();
        renderAppsCatalogGrid();
      });
      partFilterPills.appendChild(btn);
    });

    if (selectedPartFilter === "ALL") {
      activePartFilterLabel.textContent = "Đang hiển thị tất cả các phần thi TOEIC (Part 1 – Part 7)";
    } else {
      const pObj = PARTS_DEF.find((p) => p.id === selectedPartFilter);
      activePartFilterLabel.textContent = pObj
        ? `Đang lọc theo ${pObj.title} — ${pObj.name} (${pObj.vnName})`
        : "";
    }
  }

  function renderAppsCatalogGrid() {
    const apps = getMergedCatalog();
    const q = (catalogSearchInput.value || "").trim().toLowerCase();

    const filtered = apps.filter((a) => {
      const matchPart = selectedPartFilter === "ALL" || (Array.isArray(a.parts) && a.parts.includes(selectedPartFilter));
      if (!matchPart) return false;
      if (!q) return true;
      const hay = `${a.title} ${a.subtitle || ""} ${a.partBadge || ""} ${a.sheetName || ""} ${a.questionRange || ""}`.toLowerCase();
      return hay.includes(q);
    });

    hubAppsGrid.innerHTML = "";
    if (!filtered.length) {
      hubAppsGrid.innerHTML = `<div class="empty-cell" style="grid-column:1/-1;">Không có webpage nào khớp bộ lọc hiện tại.</div>`;
      return;
    }

    filtered.forEach((app) => {
      const rows = getAppResults(app);
      const emailCfg = getAppEmailConfig(app);
      const isListening = app.section === "LISTENING";
      const unlockedSet = getAppUnlockedSet(app);
      const multiCount = Number(app.testCount || 1);

      const card = document.createElement("article");
      card.className = "app-card";

      const unlockBadgeHtml =
        app.configKey && multiCount > 1
          ? `<span class="mini-pill is-blue">🔓 Mở ${Math.min(multiCount, unlockedSet.size)}/${multiCount} đề</span>`
          : `<span class="mini-pill">${multiCount} đề</span>`;

      card.innerHTML = `
        <div>
          <div class="app-card-badges">
            <span class="app-part-tag ${isListening ? "is-listening" : "is-reading"}">
              ${isListening ? "🎧 LISTENING" : "📖 READING"} • ${escapeHtml(app.partBadge || "")}
            </span>
            <div class="app-live-pills">
              <span class="mini-pill is-green">📊 ${rows.length} lượt nộp</span>
              ${unlockBadgeHtml}
              <span class="mini-pill ${emailCfg.enabled ? "is-green" : ""}">
                📧 Email: ${emailCfg.enabled ? "BẬT" : "TẮT"}
              </span>
            </div>
          </div>

          <h3>${escapeHtml(app.title)}</h3>
          <p class="app-card-sub">${escapeHtml(app.subtitle || "")}</p>

          <div class="app-meta-list">
            <span><strong>Câu hỏi:</strong> ${escapeHtml(app.questionRange || "—")} (${app.questionsPerTest || "—"} câu/đề)</span>
            <span><strong>Chế độ chấm:</strong> ${escapeHtml(getAppGradingSummary(app))}</span>
            <span><strong>Sheet:</strong> <code>${escapeHtml(app.sheetName)}</code></span>
          </div>
        </div>
      `;

      const actions = document.createElement("div");
      actions.className = "app-card-actions";

      const openLink = document.createElement("a");
      openLink.href = app.url;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.className = "btn btn-primary btn-sm";
      openLink.textContent = "🚀 Mở Webpage";
      actions.appendChild(openLink);

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-secondary btn-sm";
      copyBtn.textContent = "📋 Copy link học viên";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(app.url);
          showToast(`✓ Đã sao chép link: ${app.url}`);
        } catch {
          prompt("Sao chép đường dẫn gửi học viên:", app.url);
        }
      });
      actions.appendChild(copyBtn);

      const viewScoresBtn = document.createElement("button");
      viewScoresBtn.type = "button";
      viewScoresBtn.className = "btn btn-outline btn-sm";
      viewScoresBtn.textContent = `📊 Xem điểm (${rows.length})`;
      viewScoresBtn.addEventListener("click", () => {
        scoresPartFilter.value = "ALL";
        scoresAppFilter.value = app.id;
        populateTestFilterForSelectedApp();
        renderUnifiedScoreboard();
        switchView("scores");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(viewScoresBtn);

      const analyticsBtn = document.createElement("button");
      analyticsBtn.type = "button";
      analyticsBtn.className = "btn btn-outline btn-sm";
      analyticsBtn.textContent = "📉 Câu sai nhiều";
      analyticsBtn.addEventListener("click", () => {
        if (analyticsPartFilter) analyticsPartFilter.value = "ALL";
        if (analyticsAppFilter) analyticsAppFilter.value = app.id;
        populateAnalyticsTestFilter();
        renderHubAnalytics();
        switchView("analytics");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(analyticsBtn);

      const reviewBtn = document.createElement("button");
      reviewBtn.type = "button";
      reviewBtn.className = "btn btn-outline btn-sm";
      reviewBtn.textContent = "🖍️ Sửa bài & Đáp án";
      reviewBtn.addEventListener("click", () => {
        hubReviewAppSelect.value = app.id;
        syncReviewOpenLink();
        switchView("review");
        if (window.ToeicHubReview) window.ToeicHubReview.loadAppForReview(app);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(reviewBtn);

      const ctrlBtn = document.createElement("button");
      ctrlBtn.type = "button";
      ctrlBtn.className = "btn btn-outline btn-sm";
      ctrlBtn.textContent = "🎯 Đúng/Sai";
      ctrlBtn.addEventListener("click", () => {
        switchView("controls");
        const targetEl =
          document.getElementById(`grading-box-${app.id}`) ||
          document.getElementById(`unlock-box-${app.id}`) ||
          document.getElementById(`email-card-${app.id}`);
        if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      actions.appendChild(ctrlBtn);

      const sheetLink = document.createElement("a");
      sheetLink.href = buildSheetTabUrl(app);
      sheetLink.target = "_blank";
      sheetLink.rel = "noopener noreferrer";
      sheetLink.className = "btn btn-outline btn-sm";
      sheetLink.textContent = "📑 Tab Sheet";
      actions.appendChild(sheetLink);

      if (app.isCustom) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger-outline btn-sm";
        delBtn.textContent = "🗑️ Xóa khỏi Hub";
        delBtn.addEventListener("click", () => deleteCustomCatalogApp(app.id));
        actions.appendChild(delBtn);
      }

      card.appendChild(actions);
      hubAppsGrid.appendChild(card);
    });
  }

  catalogSearchInput.addEventListener("input", renderAppsCatalogGrid);

  // ---------- View 2: Unified & Per-Page Scoreboard ----------
  function populateScoreFilters() {
    const apps = getMergedCatalog();
    const prevApp = scoresAppFilter.value || "ALL";
    scoresAppFilter.innerHTML = `<option value="ALL">Tất cả Webpage bài tập (${apps.length} trang)</option>`;
    apps.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `${a.partBadge} — ${a.title}`;
      scoresAppFilter.appendChild(opt);
    });
    if ([...scoresAppFilter.options].some((o) => o.value === prevApp)) {
      scoresAppFilter.value = prevApp;
    }
    populateTestFilterForSelectedApp();
  }

  function populateTestFilterForSelectedApp() {
    const apps = getMergedCatalog();
    const appVal = scoresAppFilter.value;
    const prevTest = scoresTestFilter.value || "ALL";
    const testLabels = new Set();

    apps.forEach((a) => {
      if (appVal !== "ALL" && a.id !== appVal) return;
      getAppResults(a).forEach((r) => {
        if (r.testTitle) testLabels.add(String(r.testTitle));
      });
    });

    scoresTestFilter.innerHTML = `<option value="ALL">Tất cả Bài Test</option>`;
    Array.from(testLabels)
      .sort()
      .forEach((lbl) => {
        const opt = document.createElement("option");
        opt.value = lbl;
        opt.textContent = lbl;
        scoresTestFilter.appendChild(opt);
      });
    if ([...scoresTestFilter.options].some((o) => o.value === prevTest)) {
      scoresTestFilter.value = prevTest;
    }
  }

  function getFilteredScoreRows() {
    const apps = getMergedCatalog();
    const partF = scoresPartFilter.value;
    const appF = scoresAppFilter.value;
    const testF = scoresTestFilter.value;
    const q = (scoresSearchInput.value || "").trim().toLowerCase();

    const combined = [];
    apps.forEach((app) => {
      if (partF !== "ALL" && !(Array.isArray(app.parts) && app.parts.includes(partF))) return;
      if (appF !== "ALL" && app.id !== appF) return;

      getAppResults(app).forEach((r) => {
        const tLabel = String(r.testTitle || (app.testCount > 1 ? "Test 1" : "Đề chuẩn"));
        if (testF !== "ALL" && tLabel !== testF) return;
        if (q && !String(r.name || "").toLowerCase().includes(q)) return;

        const pct =
          r.percentage != null
            ? Number(r.percentage)
            : r.total
              ? Math.round((Number(r.score || 0) / Number(r.total)) * 100)
              : 0;

        combined.push({
          ...r,
          _app: app,
          _testLabel: tLabel,
          _pct: pct
        });
      });
    });

    combined.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return combined;
  }

  function renderUnifiedScoreboard() {
    const rows = getFilteredScoreRows();
    scoreStatCount.textContent = String(rows.length);

    const uniq = new Set();
    rows.forEach((r) => {
      const nm = String(r.name || "").trim().toLowerCase();
      if (nm) uniq.add(nm);
    });
    scoreStatStudents.textContent = String(uniq.size);

    if (rows.length > 0) {
      const avg = rows.reduce((s, r) => s + r._pct, 0) / rows.length;
      const max = Math.max(...rows.map((r) => r._pct));
      scoreStatAvgPct.textContent = `${avg.toFixed(1)}%`;
      scoreStatMaxPct.textContent = `${max}%`;
    } else {
      scoreStatAvgPct.textContent = "0%";
      scoreStatMaxPct.textContent = "0%";
    }

    if (!rows.length) {
      hubScoresTableBody.innerHTML = `<tr><td colspan="10" class="empty-cell">Chưa có dữ liệu điểm phù hợp với bộ lọc.</td></tr>`;
      return;
    }

    hubScoresTableBody.innerHTML = rows
      .map((r, idx) => {
        const dt = r.timestamp ? new Date(r.timestamp).toLocaleString("vi-VN") : "—";
        const dur = r.durationFormatted || "—";
        const sheetUrl = buildSheetTabUrl(r._app);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(r._app.partBadge || "")}</strong></td>
            <td><a href="${escapeHtml(r._app.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r._app.title)}</a></td>
            <td><span class="test-pill-cell">${escapeHtml(r._testLabel)}</span></td>
            <td><strong>${escapeHtml(r.name || "")}</strong></td>
            <td><strong>${r.score} / ${r.total}</strong></td>
            <td>${r._pct}%</td>
            <td>${escapeHtml(dur)}</td>
            <td>${escapeHtml(dt)}</td>
            <td><a href="${escapeHtml(sheetUrl)}" target="_blank" rel="noopener noreferrer">Mở Sheet &nearr;</a></td>
          </tr>
        `;
      })
      .join("");
  }

  scoresPartFilter.addEventListener("change", renderUnifiedScoreboard);
  scoresAppFilter.addEventListener("change", () => {
    populateTestFilterForSelectedApp();
    renderUnifiedScoreboard();
  });
  scoresTestFilter.addEventListener("change", renderUnifiedScoreboard);
  scoresSearchInput.addEventListener("input", renderUnifiedScoreboard);

  function sanitizeCsvCell(val) {
    let s = String(val ?? "").replace(/"/g, '""');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s}"`;
  }

  hubExportCsvBtn.addEventListener("click", () => {
    const rows = getFilteredScoreRows();
    if (!rows.length) {
      alert("Chưa có dữ liệu điểm phù hợp để xuất CSV.");
      return;
    }
    const header = [
      "STT",
      "Phan TOEIC",
      "Trang Bai Tap",
      "Bai Test",
      "Ho va Ten",
      "Diem",
      "Tong Cau",
      "Ti Le (%)",
      "Thoi Luong",
      "Thoi Gian Nop",
      "Tab Sheet"
    ];
    const lines = rows.map((r, i) => [
      i + 1,
      sanitizeCsvCell(r._app.partBadge || ""),
      sanitizeCsvCell(r._app.title || ""),
      sanitizeCsvCell(r._testLabel),
      sanitizeCsvCell(r.name || ""),
      r.score,
      r.total,
      r._pct,
      sanitizeCsvCell(r.durationFormatted || ""),
      sanitizeCsvCell(r.timestamp ? new Date(r.timestamp).toLocaleString("vi-VN") : ""),
      sanitizeCsvCell(r._app.sheetName || "")
    ]);
    const csv = "\uFEFF" + [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `toeic-hub-scores-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // ---------- View 2B: Most-Missed Questions Analytics ----------
  function canonicalizeHubTestLabel(app, rawTestTitle) {
    const raw = String(rawTestTitle || "").trim();
    const isMulti = Number(app && app.testCount ? app.testCount : 1) > 1;
    if (!raw) {
      if (isMulti && Array.isArray(app.tests) && app.tests[0]) {
        return app.tests[0].adminTitle || app.tests[0].title || "Test 1";
      }
      return isMulti ? "Test 1" : "Đề chuẩn";
    }
    const base = raw.split(/\s*[•|]\s*/)[0].trim() || raw;
    if (Array.isArray(app.tests)) {
      const matched = app.tests.find(
        (t) => t.adminTitle === base || t.title === base || t.id === base
      );
      if (matched) return matched.adminTitle || matched.title || base;
    }
    return base;
  }

  function extractHubRowQuestionDetails(row) {
    if (!row || typeof row !== "object") return [];
    const src = Array.isArray(row.qd) ? row.qd : (Array.isArray(row.questionDetails) ? row.questionDetails : []);
    const out = [];
    for (let i = 0; i < src.length; i++) {
      const item = src[i];
      if (Array.isArray(item)) {
        const qNum = Number(item[0]);
        if (!Number.isFinite(qNum) || qNum <= 0) continue;
        const chosen = item[1] ? String(item[1]).trim().toUpperCase() : "";
        const correct = item[2] ? String(item[2]).trim().toUpperCase() : "";
        const isCorrect = Number(item[3]) === 1;
        out.push({ q: Math.round(qNum), chosen, correct, isCorrect });
      } else if (item && typeof item === "object") {
        const qNum = Number(item.q);
        if (!Number.isFinite(qNum) || qNum <= 0) continue;
        const chosen = item.chosen ? String(item.chosen).trim().toUpperCase() : "";
        const correct = item.correct ? String(item.correct).trim().toUpperCase() : "";
        const isCorrect = Boolean(item.isCorrect);
        out.push({ q: Math.round(qNum), chosen, correct, isCorrect });
      }
    }
    return out;
  }

  function populateAnalyticsFilters() {
    if (!analyticsAppFilter) return;
    const apps = getMergedCatalog();
    const prevApp = analyticsAppFilter.value || "ALL";
    analyticsAppFilter.innerHTML = `<option value="ALL">Tất cả Webpage bài tập (${apps.length} trang)</option>`;
    apps.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `${a.partBadge} — ${a.title}`;
      analyticsAppFilter.appendChild(opt);
    });
    if ([...analyticsAppFilter.options].some((o) => o.value === prevApp)) {
      analyticsAppFilter.value = prevApp;
    }
    populateAnalyticsTestFilter();
  }

  function populateAnalyticsTestFilter() {
    if (!analyticsTestFilter) return;
    const apps = getMergedCatalog();
    const appVal = analyticsAppFilter ? analyticsAppFilter.value : "ALL";
    const partVal = analyticsPartFilter ? analyticsPartFilter.value : "ALL";
    const prevTest = analyticsTestFilter.value || "ALL";
    const testLabels = new Set();

    apps.forEach((a) => {
      if (partVal !== "ALL" && !(Array.isArray(a.parts) && a.parts.includes(partVal))) return;
      if (appVal !== "ALL" && a.id !== appVal) return;
      if (Array.isArray(a.tests)) {
        a.tests.forEach((t) => testLabels.add(t.adminTitle || t.title));
      }
      getAppResults(a).forEach((r) => {
        testLabels.add(canonicalizeHubTestLabel(a, r.testTitle));
      });
    });

    analyticsTestFilter.innerHTML = `<option value="ALL">Tất cả Bài Test</option>`;
    Array.from(testLabels)
      .sort()
      .forEach((lbl) => {
        const opt = document.createElement("option");
        opt.value = lbl;
        opt.textContent = lbl;
        analyticsTestFilter.appendChild(opt);
      });
    if ([...analyticsTestFilter.options].some((o) => o.value === prevTest)) {
      analyticsTestFilter.value = prevTest;
    }
  }

  function computeHubWrongQuestionStats() {
    const apps = getMergedCatalog();
    const partF = analyticsPartFilter ? analyticsPartFilter.value : "ALL";
    const appF = analyticsAppFilter ? analyticsAppFilter.value : "ALL";
    const testF = analyticsTestFilter ? analyticsTestFilter.value : "ALL";
    const minAttempts = Math.max(1, Number(analyticsMinAttemptsFilter ? analyticsMinAttemptsFilter.value : 1));
    const limitMode = analyticsLimitFilter ? analyticsLimitFilter.value : "top15";
    const sortMode = analyticsSortFilter ? analyticsSortFilter.value : "rate_desc";

    let detailedSubmissions = 0;
    const agg = new Map();
    const appHardestMap = new Map();

    apps.forEach((app) => {
      if (partF !== "ALL" && !(Array.isArray(app.parts) && app.parts.includes(partF))) return;
      if (appF !== "ALL" && app.id !== appF) return;

      const results = getAppResults(app);
      results.forEach((r) => {
        const qd = extractHubRowQuestionDetails(r);
        if (!qd.length) return;
        const baseTest = canonicalizeHubTestLabel(app, r.testTitle);
        if (testF !== "ALL" && baseTest !== testF) return;
        detailedSubmissions++;

        qd.forEach((d) => {
          const mapKey = `${app.id}||${baseTest}||${d.q}`;
          let rec = agg.get(mapKey);
          if (!rec) {
            rec = {
              app,
              testLabel: baseTest,
              q: d.q,
              attempts: 0,
              wrong: 0,
              right: 0,
              blank: 0,
              correct: d.correct,
              choices: { A: 0, B: 0, C: 0, D: 0, "": 0 }
            };
            agg.set(mapKey, rec);
          }
          if (!rec.correct && d.correct) rec.correct = d.correct;
          rec.attempts++;
          if (d.isCorrect) rec.right++;
          else rec.wrong++;
          if (!d.chosen) {
            rec.blank++;
            rec.choices[""] = (rec.choices[""] || 0) + 1;
          } else {
            rec.choices[d.chosen] = (rec.choices[d.chosen] || 0) + 1;
          }
        });
      });
    });

    const allItems = [];
    agg.forEach((rec) => {
      if (rec.attempts < minAttempts) return;
      const wrongRate = rec.attempts > 0 ? (rec.wrong / rec.attempts) * 100 : 0;
      const distractors = Object.keys(rec.choices)
        .filter((ch) => rec.choices[ch] > 0 && ch !== rec.correct)
        .map((ch) => ({
          choice: ch || "Bỏ trống",
          rawChoice: ch,
          count: rec.choices[ch],
          pct: Math.round((rec.choices[ch] / rec.attempts) * 100)
        }))
        .sort((a, b) => b.count - a.count);

      const item = {
        ...rec,
        wrongRate,
        wrongRateRounded: Math.round(wrongRate * 10) / 10,
        topDistractors: distractors
      };
      allItems.push(item);

      const prevBest = appHardestMap.get(rec.app.id);
      if (
        !prevBest ||
        item.wrongRate > prevBest.wrongRate ||
        (item.wrongRate === prevBest.wrongRate && item.wrong > prevBest.wrong)
      ) {
        appHardestMap.set(rec.app.id, item);
      }
    });

    const sortedByRate = allItems.slice().sort((a, b) => {
      if (b.wrongRate !== a.wrongRate) return b.wrongRate - a.wrongRate;
      if (b.wrong !== a.wrong) return b.wrong - a.wrong;
      if (b.attempts !== a.attempts) return b.attempts - a.attempts;
      return a.q - b.q;
    });

    const hardestItem = sortedByRate[0] || null;
    const alertCount = allItems.filter((it) => it.wrongRate >= 50).length;

    let sortedRows = sortedByRate;
    if (sortMode === "wrong_desc") {
      sortedRows = allItems.slice().sort((a, b) => {
        if (b.wrong !== a.wrong) return b.wrong - a.wrong;
        if (b.wrongRate !== a.wrongRate) return b.wrongRate - a.wrongRate;
        return a.q - b.q;
      });
    } else if (sortMode === "q_asc") {
      sortedRows = allItems.slice().sort((a, b) => {
        if (a.app.id !== b.app.id) return a.app.title.localeCompare(b.app.title, "vi");
        if (a.testLabel !== b.testLabel) return a.testLabel.localeCompare(b.testLabel, "vi");
        return a.q - b.q;
      });
    }

    let finalRows = sortedRows;
    if (limitMode === "top15") finalRows = sortedRows.slice(0, 15);
    else if (limitMode === "top30") finalRows = sortedRows.slice(0, 30);
    else if (limitMode === "alert50") finalRows = sortedRows.filter((it) => it.wrongRate >= 50);

    return {
      detailedSubmissions,
      totalQuestions: allItems.length,
      hardestItem,
      alertCount,
      appSummaries: Array.from(appHardestMap.values()).sort((a, b) => b.wrongRate - a.wrongRate),
      rows: finalRows
    };
  }

  function renderHubAnalytics() {
    if (!hubAnalyticsTableBody) return;
    if (hubAnalyticsUpgradeBanner) {
      hubAnalyticsUpgradeBanner.classList.toggle("hidden", questionStatsSupported);
    }

    const stats = computeHubWrongQuestionStats();
    if (analyticsStatDetailedSubs) analyticsStatDetailedSubs.textContent = String(stats.detailedSubmissions);
    if (analyticsStatTotalQs) analyticsStatTotalQs.textContent = String(stats.totalQuestions);
    if (analyticsStatAlertCount) analyticsStatAlertCount.textContent = String(stats.alertCount);

    if (analyticsStatHardest) {
      analyticsStatHardest.textContent = stats.hardestItem
        ? `Câu ${stats.hardestItem.q} (${stats.hardestItem.wrongRateRounded}%)`
        : "—";
    }
    if (analyticsStatHardestSub) {
      analyticsStatHardestSub.textContent = stats.hardestItem
        ? `${stats.hardestItem.app.partBadge} • ${stats.hardestItem.testLabel}`
        : "Chưa có dữ liệu";
    }

    if (hubAnalyticsAppSummaryStrip) {
      if (stats.appSummaries.length > 1) {
        hubAnalyticsAppSummaryStrip.innerHTML = "";
        stats.appSummaries.forEach((it) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "analytics-summary-chip";
          btn.innerHTML = `<span>${escapeHtml(it.app.partBadge)}: Câu ${it.q}</span><span class="chip-rate">${it.wrongRateRounded}% sai</span>`;
          btn.title = `Lọc nhanh ${it.app.title}`;
          btn.addEventListener("click", () => {
            if (analyticsAppFilter) analyticsAppFilter.value = it.app.id;
            populateAnalyticsTestFilter();
            renderHubAnalytics();
          });
          hubAnalyticsAppSummaryStrip.appendChild(btn);
        });
        hubAnalyticsAppSummaryStrip.classList.remove("hidden");
      } else {
        hubAnalyticsAppSummaryStrip.innerHTML = "";
        hubAnalyticsAppSummaryStrip.classList.add("hidden");
      }
    }

    if (stats.detailedSubmissions === 0) {
      hubAnalyticsTableBody.innerHTML = `
        <tr>
          <td colspan="10" class="empty-cell">
            Chưa có bài nộp nào kèm dữ liệu chi tiết từng câu. Sau khi cập nhật <code>Code.gs v4.4</code> trên Google Sheet gốc, mọi lượt nộp bài mới sẽ tự động hiển thị tại đây.
          </td>
        </tr>
      `;
      return;
    }

    if (!stats.rows.length) {
      hubAnalyticsTableBody.innerHTML = `<tr><td colspan="10" class="empty-cell">Không có câu hỏi nào khớp bộ lọc hiện tại.</td></tr>`;
      return;
    }

    hubAnalyticsTableBody.innerHTML = "";
    stats.rows.forEach((it, idx) => {
      const rank = idx + 1;
      const rankClass = rank <= 3 ? ` rank-${rank}` : "";
      const rateClass = it.wrongRate >= 60 ? "is-high" : (it.wrongRate >= 35 ? "is-mid" : "is-low");
      const barWidth = Math.max(4, Math.min(100, Math.round(it.wrongRate)));
      const topTrap = it.topDistractors[0]
        ? `<span class="choice-chip is-trap">${escapeHtml(it.topDistractors[0].choice)} (${it.topDistractors[0].count} lượt • ${it.topDistractors[0].pct}%)</span>`
        : `<span class="muted">Không có</span>`;

      const isPart2 = Array.isArray(it.app.parts) && it.app.parts.includes("part2") && it.q >= 7 && it.q <= 31;
      const letters = isPart2 && !it.choices.D ? ["A", "B", "C"] : ["A", "B", "C", "D"];
      const distChips = letters.map((L) => {
        const cnt = it.choices[L] || 0;
        const isKey = L === it.correct;
        const isTopTrap = !isKey && it.topDistractors[0] && it.topDistractors[0].rawChoice === L;
        const cls = isKey ? " is-key" : (isTopTrap ? " is-trap" : "");
        return `<span class="choice-chip${cls}">${L}: ${cnt}</span>`;
      });
      if (it.blank > 0) distChips.push(`<span class="choice-chip">—: ${it.blank}</span>`);

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><span class="rank-badge${rankClass}">#${rank}</span></td>
        <td>
          <strong>${escapeHtml(it.app.partBadge || "")}</strong><br/>
          <a href="${escapeHtml(it.app.url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.82rem;">${escapeHtml(it.app.title)}</a>
        </td>
        <td><span class="test-pill-cell">${escapeHtml(it.testLabel)}</span></td>
        <td><strong>Câu ${it.q}</strong></td>
        <td><span class="answer-key-pill">${escapeHtml(it.correct || "—")}</span></td>
        <td class="wrong-rate-cell">
          <div class="wrong-rate-top">
            <span class="wrong-rate-pct ${rateClass}">${it.wrongRateRounded}%</span>
            <span style="font-size:0.76rem;color:#64748b;">Đúng ${it.right}</span>
          </div>
          <div class="wrong-rate-bar-track">
            <div class="wrong-rate-bar-fill ${rateClass}" style="width:${barWidth}%"></div>
          </div>
        </td>
        <td><strong>${it.wrong}</strong> / ${it.attempts}</td>
        <td>${topTrap}</td>
        <td><div class="choice-dist-chips">${distChips.join("")}</div></td>
        <td></td>
      `;

      const revBtn = document.createElement("button");
      revBtn.type = "button";
      revBtn.className = "btn btn-outline btn-sm";
      revBtn.textContent = "🖍️ Sửa bài";
      revBtn.addEventListener("click", () => {
        hubReviewAppSelect.value = it.app.id;
        syncReviewOpenLink();
        switchView("review");
        if (window.ToeicHubReview) window.ToeicHubReview.loadAppForReview(it.app);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      tr.lastElementChild.appendChild(revBtn);
      hubAnalyticsTableBody.appendChild(tr);
    });
  }

  if (analyticsRefreshBtn) analyticsRefreshBtn.addEventListener("click", () => refreshHubFromCloud(false));
  if (analyticsPartFilter) {
    analyticsPartFilter.addEventListener("change", () => {
      populateAnalyticsTestFilter();
      renderHubAnalytics();
    });
  }
  if (analyticsAppFilter) {
    analyticsAppFilter.addEventListener("change", () => {
      populateAnalyticsTestFilter();
      renderHubAnalytics();
    });
  }
  if (analyticsTestFilter) analyticsTestFilter.addEventListener("change", renderHubAnalytics);
  if (analyticsMinAttemptsFilter) analyticsMinAttemptsFilter.addEventListener("change", renderHubAnalytics);
  if (analyticsLimitFilter) analyticsLimitFilter.addEventListener("change", renderHubAnalytics);
  if (analyticsSortFilter) analyticsSortFilter.addEventListener("change", renderHubAnalytics);

  if (hubCopyGasV44Btn) {
    hubCopyGasV44Btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(SHARED_GAS_V44_CODE);
        showToast("✓ Đã sao chép mã Code.gs v4.4! Dán vào Google Sheet -> Apps Script -> Deploy -> New version.");
      } catch {
        alert("Không thể sao chép tự động. Vui lòng mở tệp google-apps-script/Code.gs trong mã nguồn.");
      }
    });
  }

  if (analyticsCopySummaryBtn) {
    analyticsCopySummaryBtn.addEventListener("click", async () => {
      const stats = computeHubWrongQuestionStats();
      if (!stats.rows.length) {
        alert("Chưa có dữ liệu câu sai để sao chép.");
        return;
      }
      const lines = stats.rows.map((it, i) => {
        const trap = it.topDistractors[0] ? ` | Bẫy: ${it.topDistractors[0].choice} (${it.topDistractors[0].count})` : "";
        return `${i + 1}. [${it.app.partBadge} • ${it.testLabel}] Câu ${it.q} (Đáp án ${it.correct || "—"}): sai ${it.wrong}/${it.attempts} (${it.wrongRateRounded}%)${trap}`;
      });
      const text = "THỐNG KÊ CÁC CÂU SAI NHIỀU NHẤT — TOEIC PRACTICE HUB\n" + lines.join("\n");
      try {
        await navigator.clipboard.writeText(text);
        showToast(`✓ Đã sao chép danh sách ${stats.rows.length} câu cần chữa!`);
      } catch {
        prompt("Sao chép danh sách câu cần chữa:", text);
      }
    });
  }

  if (analyticsExportCsvBtn) {
    analyticsExportCsvBtn.addEventListener("click", () => {
      const stats = computeHubWrongQuestionStats();
      if (!stats.rows.length) {
        alert("Chưa có dữ liệu câu sai để xuất CSV.");
        return;
      }
      const header = [
        "Hang",
        "Phan TOEIC",
        "Trang Bai Tap",
        "Bai Test",
        "Cau",
        "Dap An Dung",
        "Ti Le Sai (%)",
        "So Luot Sai",
        "Tong Luot Lam",
        "Dap An Hay Chon Nham",
        "A",
        "B",
        "C",
        "D",
        "Bo Trong"
      ];
      const lines = stats.rows.map((it, i) => [
        i + 1,
        sanitizeCsvCell(it.app.partBadge || ""),
        sanitizeCsvCell(it.app.title || ""),
        sanitizeCsvCell(it.testLabel),
        it.q,
        sanitizeCsvCell(it.correct || ""),
        it.wrongRateRounded,
        it.wrong,
        it.attempts,
        sanitizeCsvCell(it.topDistractors[0] ? `${it.topDistractors[0].choice} (${it.topDistractors[0].count})` : ""),
        it.choices.A || 0,
        it.choices.B || 0,
        it.choices.C || 0,
        it.choices.D || 0,
        it.blank || 0
      ]);
      const csv = "\uFEFF" + [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `toeic-hub-cau-sai-nhieu-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // ---------- View 3A: Remote Sequential Test Unlocker ----------
  function getTestsListForMultiApp(app) {
    if (Array.isArray(app.tests) && app.tests.length > 0) return app.tests;
    const count = Math.max(2, Number(app.testCount || 2));
    return Array.from({ length: count }, (_, idx) => ({
      id: `test${idx + 1}`,
      title: `Test ${idx + 1}`,
      adminTitle: `Test ${idx + 1}`
    }));
  }

  async function updateRemoteUnlockState(app, newUnlockedArr) {
    if (!superUnlocked || !superSessionPasscode || !app.configKey) return;
    const clean = Array.from(new Set(["test1", ...newUnlockedArr]));
    unlockedConfigs[app.configKey] = clean;
    renderRemoteUnlockManagers();
    renderAppsCatalogGrid();

    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setConfig",
          passcode: superSessionPasscode,
          key: app.configKey,
          value: clean
        })
      });
      const data = await res.json();
      if (data && data.status === "ok") {
        showToast(`✓ Đã đồng bộ mở khóa (${clean.length} đề) cho "${app.title}"!`);
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Lỗi kết nối khi đồng bộ mở khóa đề.");
    }
  }

  function renderRemoteUnlockManagers() {
    const multiApps = getMergedCatalog().filter((a) => Boolean(a.configKey) && Number(a.testCount || 1) > 1);
    hubUnlockCardsContainer.innerHTML = "";

    if (!multiApps.length) {
      hubUnlockCardsContainer.innerHTML = `<p class="muted">Chưa có webpage nhiều đề nào cần quản lý mở khóa.</p>`;
      return;
    }

    multiApps.forEach((app) => {
      const tests = getTestsListForMultiApp(app);
      const openSet = getAppUnlockedSet(app);
      const nextLockedIdx = tests.findIndex((t) => !openSet.has(t.id));

      const box = document.createElement("div");
      box.className = "hub-unlock-box";
      box.id = `unlock-box-${app.id}`;

      const top = document.createElement("div");
      top.className = "hub-unlock-top";
      top.innerHTML = `
        <div>
          <h3>${escapeHtml(app.title)}</h3>
          <p class="muted">Khóa cấu hình: <code>${escapeHtml(app.configKey)}</code> • Đang mở <strong>${openSet.size} / ${tests.length}</strong> đề</p>
        </div>
      `;

      const quickBtns = document.createElement("div");
      quickBtns.className = "header-btn-group";

      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "btn btn-primary btn-sm";
      if (nextLockedIdx !== -1) {
        const nxt = tests[nextLockedIdx];
        nextBtn.textContent = `🔓 Mở tiếp (${nxt.adminTitle || nxt.title})`;
        nextBtn.addEventListener("click", () => {
          const arr = tests.slice(0, nextLockedIdx + 1).map((x) => x.id);
          updateRemoteUnlockState(app, arr);
        });
      } else {
        nextBtn.disabled = true;
        nextBtn.textContent = `✓ Đã mở đủ ${tests.length} đề`;
      }
      quickBtns.appendChild(nextBtn);

      const openAllBtn = document.createElement("button");
      openAllBtn.type = "button";
      openAllBtn.className = "btn btn-secondary btn-sm";
      openAllBtn.textContent = "Mở tất cả";
      openAllBtn.disabled = openSet.size >= tests.length;
      openAllBtn.addEventListener("click", () => {
        updateRemoteUnlockState(
          app,
          tests.map((x) => x.id)
        );
      });
      quickBtns.appendChild(openAllBtn);

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn btn-outline btn-sm";
      resetBtn.textContent = "Chỉ mở Test 1";
      resetBtn.addEventListener("click", () => updateRemoteUnlockState(app, ["test1"]));
      quickBtns.appendChild(resetBtn);

      top.appendChild(quickBtns);
      box.appendChild(top);

      const grid = document.createElement("div");
      grid.className = "hub-unlock-grid";

      tests.forEach((t, idx) => {
        const isOpen = openSet.has(t.id);
        const tile = document.createElement("div");
        tile.className = `hub-unlock-tile${isOpen ? " is-open" : ""}`;

        tile.innerHTML = `
          <div class="hub-unlock-tile-head">
            <span class="hub-unlock-status ${isOpen ? "open" : "closed"}">${isOpen ? "Đang mở" : "Đang khóa 🔒"}</span>
            <strong>${escapeHtml(t.adminTitle || t.title)}</strong>
          </div>
        `;

        const actBtn = document.createElement("button");
        actBtn.type = "button";
        if (t.id === "test1") {
          actBtn.className = "btn btn-secondary btn-sm";
          actBtn.disabled = true;
          actBtn.textContent = "Mở mặc định";
        } else if (isOpen) {
          actBtn.className = "btn btn-outline btn-sm";
          actBtn.textContent = `Khóa từ ${t.title}`;
          actBtn.addEventListener("click", () => {
            const keep = tests
              .slice(0, idx)
              .map((x) => x.id)
              .filter((id) => openSet.has(id));
            updateRemoteUnlockState(app, keep);
          });
        } else {
          actBtn.className = "btn btn-primary btn-sm";
          actBtn.textContent = `🔓 Mở đến ${t.title}`;
          actBtn.addEventListener("click", () => {
            const openToHere = tests.slice(0, idx + 1).map((x) => x.id);
            updateRemoteUnlockState(app, openToHere);
          });
        }
        tile.appendChild(actBtn);
        grid.appendChild(tile);
      });

      box.appendChild(grid);
      hubUnlockCardsContainer.appendChild(box);
    });
  }

  // ---------- View 3B: Centralized Per-Page & Per-Test Grading Mode Controller ----------
  const GRADING_MODE_META = {
    show_answers: {
      label: "👁️ Hiện đáp án đúng",
      short: "Hiện đáp án",
      pillClass: "is-show"
    },
    right_wrong_only: {
      label: "✓/✗ Chỉ báo Đúng/Sai (Ẩn đáp án)",
      short: "Chỉ Đúng/Sai",
      pillClass: "is-rw"
    },
    score_only: {
      label: "🔢 Chỉ hiện tổng điểm",
      short: "Chỉ tổng điểm",
      pillClass: "is-score"
    }
  };

  function getTestsForGradingApp(app) {
    if (Number(app.testCount || 1) > 1) {
      return getTestsListForMultiApp(app);
    }
    return [{ id: "default", title: "Đề mặc định", adminTitle: app.title }];
  }

  function getEffectiveGradingMode(app, testId) {
    const map = app.gradingConfigKey ? gradingConfigs[app.gradingConfigKey] : null;
    let val = map && typeof map === "object" ? map[testId] : null;
    if (!val && testId === "test1" && map) val = map.default;
    if (!val && testId === "default" && map) val = map.test1;
    if (val && GRADING_MODE_META[val]) return val;
    const def = app.defaultGradingMode || "show_answers";
    return GRADING_MODE_META[def] ? def : "show_answers";
  }

  function getAppGradingSummary(app) {
    if (!app.gradingConfigKey) return app.gradingMode || "Chuẩn";
    const tests = getTestsForGradingApp(app);
    const modes = new Set(tests.map((t) => getEffectiveGradingMode(app, t.id)));
    if (modes.size === 1) {
      const m = Array.from(modes)[0];
      return GRADING_MODE_META[m].short;
    }
    return `Tùy chỉnh (${modes.size} kiểu across ${tests.length} đề)`;
  }

  async function fetchAllGradingConfigs() {
    if (!superUnlocked) return;
    const baseUrl = getAppsScriptUrl();
    if (!baseUrl) return;
    const apps = getMergedCatalog().filter((a) => Boolean(a.gradingConfigKey));
    const sep = baseUrl.includes("?") ? "&" : "?";
    await Promise.all(
      apps.map(async (app) => {
        try {
          const res = await fetch(
            `${baseUrl}${sep}action=getConfig&key=${encodeURIComponent(app.gradingConfigKey)}&_t=${Date.now()}`
          );
          const data = await res.json().catch(() => null);
          if (data && data.status === "ok" && data.value && typeof data.value === "object") {
            gradingConfigs[app.gradingConfigKey] = { ...data.value };
          }
        } catch {
          // Keep existing cached config on offline/error
        }
      })
    );
    renderGradingControlCenter();
    renderAppsCatalogGrid();
  }

  async function saveRemoteGradingConfig(app, nextMap, toastLabel) {
    if (!superUnlocked || !superSessionPasscode || !app.gradingConfigKey) return false;
    gradingConfigs[app.gradingConfigKey] = { ...nextMap };
    renderGradingControlCenter();
    renderAppsCatalogGrid();

    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setConfig",
          passcode: superSessionPasscode,
          key: app.gradingConfigKey,
          value: nextMap
        })
      });
      const data = await res.json().catch(() => null);
      if (data && data.status === "ok") {
        if (toastLabel) showToast(`✓ ${toastLabel}`);
        return true;
      }
      if (data && data.status === "unauthorized") {
        lockHubImmediately();
        return false;
      }
    } catch {
      showToast(`⚠ Lỗi kết nối khi lưu chế độ Đúng/Sai cho "${app.title}".`);
    }
    return false;
  }

  function renderGradingControlCenter() {
    if (!hubGradingCardsContainer) return;
    const partVal = gradingPartFilter ? gradingPartFilter.value : "ALL";
    const q = gradingSearchInput ? gradingSearchInput.value.trim().toLowerCase() : "";

    const apps = getMergedCatalog().filter((app) => {
      if (!app.gradingConfigKey) return false;
      if (partVal === "LISTENING" && app.section !== "LISTENING") return false;
      if (partVal === "READING" && app.section !== "READING") return false;
      if (partVal.startsWith("part") && (!Array.isArray(app.parts) || !app.parts.includes(partVal))) return false;
      if (q) {
        const hay = `${app.title} ${app.subtitle || ""} ${app.partBadge || ""} ${app.sheetName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    hubGradingCardsContainer.innerHTML = "";
    if (!apps.length) {
      hubGradingCardsContainer.innerHTML = `<p class="muted">Không tìm thấy trang bài tập nào khớp bộ lọc.</p>`;
      return;
    }

    apps.forEach((app) => {
      const tests = getTestsForGradingApp(app);
      const isListening = app.section === "LISTENING";
      const box = document.createElement("div");
      box.className = "hub-grading-box";
      box.id = `grading-box-${app.id}`;

      const top = document.createElement("div");
      top.className = "hub-grading-top";
      top.innerHTML = `
        <div>
          <span class="app-part-tag ${isListening ? "is-listening" : "is-reading"}">${escapeHtml(app.partBadge || "")}</span>
          <h3>${escapeHtml(app.title)}</h3>
          <p class="muted">Khóa: <code>${escapeHtml(app.gradingConfigKey)}</code> • Hiện tại: <strong>${escapeHtml(getAppGradingSummary(app))}</strong></p>
        </div>
      `;

      if (tests.length > 1) {
        const pageBulk = document.createElement("div");
        pageBulk.className = "hub-grading-page-bulk";
        const sel = document.createElement("select");
        sel.className = "filter-select";
        Object.keys(GRADING_MODE_META).forEach((mKey) => {
          const o = document.createElement("option");
          o.value = mKey;
          o.textContent = GRADING_MODE_META[mKey].label;
          sel.appendChild(o);
        });
        sel.value = getEffectiveGradingMode(app, tests[0].id);

        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className = "btn btn-secondary btn-sm";
        applyBtn.textContent = `Áp dụng cả ${tests.length} đề`;
        applyBtn.addEventListener("click", () => {
          const chosen = sel.value;
          const nextMap = {};
          tests.forEach((t) => {
            nextMap[t.id] = chosen;
          });
          saveRemoteGradingConfig(app, nextMap, `Đã đặt cả ${tests.length} đề của "${app.title}" sang "${GRADING_MODE_META[chosen].short}"!`);
        });

        pageBulk.appendChild(sel);
        pageBulk.appendChild(applyBtn);
        top.appendChild(pageBulk);
      }

      box.appendChild(top);

      const grid = document.createElement("div");
      grid.className = "hub-grading-grid";

      tests.forEach((t) => {
        const curMode = getEffectiveGradingMode(app, t.id);
        const meta = GRADING_MODE_META[curMode];
        const tile = document.createElement("div");
        tile.className = "hub-grading-tile";
        tile.innerHTML = `
          <div class="hub-grading-tile-head">
            <strong>${escapeHtml(t.adminTitle || t.title)}</strong>
            <span class="grading-mode-pill ${meta.pillClass}">${escapeHtml(meta.short)}</span>
          </div>
        `;

        const select = document.createElement("select");
        select.className = "hub-grading-select";
        Object.keys(GRADING_MODE_META).forEach((mKey) => {
          const opt = document.createElement("option");
          opt.value = mKey;
          opt.textContent = GRADING_MODE_META[mKey].label;
          select.appendChild(opt);
        });
        select.value = curMode;
        select.addEventListener("change", () => {
          const nextMap = {};
          tests.forEach((item) => {
            nextMap[item.id] = item.id === t.id ? select.value : getEffectiveGradingMode(app, item.id);
          });
          saveRemoteGradingConfig(
            app,
            nextMap,
            `Đã đặt "${t.adminTitle || t.title}" (${app.title}) → ${GRADING_MODE_META[select.value].short}`
          );
        });

        tile.appendChild(select);
        grid.appendChild(tile);
      });

      box.appendChild(grid);
      hubGradingCardsContainer.appendChild(box);
    });
  }

  if (gradingPartFilter) gradingPartFilter.addEventListener("change", renderGradingControlCenter);
  if (gradingSearchInput) gradingSearchInput.addEventListener("input", renderGradingControlCenter);
  if (applyGlobalGradingBtn) {
    applyGlobalGradingBtn.addEventListener("click", async () => {
      if (!superUnlocked || !superSessionPasscode) return;
      const chosen = globalGradingModeSelect ? globalGradingModeSelect.value : "show_answers";
      const meta = GRADING_MODE_META[chosen] || GRADING_MODE_META.show_answers;
      const apps = getMergedCatalog().filter((a) => Boolean(a.gradingConfigKey));
      if (!confirm(`Áp dụng chế độ "${meta.label}" cho toàn bộ ${apps.length} trang bài tập?`)) return;

      applyGlobalGradingBtn.disabled = true;
      const orig = applyGlobalGradingBtn.textContent;
      applyGlobalGradingBtn.textContent = "Đang áp dụng...";
      await Promise.all(
        apps.map((app) => {
          const nextMap = {};
          getTestsForGradingApp(app).forEach((t) => {
            nextMap[t.id] = chosen;
          });
          return saveRemoteGradingConfig(app, nextMap, null);
        })
      );
      applyGlobalGradingBtn.disabled = false;
      applyGlobalGradingBtn.textContent = orig;
      showToast(`✓ Đã áp dụng "${meta.short}" cho toàn bộ ${apps.length} trang!`);
    });
  }

  // ---------- View 3C: Global & Per-Webpage Email Notification Center ----------
  async function saveSingleAppEmailConfig(app, enabled, recipientVal) {
    if (!superUnlocked || !superSessionPasscode) return;
    if (recipientVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientVal)) {
      alert("Địa chỉ email không hợp lệ.");
      return;
    }
    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setEmailConfig",
          passcode: superSessionPasscode,
          sheet: app.sheetName,
          enabled: Boolean(enabled),
          recipient: recipientVal
        })
      });
      const data = await res.json();
      if (data && data.status === "ok" && data.emailConfig) {
        if (!sheetsData[app.sheetName]) sheetsData[app.sheetName] = { exists: true, results: [] };
        sheetsData[app.sheetName].emailConfig = data.emailConfig;
        renderGlobalKpis();
        renderAppsCatalogGrid();
        renderEmailControlCenter();
        showToast(`✓ Đã lưu cấu hình Email cho "${app.title}"!`);
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Lỗi kết nối khi lưu cấu hình Email.");
    }
  }

  async function sendSingleAppTestEmail(app, recipientVal, btnEl) {
    if (!superUnlocked || !superSessionPasscode) return;
    const baseUrl = getAppsScriptUrl();
    const orig = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = "Đang gửi...";
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "testEmail",
          passcode: superSessionPasscode,
          sheet: app.sheetName,
          recipient: recipientVal
        })
      });
      const data = await res.json();
      if (data && data.status === "ok") {
        showToast(`✓ Đã gửi email thử tới ${data.sentTo}!`);
      } else {
        alert(`Không gửi được email thử: ${(data && data.message) || "Lỗi không xác định"}`);
      }
    } catch {
      alert("Không thể kết nối máy chủ Apps Script để gửi email thử.");
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = orig;
    }
  }

  async function applyBatchEmailAction(enabled, keepExistingRecipient) {
    if (!superUnlocked || !superSessionPasscode) return;
    const recipientVal = (bulkEmailRecipientInput.value || "").trim();
    if (!keepExistingRecipient && recipientVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientVal)) {
      bulkEmailStatusMsg.textContent = "⚠ Địa chỉ email không hợp lệ.";
      return;
    }
    const apps = getMergedCatalog();
    const sheetNames = apps.map((a) => a.sheetName);
    bulkEmailStatusMsg.textContent = "Đang đồng bộ cài đặt Email đồng loạt lên Google Sheets...";

    try {
      const res = await fetch(getAppsScriptUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setBatchEmailConfig",
          passcode: superSessionPasscode,
          sheets: sheetNames,
          enabled: Boolean(enabled),
          recipient: recipientVal,
          keepExistingRecipient: Boolean(keepExistingRecipient)
        })
      });
      const data = await res.json();
      if (data && data.status === "ok" && data.updatedConfigs) {
        Object.keys(data.updatedConfigs).forEach((sName) => {
          if (!sheetsData[sName]) sheetsData[sName] = { exists: true, results: [] };
          sheetsData[sName].emailConfig = data.updatedConfigs[sName];
        });
        bulkEmailStatusMsg.textContent = `✓ Đã cập nhật cài đặt Email cho toàn bộ ${sheetNames.length} trang!`;
        renderGlobalKpis();
        renderAppsCatalogGrid();
        renderEmailControlCenter();
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      bulkEmailStatusMsg.textContent = "⚠ Lỗi kết nối Google Sheets khi lưu cài đặt Email đồng loạt.";
    }
  }

  bulkEnableAllEmailBtn.addEventListener("click", () => applyBatchEmailAction(true, true));
  bulkDisableAllEmailBtn.addEventListener("click", () => applyBatchEmailAction(false, true));
  bulkApplyRecipientBtn.addEventListener("click", () => applyBatchEmailAction(true, false));

  function renderEmailControlCenter() {
    const apps = getMergedCatalog();
    hubEmailCardsContainer.innerHTML = "";
    if (ownerEmail && !bulkEmailRecipientInput.placeholder.includes(ownerEmail)) {
      bulkEmailRecipientInput.placeholder = `Mặc định: ${ownerEmail}`;
    }

    apps.forEach((app) => {
      const cfg = getAppEmailConfig(app);
      const card = document.createElement("div");
      card.className = "hub-email-card";
      card.id = `email-card-${app.id}`;

      const head = document.createElement("div");
      head.className = "hub-email-card-head";
      head.innerHTML = `
        <div>
          <h4>${escapeHtml(app.title)}</h4>
          <p class="muted" style="font-size:0.8rem;">Sheet: <code>${escapeHtml(app.sheetName)}</code></p>
        </div>
      `;

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = `btn btn-sm ${cfg.enabled ? "btn-primary" : "btn-outline"}`;
      toggleBtn.textContent = cfg.enabled ? "📧 Đang BẬT" : "🔕 Đang TẮT";
      toggleBtn.addEventListener("click", () => saveSingleAppEmailConfig(app, !cfg.enabled, cfg.recipient || ""));
      head.appendChild(toggleBtn);
      card.appendChild(head);

      const row = document.createElement("div");
      row.className = "hub-email-row";

      const inp = document.createElement("input");
      inp.type = "email";
      inp.className = "search-input";
      inp.value = cfg.recipient || "";
      inp.placeholder = ownerEmail ? `Mặc định: ${ownerEmail}` : "Email chủ Google Sheet";
      row.appendChild(inp);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-secondary btn-sm";
      saveBtn.textContent = "Lưu";
      saveBtn.addEventListener("click", () => saveSingleAppEmailConfig(app, cfg.enabled, inp.value.trim()));
      row.appendChild(saveBtn);

      const testBtn = document.createElement("button");
      testBtn.type = "button";
      testBtn.className = "btn btn-outline btn-sm";
      testBtn.textContent = "📨 Gửi thử";
      testBtn.addEventListener("click", () => sendSingleAppTestEmail(app, inp.value.trim(), testBtn));
      row.appendChild(testBtn);

      card.appendChild(row);
      hubEmailCardsContainer.appendChild(card);
    });
  }

  // ---------- View 4: Universal Teacher Review Selector ----------
  let lastLoadedReviewAppId = "";

  function syncReviewOpenLink() {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value) || apps[0];
    if (chosen && hubReviewOpenLiveLink) {
      hubReviewOpenLiveLink.href = chosen.url;
    }
  }

  function populateReviewAppSelector(preserveCurrent) {
    const apps = getMergedCatalog();
    const prev = preserveCurrent ? hubReviewAppSelect.value : "";
    hubReviewAppSelect.innerHTML = "";
    apps.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `[${a.partBadge}] ${a.title}`;
      hubReviewAppSelect.appendChild(opt);
    });
    if (prev && apps.some((a) => a.id === prev)) {
      hubReviewAppSelect.value = prev;
    }
    syncReviewOpenLink();
  }

  function ensureReviewLoaded() {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value) || apps[0];
    if (!chosen) return;
    syncReviewOpenLink();
    if (lastLoadedReviewAppId !== chosen.id && window.ToeicHubReview) {
      lastLoadedReviewAppId = chosen.id;
      window.ToeicHubReview.loadAppForReview(chosen);
    }
  }

  hubReviewAppSelect.addEventListener("change", () => {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value);
    syncReviewOpenLink();
    if (chosen && window.ToeicHubReview) {
      lastLoadedReviewAppId = chosen.id;
      window.ToeicHubReview.loadAppForReview(chosen);
    }
  });

  // ---------- Add / Delete Cloud Custom Webpage ----------
  openAddAppModalBtn.addEventListener("click", () => {
    customAppEditId.value = "";
    addAppModalTitle.textContent = "Thêm Webpage TOEIC mới vào Hub";
    addAppForm.reset();
    customAppFormError.classList.add("hidden");
    addAppModal.classList.remove("hidden");
  });

  closeAddAppModalBtn.addEventListener("click", () => addAppModal.classList.add("hidden"));

  async function persistCustomCatalogToCloud(nextCustomList) {
    const res = await fetch(getAppsScriptUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "saveHubCatalog",
        passcode: superSessionPasscode,
        catalog: nextCustomList
      })
    });
    const data = await res.json();
    if (data && data.status === "ok") {
      customCatalog = Array.isArray(data.customCatalog) ? data.customCatalog : nextCustomList;
      await refreshHubFromCloud(true);
      return true;
    }
    if (data && data.status === "unauthorized") {
      lockHubImmediately();
    }
    return false;
  }

  addAppForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = customAppTitle.value.trim();
    const subtitle = customAppSubtitle.value.trim();
    const url = customAppUrl.value.trim();
    const sheetName = customAppSheetName.value.trim();
    const checkedParts = Array.from(addAppForm.querySelectorAll('input[name="customPart"]:checked')).map((el) => el.value);

    if (!title || !url || !sheetName || !checkedParts.length) {
      customAppFormError.textContent = "Vui lòng nhập đủ Tên trang, URL, Tên Tab Sheet và chọn ít nhất 1 Phần thi TOEIC.";
      customAppFormError.classList.remove("hidden");
      return;
    }

    const isListening = checkedParts.every((p) => ["part1", "part2", "part3", "part4"].includes(p));
    const partNums = checkedParts.map((p) => p.replace("part", ""));
    const partBadge = partNums.length === 1 ? `Part ${partNums[0]}` : `Part ${partNums.join(" & ")}`;
    const normalizedUrl = url.endsWith("/") ? url : `${url}/`;
    const slug =
      customAppEditId.value ||
      normalizedUrl
        .replace(/^https?:\/\/[^/]+\//i, "")
        .replace(/\/+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "-") ||
      `custom-${Date.now()}`;

    const tCount = Math.max(1, Number(customAppTestCount.value || 1));
    const cfgKey = customAppConfigKey.value.trim() || null;

    const newItem = {
      id: slug,
      title,
      subtitle: subtitle || `${partBadge} • ${tCount} đề`,
      section: isListening ? "LISTENING" : "READING",
      parts: checkedParts,
      partBadge,
      url: normalizedUrl,
      dataJsUrl: `${normalizedUrl}data.js`,
      sheetName,
      questionRange: customAppRange.value.trim() || "—",
      questionsPerTest: Math.max(1, Number(customAppQCount.value || 30)),
      testCount: tCount,
      gradingMode: "Chuẩn TOEIC Web Quiz",
      configKey: cfgKey,
      tests:
        cfgKey && tCount > 1
          ? Array.from({ length: tCount }, (_, i) => ({
              id: `test${i + 1}`,
              title: `Test ${i + 1}`,
              adminTitle: `Test ${i + 1}`
            }))
          : null
    };

    const nextList = customCatalog.filter((x) => x.id !== newItem.id);
    nextList.push(newItem);

    const submitBtn = addAppForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    const ok = await persistCustomCatalogToCloud(nextList);
    submitBtn.disabled = false;

    if (ok) {
      addAppModal.classList.add("hidden");
      showToast(`✓ Đã thêm "${title}" vào TOEIC PRACTICE HUB!`);
    } else {
      customAppFormError.textContent = "Không thể lưu lên Google Sheets. Vui lòng thử lại.";
      customAppFormError.classList.remove("hidden");
    }
  });

  async function deleteCustomCatalogApp(appId) {
    if (!confirm("Xóa webpage tùy chỉnh này khỏi danh mục Hub? (Dữ liệu điểm trên Google Sheet vẫn được giữ nguyên)")) {
      return;
    }
    const nextList = customCatalog.filter((x) => x.id !== appId);
    const ok = await persistCustomCatalogToCloud(nextList);
    if (ok) showToast("✓ Đã xóa webpage khỏi danh mục Hub.");
  }
})();
