# Tích điểm cắt tóc bằng QR — Thành Việt Barbershop — v1.4

Web tích điểm cho tiệm cắt tóc. Khách quét QR sau khi cắt → nhập SĐT + Họ tên + Ngày sinh → xem lại ở màn **"Bạn đã chắc chắn chưa?"** → bấm xác nhận gửi → chủ tiệm bấm xác nhận (hoặc bật **tự động xác nhận**) → cộng 1 điểm.
Khách xem lại **lịch sử cắt tóc** (ngày, thứ, giờ) trên web bất cứ lúc nào. Trang chính có **Top Người Cắt Nhiều Nhất Tháng này** (hiện tên + SĐT che dạng `09xxxxxxxx` + số lượt, không lộ SĐT/ngày sinh).

Bản v1.4 thêm:
- **Thẻ thành viên + mã QR riêng cho từng khách** (`ma_kh` dạng `TVXXXXXX`) — khách đưa mã cho chủ tiệm, hoặc mở `lichsu.html?ma=TVXXXXXX` là ra lịch sử.
- **Voucher giảm giá**: chủ tiệm tìm khách bằng mã QR / mã thành viên / SĐT rồi tặng voucher; dùng hoặc huỷ voucher; khách xem voucher trong `lichsu.html`.
- **Sao lưu Google Sheets tự động**: trigger hằng ngày 2h sáng giờ VN tạo bản sao file Sheet, giữ 30 ngày gần nhất; admin xem trạng thái và bấm **Sao lưu ngay**.
- **PWA**: cài web như app (`manifest.webmanifest`, `sw.js`, icon 180/192/512).
- **Nhớ SĐT trên máy khách**: lần sau mở `index.html` điền sẵn SĐT + lối tắt xem điểm/lịch sử.
- **Ảnh preview og-image chuẩn 1200×630**.

Chi phí 0đ: GitHub + Vercel (host) + Google Sheets (database) + Google Apps Script (API). Không server riêng, không VPS, không framework.

---

## 1. Cấu trúc thư mục (đã sẵn sàng cho GitHub)

```
tich-diem-cat-toc/
├── index.html            ← trang khách: quét QR → nhập SĐT + Tên
├── lichsu.html           ← trang khách: xem lịch sử cắt + lịch tháng
├── admin.html            ← trang chủ tiệm: tạo QR + xác nhận pending
├── 404.html              ← trang báo sai đường dẫn
├── api.js                ← API_URL + hàm gọi API + tiện ích
├── apps-script.gs        ← code dán vào Google Apps Script
├── qrcode.min.js         ← tạo QR (đã tải sẵn)
├── html5-qrcode.min.js   ← quét QR bằng camera (đã tải sẵn)
├── og-image.png          ← ảnh preview khi dán link (og:image, 1200×630)
├── manifest.webmanifest  ← cấu hình PWA (tên, icon, màu, standalone)
├── sw.js                 ← service worker (precache vỏ app, mở nhanh, cài như app)
├── icon-192.png          ← icon PWA 192×192
├── icon-512.png          ← icon PWA 512×512
├── icon-180.png          ← icon apple-touch-icon 180×180
├── favicon.ico           ← icon tab trình duyệt (fallback ICO, bọc từ favicon.png)
├── favicon.png           ← icon tab trình duyệt (64×64)
├── logo.svg              ← icon vector
├── vercel.json           ← cấu hình cache/rewrite khi deploy Vercel
├── robots.txt            ← chặn công cụ tìm kiếm đánh dấu
├── .nojekyll             ← cho GitHub Pages không xử lý Jekyll
├── .gitignore
├── LICENSE               ← MIT
└── README.md
```

Không `npm install`, không bước build. Mở file là chạy.

---

## 2. Ba trang, ba vai

| Trang | Ai dùng | Việc |
|---|---|---|
| `admin.html` | chủ tiệm | 7 tab: **Hôm nay** (QR + duyệt pending + tự động xác nhận), **Thông báo**, **Ưu đãi**, **Khách** (điểm, lịch sử từng khách, thống kê tháng, chăm sóc khách, nút **Sửa** tên/SĐT, nút **Xoá** từng khách — xoá cả điểm/lịch sử/voucher/ưu đãi, vĩnh viễn; nút ẩn/hiện Top 5 trong admin và bật/tắt bảng Top tháng trên trang khách), **Thành viên** (quét QR / tìm mã / SĐT, tặng voucher, danh sách voucher: dùng / huỷ), **Sao lưu** (trạng thái + sao lưu ngay) |
| `index.html` | khách (mở từ mã QR) | Nhập SĐT + Họ tên + Ngày sinh → xác nhận lại thông tin → xin 1 điểm; nhớ SĐT lần sau điền sẵn; top người cắt nhiều nhất tháng |
| `lichsu.html` | khách | Nhập SĐT hoặc mở bằng `?ma=TVXXXXXX` / `?sdt=...` → xem tổng điểm, lịch tháng, từng lần cắt, **thẻ thành viên + QR**, **voucher** |

