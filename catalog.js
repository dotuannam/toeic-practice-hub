// Danh mục 7 Phần thi TOEIC chuẩn & Các Webpage bài tập đã triển khai
// Khi tạo thêm trang bài tập mới bằng skill toeic-web-quiz, script register-to-hub.js sẽ tự động cập nhật khối @AUTO-CATALOG bên dưới.

window.TOEIC_PARTS = [
  {
    id: "part1",
    number: 1,
    section: "LISTENING",
    title: "Part 1",
    name: "Photographs",
    vnName: "Mô tả hình ảnh",
    defaultRange: "Câu 1–6",
    icon: "🖼️"
  },
  {
    id: "part2",
    number: 2,
    section: "LISTENING",
    title: "Part 2",
    name: "Question-Response",
    vnName: "Hỏi – Đáp ngắn",
    defaultRange: "Câu 7–31",
    icon: "🎧"
  },
  {
    id: "part3",
    number: 3,
    section: "LISTENING",
    title: "Part 3",
    name: "Conversations",
    vnName: "Đoạn hội thoại",
    defaultRange: "Câu 32–70",
    icon: "💬"
  },
  {
    id: "part4",
    number: 4,
    section: "LISTENING",
    title: "Part 4",
    name: "Talks",
    vnName: "Bài nói ngắn",
    defaultRange: "Câu 71–100",
    icon: "🎙️"
  },
  {
    id: "part5",
    number: 5,
    section: "READING",
    title: "Part 5",
    name: "Incomplete Sentences",
    vnName: "Hoàn thành câu",
    defaultRange: "Câu 101–130",
    icon: "✍️"
  },
  {
    id: "part6",
    number: 6,
    section: "READING",
    title: "Part 6",
    name: "Text Completion",
    vnName: "Hoàn thành đoạn văn",
    defaultRange: "Câu 131–146",
    icon: "📄"
  },
  {
    id: "part7",
    number: 7,
    section: "READING",
    title: "Part 7",
    name: "Reading Comprehension",
    vnName: "Đọc hiểu đoạn văn",
    defaultRange: "Câu 147–200",
    icon: "📚"
  }
];

