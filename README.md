# Tạp hoá Nguyên Sang – Web quản lý tiệm (dùng trên điện thoại)

Ứng dụng web một trang (SPA, React + Vite) để quản lý sản phẩm và tính tiền tại quầy.

## Chức năng

**Bán hàng**
- Danh sách sản phẩm dạng **lưới** hoặc **danh sách gọn**; **lọc theo nhóm hàng**, lọc **sắp hết**; **sắp xếp** theo tên, bán chạy, giá, mới thêm.
- **Tìm kiếm** theo tên *không cần gõ dấu*, theo **mã vạch**, hoặc **bằng giọng nói** (nút micro).
- **Quét mã vạch bằng camera** để thêm vào giỏ liên tục, có **tiếng bíp** (mã chưa có thì kêu 2 tiếng trầm và cho thêm sản phẩm mới với mã đó).
- **Nút −/+ ngay trên thẻ** sản phẩm và **thanh tổng tiền** luôn hiện ở trang bán hàng.
- **Bán theo đơn vị**: lẻ (gói) / lốc / thùng với giá riêng; tồn kho trừ đúng số gói.
- **Nhiều giỏ cùng lúc** (Khách 1, Khách 2…) khi đông khách.
- **Sửa giá tạm** cho 1 món (bấm vào giá trong giỏ).
- Thanh toán **tiền mặt** (gợi ý tiền khách đưa, tính tiền thối), **chuyển khoản** (mã **VietQR** có sẵn số tiền – app ngân hàng nào cũng quét được), hoặc **ghi nợ**.
- **Gửi hoá đơn dạng ảnh** qua Zalo/Messenger.

**Quản lý**
- Sản phẩm: ảnh, tên, giá, đơn vị, mã vạch, nhóm hàng, **giá nhập** (tự tính lãi), **tồn kho** + ngưỡng báo sắp hết, nút **nhập thêm hàng**.
- **Sổ nợ**: danh sách khách đang nợ, ghi nợ/khách trả, lịch sử, gọi điện nhanh.
- **Báo cáo**: doanh thu, tiền lãi, số đơn theo hôm nay / hôm qua / 7 ngày / 30 ngày / tháng; biểu đồ theo giờ/ngày; món bán chạy; danh sách cần nhập hàng; xem/xoá từng đơn (xoá đơn thì cộng lại kho).
- **Nhập sản phẩm hàng loạt từ Excel (.xlsx) hoặc CSV**, tải file mẫu, xuất danh sách.
- **Sao lưu / khôi phục** toàn bộ (sản phẩm kèm ảnh, đơn hàng, sổ nợ, cài đặt) ra 1 file `.json`.

**Tiện ích**
- **Dùng khi mất mạng**: vẫn xem sản phẩm và bán hàng; đơn được giữ lại và tự đồng bộ khi có mạng.
- **Cỡ chữ** Vừa / Lớn / Rất lớn; giao diện **Sáng / Tối / Theo máy**.
- Có thể “Thêm vào Màn hình chính” để mở như một app.
- **Đăng nhập bằng số điện thoại**: chỉ cần nhập một số trong danh sách (sửa ở *Cài đặt → Số điện thoại được vào*). Nhập sai nhiều lần sẽ bị khoá 15 phút. Vẫn đăng nhập được bằng email & mật khẩu.

## Dữ liệu lưu ở đâu?

| Chế độ | Khi nào | Ghi chú |
|---|---|---|
| **Supabase** (khuyên dùng) | Đã khai báo `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` | Dùng chung mọi thiết bị, bắt đăng nhập |
| **Trên máy** | Chưa khai báo 2 biến trên | Lưu trong trình duyệt, đổi máy/xoá dữ liệu trình duyệt là mất |

### Chống mất dữ liệu trên Supabase gói Free

Supabase gói Free sẽ **tạm dừng** dự án nếu 7 ngày liền không có hoạt động. Dữ liệu chưa bị xoá ngay
và còn khôi phục được trong 90 ngày, nhưng gói Free **không có sao lưu tự động**. App này có 2 lớp bảo vệ:

