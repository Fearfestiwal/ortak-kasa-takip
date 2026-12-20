/**
 * Ortak Kasa & Harcama Takip — Google Sheets, Drive & Docs Entegrasyonu
 *
 * KURULUM ADIMLARI:
 * 1. Yeni bir Google E-Tablo (Google Sheets) oluşturun.
 * 2. Menüden "Uzantılar (Extensions) -> Apps Script" seçeneğini açın.
 * 3. Bu dosyanın tamamını yapıştırıp kaydedin (Ctrl+S).
 * 4. Sağ üstten "Dağıt (Deploy) -> Yeni dağıtım (New deployment)" seçin.
 * 5. Tür olarak "Web uygulaması (Web app)" seçin:
 *    - Yürütücü (Execute as): Ben (Me)
 *    - Erişimi olanlar (Who has access): Herkes (Anyone)
 * 6. "Dağıt" butonuna basıp izinleri onaylayın ve üretilen Web App URL'sini
 *    uygulamanın Ayarlar ekranına yapıştırın.
 */

var SHEET_TX = "Islemler";
var SHEET_PEOPLE = "Kisiler";
var SHEET_MESSAGES = "Mesajlar";
var SHEET_SETTINGS = "Ayarlar";

var FOLDER_RECEIPTS = "OrtakKasa_Fisler";
var FOLDER_REPORTS = "OrtakKasa_Raporlar";

var HEADER_BG = "#0F3D3E";
var HEADER_FG = "#FFFFFF";

/**
 * GET istekleri: Google Sheets'ten tüm uygulama durumunu JSON olarak döner.
 */
