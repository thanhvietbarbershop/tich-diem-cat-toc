/* =========================================================
   api.js — lớp gọi API dùng chung cho index.html và admin.html
   ---------------------------------------------------------
   CẤU HÌNH DUY NHẤT CẦN SỬA: dán URL Apps Script vào API_URL.
   Chưa dán thì web tự chạy DEMO (localStorage) để xem giao diện.
   ========================================================= */

// Dán URL Web App của Apps Script vào đây (kết thúc bằng /exec)
const API_URL = 'https://script.google.com/macros/s/AKfycby7Jq_MwWU42pTlhIsTBamyFHV_55ytg7unBT7oMAheeV-wOn69uduHIaqMkGN3QUUW/exec';

// Tự bật DEMO khi URL chưa được dán
const DEMO_MODE = !/^https?:\/\//.test(API_URL);

// Thời gian chờ tối đa 1 request (Apps Script thường 1-3 giây)
const TIMEOUT_MS = 25000;

/* ---------------------------------------------------------
   goiAPI(action, data)
   Gửi POST JSON tới Apps Script, trả object đã parse.
   Ném Error tiếng Việt khi mất mạng / sai định dạng.
   --------------------------------------------------------- */
async function goiAPI(action, data = {}) {
  if (DEMO_MODE) return goiAPIDemo(action, data);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res;
  try {
    res = await fetch(API_URL + '?t=' + Date.now(), {
      method: 'POST',
      // text/plain để trình duyệt không chạy CORS preflight —
      // Apps Script không trả lời OPTIONS, để application/json là lỗi CORS
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...data }),
      redirect: 'follow',
      signal: controller.signal,
    });
  } catch (err) {
    throw new Error(
      err.name === 'AbortError'
        ? 'Máy chủ phản hồi quá lâu. Kiểm tra mạng rồi thử lại.'
        : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error('Máy chủ trả lỗi ' + res.status + '. Thử lại sau ít phút.');
  }

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    // Apps Script trả HTML khi URL sai, chưa deploy đúng quyền, hoặc hết quota
    throw new Error('Dữ liệu trả về không hợp lệ. Kiểm tra lại API_URL và quyền deploy.');
  }
}

/* =========================================================
   CHẾ ĐỘ DEMO — giả lập đủ 8 action bằng localStorage.
   Chỉ để xem giao diện, KHÔNG dùng thật.
   ========================================================= */
const DEMO_KEY = 'demo_tich_diem_v2';
const DEMO_ADMIN = 'demo';

function demoDB() {
  let db = null;
  try { db = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch (e) { db = null; }
  if (!db) db = { users: [], pending: [], tx: [], qr: [], doi: [] };
  // dữ liệu demo cũ có thể thiếu mảng — thiếu là hỏng cả trang, dựng lại cho đủ
  ['users', 'pending', 'tx', 'qr', 'doi'].forEach((k) => {
    if (!Array.isArray(db[k])) db[k] = [];
  });
  if (!db.config) {
    db.config = {
      thong_bao_bat: '0',
      thong_bao_noi_dung: '',
      uu_dai_bat: '1',
      uu_dai_tu: '',
      uu_dai_den: '',
      uu_dai_ds: '10|Cắt tóc miễn phí 1 lần\n20|Giảm 30% dịch vụ uốn tóc',
    };
  }
  // dữ liệu demo tạo từ bản cũ chưa có 2 khoá ngày
  if (db.config.uu_dai_tu === undefined) db.config.uu_dai_tu = '';
  if (db.config.uu_dai_den === undefined) db.config.uu_dai_den = '';
  return db;
}

// Đọc cấu hình ưu đãi demo — cùng định dạng "moc|tên" với Apps Script
function docUuDaiDemo(db) {
  return String(db.config.uu_dai_ds || '')
    .split('\n')
    .map((dong) => dong.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf('|');
      if (i < 0) return null;
      const moc = parseInt(s.slice(0, i).replace(/\D/g, ''), 10);
      const ten = s.slice(i + 1).trim().slice(0, 80);
      if (!moc || moc <= 0 || !ten) return null;
      return { moc, ten };
    })
    .filter(Boolean)
    .sort((a, b) => a.moc - b.moc);
}

