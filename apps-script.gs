/* =========================================================
   apps-script.gs — API tích điểm tiệm cắt tóc (v1.0)
   Dán toàn bộ file này vào Google Sheet → Extensions → Apps Script
   (thay nội dung mặc định của Code.gs), sửa 2 hằng số, rồi:
     1. Chạy setupSheets() một lần  → tự tạo 4 tab + tiêu đề
     2. Deploy → New deployment → Web app
        Execute as: Me | Who has access: Anyone
     3. Copy URL /exec → dán vào API_URL trong api.js
   ========================================================= */

// ====== CẤU HÌNH ======
// ID sheet của tiệm (lấy trên URL Google Sheet)
const SHEET_ID = '1KENY6XuAKqBxbkFr08C8eGy3bzaJEwydnQii29BVtUg';
const TOKEN_ADMIN = 'DOI_MAT_KHAU_MANH_O_DAY';   // ĐỔI thành mật khẩu mạnh
const TZ = 'Asia/Ho_Chi_Minh';                    // Múi giờ tính "hôm nay"

// ====== TÊN TAB ======
const TAB_USERS = 'users';
const TAB_QR = 'daily_qr';
const TAB_PENDING = 'pending';
const TAB_TX = 'transactions';
const TAB_CAU_HINH = 'cau_hinh';      // thông báo / cấu hình hiển thị trên web
const TAB_DOI = 'doi_thuong';         // khách đổi ưu đãi theo mốc điểm

// Thứ tự cột đúng theo tài liệu dự án
const HEADERS = {
  users: ['sdt', 'ten', 'diem_tong', 'ngay_dang_ky'],
  daily_qr: ['token', 'date', 'active'],
  pending: ['id', 'sdt', 'ten', 'token', 'ngay', 'gio', 'trang_thai'],
  transactions: ['sdt', 'ten', 'diem', 'ngay', 'gio', 'token', 'pending_id'],
  cau_hinh: ['khoa', 'gia_tri'],
  doi_thuong: ['id', 'sdt', 'ten', 'moc', 'phan_thuong', 'ngay', 'gio', 'trang_thai'],
};

/* =========================================================
   1. CÀI ĐẶT — chạy hàm này MỘT LẦN trong editor
   ========================================================= */
function setupSheets() {
  if (SHEET_ID.indexOf('DÁN_') === 0) {
    throw new Error('Chưa điền SHEET_ID ở đầu file. Copy ID trên URL Google Sheet rồi dán vào.');
  }

  const ss = SpreadsheetApp.openById(SHEET_ID);
  [TAB_USERS, TAB_QR, TAB_PENDING, TAB_TX, TAB_CAU_HINH, TAB_DOI].forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, HEADERS[name].length)
      .setValues([HEADERS[name]])
      .setFontWeight('bold');
    sh.setFrozenRows(1);
    // Áp dụng cho cả tab đã tồn tại, không chỉ tab vừa tạo — chạy lại
    // hàm này một lần là đủ để sửa các cột bị Sheets đổi kiểu.
    apDungVanBan_(sh, name);
  });
  // Xoá tab mặc định còn trống — tên tuỳ ngôn ngữ: "Sheet1" hoặc "Trang tính1"
  ss.getSheets().forEach(function (sh) {
    const ten = sh.getName();
    if (/^(Sheet|Trang t[íi]nh)\s?\d*$/i.test(ten) && sh.getLastRow() === 0) {
      ss.deleteSheet(sh);
    }
  });

  Logger.log('Đã tạo 6 tab: users, daily_qr, pending, transactions, cau_hinh, doi_thuong');
}

/* =========================================================
   2. ROUTER — POST JSON {action, ...data}
   ========================================================= */