function doGet(e) {
  try {
    var state = readStateFromSheets();
    return jsonResponse({ ok: true, data: state });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

/**
 * POST istekleri:
 * - action: "sync"             -> Tüm veriyi Google Sheets'e yazar
 * - action: "uploadPhoto"      -> Fiş görselini Google Drive'a yükler
 * - action: "createMonthlyDoc" -> Formatlı Google Docs aylık rapor oluşturur
 */
function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var action = body.action || "sync";

    if (action === "sync") {
      var payload = body.data || body;
      writeStateToSheets(payload);
      return jsonResponse({ ok: true, mode: "google", updatedAt: new Date().toISOString() });
    }

    if (action === "uploadPhoto") {
      return jsonResponse(handleUploadPhoto(body));
    }

    if (action === "createMonthlyDoc") {
      return jsonResponse(handleCreateMonthlyDoc(body));
    }

    return jsonResponse({ ok: false, error: "Bilinmeyen action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Gerekli sekmeleri (Islemler, Kisiler, Mesajlar, Ayarlar) yoksa oluşturur.
 */
function ensureSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var specs = [
    {
      name: SHEET_TX,
      headers: [
        "id", "date", "createdAt", "personId", "type", "pool",
        "splitWith", "recipientId", "category", "amount", "note",
        "photoUrl", "photoName", "createdBy", "notifiedAdmin", "adminSeen",
        "receiptHash", "receiptSha256", "receiptNo", "receiptMerchant"
      ]
    },
    {
      name: SHEET_PEOPLE,
      headers: ["id", "name", "pin", "phone", "email", "color", "active", "createdAt"]
    },
    {
      name: SHEET_MESSAGES,
      headers: [
        "id", "participantId", "from", "text", "photoUrl",
        "photoName", "createdAt", "readByAdmin", "readByParticipant"
      ]
    },
    {
      name: SHEET_SETTINGS,
      headers: ["key", "value"]
    }
  ];

  var map = {};
  for (var i = 0; i < specs.length; i++) {
    var spec = specs[i];
    var sh = ss.getSheetByName(spec.name);
    if (!sh) {
      sh = ss.insertSheet(spec.name);
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      styleHeaderRow(sh, spec.headers.length);
    }
    map[spec.name] = sh;
  }
  return map;
}

function styleHeaderRow(sheet, colCount) {
  var range = sheet.getRange(1, 1, 1, colCount);
  range.setBackground(HEADER_BG);
  range.setFontColor(HEADER_FG);
  range.setFontWeight("bold");
  sheet.setFrozenRows(1);
}

/**
 * Sheets'ten JSON state okur.
 */
function readStateFromSheets() {
  var sheets = ensureSheets();

  // Ayarlar
  var settings = {};
  var setValues = sheets[SHEET_SETTINGS].getDataRange().getValues();
  for (var i = 1; i < setValues.length; i++) {
    var k = String(setValues[i][0] || "").trim();
    if (!k) continue;
    settings[k] = setValues[i][1];
  }

  var categories = [];
  if (settings.categories) {
    try {
      categories = JSON.parse(settings.categories);
    } catch (_) {
      categories = [];
    }
  }

  // Kişiler
  var peopleRows = sheets[SHEET_PEOPLE].getDataRange().getValues();
  var participants = [];
  for (var p = 1; p < peopleRows.length; p++) {
    var pr = peopleRows[p];
    if (!pr[0]) continue;
    participants.push({
      id: String(pr[0]),
      name: String(pr[1] || ""),
      pin: String(pr[2] || "0000"),
      phone: String(pr[3] || ""),
      email: String(pr[4] || ""),
      color: String(pr[5] || "#0F3D3E"),
      active: pr[6] === "" ? true : (pr[6] === true || String(pr[6]).toLowerCase() === "true"),
      createdAt: String(pr[7] || "")
    });
  }

  // İşlemler
  var txRows = sheets[SHEET_TX].getDataRange().getValues();
  var transactions = [];
  for (var t = 1; t < txRows.length; t++) {
    var tr = txRows[t];
    if (!tr[0]) continue;
    var splitArr = [];
    if (tr[6]) {
      try {
        splitArr = JSON.parse(String(tr[6]));
      } catch (_) {
        splitArr = String(tr[6]).split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      }
    }
    transactions.push({
      id: String(tr[0]),
      date: formatCellDate(tr[1]),
      createdAt: String(tr[2] || ""),
      personId: String(tr[3] || ""),
      type: String(tr[4] || "expense"),
      pool: String(tr[5] || "shared"),
      splitWith: splitArr,
      recipientId: String(tr[7] || ""),
      category: String(tr[8] || "Diğer"),
      amount: Number(tr[9]) || 0,
      note: String(tr[10] || ""),
      photoUrl: String(tr[11] || ""),
      photoName: String(tr[12] || ""),
      createdBy: String(tr[13] || "admin"),
      notifiedAdmin: tr[14] === true || String(tr[14]).toLowerCase() === "true",
      adminSeen: tr[15] === "" ? true : (tr[15] === true || String(tr[15]).toLowerCase() === "true"),
      receiptHash: String(tr[16] || ""),
      receiptSha256: String(tr[17] || ""),
      receiptNo: String(tr[18] || ""),
      receiptMerchant: String(tr[19] || "")
    });
  }

  // Mesajlar
  var msgRows = sheets[SHEET_MESSAGES].getDataRange().getValues();
  var privateMessages = [];
  for (var m = 1; m < msgRows.length; m++) {
    var mr = msgRows[m];
    if (!mr[0]) continue;
    privateMessages.push({
      id: String(mr[0]),
      participantId: String(mr[1] || ""),
      from: String(mr[2] || "admin"),
      text: String(mr[3] || ""),
      photoUrl: String(mr[4] || ""),
      photoName: String(mr[5] || ""),
      createdAt: String(mr[6] || ""),
      readByAdmin: mr[7] === true || String(mr[7]).toLowerCase() === "true",
      readByParticipant: mr[8] === true || String(mr[8]).toLowerCase() === "true"
    });
  }

  return {
    appName: String(settings.appName || "Ortak Kasa & Harcama Takip"),
    adminPassword: String(settings.adminPassword || "1978"),
    adminName: String(settings.adminName || "Ana Takipçi"),
    adminPhone: String(settings.adminPhone || ""),
    adminEmail: String(settings.adminEmail || ""),
    currency: String(settings.currency || "TRY"),
    updatedAt: String(settings.updatedAt || new Date().toISOString()),
    categories: categories,
    participants: participants,
    transactions: transactions,
    privateMessages: privateMessages
  };
}

function formatCellDate(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(val || "").slice(0, 10);
}

/**
 * Tüm state'i 4 sekmeye temizce yazar ve başlıkları biçimlendirir.
 */
function writeStateToSheets(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheets = ensureSheets();

    // 1. Ayarlar
    var shSet = sheets[SHEET_SETTINGS];
    shSet.clearContents();
    var setRows = [
      ["key", "value"],
      ["appName", data.appName || "Ortak Kasa & Harcama Takip"],
      ["adminPassword", data.adminPassword || "1978"],
      ["adminName", data.adminName || "Ana Takipçi"],
      ["adminPhone", data.adminPhone || ""],
      ["adminEmail", data.adminEmail || ""],
      ["currency", data.currency || "TRY"],
      ["updatedAt", data.updatedAt || new Date().toISOString()],
      ["categories", JSON.stringify(data.categories || [])]
    ];
    shSet.getRange(1, 1, setRows.length, 2).setValues(setRows);
    styleHeaderRow(shSet, 2);

    // 2. Kişiler
    var shPeople = sheets[SHEET_PEOPLE];
    shPeople.clearContents();
    var pHeader = ["id", "name", "pin", "phone", "email", "color", "active", "createdAt"];
    var pRows = [pHeader];
    var people = data.participants || [];
    for (var i = 0; i < people.length; i++) {
      var p = people[i];
      pRows.push([
        p.id || "", p.name || "", p.pin || "0000", p.phone || "",
        p.email || "", p.color || "#0F3D3E", p.active !== false, p.createdAt || ""
      ]);
    }
    shPeople.getRange(1, 1, pRows.length, pHeader.length).setValues(pRows);
    styleHeaderRow(shPeople, pHeader.length);

    // 3. İşlemler
    var shTx = sheets[SHEET_TX];
    shTx.clearContents();
    var tHeader = [
      "id", "date", "createdAt", "personId", "type", "pool",
      "splitWith", "recipientId", "category", "amount", "note",
      "photoUrl", "photoName", "createdBy", "notifiedAdmin", "adminSeen",
      "receiptHash", "receiptSha256", "receiptNo", "receiptMerchant"
    ];
    var tRows = [tHeader];
    var txs = data.transactions || [];
    for (var j = 0; j < txs.length; j++) {
      var tx = txs[j];
      // Google Sheets hücre limiti (50.000 karakter) nedeniyle çok uzun base64 dataUrl'leri kırpma güvenliği
      var safePhotoUrl = String(tx.photoUrl || "");
      if (safePhotoUrl.length > 48000) safePhotoUrl = "";
      tRows.push([
        tx.id || "", tx.date || "", tx.createdAt || "", tx.personId || "",
        tx.type || "expense", tx.pool || "shared",
        JSON.stringify(tx.splitWith || []), tx.recipientId || "",
        tx.category || "Diğer", Number(tx.amount) || 0, tx.note || "",
        safePhotoUrl, tx.photoName || "", tx.createdBy || "admin",
        Boolean(tx.notifiedAdmin), tx.adminSeen !== false,
        tx.receiptHash || "", tx.receiptSha256 || "",
        tx.receiptNo || "", tx.receiptMerchant || ""
      ]);
    }
    shTx.getRange(1, 1, tRows.length, tHeader.length).setValues(tRows);
    styleHeaderRow(shTx, tHeader.length);

    // 4. Mesajlar
    var shMsg = sheets[SHEET_MESSAGES];
    shMsg.clearContents();
    var mHeader = [
      "id", "participantId", "from", "text", "photoUrl",
      "photoName", "createdAt", "readByAdmin", "readByParticipant"
    ];
    var mRows = [mHeader];
    var msgs = data.privateMessages || [];
    for (var k = 0; k < msgs.length; k++) {
      var m = msgs[k];
      var mPhoto = String(m.photoUrl || "");
      if (mPhoto.length > 48000) mPhoto = "";
      mRows.push([
        m.id || "", m.participantId || "", m.from || "admin", m.text || "",
        mPhoto, m.photoName || "", m.createdAt || "",
        Boolean(m.readByAdmin), Boolean(m.readByParticipant)
      ]);
    }
    shMsg.getRange(1, 1, mRows.length, mHeader.length).setValues(mRows);
    styleHeaderRow(shMsg, mHeader.length);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Drive'da klasör bulur veya oluşturur.
 */
function getOrCreateFolder(folderName) {
  var iter = DriveApp.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return DriveApp.createFolder(folderName);
}

/**
 * Base64 fiş fotoğrafını Google Drive'daki OrtakKasa_Fisler klasörüne kaydeder.
 */
function handleUploadPhoto(body) {
  var dataUrl = String(body.dataUrl || "");
  var filename = String(body.filename || ("fis_" + Date.now() + ".jpg"));
  var match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    return { ok: false, error: "Geçersiz görsel dataUrl biçimi" };
  }

  var mime = match[1];
  var bytes = Utilities.base64Decode(match[2]);
  var safeName = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss")
    + "_" + filename.replace(/[^a-zA-Z0-9._-]/g, "_");

  var blob = Utilities.newBlob(bytes, mime, safeName);
  var folder = getOrCreateFolder(FOLDER_RECEIPTS);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  return {
    ok: true,
    fileId: fileId,
    photoUrl: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1600",
    viewUrl: file.getUrl()
  };
}

/**
 * Formatlı Aylık Raporu Google Docs olarak OrtakKasa_Raporlar klasöründe oluşturur.
 */
function handleCreateMonthlyDoc(body) {
  var appName = body.appName || "Ortak Kasa & Harcama Takip";
  var monthLabel = body.monthLabel || body.month || "Aylık Rapor";
  var report = body.report || {};
  var kpis = report.kpis || {};

  var docTitle = appName + " — " + monthLabel + " Aylık Raporu";
  var doc = DocumentApp.create(docTitle);
  var docBody = doc.getBody();

  // Başlık
  var titlePara = docBody.appendParagraph(appName);
  titlePara.setHeading(DocumentApp.ParagraphHeading.HEADING1);
  titlePara.editAsText().setForegroundColor(HEADER_BG);

  var subPara = docBody.appendParagraph(
    monthLabel + " Aylık Kasa, Harcama ve Kişi Borç Raporu\n" +
    "Oluşturulma Tarihi: " + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd.MM.yyyy HH:mm")
  );
  subPara.editAsText().setFontSize(10).setForegroundColor("#555555");
  docBody.appendHorizontalRule();

  // 1. Özet KPI Tablosu
  var h1 = docBody.appendParagraph("1. Aylık Özet Göstergeler");
  h1.setHeading(DocumentApp.ParagraphHeading.HEADING2);

  var kpiTable = docBody.appendTable([
    ["Gösterge", "Tutar / Değer"],
    ["Toplam Gelir", formatTry(kpis.totalIncome)],
    ["Toplam Gider", formatTry(kpis.totalExpense)],
    ["Net Kasa (Gelir - Gider)", formatTry(kpis.netCash)],
    ["Ortak Havuz Harcamaları", formatTry(kpis.sharedPoolTotal)],
    ["Kişisel Harcamalar", formatTry(kpis.personalTotal)],
    ["Borç Ödemeleri (Mahsuplaşma)", formatTry(kpis.totalSettlement)],
    ["Toplam İşlem Sayısı", String(kpis.txCount || 0)]
  ]);
  styleDocTable(kpiTable);

  // 2. Kategori Dağılımı
  var h2 = docBody.appendParagraph("2. Kategori Bazlı Harcama Dağılımı");
  h2.setHeading(DocumentApp.ParagraphHeading.HEADING2);

  var catRows = [["Kategori", "Gider", "Gelir", "İşlem", "Gider Payı"]];
  var cats = report.byCategory || [];
  for (var i = 0; i < cats.length; i++) {
    var c = cats[i];
    catRows.push([
      String(c.category || "-"),
      formatTry(c.expense),
      formatTry(c.income),
      String(c.count || 0),
      "%" + Number(c.sharePct || 0).toFixed(1)
    ]);
  }
  if (catRows.length === 1) {
    catRows.push(["Bu ay için kayıt yok", "-", "-", "0", "%0"]);
  }
  styleDocTable(docBody.appendTable(catRows));

  // 3. Kişi Bazlı Girdi-Çıktı ve Borç/Alacak Tablosu
  var h3 = docBody.appendParagraph("3. Kişi Bazlı Girdi-Çıktı ve Borç / Alacak Durumu");
  h3.setHeading(DocumentApp.ParagraphHeading.HEADING2);

  var personRows = [["Kişi", "Toplam Girdi", "Toplam Çıktı", "Ortak Ödediği", "Ortak Payı", "Net Durum"]];
  var persons = report.byPerson || [];
  for (var j = 0; j < persons.length; j++) {
    var p = persons[j];
    var net = Number(p.netBalance || 0);
    var statusText = net > 0.005
      ? ("+" + formatTry(net) + " (Alacaklı)")
      : (net < -0.005 ? ("-" + formatTry(Math.abs(net)) + " (Borçlu)") : "0,00 ₺ (Dengede)");
    personRows.push([
      String(p.name || "-"),
      formatTry(p.totalIn),
      formatTry(p.totalOut),
      formatTry(p.sharedPaid),
      formatTry(p.sharedShare),
      statusText
    ]);
  }
  if (personRows.length === 1) {
    personRows.push(["Katılımcı kaydı yok", "-", "-", "-", "-", "-"]);
  }
  styleDocTable(docBody.appendTable(personRows));

  // 4. Detaylı İşlem Listesi
  var h4 = docBody.appendParagraph("4. Detaylı İşlem Dökümü");
  h4.setHeading(DocumentApp.ParagraphHeading.HEADING2);

  var txRows = [["Tarih", "Kişi", "Tip", "Havuz", "Kategori", "Tutar", "Açıklama"]];
  var txs = report.transactions || [];
  var typeMap = { expense: "Gider", income: "Gelir", settlement: "Borç Ödemesi" };
  var poolMap = { shared: "Ortak", personal: "Kişisel" };

  for (var k = 0; k < txs.length; k++) {
    var tx = txs[k];
    txRows.push([
      String(tx.dateTR || tx.date || "-"),
      String(tx.personName || "-"),
      typeMap[tx.type] || String(tx.type || ""),
      poolMap[tx.pool] || String(tx.pool || ""),
      String(tx.category || "-"),
      formatTry(tx.amount),
      String(tx.note || "")
    ]);
  }
  if (txRows.length === 1) {
    txRows.push(["Bu ay işlem kaydı bulunmuyor.", "", "", "", "", "", ""]);
  }
  styleDocTable(docBody.appendTable(txRows));

  doc.saveAndClose();

  // Klasöre taşı ve paylaşım izni ver
  var docId = doc.getId();
  var file = DriveApp.getFileById(docId);
  var folder = getOrCreateFolder(FOLDER_REPORTS);
  file.moveTo(folder);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    ok: true,
    docId: docId,
    docUrl: doc.getUrl()
  };
}

function styleDocTable(table) {
  if (!table || table.getNumRows() === 0) return;
  var headerRow = table.getRow(0);
  for (var c = 0; c < headerRow.getNumCells(); c++) {
    var cell = headerRow.getCell(c);
    cell.setBackgroundColor(HEADER_BG);
    cell.editAsText().setForegroundColor(HEADER_FG).setBold(true).setFontSize(9);
  }
  for (var r = 1; r < table.getNumRows(); r++) {
    var row = table.getRow(r);
    var bg = r % 2 === 0 ? "#F6F3EE" : "#FFFFFF";
    for (var cc = 0; cc < row.getNumCells(); cc++) {
      var dataCell = row.getCell(cc);
      dataCell.setBackgroundColor(bg);
      dataCell.editAsText().setFontSize(9).setBold(false).setForegroundColor("#1F2937");
    }
  }
}

function formatTry(val) {
  var num = Number(val) || 0;
  var fixed = num.toFixed(2).replace(".", ",");
  var parts = fixed.split(",");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return parts.join(",") + " ₺";
}