`index.html` cũng có nút **Xem lịch sử cắt của tôi** ngay sau khi gửi yêu cầu thành công (cả khi đang chờ lẫn khi được cộng điểm ngay).

---

## 3. Mô hình hoạt động

```
Chủ tiệm (admin.html)                    Khách (index.html)
────────────────────                    ──────────────────
Bấm "Tạo mã QR hôm nay"  ── token ──►   Quét QR trên màn hình chủ tiệm
        ↓                                    ↓
  Bấm "Phóng to QR"                   Điện thoại mở ...?token=xxx
  đưa màn hình cho khách                     ↓
                                   Nhập SĐT + Họ tên + Ngày sinh
                                             ↓
                                   Màn "Bạn đã chắc chắn chưa?" (SĐT · Họ tên · Ngày sinh)
                                             ↓ bấm "Xác nhận gửi"
                                   taoPending → pending = cho_xac_nhan
                                   (nếu bật tự động: pending = da_xac_nhan + cộng điểm ngay)
                                             ↓
Xem danh sách chờ  ◄─────────────────────────┘
        ↓
Tự động TẮT: chủ tiệm bấm Xác nhận → +1 điểm → ghi transactions
             hoặc Từ chối  → pending = tu_choi
Tự động BẬT: khách gửi là +1 điểm ngay, không cần chờ duyệt
                     ↓
        Khách mở lichsu.html → thấy đúng ngày giờ vừa cắt
```

- Mỗi ngày chủ tiệm tạo 1 token riêng (8 ký tự). Token hết hạn theo ngày.
- Mỗi SĐT chỉ tạo được 1 yêu cầu/ngày.
- **Chốt chặn cuối: chủ tiệm xác nhận (hoặc bật tự động xác nhận). Không xác nhận → không có điểm.**
- Luồng khách 3 bước: (1) nhập SĐT + Họ tên + Ngày sinh → validate, (2) màn "Bạn đã chắc chắn chưa?" hiện lại đúng SĐT / Họ tên / Ngày sinh, (3) bấm **Xác nhận gửi** mới gọi `taoPending`. Nút **Sửa lại** quay về form giữ nguyên dữ liệu.
- Validate: SĐT 10 số bắt đầu bằng `0`; Họ tên ≥ 2 chữ; Ngày sinh bắt buộc (chọn trên lịch, `max` = hôm nay, năm 1900..hôm nay, ngày có thật — 29/02 chỉ nhận năm nhuận). Kiểm cả ở trình duyệt và Apps Script.

### Chống gian lận

| Kiểu gian lận | Chặn ở đâu | Câu báo |
|---|---|---|
| Chụp QR hôm nay, về nhà quét lại | `taoPending`: SĐT đã có pending/điểm hôm nay | "Hôm nay bạn đã tích điểm rồi." |
| Quét QR hôm qua | token phải có `date = hôm nay` + `active` | "Mã QR hết hạn." |
| Share QR cho bạn bè ở xa | chủ tiệm thấy tên lạ → không xác nhận | không có điểm |
| Share QR vào group | cả nhóm thành pending, chủ tiệm chỉ duyệt người quen | không có điểm |
| Nhập SĐT người khác | chủ tiệm đối chiếu mặt tại quầy | không có điểm |
| Quét nhiều lần trong ngày | đã có pending → không tạo thêm | "Đang chờ xác nhận." |
| Bị từ chối rồi gửi lại | `tu_choi` cũng chặn trong ngày | "Yêu cầu hôm nay bị từ chối." |
| Nhập ngày sinh bừa / tương lai | trình duyệt chặn `max` = hôm nay; `taoPending` kiểm `hopLeNgaySinh_` (1900..hôm nay, ngày có thật) | "Ngày sinh không hợp lệ. Nhập đủ ngày / tháng / năm sinh." |
| Nhập tên 1 chữ | `ten.split(' ').length >= 2` | "Vui lòng nhập đầy đủ họ và tên (ít nhất 2 chữ)." |
| Bật tự động xác nhận rồi dùng QR cũ / gửi lại | vẫn xét token hôm nay + `transactions` hôm nay | "Mã QR hết hạn." / "Hôm nay đã tích điểm rồi." |

---

## 4. Chạy thử ngay (chế độ DEMO)

`api.js` để trống `API_URL` → web tự chạy DEMO, dữ liệu nằm trong `localStorage`.