// @AUTO-CATALOG-START
window.TOEIC_CATALOG = [
  {
    "id": "toeic-part1-2-test1",
    "title": "ETS 2026 Listening Part 1 & Part 2 (Test 1 – Test 5)",
    "subtitle": "Bộ 5 đề ETS 2026 (Tests 3, 4, 5, 9, 10) • 30 ảnh Part 1 + Part 2 A/B/C • Câu 1–31 • Mở khóa tuần tự",
    "section": "LISTENING",
    "parts": [
      "part1",
      "part2"
    ],
    "partBadge": "Part 1 & 2",
    "url": "https://dotuannam.github.io/toeic-part1-2-test1/",
    "repoUrl": "https://github.com/dotuannam/toeic-part1-2-test1",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part1-2-test1/data.js",
    "sheetName": "650_Mini test Part 1-2_Test 1_31Qs",
    "sheetGid": 672698567,
    "questionRange": "1–31",
    "questionsPerTest": 31,
    "testCount": 5,
    "gradingMode": "Tùy chỉnh thủ công từng Test trong Admin",
    "configKey": "ets2026_part12_unlocked_tests",
    "gradingConfigKey": "ets2026_part12_grading_modes",
    "defaultGradingMode": "show_answers",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (ETS 2026 - Test 3)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (ETS 2026 - Test 4)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (ETS 2026 - Test 5)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (ETS 2026 - Test 9)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (ETS 2026 - Test 10)"
      }
    ]
  },
  {
    "id": "ybm2026-part1-2-tests",
    "title": "YBM 2026 Listening Part 1 & Part 2 (Test 1 – Test 10)",
    "subtitle": "Bộ 10 đề YBM 2026 (Tests 1–10) • 60 ảnh Part 1 + Part 2 A/B/C • Câu 1–31 • Cài chế độ hiện đáp án từng Test",
    "section": "LISTENING",
    "parts": [
      "part1",
      "part2"
    ],
    "partBadge": "Part 1 & 2",
    "url": "https://dotuannam.github.io/ybm2026-part1-2-tests/",
    "repoUrl": "https://github.com/dotuannam/ybm2026-part1-2-tests",
    "dataJsUrl": "https://dotuannam.github.io/ybm2026-part1-2-tests/data.js",
    "sheetName": "YBM2026_Part 1-2_Tests 1-10_31Qs",
    "sheetGid": 1058527175,
    "questionRange": "1–31",
    "questionsPerTest": 31,
    "testCount": 10,
    "gradingMode": "Tùy chỉnh thủ công từng Test trong Admin",
    "configKey": "ybm2026_part12_unlocked_tests",
    "gradingConfigKey": "ybm2026_part12_grading_modes",
    "defaultGradingMode": "show_answers",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (YBM 2026 - Test 1)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (YBM 2026 - Test 2)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (YBM 2026 - Test 3)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (YBM 2026 - Test 4)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (YBM 2026 - Test 5)"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (YBM 2026 - Test 6)"
      },
      {
        "id": "test7",
        "title": "Test 7",
        "adminTitle": "Test 7 (YBM 2026 - Test 7)"
      },
      {
        "id": "test8",
        "title": "Test 8",
        "adminTitle": "Test 8 (YBM 2026 - Test 8)"
      },
      {
        "id": "test9",
        "title": "Test 9",
        "adminTitle": "Test 9 (YBM 2026 - Test 9)"
      },
      {
        "id": "test10",
        "title": "Test 10",
        "adminTitle": "Test 10 (YBM 2026 - Test 10)"
      }
    ]
  },
  {
    "id": "toeic-part3-4-test1",
    "title": "ETS 2026 Listening Part 3 & Part 4 (Test 1 – Test 6)",
    "subtitle": "Bộ 6 đề ETS 2026 (Tests 1, 3, 4, 5, 9, 10) • Câu 32–100 • Có biểu đồ & tùy chọn nộp từng Part",
    "section": "LISTENING",
    "parts": [
      "part3",
      "part4"
    ],
    "partBadge": "Part 3 & 4",
    "url": "https://dotuannam.github.io/toeic-part3-4-test1/",
    "repoUrl": "https://github.com/dotuannam/toeic-part3-4-test1",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part3-4-test1/data.js",
    "sheetName": "650_Mini test Part 3-4_Test 1_69Qs",
    "sheetGid": 359279513,
    "questionRange": "32–100",
    "questionsPerTest": 69,
    "testCount": 6,
    "gradingMode": "Hiện đáp án đúng • Nộp riêng Part 3 / Part 4 / Cả Test",
    "configKey": "ets2026_part34_unlocked_tests",
    "gradingConfigKey": "ets2026_part34_grading_modes",
    "defaultGradingMode": "show_answers",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (Test 1 ETS)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (Test 3 ETS)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (Test 4 ETS)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (Test 5 ETS)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (Test 9 ETS)"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (Test 10 ETS)"
      }
    ]
  },
  {
    "id": "toeic-part3-4-easyedu-no2",
    "title": "EasyEdu No.2 — Listening Part 3 & Part 4 (BTVN)",
    "subtitle": "Đề bài tập về nhà Part 3 & Part 4 kèm biểu đồ trực quan • Câu 32–100 (69 câu)",
    "section": "LISTENING",
    "parts": [
      "part3",
      "part4"
    ],
    "partBadge": "Part 3 & 4",
    "url": "https://dotuannam.github.io/toeic-part3-4-easyedu-no2/",
    "repoUrl": "https://github.com/dotuannam/toeic-part3-4-easyedu-no2",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part3-4-easyedu-no2/data.js",
    "sheetName": "650_EasyEdu Part 3-4_No.2_69Qs",
    "sheetGid": 2106638745,
    "questionRange": "32–100",
    "questionsPerTest": 69,
    "testCount": 1,
    "gradingMode": "Hiện đáp án đúng • Nộp riêng Part 3 / Part 4 / Cả Test",
    "configKey": null,
    "gradingConfigKey": "easyedu_part34_no2_grading_modes",
    "defaultGradingMode": "show_answers",
    "tests": null
  },
  {
    "id": "ets2026-part5-tests",
    "title": "ETS 2026 Reading Part 5 (Test 1 – Test 7)",
    "subtitle": "Bộ 7 đề ETS 2026 (Tests 1–5, 9, 10) • Câu 101–130 (30 câu/đề) • Mở khóa tuần tự",
    "section": "READING",
    "parts": [
      "part5"
    ],
    "partBadge": "Part 5",
    "url": "https://dotuannam.github.io/ets2026-part5-tests/",
    "repoUrl": "https://github.com/dotuannam/ets2026-part5-tests",
    "dataJsUrl": "https://dotuannam.github.io/ets2026-part5-tests/data.js",
    "sheetName": "ETS2026_Part 5_Tests 1-5",
    "sheetGid": 1427655536,
    "questionRange": "101–130",
    "questionsPerTest": 30,
    "testCount": 7,
    "gradingMode": "Chỉ hiện Đúng/Sai (Ẩn đáp án đúng)",
    "configKey": "ets2026_part5_unlocked_tests",
    "gradingConfigKey": "ets2026_part5_grading_modes",
    "defaultGradingMode": "right_wrong_only",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (Test 9 ETS)"
      },
      {
        "id": "test7",
        "title": "Test 7",
        "adminTitle": "Test 7 (Test 10 ETS)"
      }
    ]
  },
  {
    "id": "toeic-part5-hk3-test1",
    "title": "Mini Reading Part 5 — HK3 Test 1",
    "subtitle": "Đề Mini Test ngữ pháp & từ vựng Part 5 • Câu 101–130 (30 câu)",
    "section": "READING",
    "parts": [
      "part5"
    ],
    "partBadge": "Part 5",
    "url": "https://dotuannam.github.io/toeic-part5-hk3-test1/",
    "repoUrl": "https://github.com/dotuannam/toeic-part5-hk3-test1",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part5-hk3-test1/data.js",
    "sheetName": "650_Mini test Part 5_HK3 Test 1_30Qs",
    "sheetGid": 1969893950,
    "questionRange": "101–130",
    "questionsPerTest": 30,
    "testCount": 1,
    "gradingMode": "Hiện tổng điểm X / 30",
    "configKey": null,
    "gradingConfigKey": "toeic_part5_hk3_test1_grading_modes",
    "defaultGradingMode": "score_only",
    "tests": null
  },
  {
    "id": "ybm2026-part5-tests",
    "title": "YBM 2026 Reading Part 5 (Test 1 – Test 10)",
    "subtitle": "Bộ 10 đề YBM 2026 (Tests 1–10) • Câu 101–130 (30 câu/đề) • Chống reload & cài chế độ đáp án từng Test",
    "section": "READING",
    "parts": [
      "part5"
    ],
    "partBadge": "Part 5",
    "url": "https://dotuannam.github.io/ybm2026-part5-tests/",
    "repoUrl": "https://github.com/dotuannam/ybm2026-part5-tests",
    "dataJsUrl": "https://dotuannam.github.io/ybm2026-part5-tests/data.js",
    "sheetName": "YBM2026_Part 5_Tests 1-10_30Qs",
    "sheetGid": 961030069,
    "questionRange": "101–130",
    "questionsPerTest": 30,
    "testCount": 10,
    "gradingMode": "Tùy chỉnh thủ công từng Test trong Admin",
    "configKey": "ybm2026_part5_unlocked_tests",
    "gradingConfigKey": "ybm2026_part5_grading_modes",
    "defaultGradingMode": "right_wrong_only",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (YBM 2026 - Test 1)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (YBM 2026 - Test 2)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (YBM 2026 - Test 3)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (YBM 2026 - Test 4)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (YBM 2026 - Test 5)"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (YBM 2026 - Test 6)"
      },
      {
        "id": "test7",
        "title": "Test 7",
        "adminTitle": "Test 7 (YBM 2026 - Test 7)"
      },
      {
        "id": "test8",
        "title": "Test 8",
        "adminTitle": "Test 8 (YBM 2026 - Test 8)"
      },
      {
        "id": "test9",
        "title": "Test 9",
        "adminTitle": "Test 9 (YBM 2026 - Test 9)"
      },
      {
        "id": "test10",
        "title": "Test 10",
        "adminTitle": "Test 10 (YBM 2026 - Test 10)"
      }
    ]
  },
  {
    "id": "toeic-part6-practice",
    "title": "TOEIC PART 6 PRACTICE — ETS 2026 (Test 1 – Test 5)",
    "subtitle": "Bộ 5 đề ETS 2026 (Tests 3, 4, 5, 9, 10) • Câu 131–146 (16 câu/đề) • Chống reload & tự lưu nháp",
    "section": "READING",
    "parts": [
      "part6"
    ],
    "partBadge": "Part 6",
    "url": "https://dotuannam.github.io/toeic-part6-practice/",
    "repoUrl": "https://github.com/dotuannam/toeic-part6-practice",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part6-practice/data.js",
    "sheetName": "ETS2026_Part 6_Tests 1-5_16Qs",
    "sheetGid": 254710478,
    "questionRange": "131–146",
    "questionsPerTest": 16,
    "testCount": 5,
    "gradingMode": "Chỉ hiện Đúng/Sai (Ẩn đáp án đúng)",
    "configKey": "ets2026_part6_unlocked_tests",
    "gradingConfigKey": "ets2026_part6_grading_modes",
    "defaultGradingMode": "right_wrong_only",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (ETS 2026 - Test 3)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (ETS 2026 - Test 4)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (ETS 2026 - Test 5)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (ETS 2026 - Test 9)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (ETS 2026 - Test 10)"
      }
    ]
  },
  {
    "id": "ybm2026-part6-tests",
    "title": "YBM 2026 Reading Part 6 (Test 1 – Test 10)",
    "subtitle": "Bộ 10 đề YBM 2026 (Tests 1–10) • 4 đoạn văn/đề • Câu 131–146 (16 câu/đề) • Chống reload & cài chế độ đáp án từng Test",
    "section": "READING",
    "parts": [
      "part6"
    ],
    "partBadge": "Part 6",
    "url": "https://dotuannam.github.io/ybm2026-part6-tests/",
    "repoUrl": "https://github.com/dotuannam/ybm2026-part6-tests",
    "dataJsUrl": "https://dotuannam.github.io/ybm2026-part6-tests/data.js",
    "sheetName": "YBM2026_Part 6_Tests 1-10_16Qs",
    "sheetGid": 272799361,
    "questionRange": "131–146",
    "questionsPerTest": 16,
    "testCount": 10,
    "gradingMode": "Tùy chỉnh thủ công từng Test trong Admin",
    "configKey": "ybm2026_part6_unlocked_tests",
    "gradingConfigKey": "ybm2026_part6_grading_modes",
    "defaultGradingMode": "right_wrong_only",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (YBM 2026 - Test 1)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (YBM 2026 - Test 2)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (YBM 2026 - Test 3)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (YBM 2026 - Test 4)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (YBM 2026 - Test 5)"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (YBM 2026 - Test 6)"
      },
      {
        "id": "test7",
        "title": "Test 7",
        "adminTitle": "Test 7 (YBM 2026 - Test 7)"
      },
      {
        "id": "test8",
        "title": "Test 8",
        "adminTitle": "Test 8 (YBM 2026 - Test 8)"
      },
      {
        "id": "test9",
        "title": "Test 9",
        "adminTitle": "Test 9 (YBM 2026 - Test 9)"
      },
      {
        "id": "test10",
        "title": "Test 10",
        "adminTitle": "Test 10 (YBM 2026 - Test 10)"
      }
    ]
  },
  {
    "id": "toeic-part7-minitest",
    "title": "Mini Test Reading Part 7 Đơn (29 Câu)",
    "subtitle": "Đọc hiểu 10 đoạn văn đơn • Câu 147–175 (29 câu)",
    "section": "READING",
    "parts": [
      "part7"
    ],
    "partBadge": "Part 7",
    "url": "https://dotuannam.github.io/toeic-part7-minitest/",
    "repoUrl": "https://github.com/dotuannam/toeic-part7-minitest",
    "dataJsUrl": "https://dotuannam.github.io/toeic-part7-minitest/data.js",
    "sheetName": "650_Mini test Part 7 Đơn_ 29Qs",
    "sheetGid": 1290211206,
    "questionRange": "147–175",
    "questionsPerTest": 29,
    "testCount": 1,
    "gradingMode": "Hiện đáp án đúng sau nộp",
    "configKey": null,
    "gradingConfigKey": "toeic_part7_minitest_grading_modes",
    "defaultGradingMode": "show_answers",
    "tests": null
  },
  {
    "id": "ybm2026-part7-tests",
    "title": "YBM 2026 Reading Part 7 (Test 1 – Test 10)",
    "subtitle": "Bộ 10 đề YBM 2026 (Tests 1–10) • Tách lọc & nộp riêng Đoạn Đơn (29) / Đôi (10) / Ba (15) • Văn bản + Ảnh bảng biểu gốc",
    "section": "READING",
    "parts": [
      "part7"
    ],
    "partBadge": "Part 7",
    "url": "https://dotuannam.github.io/ybm2026-part7-tests/",
    "repoUrl": "https://github.com/dotuannam/ybm2026-part7-tests",
    "dataJsUrl": "https://dotuannam.github.io/ybm2026-part7-tests/data.js",
    "sheetName": "YBM2026_Part 7_Tests 1-10_54Qs",
    "sheetGid": 1872835653,
    "questionRange": "147–200",
    "questionsPerTest": 54,
    "testCount": 10,
    "gradingMode": "Tùy chỉnh thủ công từng Test trong Admin",
    "configKey": "ybm2026_part7_unlocked_tests",
    "gradingConfigKey": "ybm2026_part7_grading_modes",
    "defaultGradingMode": "right_wrong_only",
    "tests": [
      {
        "id": "test1",
        "title": "Test 1",
        "adminTitle": "Test 1 (YBM 2026 - Test 1)"
      },
      {
        "id": "test2",
        "title": "Test 2",
        "adminTitle": "Test 2 (YBM 2026 - Test 2)"
      },
      {
        "id": "test3",
        "title": "Test 3",
        "adminTitle": "Test 3 (YBM 2026 - Test 3)"
      },
      {
        "id": "test4",
        "title": "Test 4",
        "adminTitle": "Test 4 (YBM 2026 - Test 4)"
      },
      {
        "id": "test5",
        "title": "Test 5",
        "adminTitle": "Test 5 (YBM 2026 - Test 5)"
      },
      {
        "id": "test6",
        "title": "Test 6",
        "adminTitle": "Test 6 (YBM 2026 - Test 6)"
      },
      {
        "id": "test7",
        "title": "Test 7",
        "adminTitle": "Test 7 (YBM 2026 - Test 7)"
      },
      {
        "id": "test8",
        "title": "Test 8",
        "adminTitle": "Test 8 (YBM 2026 - Test 8)"
      },
      {
        "id": "test9",
        "title": "Test 9",
        "adminTitle": "Test 9 (YBM 2026 - Test 9)"
      },
      {
        "id": "test10",
        "title": "Test 10",
        "adminTitle": "Test 10 (YBM 2026 - Test 10)"
      }
    ]
  }
];
// @AUTO-CATALOG-END