function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return traVe_({ ok: false, msg: 'Body không phải JSON hợp lệ.' });
  }

  const action = String(body.action || '');
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(20000);            // chống 2 request ghi cùng lúc
    let kq;
    switch (action) {
      case 'taoQR':           kq = taoQR_(body); break;
      case 'taoPending':      kq = taoPending_(body); break;
      case 'xacNhan':         kq = xacNhan_(body); break;
      case 'tuChoi':          kq = tuChoi_(body); break;
      case 'getPending':      kq = getPending_(body); break;
      case 'getUsers':        kq = getUsers_(body); break;
      case 'getQRHomNay':     kq = getQRHomNay_(); break;
      case 'getTransactions': kq = getTransactions_(body); break;
      case 'getLichSu':       kq = getLichSu_(body); break;   // khách tự xem lịch sử cắt
      case 'getThongBao':     kq = getThongBao_(); break;      // ai vào web cũng đọc được
      case 'luuThongBao':     kq = luuThongBao_(body); break;  // chỉ admin
      case 'getUuDai':        kq = getUuDai_(body); break;      // mốc ưu đãi + tiến độ của khách
      case 'luuUuDai':        kq = luuUuDai_(body); break;      // chỉ admin
      case 'doiUuDai':        kq = doiUuDai_(body); break;      // khách xin nhận ưu đãi
      case 'getDoiThuong':    kq = getDoiThuong_(body); break;  // chỉ admin
      case 'xacNhanDoi':      kq = xacNhanDoi_(body); break;    // chỉ admin
      case 'tuChoiDoi':       kq = tuChoiDoi_(body); break;     // chỉ admin
      default:                kq = { ok: false, msg: 'Action không hợp lệ: ' + action };
    }
    return traVe_(kq);
  } catch (err) {
    return traVe_({ ok: false, msg: 'Lỗi máy chủ: ' + err.message });
  } finally {
    try { lock.releaseLock(); } catch (e2) { /* chưa giữ lock */ }
  }
}

// Mở URL /exec bằng trình duyệt để kiểm tra API còn sống
function doGet() {
  return traVe_({ ok: true, msg: 'API tích điểm đang chạy.' });
}

function traVe_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* =========================================================
   3. TIỆN ÍCH SHEET
   ========================================================= */
function sheet_(name) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, HEADERS[name].length)
      .setValues([HEADERS[name]])
      .setFontWeight('bold');
    sh.setFrozenRows(1);
    apDungVanBan_(sh, name);
  }
  return sh;
}

// Cột ngày/giờ/SĐT phải là Văn bản thuần. Để mặc định, Sheets đổi
// '2026-12-15' thành kiểu Date và 0999999999 thành số 999999999.
// hang = 0 -> toàn bộ cột; hang = n -> chỉ dòng n.
function apDungVanBan_(sh, name, hang) {
  const cotVanBan = {
    users:        ['sdt', 'ngay_dang_ky'],
    daily_qr:     ['date'],
    pending:      ['sdt', 'ngay', 'gio'],
    transactions: ['sdt', 'ngay', 'gio'],
    cau_hinh:     ['gia_tri'],     // giữ nguyên xuống dòng / dấu % trong thông báo
  }[name] || [];
  cotVanBan.forEach(function (c) {
    const col = HEADERS[name].indexOf(c) + 1;
    if (hang) {
      sh.getRange(hang, col).setNumberFormat('@');
    } else {
      sh.getRange(1, col, sh.getMaxRows(), 1).setNumberFormat('@');
    }
  });
}

// Đọc tab thành mảng object, kèm _row để cập nhật đúng dòng
function docBang_(name) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const headers = HEADERS[name];
  const values = sh.getRange(2, 1, last - 1, headers.length).getValues();
  return values.map(function (row, i) {
    const obj = { _row: i + 2 };
    headers.forEach(function (h, c) { obj[h] = row[c]; });
    return obj;
  });
}

function themDong_(name, obj) {
  const sh = sheet_(name);
  const hang = sh.getLastRow() + 1;
  // Định dạng dòng TRƯỚC khi ghi, nếu không Sheets đã đổi '0999999999'
  // thành số 999999999 ngay lúc ghi và không có cách nào lấy lại số 0.
  apDungVanBan_(sh, name, hang);
  sh.getRange(hang, 1, 1, HEADERS[name].length).setValues([
    HEADERS[name].map(function (h) {
      return obj[h] === undefined ? '' : obj[h];
    })
  ]);
}

function cot_(name, col) {
  return HEADERS[name].indexOf(col) + 1;
}

/* =========================================================
   4. THỜI GIAN
   ========================================================= */
function homNay_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function bayGio_() {
  return Utilities.formatDate(new Date(), TZ, 'HH:mm:ss');
}

