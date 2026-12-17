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
  if (!db) db = { users: [], pending: [], tx: [], qr: [], doi: [], vouchers: [] };
  // dữ liệu demo cũ có thể thiếu mảng — thiếu là hỏng cả trang, dựng lại cho đủ
  ['users', 'pending', 'tx', 'qr', 'doi', 'vouchers'].forEach((k) => {
    if (!Array.isArray(db[k])) db[k] = [];
  });
  if (!db.backup) db.backup = { lan_cuoi: '', ten_file: '', co_trigger: true, ds: [] };
  if (!db.config) {
    db.config = {
      thong_bao_bat: '0',
      thong_bao_noi_dung: '',
      uu_dai_bat: '1',
      uu_dai_tu: '',
      uu_dai_den: '',
      uu_dai_ds: '10|Cắt tóc miễn phí 1 lần\n20|Giảm 30% dịch vụ uốn tóc',
      tu_dong_xac_nhan: '0',
      top_thang_bat: '1',
    };
  }
  // dữ liệu demo tạo từ bản cũ chưa có 2 khoá ngày
  if (db.config.uu_dai_tu === undefined) db.config.uu_dai_tu = '';
  if (db.config.uu_dai_den === undefined) db.config.uu_dai_den = '';
  if (db.config.tu_dong_xac_nhan === undefined) db.config.tu_dong_xac_nhan = '0';
  if (db.config.top_thang_bat === undefined) db.config.top_thang_bat = '1';

  // Khách cũ chưa có mã thành viên thì sinh bù, khớp backend layMaKhach_
  let doiMa = false;
  db.users.forEach((u) => {
    if (!u.ma_kh) { u.ma_kh = demoMaDuyNhat(db, 'TV'); doiMa = true; }
  });
  db.vouchers.forEach((v) => {
    if (!v.ma) { v.ma = demoMaDuyNhat(db, 'VC'); doiMa = true; }
  });
  if (doiMa) demoSave(db);
  return db;
}

// Mã thành viên / voucher: chữ in hoa + số, bỏ ký tự dễ nhầm (0/O/1/I/L)
function demoSinhMa(prefix) {
  const pool = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let ma = String(prefix || '');
  for (let i = 0; i < 6; i++) ma += pool.charAt(Math.floor(Math.random() * pool.length));
  return ma;
}

function demoMaDuyNhat(db, prefix) {
  const co = new Set();
  db.users.forEach((u) => co.add(u.ma_kh));
  db.vouchers.forEach((v) => co.add(v.ma));
  for (let lan = 0; lan < 30; lan++) {
    const ma = demoSinhMa(prefix);
    if (!co.has(ma)) return ma;
  }
  return prefix + Date.now().toString(36).toUpperCase();
}