1. Mở `admin.html` → mật khẩu: **demo**
2. Bấm **Tạo mã QR hôm nay** → bấm **Phóng to QR**
3. Tab khác mở `index.html?token=<8 ký tự trên admin>` → nhập SĐT + Họ tên + Ngày sinh → **Xác nhận** → màn "Bạn đã chắc chắn chưa?" → **Xác nhận gửi**
4. Quay lại `admin.html` → tab **Hôm nay** thấy yêu cầu (kèm Ngày sinh) → **Xác nhận** → điểm vào bảng khách. Hoặc bật công tắc **Tự động xác nhận khách gửi yêu cầu**: khách gửi là được cộng điểm ngay, bước 4 chỉ để xem lại
5. Mở `lichsu.html` → nhập đúng SĐT vừa dùng → thấy ngày giờ vừa cắt
6. Mở `index.html` (trang chính, không có token) → xem **Top Người Cắt Nhiều Nhất Tháng này**; `admin.html` tab **Khách** → bấm một dòng để xem lịch sử riêng, cuộn xuống xem **Thống kê tháng** + **Chăm sóc khách**
7. Tab **Thành viên** (`admin.html`): nhập mã `TV…` hoặc SĐT → **Tìm khách** → tặng voucher (nội dung + hạn) → danh sách voucher bên dưới bấm **Dùng** / **Huỷ**; khách mở `lichsu.html` thấy **Thẻ thành viên** (QR) + **Voucher của tôi**
8. Tab **Sao lưu** (`admin.html`): xem trạng thái + **Sao lưu ngay** (DEMO giả lập 1 bản sao)

DEMO lưu dữ liệu ở `localStorage` khoá `demo_tich_diem_v2`; mật khẩu admin là **demo**. Toggle tự động gọi API giả lập có độ trễ ~200ms — chờ nút hết disable rồi bấm tiếp.

Camera chỉ chạy trên `https://` hoặc `localhost`; mở bằng `file://` thì dùng ô "nhập mã tại quầy".

```bash
npx serve .
# hoặc
python -m http.server 8080
```

---

## 5. Dựng backend (Google Sheets + Apps Script)

### 5.1. Google Sheet
1. <https://sheets.new>
2. Lấy ID trên URL: `https://docs.google.com/spreadsheets/d/**ID_CUA_BAN**/edit`

### 5.2. Dán Apps Script
1. Trong Sheet: **Extensions → Apps Script**
2. Xoá hết `Code.gs`, dán toàn bộ `apps-script.gs`
3. Sửa 2 dòng đầu:
   ```js
   const SHEET_ID = 'ID vừa copy';
   const TOKEN_ADMIN = 'mat-khau-manh-cua-ban';
   ```
4. **Save** (Ctrl+S)
5. Chọn hàm `setupSheets` → **Run** → cấp quyền
   → Sheet tự có 7 tab: `users`, `daily_qr`, `pending`, `transactions`, `cau_hinh`, `doi_thuong`, `vouchers`; đồng thời cài trigger sao lưu hằng ngày 2h sáng giờ VN
6. **Đang dùng bản cũ:** dán lại toàn bộ `apps-script.gs` mới → **Run `setupSheets`** lần nữa → **Deploy → Manage deployments → New version**. `setupSheets` tự thêm cột `ngay_sinh` / `ma_kh` vào **cuối** bảng `users` (cột cũ giữ nguyên vị trí nên dữ liệu không lệch), tạo tab `cau_hinh`, `vouchers` nếu thiếu, và cài trigger sao lưu tự động.

### 5.3. Deploy lấy URL
1. **Deploy → New deployment → Web app**
2. **Execute as:** Me · **Who has access:** Anyone
3. **Deploy** → copy URL `https://script.google.com/macros/s/xxx/exec`

Kiểm tra: mở URL đó bằng trình duyệt phải thấy `{"ok":true,"msg":"API tích điểm đang chạy."}`

> Sửa code Apps Script xong phải **Deploy → Manage deployments → Edit → Version: New version → Deploy**, nếu không URL cũ vẫn chạy code cũ.

### 5.4. Nối frontend
`api.js`, dòng đầu:

```js
const API_URL = 'https://script.google.com/macros/s/xxx/exec';
```

Dán xong là hết DEMO, dùng Google Sheets thật.

---

## 6. Đưa lên GitHub + host web

### 6.1. Tạo repo trống

<https://github.com/new> → **Repository name**: `tich-diem-cat-toc` → **KHÔNG tick** "Add a README file" → **Create repository**.

### 6.2. Đẩy code lên

```powershell
cd "E:\10crack\OJBS-OPENCODESEX\web cat toc"
.\deploy.ps1 https://github.com/thanhvietbarbershop/tich-diem-cat-toc.git
```

Lần đầu Git mở cửa sổ đăng nhập GitHub → **Sign in with your browser**. Sau đó Git nhớ phiên, các lần push sau không hỏi nữa.

Repo này là **site tĩnh**: không cần GitHub Actions, không cần build, đẩy lên là xong.
`.gitignore` đã chặn file rác; `apps-script.gs` up lên thoải mái vì nó không chứa `TOKEN_ADMIN` thật.

### 6.3. Bật web — chọn một trong hai

**Cách A: GitHub Pages** (khuyến nghị — một tài khoản, không đăng ký thêm)