// Ô ngày trong Sheet KHÔNG giữ nguyên chuỗi — Sheets tự đổi '2026-12-15'
// thành kiểu Date. Đọc lại bằng getValues() sẽ ra object Date, và
// String(date) cho 'Mon Dec 15 2026 ...' nên mọi phép so sánh đều trượt.
// Chuẩn hoá mọi kiểu về đúng 'yyyy-MM-dd' trước khi dùng.
function ngayCuaO_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return Utilities.formatDate(v, tzBang_(), 'yyyy-MM-dd');

  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);          // 2026-12-15 hoặc ISO
  if (m) return m[1] + '-' + haiSo_(m[2]) + '-' + haiSo_(m[3]);

  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);            // 15/12/2026 (Sheet đổi định dạng)
  if (m) return m[3] + '-' + haiSo_(m[2]) + '-' + haiSo_(m[1]);

  return s;
}

// Ô giờ cũng bị Sheets đổi thành kiểu Time. Chuẩn hoá về 'HH:mm:ss'.
function gioCuaO_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return Utilities.formatDate(v, tzBang_(), 'HH:mm:ss');

  const m = String(v).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return haiSo_(m[1]) + ':' + m[2] + ':' + (m[3] || '00');

  return String(v).trim();
}

function haiSo_(n) {
  return ('0' + String(n).trim()).slice(-2);
}

// SĐT lưu trong Sheet dạng SỐ sẽ mất số 0 đầu (0999999999 -> 999999999).
// Đọc ra luôn bù lại số 0 để so khớp và hiển thị đúng.
function sdtCuaO_(v) {
  if (v === null || v === undefined || v === '') return '';
  const s = String(v).replace(/\D/g, '');
  if (!s) return '';
  if (s.length === 9) return '0' + s;
  if (s.length === 10 && s.charAt(0) !== '0') return '0' + s.slice(1);
  return s;
}

// Múi giờ của chính Google Sheet. Ô ngày đọc ra object Date mang nghĩa
// "ngày đó theo múi giờ của Sheet", nên phải format bằng đúng múi giờ này.
// Dùng múi giờ script sẽ lệch ngày nếu project để UTC.
let _tzBang = null;
function tzBang_() {
  if (!_tzBang) {
    _tzBang = SpreadsheetApp.openById(SHEET_ID).getSpreadsheetTimeZone() || TZ;
  }
  return _tzBang;
}

// Token ngẫu nhiên 8 ký tự, tránh ký tự dễ nhầm (0/O, 1/I/l)
function sinhToken_() {
  const pool = 'abcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  for (let i = 0; i < 8; i++) {
    token += pool.charAt(Math.floor(Math.random() * pool.length));
  }
  return token;
}

/* =========================================================
   5. CÁC ACTION (đúng Phần 6 của tài liệu)
   ========================================================= */

// 1. taoQR — chỉ admin. Mỗi ngày 1 token.
function taoQR_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const today = homNay_();
  const rows = docBang_(TAB_QR);

  const daCo = rows.filter(function (r) {
    return ngayCuaO_(r.date) === today && laActive_(r.active);
  })[0];

  if (daCo) return { ok: true, token: String(daCo.token), msg: 'Mã QR hôm nay đã có.' };

  // Tắt mã của các ngày cũ
  const sh = sheet_(TAB_QR);
  rows.forEach(function (r) {
    if (laActive_(r.active) && ngayCuaO_(r.date) !== today) {
      sh.getRange(r._row, cot_(TAB_QR, 'active')).setValue('het_han');
    }
  });

  const token = sinhToken_();
  themDong_(TAB_QR, { token: token, date: today, active: 'active' });

  return { ok: true, token: token, msg: 'Đã tạo mã QR hôm nay.' };
}

