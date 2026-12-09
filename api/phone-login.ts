/**
 * Đăng nhập bằng số điện thoại (không cần mật khẩu).
 *
 * App gửi { phone } -> hàm này kiểm tra số có trong bảng login_phones không.
 * Nếu có: tạo mã đăng nhập dùng 1 lần cho tài khoản của tiệm (LOGIN_EMAIL)
 * và trả về cho app; app đổi mã đó lấy phiên đăng nhập Supabase.
 *
 * Chống dò số: nhập sai quá nhiều lần thì bị khoá tạm 15 phút.
 * Biến môi trường cần có trên Vercel: SUPABASE_SECRET_KEY (khoá bí mật của Supabase).
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAIL_PER_IP = 8; // mỗi máy được nhập sai 8 lần / 15 phút
const MAX_FAIL_TOTAL = 60; // tổng số lần sai của mọi máy / 15 phút

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** "+84 912 345 678", "0912.345.678" -> "0912345678" */
export function normalizePhone(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}

export async function POST(request: Request) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const email = process.env.LOGIN_EMAIL || 'admin@nguyensang.store';
  if (!url || !key) return json({ error: 'Máy chủ chưa cấu hình đăng nhập bằng số điện thoại' }, 500);

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  const rest = (path: string, init?: RequestInit) =>
    fetch(`${url}/rest/v1/${path}`, {
      ...init,
      headers: { ...headers, ...init?.headers },
    });

  let phone = '';
  try {
    phone = normalizePhone(String(((await request.json()) as { phone?: unknown }).phone ?? ''));
  } catch {
    /* body sai -> coi như số rỗng */
  }
  if (!/^0\d{9}$/.test(phone)) return json({ error: 'Số điện thoại không hợp lệ (cần 10 số, VD: 0912345678)' }, 400);

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  // Đếm số lần sai gần đây (theo máy và tổng)
  const countFails = async (filter: string) => {
    const r = await rest(`login_attempts?select=id&ok=eq.false&created_at=gte.${encodeURIComponent(since)}${filter}`, {
      method: 'HEAD',
      headers: { Prefer: 'count=exact', Range: '0-0' },
    });
    return Number(r.headers.get('content-range')?.split('/')[1] ?? 0);
  };
  const [ipFails, allFails] = await Promise.all([countFails(`&ip=eq.${encodeURIComponent(ip)}`), countFails('')]);
  if (ipFails >= MAX_FAIL_PER_IP || allFails >= MAX_FAIL_TOTAL) {
    return json({ error: 'Nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' }, 429);
  }

  const log = (ok: boolean, name: string | null) =>
    rest('login_attempts', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ ip, phone, name, ok }),
    });

  const found = await rest(`login_phones?select=name&phone=eq.${phone}&limit=1`);
  if (!found.ok) return json({ error: 'Chưa tạo bảng login_phones (chạy lại supabase/schema.sql)' }, 500);
  const rows = (await found.json()) as { name: string | null }[];
  if (!rows.length) {
    await log(false, null);
    return json({ error: 'Số điện thoại này chưa được cho phép vào' }, 403);
  }

  // Tạo mã đăng nhập dùng 1 lần (không gửi email)
  const link = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'magiclink', email }),
  });
  const data = (await link.json().catch(() => ({}))) as {
    hashed_token?: string;
    properties?: { hashed_token?: string };
    msg?: string;
  };
  const token = data.hashed_token ?? data.properties?.hashed_token;
  if (!link.ok || !token) return json({ error: 'Không tạo được phiên đăng nhập: ' + (data.msg ?? link.status) }, 500);

  await log(true, rows[0].name);
  return json({ token_hash: token, name: rows[0].name });
}