1. Vào repo → **Settings** → **Pages**
2. Source: **Deploy from a branch**
3. Branch: **main** · Folder: **/ (root)** → **Save**
4. Chờ ~60 giây, link hiện ở đầu trang:
   ```
   https://thanhvietbarbershop.github.io/tich-diem-cat-toc/
   ```

Yêu cầu: repo phải **Public** (bản free). Code không có gì để giấu — `TOKEN_ADMIN` chỉ nằm trong Apps Script.

**Cách B: Vercel** (dùng được repo private) — **đang dùng, link chính thức**

1. <https://vercel.com> → **Add New → Project** → chọn repo
2. Framework Preset: **Other** · Build Command: để trống · Output Directory: để trống
3. **Deploy** → nhận `https://ten-web.vercel.app`
4. Đổi tên project (**Settings → General → Project Name**) nếu muốn tên miền khác

Link đang chạy:
```
Khách:  https://barbershopthanhviet.vercel.app/
Chủ tiệm (ngắn): https://barbershopthanhviet.vercel.app/admin
                 https://barbershopthanhviet.vercel.app/quantri
                 https://barbershopthanhviet.vercel.app/chu
```

Cả ba link ngắn đều mở `admin.html` — đặt ở `vercel.json` mục `rewrites`, đổi tên bao nhiêu cũng được miễn trỏ về `/admin.html`. Có thêm `/lichsu` (mở `lichsu.html`) và `/diem` (mở `index.html`).

Lưu ý: `rewrites` không được dùng regex nhóm `(a|b)` kèm `/?` — Vercel build lỗi và web giữ nguyên bản cũ. Viết mỗi đường một dòng.

Vercel tự build lại mỗi lần `git push origin main`. Domain cũ `tich-diem-cat-toc.vercel.app` vẫn trỏ cùng project — dùng cái nào cũng được.

### 6.4. Nối link vào trang quản trị

1. Mở `https://<link-cua-ban>/admin.html`
2. Ô **Địa chỉ web khách** điền link vừa có, ví dụ `https://barbershopthanhviet.vercel.app/` (tự lưu)
3. Bấm **Tạo mã QR hôm nay** → **Phóng to QR** → đưa màn hình cho khách quét

Nếu ô địa chỉ vẫn là `localhost` / `192.168.x.x`, web hiện cảnh báo đỏ ngay dưới mã: điện thoại khách sẽ không mở được địa chỉ nội bộ.

Ba trang dùng đường dẫn **tương đối** nên chạy đúng cả ở gốc domain lẫn dưới thư mục con `/tich-diem-cat-toc/` — không phải sửa gì khi đổi chỗ host.

`vercel.json` (chỉ Vercel đọc) đặt cache: thư viện QR cache 7 ngày, HTML / `api.js` / `sw.js` không cache — sửa code là thấy ngay. GitHub Pages bỏ qua file này, không ảnh hưởng.

---

## 7. Database (7 tab, dòng 1 là tiêu đề)

**users**

| sdt | ten | diem_tong | ngay_dang_ky | ngay_sinh | ma_kh |
|---|---|---|---|---|---|

`ma_kh` dạng `TVXXXXXX` — mã thành viên duy nhất, tự sinh bù cho khách cũ khi đọc.

**daily_qr**

| token | date | active |
|---|---|---|

`active` = `active` (còn dùng) · `het_han` (ngày cũ, tự tắt khi tạo mã mới)

**pending**

| id | sdt | ten | token | ngay | gio | trang_thai | ngay_sinh |
|---|---|---|---|---|---|---|---|

`trang_thai`: `cho_xac_nhan` · `da_xac_nhan` · `tu_choi`

**transactions**

| sdt | ten | diem | ngay | gio | token | pending_id |
|---|---|---|---|---|---|---|

Trang `lichsu.html` đọc thẳng từ `transactions` — nên lịch sử **chỉ hiện những lần đã được chủ tiệm xác nhận**, không hiện pending.

**cau_hinh**

| khoa | gia_tri |
|---|---|

Khoá đang dùng: `thong_bao_bat`, `thong_bao_noi_dung`, `uu_dai_bat`, `uu_dai_tu`, `uu_dai_den`, `uu_dai_ds`, `tu_dong_xac_nhan` (`'1'` bật / `'0'` tắt), `sao_luu_lan_cuoi`, `sao_luu_ten_file`, `sao_luu_tu_dong`.

**doi_thuong**

| id | sdt | ten | moc | phan_thuong | ngay | gio | trang_thai |
|---|---|---|---|---|---|---|---|

`trang_thai`: `cho_doi` · `da_doi` · `tu_choi`

**vouchers**

| ma | sdt | ten | noi_dung | ngay_het_han | trang_thai | ngay_tao | gio_tao | ngay_dung |
|---|---|---|---|---|---|---|---|---|

`trang_thai`: `chua_dung` · `da_dung` · `da_huy` (API trả `huy`) · `het_han` (tự suy ra khi quá hạn).