// 2. taoPending — khách gửi yêu cầu
function taoPending_(body) {
  const token = String(body.token || '').trim();
  const sdt = String(body.sdt || '').replace(/\D/g, '');
  const ten = String(body.ten || '').trim().slice(0, 40);
  const today = homNay_();

  // Validate đầu vào
  if (!token) return { ok: false, msg: 'Thiếu mã QR. Hãy quét lại mã tại quầy.' };
  if (!/^0\d{9}$/.test(sdt)) return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };
  if (!ten) return { ok: false, msg: 'Vui lòng nhập tên của bạn.' };

  // Token phải đúng ngày hôm nay và còn active
  const qrHopLe = docBang_(TAB_QR).filter(function (r) {
    return String(r.token) === token &&
           ngayCuaO_(r.date) === today &&
           laActive_(r.active);
  })[0];

  if (!qrHopLe) return { ok: false, msg: 'Mã QR hết hạn. Hôm nay quét mã mới ở quầy nhé.' };

  // KHÔNG tin mỗi bảng pending: pending có thể còn dòng cũ (bị từ chối,
  // hoặc nhiều dòng/ngày). Bảng transactions mới là nơi ghi điểm thật.
  const daCoDiem = docBang_(TAB_TX).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt && ngayCuaO_(r.ngay) === today;
  });
  if (daCoDiem.length) return ketQuaDaTich_(sdt, daCoDiem[daCoDiem.length - 1]);

  // Xét TẤT CẢ yêu cầu hôm nay của SĐT này, ưu tiên đã xác nhận > đang chờ > bị từ chối
  const yeuCau = docBang_(TAB_PENDING).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt && ngayCuaO_(r.ngay) === today;
  });
  if (yeuCau.length) {
    const trangThai = yeuCau.map(function (r) { return String(r.trang_thai); });
    const dongXacNhan = yeuCau.filter(function (r) {
      return String(r.trang_thai) === 'da_xac_nhan';
    })[0];
    if (dongXacNhan) return ketQuaDaTich_(sdt, null);
    if (trangThai.indexOf('cho_xac_nhan') >= 0) {
      return { ok: false, ma: 'DANG_CHO', msg: 'Yêu cầu hôm nay đã gửi rồi, đang chờ chủ tiệm xác nhận.' };
    }
    return { ok: false, ma: 'BI_TU_CHOI', msg: 'Yêu cầu hôm nay chưa được duyệt. Mai quay lại tích điểm nhé.' };
  }

  // Tạo pending mới
  const id = 'p' + Date.now();
  themDong_(TAB_PENDING, {
    id: id,
    sdt: sdt,
    ten: ten,
    token: token,
    ngay: today,
    gio: bayGio_(),
    trang_thai: 'cho_xac_nhan',
  });

  return { ok: true, ma: 'OK', id: id, msg: 'Đã gửi yêu cầu, chờ chủ tiệm xác nhận' };
}

// Trạng thái "hôm nay đã có điểm" — trả kèm điểm hiện có để web hiện đúng
function ketQuaDaTich_(sdt, dongTx) {
  const u = docBang_(TAB_USERS).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt;
  })[0];

  return {
    ok: false,
    ma: 'DA_TICH',
    diem_tong: u ? (Number(u.diem_tong) || 0) : 0,
    ten: u ? String(u.ten) : '',
    luc: dongTx ? gioCuaO_(dongTx.gio) : '',
    msg: 'Hôm nay bạn đã tích điểm rồi. Mỗi ngày một điểm, mai quay lại nhé.',
  };
}

// 3. xacNhan — admin duyệt, +1 điểm
function xacNhan_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const id = String(body.id || '').trim();
  if (!id) return { ok: false, msg: 'Thiếu id yêu cầu.' };

  const shP = sheet_(TAB_PENDING);
  const p = docBang_(TAB_PENDING).filter(function (r) {
    return String(r.id) === id;
  })[0];

  if (!p) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
  if (String(p.trang_thai) !== 'cho_xac_nhan') {
    return { ok: false, msg: 'Yêu cầu này đã được xử lý rồi.' };
  }

  // 1. Đánh dấu đã xác nhận
  shP.getRange(p._row, cot_(TAB_PENDING, 'trang_thai')).setValue('da_xac_nhan');

  // 2. Cộng điểm
  const shU = sheet_(TAB_USERS);
  const u = docBang_(TAB_USERS).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdtCuaO_(p.sdt);
  })[0];

  let diemMoi = 1;
  if (u) {
    diemMoi = (Number(u.diem_tong) || 0) + 1;
    shU.getRange(u._row, cot_(TAB_USERS, 'diem_tong')).setValue(diemMoi);
    shU.getRange(u._row, cot_(TAB_USERS, 'ten')).setValue(String(p.ten));
  } else {
    themDong_(TAB_USERS, {
      sdt: sdtCuaO_(p.sdt),
      ten: String(p.ten),
      diem_tong: 1,
      ngay_dang_ky: homNay_(),
    });
  }

  // 3. Ghi lịch sử
  themDong_(TAB_TX, {
    sdt: sdtCuaO_(p.sdt),
    ten: String(p.ten),
    diem: 1,
    ngay: homNay_(),
    gio: bayGio_(),
    token: String(p.token),
    pending_id: id,
  });

  return { ok: true, msg: 'Đã xác nhận và cộng điểm (' + diemMoi + ' điểm)' };
}

