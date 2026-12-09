/**
 * Vercel Cron gọi hàm này mỗi ngày (xem vercel.json) để Supabase gói Free
 * luôn có hoạt động -> không bị tạm dừng (pause) sau 7 ngày.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return Response.json({ ok: false, reason: 'Chưa cấu hình Supabase' });
  }

  const res = await fetch(`${url}/rest/v1/products?select=id&limit=1`, {
    // Chỉ gửi apikey: hợp với cả anon key (cũ) lẫn publishable key (mới)
    headers: { apikey: key },
  });
  return Response.json({ ok: res.ok, status: res.status, at: new Date().toISOString() }, { status: res.ok ? 200 : 502 });
}