> `ngay_sinh` (`yyyy-MM-dd`) và `ma_kh` là cột **thêm vào cuối** bảng `users` / `pending` để tương thích bảng cũ — không chèn giữa nên dữ liệu cũ không lệch. Khách cũ chưa có ngày sinh vẫn chạy bình thường: `ngay_sinh` trả rỗng, admin hiện "Chưa có", không lọt vào danh sách sinh nhật / thống kê tuổi. Khách cũ chưa có `ma_kh` được tự sinh mã.

### Sao lưu tự động

- File sao lưu nằm cùng thư mục Drive với Sheet gốc, tên `SAO_LUU_TichDiem_yyyy-MM-dd_HHmmss`, giữ 30 bản gần nhất — bản cũ hơn tự xoá.
- Trigger `saoLuuTuDong` chạy mỗi ngày lúc 2h sáng giờ VN, do `caiTriggerSaoLuu_()` trong `setupSheets()` tạo (xoá trigger cũ trước khi tạo bản mới).
- Admin xem trạng thái + bấm **Sao lưu ngay** ở tab **Sao lưu**.
- Xuất `.xlsx` về máy Windows: action `xuatXlsx` trả file Excel dạng base64; script `D:\backupdulieuthanhvietbarbershop\backup-xlsx.ps1` gọi action này rồi ghi ra `ThanhVietBarbershop_yyyy-MM-dd.xlsx` (giữ 60 ngày, log `backup-log.txt`). Chưa deploy `xuatXlsx` thì script tự lùi về đọc các action sẵn có (`getUsers`, `getTransactions`, `getVouchers`, `getPending`, `getDoiThuong`, `getThongBao`, `getUuDai`, `getTuDong`) và tự dựng `.xlsx` 6 sheet. Task Scheduler `ThanhVietBarbershop_BackupXLSX` chạy 02:00 mỗi ngày (cài bằng `cai-task.ps1`).

---

## 8. API (POST JSON `{action, ...data}`)

| action | body | quyền | trả về |
|---|---|---|---|
| `taoQR` | `adminToken` | admin | `{ok, token}` |
| `taoPending` | `token, sdt, ten, ngay_sinh` | — | `{ok, ma, id, msg}` — `ma`: `OK` · `DANG_CHO` · `BI_TU_CHOI`; bật tự động xác nhận → `{ok:true, ma:'OK', tu_dong:true, id, diem_tong, msg}`, pending ghi `da_xac_nhan` |
| `xacNhan` | `adminToken, id` | admin | `{ok, msg}` |
| `tuChoi` | `adminToken, id` | admin | `{ok, msg}` |
| `getPending` | `adminToken` | admin | `{ok, data:[{id,sdt,ten,ngay_sinh,ngay,gio}]}` |
| `getUsers` | `adminToken` | admin | `{ok, data:[[sdt,ten,diem_tong,ngay_dang_ky,ngay_sinh,ma_kh]]}` |
| `getQRHomNay` | — | — | `{ok, token}` |
| `getTransactions` | `adminToken` | admin | `{ok, data:[[sdt,ten,diem,ngay,gio,token,pending_id]]}` |
| `getLichSu` | `sdt` hoặc `ma` | công khai | `{ok, data:{sdt,ten,ma_kh,diem_tong,so_lan,lan_cuoi,lich_su:[{ngay,gio}],vouchers:[{ma,noi_dung,ngay_het_han,trang_thai,ngay_dung}]}}` |
| `getVouchers` | `adminToken` | admin | `{ok, data:[{ma,sdt,ten,noi_dung,ngay_het_han,trang_thai,ngay_tao,gio_tao,ngay_dung}]}` |
| `taoVoucher` | `adminToken, sdt, noi_dung, ngay_het_han?` | admin | `{ok, ma, msg}` |
| `dungVoucher` | `adminToken, ma` | admin | `{ok, msg}` |
| `huyVoucher` | `adminToken, ma` | admin | `{ok, msg}` |
| `xoaKhach` | `adminToken, sdt` | admin | `{ok, data:{users,pending,transactions,vouchers,doi_thuong}, msg}` — xoá **vĩnh viễn** khách khỏi cả 5 tab, không hoàn lại |
| `suaKhach` | `adminToken, sdt, ten, sdtMoi` | admin | `{ok, data:{sdt,ten,soDong:{users,pending,transactions,vouchers,doi_thuong}}, msg}` — đổi tên và/hoặc SĐT; SĐT mới không được trùng khách khác; cập nhật luôn lịch sử + voucher + ưu đãi |
| `luuTopThang` | `adminToken, bat` | admin | `{ok, bat, msg}` — bật/tắt bảng Top tháng trên trang khách (lưu `cau_hinh.top_thang_bat`) |
| `getSaoLuu` | `adminToken` | admin | `{ok, data:{so_ban,lan_cuoi,ten_file,co_trigger,danh_sach:[{ten,ngay,gio,size}]}}` |
| `saoLuuNgay` | `adminToken` | admin | `{ok, data:{...như getSaoLuu}, msg}` |
| `xuatXlsx` | `adminToken` | admin | `{ok, ten, bytes, b64}` — toàn bộ Sheet dạng file Excel `.xlsx` mã hoá base64 (cho script `backup-xlsx.ps1` trên Windows tải về) |
| `getThongBao` | — | công khai | `{ok, bat, noi_dung}` |
| `luuThongBao` | `adminToken, bat, noi_dung` | admin | `{ok, msg}` |
| `getUuDai` | `sdt?` | công khai | `{ok, bat, tu, den, dang_ap_dung, ds:[{moc,ten}]}`; có `sdt` thì kèm `cua_toi:{sdt,ten,diem_tong,diem_uu_dai,da_doi}` |
| `luuUuDai` | `adminToken, bat, ds, tu, den` | admin | `{ok, msg}` |
| `doiUuDai` | `sdt, moc` | khách | `{ok, msg}` — khách xin nhận ưu đãi theo mốc |
| `getDoiThuong` | `adminToken` | admin | `{ok, data:[{id,sdt,ten,moc,phan_thuong,ngay,gio}]}` — các yêu cầu `cho_doi` |
| `xacNhanDoi` | `adminToken, id` | admin | `{ok, msg}` |
| `tuChoiDoi` | `adminToken, id` | admin | `{ok, msg}` |
| `getTuDong` | `adminToken` | admin | `{ok, bat}` |
| `luuTuDong` | `adminToken, bat` | admin | `{ok, bat, msg}` |
| `getTopThang` | — | công khai | `{ok, bat, thang:'yyyy-MM', tong_luot, ds:[{hang,ten,sdt_an,luot}]}` — top 10 khách cắt nhiều nhất tháng; `sdt_an` che dạng `09xxxxxxxx` (giữ 2 số đầu), **không trả SĐT thật, không trả ngày sinh**; `bat:false` + `ds:[]` khi admin đã tắt hiển thị |