// 4. tuChoi
function tuChoi_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const id = String(body.id || '').trim();
  if (!id) return { ok: false, msg: 'Thiếu id yêu cầu.' };

  const sh = sheet_(TAB_PENDING);
  const p = docBang_(TAB_PENDING).filter(function (r) {
    return String(r.id) === id;
  })[0];

  if (!p) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
  if (String(p.trang_thai) !== 'cho_xac_nhan') {
    return { ok: false, msg: 'Yêu cầu này đã được xử lý rồi.' };
  }

  sh.getRange(p._row, cot_(TAB_PENDING, 'trang_thai')).setValue('tu_choi');
  return { ok: true, msg: 'Đã từ chối' };
}

// 5. getPending — mới nhất trước
function getPending_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const data = docBang_(TAB_PENDING)
    .filter(function (r) { return String(r.trang_thai) === 'cho_xac_nhan'; })
    .map(function (r) {
      return {
        id: String(r.id),
        sdt: sdtCuaO_(r.sdt),
        ten: String(r.ten),
        ngay: ngayCuaO_(r.ngay),
        gio: gioCuaO_(r.gio),
      };
    })
    .reverse();

  return { ok: true, data: data };
}

// 6. getUsers — mảng các dòng [sdt, ten, diem_tong, ngay_dang_ky]
function getUsers_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const data = docBang_(TAB_USERS)
    .map(function (r) {
      return [sdtCuaO_(r.sdt), String(r.ten), Number(r.diem_tong) || 0, ngayCuaO_(r.ngay_dang_ky)];
    })
    .sort(function (a, b) { return b[2] - a[2]; });

  return { ok: true, data: data };
}

// 7. getQRHomNay
function getQRHomNay_() {
  const today = homNay_();
  const r = docBang_(TAB_QR).filter(function (x) {
    return ngayCuaO_(x.date) === today && laActive_(x.active);
  })[0];

  return r
    ? { ok: true, token: String(r.token) }
    : { ok: false, msg: 'Chưa có QR hôm nay' };
}

// 8. getTransactions — mảng [sdt, ten, diem, ngay, gio, token, pending_id]
function getTransactions_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const data = docBang_(TAB_TX)
    .map(function (r) {
      return [
        sdtCuaO_(r.sdt), String(r.ten), Number(r.diem) || 0,
        ngayCuaO_(r.ngay), gioCuaO_(r.gio), String(r.token), String(r.pending_id),
      ];
    })
    .reverse();

  return { ok: true, data: data };
}

// 9. getLichSu — KHÁCH tự tra lịch sử cắt của mình (không cần adminToken)
// Khách chỉ biết SĐT của mình, trả đúng phần của SĐT đó.
function getLichSu_(body) {
  const sdt = String(body.sdt || '').replace(/\D/g, '');
  if (!/^0\d{9}$/.test(sdt)) {
    return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };
  }

  const u = docBang_(TAB_USERS).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt;
  })[0];

  // Chỉ lấy giao dịch đã được chủ tiệm xác nhận (transactions chỉ ghi khi xác nhận)
  const tx = docBang_(TAB_TX).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt;
  });

  if (!u && !tx.length) {
    return { ok: false, msg: 'Số này chưa có lần cắt nào trong hệ thống.' };
  }

  const lichSu = tx
    .map(function (r) {
      return { ngay: ngayCuaO_(r.ngay), gio: gioCuaO_(r.gio) };
    })
    .reverse();   // mới nhất trước

  const ten = u ? String(u.ten) : (tx.length ? String(tx[tx.length - 1].ten) : '');

  return {
    ok: true,
    data: {
      sdt: sdt,
      ten: ten,
      diem_tong: u ? (Number(u.diem_tong) || 0) : tx.length,
      so_lan: tx.length,
      lan_cuoi: lichSu.length ? lichSu[0] : null,
      lich_su: lichSu,
    },
  };
}