1. **Tự “đánh thức” mỗi ngày**: `vercel.json` khai báo một Vercel Cron gọi `/api/keep-alive` mỗi ngày
   lúc 03:17 (giờ UTC). Hàm này truy vấn bảng `products` nên dự án luôn có hoạt động, không bị tạm dừng.
2. **Sao lưu ra file**: vào *Cài đặt → Sao lưu ngay*, lưu file vào Google Drive / Zalo / Tệp.
   Nên làm mỗi tuần. File này tự chứa cả ảnh nên khôi phục được kể cả khi tạo dự án Supabase mới.

## Cài đặt từng bước

### 1. Tạo Supabase (miễn phí)

1. Vào <https://supabase.com> → đăng ký → **New project** (Region nên chọn Singapore).
2. Vào **SQL Editor** → **New query** → dán toàn bộ nội dung file [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   *(Khi nâng cấp app có thêm bảng/cột mới, chạy lại file này – an toàn, không mất dữ liệu.)*
3. Tạo tài khoản đăng nhập cho bạn: **Authentication → Users → Add user → Create new user**,
   nhập email + mật khẩu, tick **Auto Confirm User**.
4. Tắt đăng ký tự do để người khác không tạo được tài khoản:
   **Authentication → Sign In / Providers** → tắt **Allow new users to sign up**.
5. Lấy khoá: **Project Settings → API Keys** (hoặc **Data API**):
   - `Project URL` → dùng cho `VITE_SUPABASE_URL`
   - `anon` / `publishable` key → dùng cho `VITE_SUPABASE_ANON_KEY`
   *(Không dùng `service_role` / `secret` key.)*

### 2. Deploy lên Vercel

1. Vào <https://vercel.com> → **Add New → Project** → chọn repo này trên GitHub.
2. Framework: **Vite** (tự nhận). Build command `npm run build`, Output `dist`.
3. Mở **Environment Variables**, thêm:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon / publishable key
   - `SUPABASE_SECRET_KEY` = secret key (Supabase → Project Settings → API Keys) – dùng cho đăng nhập bằng số điện thoại, **không** đặt tên bắt đầu bằng `VITE_`
   - (tuỳ chọn) `LOGIN_EMAIL` = email tài khoản Supabase mà số điện thoại sẽ vào (mặc định `admin@nguyensang.store`)
   - (tuỳ chọn) `CRON_SECRET` = một chuỗi ngẫu nhiên bất kỳ, để chỉ Vercel Cron gọi được `/api/keep-alive`
4. **Deploy**. Vercel tự đăng ký Cron từ `vercel.json` (xem ở tab **Settings → Cron Jobs**).
5. Mở link trên điện thoại → đăng nhập → (Safari: Chia sẻ → *Thêm vào MH chính*; Chrome: ⋮ → *Thêm vào màn hình chính*).

> Nếu sửa biến môi trường sau khi deploy, cần **Redeploy** để có hiệu lực.

### 3. Chạy trên máy tính (để phát triển)

```bash
npm install
cp .env.example .env.local   # điền 2 biến Supabase, hoặc để trống để lưu trên máy
npm run dev                  # mở link hiện ra; điện thoại cùng Wi-Fi mở bằng địa chỉ "Network"
```

## Cấu trúc mã

```
api/keep-alive.ts        Hàm Vercel chạy hằng ngày giữ Supabase hoạt động
supabase/schema.sql      Tạo bảng, phân quyền, kho ảnh, hàm ghi đơn (chạy lại được nhiều lần)
src/data/                Lớp lưu trữ: Supabase (đám mây) / IndexedDB (trên máy) / hàng đợi khi mất mạng
src/state/               Sản phẩm, nhiều giỏ hàng, sổ nợ, cài đặt, đồng bộ
src/pages/               Bán hàng, Thêm/Sửa SP, Giỏ hàng, Sổ nợ, Báo cáo, Đơn hàng, Cài đặt, Đăng nhập
src/lib/                 Tiền tệ, nén ảnh, VietQR, hoá đơn ảnh, Excel, giọng nói, sao lưu
src/components/          Thanh điều hướng, máy quét mã vạch, biểu đồ, bảng trượt…
public/sw.js             Service worker cho chế độ mất mạng
```