`getUsers` và `getTransactions` trả **mảng các mảng** đúng như tài liệu — `admin.html` đọc theo chỉ số (`getUsers`: `[0]` sdt, `[1]` ten, `[2]` diem_tong, `[3]` ngay_dang_ky, `[4]` ngay_sinh, `[5]` ma_kh).

Frontend gửi `Content-Type: text/plain;charset=utf-8` để trình duyệt không chạy CORS preflight — Apps Script không trả lời `OPTIONS`, đổi sang `application/json` là web lỗi CORS ngay.

---

## 9. Bảo mật

- Không share Google Sheet công khai, chỉ cấp quyền cho tài khoản chủ tiệm.
- `TOKEN_ADMIN` đặt mật khẩu mạnh, chỉ nằm trong Apps Script — `api.js` không chứa.
- Mật khẩu admin lưu `localStorage` máy chủ tiệm → dùng máy chung nhớ bấm **Đăng xuất**.
- URL Apps Script coi như công khai: người biết URL gọi được `taoPending` (tạo rác), nhưng **không cộng được điểm** vì mọi action ghi đều cần `adminToken`.
- `getLichSu` là action công khai, chỉ cần đúng SĐT là xem được lịch sử của số đó. Ai biết SĐT của khách thì xem được — chấp nhận được với thẻ tích điểm, nhưng đừng coi đây là dữ liệu riêng tư tuyệt đối. `getLichSu` **không trả ngày sinh**; `ngay_sinh` chỉ đi qua `getUsers` / `getPending` (cần `adminToken`).
- `getTopThang` công khai nhưng chỉ trả `ten` + `sdt_an` (che dạng `09xxxxxxxx`) + `luot` + `hang`, **không trả SĐT thật, không trả ngày sinh** — an toàn để hiện top người cắt nhiều nhất tháng trên trang chính.
- `getTuDong` / `luuTuDong` cần `adminToken`: người ngoài không tự bật được công tắc tự động xác nhận.
- `robots.txt` chặn toàn bộ công cụ tìm kiếm, tránh Google index `admin.html`.
- Lộ mật khẩu: sửa `TOKEN_ADMIN` → Deploy **New version** → mật khẩu cũ chết ngay.

---

## 10. Giới hạn Google Sheets

| Hạng mục | Giới hạn | Đủ cho |
|---|---|---|
| Ô | 10 triệu | hàng chục nghìn giao dịch |
| Request | ~20.000/ngày | vài chục khách/ngày |
| Tốc độ | 1–3 giây/request | ổn với bấm tay |

Tiệm trên ~200 khách/ngày thì chuyển sang Firebase Firestore — frontend giữ nguyên, chỉ thay `api.js`.

---

## 11. Sự cố thường gặp