/* =========================================================
   6. THÔNG BÁO TRÊN WEB (tab cau_hinh)
   Khoá: thong_bao_bat = '1' | '0', thong_bao_noi_dung = nhiều dòng
   ========================================================= */

// Ai mở web cũng gọi được — chỉ trả nội dung đang bật
function getThongBao_() {
  const cfg = docCauHinh_();
  return {
    ok: true,
    bat: String(cfg.thong_bao_bat || '') === '1',
    noi_dung: String(cfg.thong_bao_noi_dung || ''),
  };
}

// Admin lưu: body = { adminToken, bat: true|false, noi_dung: 'dòng 1\ndòng 2' }
function luuThongBao_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const noiDung = String(body.noi_dung || '').slice(0, 2000);
  const bat = body.bat ? '1' : '0';

  if (bat === '1' && !noiDung.trim()) {
    return { ok: false, msg: 'Bật thông báo thì phải nhập nội dung.' };
  }

  datCauHinh_('thong_bao_bat', bat);
  datCauHinh_('thong_bao_noi_dung', noiDung);
  return { ok: true, msg: bat === '1' ? 'Đã lưu và đang hiện trên web.' : 'Đã lưu, thông báo đang tắt.' };
}

function docCauHinh_() {
  const out = {};
  docBang_(TAB_CAU_HINH).forEach(function (r) {
    out[String(r.khoa || '').trim()] = String(r.gia_tri === null || r.gia_tri === undefined ? '' : r.gia_tri);
  });
  return out;
}

function datCauHinh_(khoa, giaTri) {
  const sh = sheet_(TAB_CAU_HINH);
  const dong = docBang_(TAB_CAU_HINH).filter(function (r) {
    return String(r.khoa || '').trim() === khoa;
  })[0];

  if (dong) {
    sh.getRange(dong._row, 2).setNumberFormat('@').setValue(String(giaTri));
  } else {
    themDong_(TAB_CAU_HINH, { khoa: khoa, gia_tri: String(giaTri) });
  }
}

/* =========================================================
   7. ƯU ĐÃI THEO MỐC ĐIỂM (tab cau_hinh + doi_thuong)
   Cấu hình: uu_dai_bat = '1' | '0'
             uu_dai_tu  = 'yyyy-MM-dd'  ngày bắt đầu tính ưu đãi
             uu_dai_den = 'yyyy-MM-dd'  ngày kết thúc (để trống = không hạn)
             uu_dai_ds  = nhiều dòng "moc|tên phần thưởng"
   Điểm tính cho ưu đãi CHỈ tính các lần cắt trong khoảng ngày trên,
   nên bật ưu đãi hôm nay thì điểm cũ không tự nhảy vào.
   Mỗi mốc khách nhận 1 lần, điểm KHÔNG bị trừ.
   ========================================================= */

// Đọc cấu hình ưu đãi, bỏ dòng sai dạng, sắp xếp mốc tăng dần
function docUuDai_() {
  const cfg = docCauHinh_();
  const tu = ngayCuaO_(cfg.uu_dai_tu);
  const den = ngayCuaO_(cfg.uu_dai_den);

  const ds = String(cfg.uu_dai_ds || '')
    .split('\n')
    .map(function (dong) {
      const s = String(dong).trim();
      if (!s) return null;
      const i = s.indexOf('|');
      if (i < 0) return null;
      const moc = parseInt(s.slice(0, i).replace(/\D/g, ''), 10);
      const ten = s.slice(i + 1).trim().slice(0, 80);
      if (!moc || moc <= 0 || !ten) return null;
      return { moc: moc, ten: ten };
    })
    .filter(Boolean)
    .sort(function (a, b) { return a.moc - b.moc; });

  return { bat: String(cfg.uu_dai_bat || '') === '1', tu: tu, den: den, ds: ds };
}

// Ưu đãi có đang chạy hôm nay không
function dangTrongKy_(tu, den) {
  const today = homNay_();
  if (tu && today < tu) return false;
  if (den && today > den) return false;
  return true;
}

function diemCuaKhach_(sdt) {
  const u = docBang_(TAB_USERS).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt;
  })[0];
  return { diem: u ? (Number(u.diem_tong) || 0) : 0, ten: u ? String(u.ten) : '' };
}