function demoTrangThaiVoucher(tt, hetHan) {
  const s = String(tt || '').trim().toLowerCase();
  if (s === 'da_dung') return 'da_dung';
  if (s === 'huy') return 'huy';
  const han = String(hetHan || '').trim();
  if (han && demoHomNay() > han) return 'het_han';
  return 'chua_dung';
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

// +1 điểm cho khách trong demo, dùng chung cho xác nhận tay và tự động xác nhận
function demoCongDiem(db, p, today) {
  const u = db.users.find((x) => x.sdt === p.sdt);
  let diemMoi = 1;
  if (u) {
    u.diem_tong = (Number(u.diem_tong) || 0) + 1;
    u.ten = p.ten;
    if (p.ngay_sinh) u.ngay_sinh = p.ngay_sinh;
    diemMoi = u.diem_tong;
  } else {
    db.users.push({
      sdt: p.sdt, ten: p.ten, diem_tong: 1, ngay_dang_ky: today,
      ngay_sinh: p.ngay_sinh || '', ma_kh: demoMaDuyNhat(db, 'TV'),
    });
  }
  db.tx.push({
    sdt: p.sdt, ten: p.ten, diem: 1, ngay: today, gio: demoGio(),
    token: p.token, pending_id: p.id,
  });
  return diemMoi;
}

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
      const ten = String(data.ten || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const ngaySinh = String(data.ngay_sinh || '').trim();
      if (!token) return { ok: false, msg: 'Thiếu mã QR. Hãy quét lại mã tại quầy.' };
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };
      if (!ten) return { ok: false, msg: 'Vui lòng nhập tên của bạn.' };
      if (ten.split(' ').length < 2) return { ok: false, msg: 'Vui lòng nhập đầy đủ họ và tên (ít nhất 2 chữ).' };
      if (!hopLeNgaySinh(ngaySinh)) return { ok: false, msg: 'Ngày sinh không hợp lệ. Nhập đủ ngày / tháng / năm sinh.' };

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
      const p = { id, sdt, ten, token, ngay: today, gio: demoGio(), trang_thai: 'cho_xac_nhan', ngay_sinh: ngaySinh };
      db.pending.push(p);

      // Công tắc tự động xác nhận trong demo
      if (String(db.config.tu_dong_xac_nhan || '') === '1') {
        p.trang_thai = 'da_xac_nhan';
        const diemMoi = demoCongDiem(db, p, today);
        demoSave(db);
        return { ok: true, ma: 'OK', tu_dong: true, id, diem_tong: diemMoi, msg: 'Đã tích điểm thành công! Bạn đang có ' + diemMoi + ' điểm.' };
      }
      demoSave(db);
      return { ok: true, id, msg: 'Đã gửi yêu cầu, chờ chủ tiệm xác nhận' };
    }

    case 'xacNhan': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const p = db.pending.find((x) => x.id === data.id);
      if (!p) return { ok: false, msg: 'Không tìm thấy yêu cầu này.' };
      if (p.trang_thai !== 'cho_xac_nhan') return { ok: false, msg: 'Yêu cầu này đã được xử lý rồi.' };
      p.trang_thai = 'da_xac_nhan';
      const diemMoi = demoCongDiem(db, p, today);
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
        .map((p) => ({ id: p.id, sdt: p.sdt, ten: p.ten, ngay_sinh: p.ngay_sinh || '', ngay: p.ngay, gio: p.gio }))
        .reverse();
      return { ok: true, data: ds };
    }

    case 'getUsers': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      // mảng [sdt, ten, diem_tong, ngay_dang_ky, ngay_sinh, ma_kh] — đúng tài liệu
      const ds = db.users
        .map((u) => [u.sdt, u.ten, Number(u.diem_tong) || 0, u.ngay_dang_ky, u.ngay_sinh || '', u.ma_kh || ''])
        .sort((a, b) => b[2] - a[2]);
      return { ok: true, data: ds };
    }

    case 'getTuDong': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      return { ok: true, bat: String(db.config.tu_dong_xac_nhan || '') === '1' };
    }

    case 'luuTuDong': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const bat = data.bat ? '1' : '0';
      db.config.tu_dong_xac_nhan = bat;
      demoSave(db);
      return {
        ok: true,
        bat: bat === '1',
        msg: bat === '1'
          ? 'Đã bật tự động xác nhận — khách gửi thông tin là được cộng điểm ngay.'
          : 'Đã tắt tự động xác nhận — yêu cầu sẽ chờ chủ tiệm duyệt.',
      };
    }

    case 'getTopThang': {
      const thang = today.slice(0, 7);
      const bat = String(db.config.top_thang_bat || '1') !== '0';
      if (!bat) return { ok: true, bat: false, thang, tong_luot: 0, ds: [] };
      const map = {};
      let tongThang = 0;
      db.tx.forEach((t) => {
        if (String(t.ngay || '').slice(0, 7) !== thang) return;
        tongThang++;
        if (!map[t.sdt]) map[t.sdt] = { ten: '', luot: 0 };
        map[t.sdt].luot += Number(t.diem) || 1;
        map[t.sdt].ten = String(t.ten || '');
      });
      const ds = Object.keys(map)
        .map((sdt) => {
          const x = map[sdt];
          return {
            ten: x.ten || 'Khách',
            sdt_an: String(sdt).replace(/\D/g, '').slice(0, 2) + 'xxxxxxxx',
            luot: x.luot,
          };
        })
        .sort((a, b) => b.luot - a.luot || a.ten.localeCompare(b.ten, 'vi'))
        .slice(0, 10)
        .map((x, i) => ({ hang: i + 1, ten: x.ten, sdt_an: x.sdt_an, luot: x.luot }));
      return { ok: true, bat: true, thang, tong_luot: tongThang, ds };
    }

    case 'luuTopThang': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const bat = data.bat ? '1' : '0';
      db.config.top_thang_bat = bat;
      demoSave(db);
      return {
        ok: true,
        bat: bat === '1',
        msg: bat === '1'
          ? 'Đã bật hiển thị Top tháng trên trang khách.'
          : 'Đã ẩn Top tháng trên trang khách.',
      };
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

    // Khách tự tra lịch sử cắt — không cần mật khẩu admin; nhận sdt hoặc mã thành viên
    case 'getLichSu': {
      let sdt = String(data.sdt || '').replace(/\D/g, '');
      const ma = String(data.ma || '').trim().toUpperCase();
      if (!sdt && ma) {
        const uTheoMa = db.users.find((x) => String(x.ma_kh || '').toUpperCase() === ma);
        if (!uTheoMa) return { ok: false, msg: 'Mã thành viên không đúng hoặc chưa được cấp.' };
        sdt = uTheoMa.sdt;
      }
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.' };

      const u = db.users.find((x) => x.sdt === sdt);
      const tx = db.tx.filter((t) => t.sdt === sdt);
      if (!u && !tx.length) return { ok: false, msg: 'Số này chưa có lần cắt nào trong hệ thống.' };

      const lichSu = tx.map((t) => ({ ngay: t.ngay, gio: t.gio })).reverse();
      const vouchers = db.vouchers
        .filter((v) => v.sdt === sdt)
        .map((v) => ({
          ma: v.ma,
          noi_dung: v.noi_dung,
          ngay_het_han: v.ngay_het_han || '',
          trang_thai: demoTrangThaiVoucher(v.trang_thai, v.ngay_het_han),
          ngay_tao: v.ngay_tao || '',
          ngay_dung: v.ngay_dung || '',
        }))
        .reverse();
      return {
        ok: true,
        data: {
          sdt: sdt,
          ten: u ? u.ten : (tx.length ? tx[tx.length - 1].ten : ''),
          ma_kh: u ? (u.ma_kh || '') : '',
          diem_tong: u ? Number(u.diem_tong) || 0 : tx.length,
          so_lan: tx.length,
          lan_cuoi: lichSu.length ? lichSu[0] : null,
          lich_su: lichSu,
          vouchers: vouchers,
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

    /* ---------- voucher giảm giá ---------- */

    case 'getVouchers': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const loc = String(data.loc || '').trim();
      const ds = db.vouchers
        .map((v) => ({
          ma: v.ma,
          sdt: v.sdt,
          ten: v.ten || '',
          noi_dung: v.noi_dung || '',
          ngay_het_han: v.ngay_het_han || '',
          trang_thai: demoTrangThaiVoucher(v.trang_thai, v.ngay_het_han),
          ngay_tao: v.ngay_tao || '',
          gio_tao: v.gio_tao || '',
          ngay_dung: v.ngay_dung || '',
        }))
        .filter((v) => !loc || v.trang_thai === loc)
        .reverse();
      return { ok: true, data: ds };
    }

    case 'taoVoucher': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      const noiDung = String(data.noi_dung || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const hetHan = String(data.ngay_het_han || '').trim();
      if (!hopLeSDT(sdt)) return { ok: false, msg: 'Số điện thoại khách phải đủ 10 số, bắt đầu bằng 0.' };
      if (!noiDung) return { ok: false, msg: 'Nhập nội dung voucher, ví dụ "Giảm 20% dịch vụ".' };
      if (hetHan && !/^\d{4}-\d{2}-\d{2}$/.test(hetHan)) return { ok: false, msg: 'Ngày hết hạn phải dạng dd/mm/yyyy.' };
      if (hetHan && hetHan < today) return { ok: false, msg: 'Ngày hết hạn đã qua, chọn ngày từ hôm nay trở đi.' };
      const u = db.users.find((x) => x.sdt === sdt);
      if (!u) return { ok: false, msg: 'Số này chưa có trong danh sách khách. Khách cần cắt tóc ít nhất một lần.' };
      const ma = demoMaDuyNhat(db, 'VC');
      db.vouchers.push({
        ma, sdt, ten: u.ten || 'Khách', noi_dung: noiDung, ngay_het_han: hetHan,
        trang_thai: 'chua_dung', ngay_tao: today, gio_tao: demoGio(), ngay_dung: '',
      });
      demoSave(db);
      return { ok: true, ma, msg: 'Đã tặng voucher ' + ma + ' cho ' + (u.ten || 'khách') + '.' };
    }

    case 'dungVoucher': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const ma = String(data.ma || '').trim().toUpperCase();
      if (!ma) return { ok: false, msg: 'Thiếu mã voucher.' };
      const v = db.vouchers.find((x) => String(x.ma || '').toUpperCase() === ma);
      if (!v) return { ok: false, msg: 'Không tìm thấy voucher ' + ma + '.' };
      const tt = demoTrangThaiVoucher(v.trang_thai, v.ngay_het_han);
      if (tt === 'da_dung') return { ok: false, msg: 'Voucher này đã dùng rồi.' };
      if (tt === 'huy') return { ok: false, msg: 'Voucher này đã bị huỷ.' };
      if (tt === 'het_han') return { ok: false, msg: 'Voucher này đã hết hạn.' };
      v.trang_thai = 'da_dung';
      v.ngay_dung = today;
      demoSave(db);
      return { ok: true, msg: 'Đã dùng voucher ' + ma + ' · ' + v.noi_dung };
    }

    case 'huyVoucher': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const ma = String(data.ma || '').trim().toUpperCase();
      if (!ma) return { ok: false, msg: 'Thiếu mã voucher.' };
      const v = db.vouchers.find((x) => String(x.ma || '').toUpperCase() === ma);
      if (!v) return { ok: false, msg: 'Không tìm thấy voucher ' + ma + '.' };
      const tt = demoTrangThaiVoucher(v.trang_thai, v.ngay_het_han);
      if (tt === 'da_dung') return { ok: false, msg: 'Voucher đã dùng thì không huỷ được.' };
      if (tt === 'huy') return { ok: false, msg: 'Voucher này đã huỷ rồi.' };
      v.trang_thai = 'huy';
      demoSave(db);
      return { ok: true, msg: 'Đã huỷ voucher ' + ma + '.' };
    }

    case 'xoaKhach': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const sdt = String(data.sdt || '').replace(/\D/g, '');
      if (!/^0\d{9}$/.test(sdt)) return { ok: false, msg: 'Số điện thoại không hợp lệ.' };
      const u = db.users.find((x) => x.sdt === sdt);
      if (!u) return { ok: false, msg: 'Không tìm thấy khách với SĐT này.' };

      const dem = (ds) => {
        const truoc = ds.length;
        for (let i = ds.length - 1; i >= 0; i--) {
          if (String(ds[i].sdt || '').replace(/\D/g, '') === sdt) ds.splice(i, 1);
        }
        return truoc - ds.length;
      };
      const soLuong = {
        users: dem(db.users),
        pending: dem(db.pending),
        transactions: dem(db.tx),
        vouchers: dem(db.vouchers),
        doi_thuong: dem(db.doi),
      };
      demoSave(db);
      return {
        ok: true,
        data: soLuong,
        msg: 'Đã xoá ' + String(u.ten || 'khách') + ' · ' + soLuong.transactions + ' lần cắt, '
          + soLuong.vouchers + ' voucher, ' + soLuong.pending + ' yêu cầu chờ.',
      };
    }

    case 'suaKhach': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const sdtCu = String(data.sdt || '').replace(/\D/g, '');
      if (!/^0\d{9}$/.test(sdtCu)) return { ok: false, msg: 'Số điện thoại cũ không hợp lệ.' };
      const u = db.users.find((x) => x.sdt === sdtCu);
      if (!u) return { ok: false, msg: 'Không tìm thấy khách với SĐT này.' };

      const tenMoi = String(data.ten === undefined || data.ten === null ? u.ten : data.ten).trim();
      if (!tenMoi) return { ok: false, msg: 'Tên khách không được để trống.' };
      if (tenMoi.length > 60) return { ok: false, msg: 'Tên khách quá dài (tối đa 60 ký tự).' };

      const sdtMoi = data.sdtMoi === undefined || data.sdtMoi === null
        ? sdtCu
        : String(data.sdtMoi).replace(/\D/g, '');
      if (!/^0\d{9}$/.test(sdtMoi)) return { ok: false, msg: 'Số điện thoại mới không hợp lệ (10 số, bắt đầu bằng 0).' };
      if (sdtMoi !== sdtCu && db.users.some((x) => x.sdt === sdtMoi)) {
        return { ok: false, msg: 'SĐT ' + sdtMoi + ' đã thuộc khách khác.' };
      }
      if (tenMoi === String(u.ten || '').trim() && sdtMoi === sdtCu) {
        return { ok: false, msg: 'Không có gì thay đổi.' };
      }

      const sua = (ds) => {
        let n = 0;
        ds.forEach((row) => {
          if (String(row.sdt || '').replace(/\D/g, '') !== sdtCu) return;
          row.sdt = sdtMoi;
          if (row.ten !== undefined) row.ten = tenMoi;
          n++;
        });
        return n;
      };
      const soDong = {
        users: sua(db.users),
        pending: sua(db.pending),
        transactions: sua(db.tx),
        vouchers: sua(db.vouchers),
        doi_thuong: sua(db.doi),
      };
      demoSave(db);
      return {
        ok: true,
        data: { sdt: sdtMoi, ten: tenMoi, soDong: soDong },
        msg: 'Đã sửa khách: ' + tenMoi + ' · ' + sdtMoi
          + ' (' + soDong.transactions + ' lần cắt, ' + soDong.vouchers + ' voucher).',
      };
    }

    /* ---------- sao lưu Google Sheets ---------- */

    case 'getSaoLuu': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      return {
        ok: true,
        data: {
          lan_cuoi: db.backup.lan_cuoi || '',
          ten_file: db.backup.ten_file || '',
          co_trigger: db.backup.co_trigger !== false,
          giu_ngay: 30,
          so_ban: (db.backup.ds || []).length,
          danh_sach: (db.backup.ds || []).slice(0, 10),
        },
      };
    }

    case 'saoLuuNgay': {
      if (data.adminToken !== DEMO_ADMIN) return saiAdmin();
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const ten = 'SAO_LUU_TichDiem_' + today + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
      db.backup.lan_cuoi = d.toISOString();
      db.backup.ten_file = ten;
      db.backup.ds = [{ ten, ngay: today, gio: demoGio(), size: 24576 }, ...(db.backup.ds || [])].slice(0, 10);
      demoSave(db);
      return {
        ok: true,
        msg: 'Đã sao lưu: ' + ten,
        data: {
          lan_cuoi: db.backup.lan_cuoi,
          ten_file: ten,
          co_trigger: db.backup.co_trigger !== false,
          giu_ngay: 30,
          so_ban: db.backup.ds.length,
          danh_sach: db.backup.ds,
        },
      };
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

// Ngày sinh 'yyyy-MM-dd': năm 1900..hôm nay, ngày có thật trên lịch
function hopLeNgaySinh(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 1900) return false;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return false;
  return s <= homNay();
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