| Hiện tượng | Nguyên nhân | Cách sửa |
|---|---|---|
| "Dữ liệu trả về không hợp lệ" | `API_URL` sai / chưa deploy đúng quyền | Mở `/exec` bằng trình duyệt, phải thấy JSON |
| Lỗi CORS | Đã đổi `Content-Type` sang `application/json` | Giữ `text/plain;charset=utf-8` |
| "Sai mật khẩu admin" | `TOKEN_ADMIN` khác mật khẩu đang nhập | Sửa trong Apps Script → deploy version mới |
| Mã QR hỏng lúc 0–7h sáng | Script chạy UTC | Giữ `TZ = 'Asia/Ho_Chi_Minh'` |
| Quét mã mà báo "Mã QR hết hạn" dù vừa tạo | Sheet đổi ô ngày sang kiểu Date, so sánh ngày trượt | Bản v1.2 đã tự chuẩn hoá + tự set cột ngày thành Văn bản thuần. Đang chạy bản cũ thì dán lại `apps-script.gs` rồi deploy version mới |
| Điện thoại khách quét không mở | QR chứa `localhost` / IP nội bộ | Điền link Vercel thật vào ô địa chỉ, tạo lại QR |
| Camera khách không mở | Trang chạy `http://` hoặc `file://` | Dùng `https://` (Vercel) hoặc `localhost` |
| Lịch sử trống dù vừa cắt | Pending chưa được xác nhận | Vào `admin.html` bấm **Xác nhận** |
| Lịch sử thiếu ngày cũ | Cột `ngay` bị Sheet đổi sang `15/12/2026` | Set cột `ngay` về **Plain text** |
| Sửa code mà web không đổi | Chưa deploy version mới | Deploy → Manage deployments → New version |
| Khách đã có điểm mà quét lại vẫn tạo yêu cầu mới | Bản cũ chỉ xét bảng `pending`, không xét `transactions` | Bản v7 đã lấy `transactions` làm nguồn đúng: trùng SĐT + hôm nay là báo "Hôm nay đã tích điểm rồi" kèm điểm hiện có |
| Khách báo "hôm nay bị từ chối" dù chưa ai từ chối | Có dòng pending cũ trong ngày với `trang_thai` lạ | Bản v7 xét **tất cả** dòng pending trong ngày, ưu tiên `da_xac_nhan` > `cho_xac_nhan` > `bi_tu_choi` |
| Link `/admin` trả 404 | `rewrites` trong `vercel.json` sai cú pháp | Mỗi đường một dòng, đừng dùng nhóm `(a|b)` kèm `/?` |
| Bật/tắt tự động xác nhận báo lỗi hoặc khách gửi vẫn nằm chờ duyệt | Chưa deploy version mới của Apps Script | Dán lại `apps-script.gs` → `setupSheets()` → Deploy → New version |
| Dữ liệu cũ lệch cột sau khi dán code mới | Bảng cũ chưa có cột `ngay_sinh` ở cuối | Chạy `setupSheets()` trong Apps Script (tự thêm cột cuối `users`/`pending`), rồi deploy version mới |
| Top người cắt nhiều nhất tháng không hiện trên trang khách | Backend chưa có `getTopThang` hoặc tháng chưa có lượt cắt nào | Dán lại `apps-script.gs` + deploy new version; tháng trống thì bảng tự ẩn |
| Khách báo không chọn được ngày sinh / báo không hợp lệ | Ngày tương lai, năm < 1900, hoặc ngày không có thật (31/04, 29/02 năm thường) | Ô ngày đã chặn `max` = hôm nay; nhập đúng ngày/tháng/năm sinh |
| Bấm khách trong tab Khách không thấy gì / modal không mở | Chưa tải xong `getUsers` hoặc dùng bản `admin.html` cũ | Tải lại trang; bản mới bấm vào **dòng** khách để mở lịch sử riêng |
| Tiến độ ưu đãi không hiện cạnh tên khách | Ưu đãi đang tắt, ngoài kỳ `uu_dai_tu..uu_dai_den`, hoặc chưa nhập mốc | Kiểm tra tab **Ưu đãi**, lưu lại cấu hình rồi mở lại tab **Khách** |
| Dán link vào Zalo / Facebook / Messenger không hiện ảnh | Thiếu thẻ `og:image`, bot xem trước bị `robots.txt` chặn, hoặc ảnh chưa đẩy lên host | Bản mới đã thêm `og:image` (`https://barbershopthanhviet.vercel.app/og-image.png`) vào 4 trang HTML + nới `robots.txt` cho bot xem trước; đẩy `og-image.png` lên host rồi thử lại link kèm `?v=2` (Zalo/Facebook cache preview cũ) |
| Đổi domain mà ảnh preview vẫn trỏ domain cũ | `og:image` đang ghi tuyệt đối theo domain Vercel | Sửa `og:image` / `twitter:image` trong `index.html`, `admin.html`, `lichsu.html`, `404.html` sang domain mới |
| Tab **Thành viên** báo không tìm thấy mã / voucher lỗi | Backend chưa deploy bản v1.4 | Dán lại `apps-script.gs` → `setupSheets()` → Deploy → New version |
| Không quét được QR thành viên | Trình duyệt chặn camera (không phải https / localhost) hoặc chưa cấp quyền | Nhập tay mã `TV…` hoặc SĐT vào ô tìm khách |
| Tab **Sao lưu** báo "Chưa bật" / không tự sao lưu | `setupSheets()` chưa chạy lại nên chưa có trigger | Chạy `setupSheets()` trong Apps Script (tạo trigger 2h sáng VN), rồi bấm **Sao lưu ngay** thử |
| Cài PWA không hiện nút "Cài đặt" | Trang mở `http://` hoặc trình duyệt không hỗ trợ | Dùng `https://` (Vercel); iOS: Safari → Chia sẻ → **Thêm vào màn hình chính** |
| Sửa code mà bản cài PWA vẫn bản cũ | Service worker cache `toc-vN` | Tăng `VERSION` trong `sw.js` (vd `toc-v2`), hoặc xoá dữ liệu trang |