// Bản sao dangTrongKy_ của Apps Script
function demoTrongKy(tu, den) {
  const today = demoHomNay();
  if (tu && today < tu) return false;
  if (den && today > den) return false;
  return true;
}

// Điểm chỉ tính trong khoảng ưu đãi — khớp diemTrongKy_ bên Apps Script
function demoDiemTrongKy(db, sdt, tu, den) {
  return (db.tx || []).reduce((tong, t) => {
    if (t.sdt !== sdt) return tong;
    if (tu && t.ngay < tu) return tong;
    if (den && t.ngay > den) return tong;
    return tong + (Number(t.diem) || 0);
  }, 0);
}

function demoSave(db) { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); }

function demoHomNay() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function demoGio() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

function demoSinhToken() {
  const pool = 'abcdefghjkmnpqrstuvwxyz23456789';
  let t = '';
  for (let i = 0; i < 8; i++) t += pool.charAt(Math.floor(Math.random() * pool.length));
  return t;
}

async function goiAPIDemo(action, data = {}) {
  await new Promise((r) => setTimeout(r, 200));   // giả lập độ trễ mạng
  const db = demoDB();
  const today = demoHomNay();
  const saiAdmin = () => ({ ok: false, msg: 'Sai mật khẩu admin.' });

  switch (action) {
    case 'taoQR': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const daCo = db.qr.find((r) => r.date === today && r.active === 'active');
      if (daCo) return { ok: true, token: daCo.token, msg: 'Mã QR hôm nay đã có.' };
      db.qr.forEach((r) => { if (r.active === 'active' && r.date !== today) r.active = 'het_han'; });
      const row = { token: demoSinhToken(), date: today, active: 'active' };
      db.qr.push(row);
      demoSave(db);
      return { ok: true, token: row.token, msg: 'Đã tạo mã QR hôm nay.' };
    }

    case 'taoPending': {
      const token = String(data.token || '').trim();
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      const ten = String(data.ten || '').trim();
      if (!token) return { ok: false, msg: 'Thiếu mã QR. Hãy quét lại mã tại quầy.' };
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };
      if (!ten) return { ok: false, msg: 'Vui lòng nhập tên của bạn.' };

      const qr = db.qr.find((r) => r.token === token && r.date === today && r.active === 'active');
      if (!qr) return { ok: false, msg: 'Mã QR hết hạn. Hôm nay quét mã mới ở quầy nhé.' };

      // transactions là nguồn đúng: khách đã có điểm hôm nay thì báo ngay
      const daCoDiem = db.tx.find((t) => t.sdt === sdt && t.ngay === today);
      const ketQuaDaTich = (tx) => {
        const u = db.users.find((x) => x.sdt === sdt);
        return {
          ok: false, ma: 'DA_TICH',
          diem_tong: u ? Number(u.diem_tong) || 0 : 0,
          ten: u ? u.ten : '',
          luc: tx ? tx.gio : '',
          msg: 'Hôm nay bạn đã tích điểm rồi. Mỗi ngày một điểm, mai quay lại nhé.',
        };
      };
      if (daCoDiem) return ketQuaDaTich(daCoDiem);

      const homNay = db.pending.filter((p) => p.sdt === sdt && p.ngay === today);
      if (homNay.length) {
        if (homNay.some((p) => p.trang_thai === 'da_xac_nhan')) return ketQuaDaTich(null);
        if (homNay.some((p) => p.trang_thai === 'cho_xac_nhan')) {
          return { ok: false, ma: 'DANG_CHO', msg: 'Yêu cầu hôm nay đã gửi rồi, đang chờ chủ tiệm xác nhận.' };
        }
        return { ok: false, ma: 'BI_TU_CHOI', msg: 'Yêu cầu hôm nay chưa được duyệt. Mai quay lại tích điểm nhé.' };
      }

      const id = 'p' + Date.now();
      db.pending.push({ id, sdt, ten, token, ngay: today, gio: demoGio(), trang_thai: 'cho_xac_nhan' });
      demoSave(db);
      return { ok: true, id, msg: 'Đã gửi yêu cầu, chờ chủ tiệm xác nhận' };
    }

    case 'xacNhan': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const p = db.pending.find((x) => x.id === data.id);
      if (!p) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
      if (p.trang_thai !== 'cho_xac_nhan') return { ok: false, msg: 'Yêu cầu này đã được xử lý rồi.' };
      p.trang_thai = 'da_xac_nhan';

      const u = db.users.find((x) => x.sdt === p.sdt);
      let diemMoi = 1;
      if (u) { u.diem_tong = Number(u.diem_tong) + 1; u.ten = p.ten; diemMoi = u.diem_tong; }
      else db.users.push({ sdt: p.sdt, ten: p.ten, diem_tong: 1, ngay_dang_ky: today });

      db.tx.push({
        sdt: p.sdt, ten: p.ten, diem: 1, ngay: today, gio: demoGio(),
        token: p.token, pending_id: p.id,
      });
      demoSave(db);
      return { ok: true, msg: 'Đã xác nhận và cộng điểm (' + diemMoi + ' điểm)' };
    }

    case 'tuChoi': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const p = db.pending.find((x) => x.id === data.id);
      if (!p) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
      if (p.trang_thai !== 'cho_xac_nhan') return { ok: false, msg: 'Yêu cầu này đã được xử lý rồi.' };
      p.trang_thai = 'tu_choi';
      demoSave(db);
      return { ok: true, msg: 'Đã từ chối' };
    }

    case 'getPending': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const ds = db.pending
        .filter((p) => p.trang_thai === 'cho_xac_nhan')
        .map((p) => ({ id: p.id, sdt: p.sdt, ten: p.ten, ngay: p.ngay, gio: p.gio }))
        .reverse();
      return { ok: true, data: ds };
    }

    case 'getUsers': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      // mảng [sdt, ten, diem_tong, ngay_dang_ky] — đúng tài liệu
      const ds = db.users
        .map((u) => [u.sdt, u.ten, Number(u.diem_tong) || 0, u.ngay_dang_ky])
        .sort((a, b) => b[2] - a[2]);
      return { ok: true, data: ds };
    }

    case 'getQRHomNay': {
      const r = db.qr.find((x) => x.date === today && x.active === 'active');
      return r ? { ok: true, token: r.token } : { ok: false, msg: 'Chưa có QR hôm nay' };
    }

    case 'getTransactions': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      // mảng [sdt, ten, diem, ngay, gio, token, pending_id] — đúng tài liệu
      const ds = db.tx
        .map((t) => [t.sdt, t.ten, Number(t.diem) || 0, t.ngay, t.gio, t.token, t.pending_id])
        .reverse();
      return { ok: true, data: ds };
    }

    // Khách tự tra lịch sử cắt — không cần mật khẩu admin
    case 'getLichSu': {
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };

      const u = db.users.find((x) => x.sdt === sdt);
      const tx = db.tx.filter((t) => t.sdt === sdt);
      if (!u && !tx.length) return { ok: false, msg: 'Số này chưa có lần cắt nào trong hệ thống.' };

      const lichSu = tx.map((t) => ({ ngay: t.ngay, gio: t.gio })).reverse();
      return {
        ok: true,
        data: {
          sdt: sdt,
          ten: u ? u.ten : (tx.length ? tx[tx.length - 1].ten : ''),
          diem_tong: u ? Number(u.diem_tong) || 0 : tx.length,
          so_lan: tx.length,
          lan_cuoi: lichSu.length ? lichSu[0] : null,
          lich_su: lichSu,
        },
      };
    }

    // Thông báo / ưu đãi hiện trên web — ai cũng đọc được
    case 'getThongBao': {
      return {
        ok: true,
        bat: String(db.config.thong_bao_bat || '') === '1',
        noi_dung: String(db.config.thong_bao_noi_dung || ''),
      };
    }

    case 'luuThongBao': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const noiDung = String(data.noi_dung || '').slice(0, 2000);
      const bat = data.bat ? '1' : '0';
      if (bat === '1' && !noiDung.trim()) return { ok: false, msg: 'Bật thông báo thì phải nhập nội dung.' };
      db.config.thong_bao_bat = bat;
      db.config.thong_bao_noi_dung = noiDung;
      demoSave(db);
      return { ok: true, msg: bat === '1' ? 'Đã lưu và đang hiện trên web.' : 'Đã lưu, thông báo đang tắt.' };
    }

    /* ---------- ưu đãi theo mốc điểm ---------- */

    case 'getUuDai': {
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      const tu = String(db.config.uu_dai_tu || '');
      const den = String(db.config.uu_dai_den || '');
      const bat = String(db.config.uu_dai_bat || '') === '1';
      const out = {
        ok: true,
        bat,
        tu,
        den,
        dang_ap_dung: bat && demoTrongKy(tu, den),
        ds: docUuDaiDemo(db),
      };
      if (hopLeSDT(sdt)) {
        const u = db.users.find((x) => x.sdt === sdt);
        out.cua_toi = {
          sdt: sdt,
          ten: u ? u.ten : '',
          diem_tong: u ? Number(u.diem_tong) || 0 : 0,
          diem_uu_dai: demoDiemTrongKy(db, sdt, tu, den),
          da_doi: (db.doi || []).filter((d) => d.sdt === sdt).map((d) => ({ moc: Number(d.moc) || 0, trang_thai: d.trang_thai })),
        };
      }
      return out;
    }

    case 'luuUuDai': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const ds = String(data.ds || '').slice(0, 2000);
      const bat = data.bat ? '1' : '0';
      const tu = String(data.tu || '').trim();
      const den = String(data.den || '').trim();

      const hopLe = ds.split('\n').map((d) => d.trim()).filter((d) => {
        const i = d.indexOf('|');
        return i > 0 && parseInt(d.slice(0, i).replace(/\D/g, ''), 10) > 0 && d.slice(i + 1).trim().length > 0;
      });
      if (bat === '1' && !hopLe.length) {
        return { ok: false, msg: 'Bật ưu đãi thì phải có ít nhất một mốc đúng dạng "10|Cắt tóc miễn phí 1 lần".' };
      }
      if (tu && !/^\d{4}-\d{2}-\d{2}$/.test(tu)) return { ok: false, msg: 'Ngày bắt đầu không hợp lệ.' };
      if (den && !/^\d{4}-\d{2}-\d{2}$/.test(den)) return { ok: false, msg: 'Ngày kết thúc không hợp lệ.' };
      if (tu && den && den < tu) return { ok: false, msg: 'Ngày kết thúc phải sau ngày bắt đầu.' };
      if (bat === '1' && den && demoHomNay() > den) {
        return { ok: false, msg: 'Ngày kết thúc đã qua nên bật cũng không ai thấy. Sửa lại ngày.' };
      }

      db.config.uu_dai_bat = bat;
      db.config.uu_dai_tu = tu;
      db.config.uu_dai_den = den;
      db.config.uu_dai_ds = ds;
      demoSave(db);
      return { ok: true, msg: bat === '1' ? 'Đã lưu, khách đang thấy ưu đãi.' : 'Đã lưu, ưu đãi đang tắt.' };
    }

    case 'doiUuDai': {
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      const moc = parseInt(data.moc, 10);
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại không hợp lệ.' };
      if (!moc || moc <= 0) return { ok: false, msg: 'Mốc ưu đãi không hợp lệ.' };
      if (String(db.config.uu_dai_bat || '') !== '1') return { ok: false, msg: 'Tiệm đang tạm tắt ưu đãi.' };

      const tu = String(db.config.uu_dai_tu || '');
      const den = String(db.config.uu_dai_den || '');
      if (!demoTrongKy(tu, den)) {
        return {
          ok: false,
          msg: tu && demoHomNay() < tu
            ? 'Ưu đãi bắt đầu từ ' + tu.split('-').reverse().join('/') + '. Quay lại sau nhé.'
            : 'Ưu đãi đã kết thúc.',
        };
      }

      const muc = docUuDaiDemo(db).find((x) => x.moc === moc);
      if (!muc) return { ok: false, msg: 'Mốc ưu đãi này không còn.' };

      const diem = demoDiemTrongKy(db, sdt, tu, den);
      if (diem < moc) return { ok: false, msg: 'Bạn còn ' + (moc - diem) + ' điểm nữa mới đạt mốc này.' };

      db.doi = db.doi || [];
      const daCo = db.doi.filter((d) => d.sdt === sdt && Number(d.moc) === moc);
      if (daCo.some((d) => d.trang_thai === 'da_doi')) return { ok: false, ma: 'DA_DOI', msg: 'Mốc này bạn đã nhận rồi.' };
      if (daCo.some((d) => d.trang_thai === 'cho_doi')) return { ok: false, ma: 'DANG_CHO', msg: 'Đã gửi, chờ chủ tiệm xác nhận.' };

      const u = db.users.find((x) => x.sdt === sdt);
      const id = 'd' + Date.now();
      db.doi.push({ id, sdt, ten: u ? u.ten : '', moc, phan_thuong: muc.ten, ngay: today, gio: demoGio(), trang_thai: 'cho_doi' });
      demoSave(db);
      return { ok: true, id, msg: 'Đã gửi, đưa điện thoại cho chủ tiệm xác nhận ưu đãi.' };
    }

    case 'getDoiThuong': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const ds = (db.doi || [])
        .filter((d) => d.trang_thai === 'cho_doi')
        .map((d) => ({ id: d.id, sdt: d.sdt, ten: d.ten, moc: d.moc, phan_thuong: d.phan_thuong, ngay: d.ngay, gio: d.gio }))
        .reverse();
      return { ok: true, data: ds };
    }

    case 'xacNhanDoi':
    case 'tuChoiDoi': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const id = String(data.id || '').trim();
      const d = (db.doi || []).find((x) => x.id === id);
      if (!d) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
      if (d.trang_thai !== 'cho_doi') return { ok: false, msg: 'Yêu cầu này đã xử lý rồi.' };
      const daTrao = action === 'xacNhanDoi';
      d.trang_thai = daTrao ? 'da_doi' : 'tu_choi';
      demoSave(db);
      return daTrao
        ? { ok: true, msg: 'Đã trao ưu đãi: ' + d.phan_thuong }
        : { ok: true, msg: 'Đã từ chối ưu đãi.' };
    }

    default:
      return { ok: false, msg: 'Action không hợp lệ: ' + action };
  }
}

/* =========================================================
   TIỆN ÍCH DÙNG CHUNG
   ========================================================= */

// SĐT Việt Nam: đúng 10 số, bắt đầu bằng 0
function hopLeSDT(sdt) {
  return /^0\d{9}$/.test(String(sdt || '').trim());
}

// 0912345678 -> 0912 345 678
function dinhDangSDT(sdt) {
  const s = String(sdt || '').replace(/\D/g, '');
  if (s.length !== 10) return String(sdt || '');
  return s.slice(0, 4) + ' ' + s.slice(4, 7) + ' ' + s.slice(7);
}

// Hôm nay dạng YYYY-MM-DD theo giờ máy
function homNay() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

// YYYY-MM-DD -> DD/MM/YYYY
function ngayVN(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || '');
}

// Chống chèn HTML qua ô Tên
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