// Điểm CHỈ tính trong khoảng ưu đãi — điểm cũ trước ngày bắt đầu không tính
function diemTrongKy_(sdt, tu, den) {
  return docBang_(TAB_TX).filter(function (r) {
    if (sdtCuaO_(r.sdt) !== sdt) return false;
    const n = ngayCuaO_(r.ngay);
    if (tu && n < tu) return false;
    if (den && n > den) return false;
    return true;
  }).reduce(function (s, r) { return s + (Number(r.diem) || 0); }, 0);
}

// Ai mở web cũng gọi được. Có sdt thì kèm điểm + trạng thái từng mốc.
function getUuDai_(body) {
  const cau = docUuDai_();
  const sdt = String(body.sdt || '').replace(/\D/g, '');
  const out = {
    ok: true,
    bat: cau.bat,
    tu: cau.tu,
    den: cau.den,
    dang_ap_dung: cau.bat && dangTrongKy_(cau.tu, cau.den),
    ds: cau.ds,
  };

  if (/^0\d{9}$/.test(sdt)) {
    const k = diemCuaKhach_(sdt);
    const daDoi = docBang_(TAB_DOI)
      .filter(function (r) { return sdtCuaO_(r.sdt) === sdt; })
      .map(function (r) {
        return { moc: Number(r.moc) || 0, trang_thai: String(r.trang_thai || '') };
      });

    out.cua_toi = {
      sdt: sdt,
      ten: k.ten,
      diem_tong: k.diem,                                // tổng điểm cả đời
      diem_uu_dai: diemTrongKy_(sdt, cau.tu, cau.den),  // điểm tính cho ưu đãi
      da_doi: daDoi,
    };
  }
  return out;
}

function luuUuDai_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const bat = body.bat ? '1' : '0';
  const ds = String(body.ds || '').slice(0, 2000);
  const tu = ngayCuaO_(body.tu);
  const den = ngayCuaO_(body.den);

  if (tu && !/^\d{4}-\d{2}-\d{2}$/.test(tu)) return { ok: false, msg: 'Ngày bắt đầu không hợp lệ.' };
  if (den && !/^\d{4}-\d{2}-\d{2}$/.test(den)) return { ok: false, msg: 'Ngày kết thúc không hợp lệ.' };
  if (tu && den && den < tu) return { ok: false, msg: 'Ngày kết thúc phải sau ngày bắt đầu.' };

  // Chỉ cần ít nhất một dòng đúng dạng "10|Cắt tóc miễn phí"
  const hopLe = String(ds).split('\n').map(function (d) { return d.trim(); }).filter(function (d) {
    const i = d.indexOf('|');
    return i > 0 && parseInt(d.slice(0, i).replace(/\D/g, ''), 10) > 0 && d.slice(i + 1).trim().length > 0;
  });

  if (bat === '1' && !hopLe.length) {
    return { ok: false, msg: 'Bật ưu đãi thì phải có ít nhất một mốc đúng dạng "10|Cắt tóc miễn phí 1 lần".' };
  }
  if (bat === '1' && den && homNay_() > den) {
    return { ok: false, msg: 'Ngày kết thúc đã qua nên bật cũng không ai thấy. Sửa lại ngày.' };
  }

  datCauHinh_('uu_dai_bat', bat);
  datCauHinh_('uu_dai_tu', tu);
  datCauHinh_('uu_dai_den', den);
  datCauHinh_('uu_dai_ds', ds);

  const nhan = bat === '1' ? 'Đã lưu, khách đang thấy ưu đãi.' : 'Đã lưu, ưu đãi đang tắt.';
  return { ok: true, msg: nhan };
}