---

## 12. Checklist sau khi deploy

- [ ] Đổi `TOKEN_ADMIN` thành mật khẩu thật
- [ ] Điền `API_URL` trong `api.js`
- [ ] Điền "Địa chỉ web khách" trong `admin.html` một lần
- [ ] **Nâng cấp từ bản cũ:** dán lại toàn bộ `apps-script.gs` → Run `setupSheets()` (tự thêm cột `ngay_sinh`/`ma_kh` cuối `users`, tạo tab `cau_hinh`/`vouchers` nếu thiếu, cài trigger sao lưu 2h sáng) → Deploy → Manage deployments → **New version** → rồi mới đẩy web mới lên
- [ ] Cột `date` (daily_qr), `ngay`/`gio` (pending, transactions) đã là **Văn bản thuần** — bản v1.2 tự set khi tạo tab; tab tạo từ bản cũ thì bôi đen cột → Định dạng → Số → Văn bản thuần. Cột `ngay_sinh` cũng nên để Văn bản thuần
- [ ] Test: tạo QR → phóng to → quét bằng điện thoại → nhập SĐT + Họ tên + Ngày sinh → xác nhận thông tin → gửi → chủ tiệm xác nhận → kiểm tra Sheet (pending có `ngay_sinh`, users có `ngay_sinh`)
- [ ] Test chặn mới: ngày sinh để trống / tương lai / 29-02 năm thường; tên 1 chữ; SĐT thiếu số → đều báo lỗi tại form, không qua màn xác nhận
- [ ] Test tự động xác nhận: bật ở tab **Hôm nay** → khách gửi là có điểm ngay (`tu_dong_xac_nhan='1'` trong `cau_hinh`); tắt → quay lại chờ duyệt
- [ ] Test `lichsu.html`: nhập đúng SĐT ra lịch, nhập SĐT lạ ra "chưa có lần cắt nào"
- [ ] Test `index.html` trang chính: top người cắt nhiều nhất tháng hiện top 10 (không có SĐT); `admin.html` tab **Khách**: bấm dòng khách ra modal lịch sử, tiến độ ưu đãi cạnh tên, thống kê tháng + chăm sóc khách (sinh nhật 30 ngày, >30 ngày chưa quay lại) đúng số
- [ ] Test chặn: quét lại cùng SĐT, quét token hôm qua, bấm từ chối rồi gửi lại
- [ ] Ảnh preview link: mở `https://barbershopthanhviet.vercel.app/og-image.png` thấy ảnh 1200×630; dán link (kèm `?v=2` nếu Zalo còn cache cũ) vào Zalo/Facebook phải hiện ảnh + tiêu đề; kiểm tra robot: `/robots.txt` chỉ chặn Googlebot/Bingbot/Cốc Cốc, bot xem trước link vẫn đọc được
- [ ] Test thành viên & voucher: `admin.html` tab **Thành viên** tìm khách theo SĐT / mã `TV…`, tặng voucher → khách mở `lichsu.html` thấy thẻ thành viên + QR + voucher → quét QR đó trên máy khác mở đúng `lichsu.html?ma=TV…` → admin bấm **Dùng** / **Huỷ** voucher
- [ ] Test sao lưu: tab **Sao lưu** thấy trigger "Bật", bấm **Sao lưu ngay** tạo file `SAO_LUU_TichDiem_…` trong Drive cùng thư mục Sheet; xoá trigger cũ nếu chạy `setupSheets()` nhiều lần (hàm tự xoá trước khi tạo)
- [ ] Test PWA: mở Vercel bằng Chrome/Edge → cài như app từ thanh địa chỉ → mở app lên trang chính; kiểm tra `/manifest.webmanifest` và `/sw.js` trả 200, cache giữ vỏ app khi offline
- [ ] Test nhớ SĐT: gửi điểm xong mở lại `index.html` → SĐT điền sẵn + lối tắt "Xem điểm & lịch sử" → bấm **Làm lại** vẫn giữ SĐT
