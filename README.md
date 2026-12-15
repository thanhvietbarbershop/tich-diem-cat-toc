# Tích điểm cắt tóc bằng QR — v1.1

Web tích điểm cho tiệm cắt tóc. Khách quét QR sau khi cắt → nhập SĐT + Tên → chủ tiệm bấm xác nhận → cộng 1 điểm.
Khách xem lại **lịch sử cắt tóc** (ngày, thứ, giờ) trên web bất cứ lúc nào.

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
├── vercel.json           ← cấu hình cache khi deploy Vercel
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
| `admin.html` | chủ tiệm | Tạo QR hôm nay, phóng to cho khách quét, duyệt pending, xem khách & điểm |
| `index.html` | khách (mở từ mã QR) | Nhập SĐT + Tên để xin 1 điểm |
| `lichsu.html` | khách | Nhập SĐT → xem tổng điểm, lịch tháng, từng lần cắt (ngày + thứ + giờ) |

`index.html` cũng có nút **Xem lịch sử cắt của tôi** ngay sau khi gửi yêu cầu thành công.

---

## 3. Mô hình hoạt động

```
Chủ tiệm (admin.html)                    Khách (index.html)
────────────────────                    ──────────────────
Bấm "Tạo mã QR hôm nay"  ── token ──►   Quét QR trên màn hình chủ tiệm
        ↓                                    ↓
  Bấm "Phóng to QR"                   Điện thoại mở ...?token=xxx
  đưa màn hình cho khách                     ↓
                                   Nhập SĐT + Tên → taoPending
                                             ↓
                                  pending = cho_xac_nhan
                                             ↓
Xem danh sách chờ  ◄─────────────────────────┘
        ↓
Xác nhận → +1 điểm → ghi transactions
Từ chối  → pending = tu_choi
                     ↓
        Khách mở lichsu.html → thấy đúng ngày giờ vừa cắt
```

- Mỗi ngày chủ tiệm tạo 1 token riêng (8 ký tự). Token hết hạn theo ngày.
- Mỗi SĐT chỉ tạo được 1 yêu cầu/ngày.
- **Chốt chặn cuối: chủ tiệm xác nhận. Không xác nhận → không có điểm.**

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

---

## 4. Chạy thử ngay (chế độ DEMO)

`api.js` để trống `API_URL` → web tự chạy DEMO, dữ liệu nằm trong `localStorage`.

1. Mở `admin.html` → mật khẩu: **demo**
2. Bấm **Tạo mã QR hôm nay** → bấm **Phóng to QR**
3. Tab khác mở `index.html?token=<8 ký tự trên admin>` → nhập SĐT + Tên
4. Quay lại `admin.html` → **Xác nhận** → điểm vào bảng khách
5. Mở `lichsu.html` → nhập đúng SĐT vừa dùng → thấy ngày giờ vừa cắt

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
   → Sheet tự có 4 tab: `users`, `daily_qr`, `pending`, `transactions`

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

`vercel.json` (chỉ Vercel đọc) đặt cache: thư viện QR cache 7 ngày, HTML và `api.js` không cache — sửa code là thấy ngay. GitHub Pages bỏ qua file này, không ảnh hưởng.

---

## 7. Database (4 tab, dòng 1 là tiêu đề)

**users**

| sdt | ten | diem_tong | ngay_dang_ky |
|---|---|---|---|

**daily_qr**

| token | date | active |
|---|---|---|

`active` = `active` (còn dùng) · `het_han` (ngày cũ, tự tắt khi tạo mã mới)

**pending**

| id | sdt | ten | token | ngay | gio | trang_thai |
|---|---|---|---|---|---|---|

`trang_thai`: `cho_xac_nhan` · `da_xac_nhan` · `tu_choi`

**transactions**

| sdt | ten | diem | ngay | gio | token | pending_id |
|---|---|---|---|---|---|---|

Trang `lichsu.html` đọc thẳng từ `transactions` — nên lịch sử **chỉ hiện những lần đã được chủ tiệm xác nhận**, không hiện pending.

---

## 8. API (POST JSON `{action, ...data}`)

| action | body | quyền | trả về |
|---|---|---|---|
| `taoQR` | `adminToken` | admin | `{ok, token}` |
| `taoPending` | `token, sdt, ten` | — | `{ok, msg, id}` |
| `xacNhan` | `adminToken, id` | admin | `{ok, msg}` |
| `tuChoi` | `adminToken, id` | admin | `{ok, msg}` |
| `getPending` | `adminToken` | admin | `{ok, data:[{id,sdt,ten,ngay,gio}]}` |
| `getUsers` | `adminToken` | admin | `{ok, data:[[sdt,ten,diem_tong,ngay_dang_ky]]}` |
| `getQRHomNay` | — | — | `{ok, token}` |
| `getTransactions` | `adminToken` | admin | `{ok, data:[[sdt,ten,diem,ngay,gio,token,pending_id]]}` |
| `getLichSu` | `sdt` | công khai | `{ok, data:{ten, diem_tong, so_lan, lan_cuoi, lich_su:[{ngay,gio}]}}` |

`getUsers` và `getTransactions` trả **mảng các mảng** đúng như tài liệu — `admin.html` đọc theo chỉ số `[0]..[6]`.

Frontend gửi `Content-Type: text/plain;charset=utf-8` để trình duyệt không chạy CORS preflight — Apps Script không trả lời `OPTIONS`, đổi sang `application/json` là web lỗi CORS ngay.

---

## 9. Bảo mật

- Không share Google Sheet công khai, chỉ cấp quyền cho tài khoản chủ tiệm.
- `TOKEN_ADMIN` đặt mật khẩu mạnh, chỉ nằm trong Apps Script — `api.js` không chứa.
- Mật khẩu admin lưu `localStorage` máy chủ tiệm → dùng máy chung nhớ bấm **Đăng xuất**.
- URL Apps Script coi như công khai: người biết URL gọi được `taoPending` (tạo rác), nhưng **không cộng được điểm** vì mọi action ghi đều cần `adminToken`.
- `getLichSu` là action công khai, chỉ cần đúng SĐT là xem được lịch sử của số đó. Ai biết SĐT của khách thì xem được — chấp nhận được với thẻ tích điểm, nhưng đừng coi đây là dữ liệu riêng tư tuyệt đối.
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

---

## 12. Checklist sau khi deploy

- [ ] Đổi `TOKEN_ADMIN` thành mật khẩu thật
- [ ] Điền `API_URL` trong `api.js`
- [ ] Điền "Địa chỉ web khách" trong `admin.html` một lần
- [ ] Cột `date` (daily_qr), `ngay`/`gio` (pending, transactions) đã là **Văn bản thuần** — bản v1.2 tự set khi tạo tab; tab tạo từ bản cũ thì bôi đen cột → Định dạng → Số → Văn bản thuần
- [ ] Test: tạo QR → phóng to → quét bằng điện thoại → nhập → xác nhận → kiểm tra Sheet
- [ ] Test `lichsu.html`: nhập đúng SĐT ra lịch, nhập SĐT lạ ra "chưa có lần cắt nào"
- [ ] Test chặn: quét lại cùng SĐT, quét token hôm qua, bấm từ chối rồi gửi lại
