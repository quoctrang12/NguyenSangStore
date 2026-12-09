# Tạp hoá Nguyên Sang – Web quản lý tiệm (dùng trên điện thoại)

Ứng dụng web một trang (SPA, React + Vite) để quản lý sản phẩm và tính tiền tại quầy.

## Chức năng

- **Sản phẩm**: thêm / sửa / xoá; mỗi sản phẩm có ảnh (chụp bằng camera hoặc chọn từ thư viện, tự nén nhỏ), tên, giá.
- **Tìm kiếm** theo tên, *không cần gõ dấu* (gõ `sua` ra “Sữa”, `duong` ra “Đường”).
- **Giỏ hàng / tính tiền**: bấm “Thêm” trên sản phẩm, chỉnh số lượng, xem tổng tiền, nhập tiền khách đưa (có nút gợi ý 50.000, 100.000…) → hiện **tiền thối**.
- **Sao lưu / khôi phục**: xuất toàn bộ sản phẩm (kèm ảnh) ra 1 file `.json`, nhập lại khi cần. Có chấm cam nhắc khi quá 7 ngày chưa sao lưu.
- **Đăng nhập**: chỉ tài khoản của bạn mới vào được.
- Có thể “Thêm vào Màn hình chính” để mở như một app.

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
supabase/schema.sql      Tạo bảng, phân quyền, kho ảnh
src/data/                Lớp lưu trữ: supabaseRepo (đám mây) / localRepo (trên máy)
src/state/               Trạng thái sản phẩm, giỏ hàng, thông báo
src/pages/               Các màn hình: Sản phẩm, Thêm/Sửa, Giỏ hàng, Cài đặt, Đăng nhập
src/lib/                 Định dạng tiền, nén ảnh, sao lưu
```