// Khách bấm nhận ưu đãi đã đạt mốc
function doiUuDai_(body) {
  const sdt = String(body.sdt || '').replace(/\D/g, '');
  const moc = parseInt(body.moc, 10);

  if (!/^0\d{9}$/.test(sdt)) return { ok: false, msg: 'Số điện thoại không hợp lệ.' };
  if (!moc || moc <= 0) return { ok: false, msg: 'Mốc ưu đãi không hợp lệ.' };

  const cau = docUuDai_();
  if (!cau.bat) return { ok: false, msg: 'Tiệm đang tạm tắt ưu đãi.' };
  if (!dangTrongKy_(cau.tu, cau.den)) {
    return {
      ok: false,
      msg: cau.tu && homNay_() < cau.tu
        ? 'Ưu đãi bắt đầu từ ' + cau.tu.split('-').reverse().join('/') + '. Quay lại sau nhé.'
        : 'Ưu đãi đã kết thúc.',
    };
  }

  const muc = cau.ds.filter(function (x) { return x.moc === moc; })[0];
  if (!muc) return { ok: false, msg: 'Mốc ưu đãi này không còn.' };

  const diem = diemTrongKy_(sdt, cau.tu, cau.den);
  if (diem < moc) {
    return { ok: false, msg: 'Bạn còn ' + (moc - diem) + ' điểm nữa mới đạt mốc này.' };
  }

  const daCo = docBang_(TAB_DOI).filter(function (r) {
    return sdtCuaO_(r.sdt) === sdt && Number(r.moc) === moc;
  });
  if (daCo.some(function (r) { return String(r.trang_thai) === 'da_doi'; })) {
    return { ok: false, ma: 'DA_DOI', msg: 'Mốc này bạn đã nhận rồi.' };
  }
  if (daCo.some(function (r) { return String(r.trang_thai) === 'cho_doi'; })) {
    return { ok: false, ma: 'DANG_CHO', msg: 'Đã gửi, chờ chủ tiệm xác nhận.' };
  }

  const k = diemCuaKhach_(sdt);
  const id = 'd' + Date.now();
  themDong_(TAB_DOI, {
    id: id,
    sdt: sdt,
    ten: k.ten,
    moc: moc,
    phan_thuong: muc.ten,
    ngay: homNay_(),
    gio: bayGio_(),
    trang_thai: 'cho_doi',
  });

  return { ok: true, id: id, msg: 'Đã gửi, đưa điện thoại cho chủ tiệm xác nhận ưu đãi.' };
}

function getDoiThuong_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const data = docBang_(TAB_DOI)
    .filter(function (r) { return String(r.trang_thai) === 'cho_doi'; })
    .map(function (r) {
      return {
        id: String(r.id),
        sdt: sdtCuaO_(r.sdt),
        ten: String(r.ten),
        moc: Number(r.moc) || 0,
        phan_thuong: String(r.phan_thuong),
        ngay: ngayCuaO_(r.ngay),
        gio: gioCuaO_(r.gio),
      };
    })
    .reverse();

  return { ok: true, data: data };
}

function xacNhanDoi_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const id = String(body.id || '').trim();
  if (!id) return { ok: false, msg: 'Thiếu id ưu đãi.' };

  const sh = sheet_(TAB_DOI);
  const d = docBang_(TAB_DOI).filter(function (r) { return String(r.id) === id; })[0];
  if (!d) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
  if (String(d.trang_thai) !== 'cho_doi') return { ok: false, msg: 'Yêu cầu này đã xử lý rồi.' };

  sh.getRange(d._row, cot_(TAB_DOI, 'trang_thai')).setValue('da_doi');
  return { ok: true, msg: 'Đã trao ưu đãi: ' + String(d.phan_thuong) };
}

function tuChoiDoi_(body) {
  const kiemTra = kiemTraAdmin_(body);
  if (kiemTra) return kiemTra;

  const id = String(body.id || '').trim();
  if (!id) return { ok: false, msg: 'Thiếu id ưu đãi.' };

  const sh = sheet_(TAB_DOI);
  const d = docBang_(TAB_DOI).filter(function (r) { return String(r.id) === id; })[0];
  if (!d) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
  if (String(d.trang_thai) !== 'cho_doi') return { ok: false, msg: 'Yêu cầu này đã xử lý rồi.' };

  sh.getRange(d._row, cot_(TAB_DOI, 'trang_thai')).setValue('tu_choi');
  return { ok: true, msg: 'Đã từ chối ưu đãi.' };
}

/* =========================================================
   8. KIỂM TRA PHỤ
   ========================================================= */
function kiemTraAdmin_(body) {
  if (String(body.adminToken || '') !== TOKEN_ADMIN) {
    return { ok: false, msg: 'Sai mật khẩu admin.' };
  }
  return null;
}

function laActive_(v) {
  if (v === true || v === 1) return true;
  const s = String(v).trim().toLowerCase();
  return s === 'active' || s === 'true' || s === '1';
}
