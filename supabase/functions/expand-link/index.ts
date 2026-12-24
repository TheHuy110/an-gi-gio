// Mở rộng link rút gọn Google Maps: chỉ đọc địa chỉ chuyển hướng, không tải nội dung trang Google Maps.
// Triển khai với "Verify JWT" TẮT (trang web dùng khóa publishable).
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const SHORT = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/)[\w\-/?=&.%]+$/;
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    let { url } = await req.json();
    if (typeof url !== 'string' || url.length > 500 || !SHORT.test(url)) return reply({ error: 'bad url' }, 400);
    // Chỉ gọi tới tên miền link rút gọn; gặp địa chỉ khác thì dừng và trả về.
    for (let hop = 0; hop < 3 && SHORT.test(url); hop++) {
      const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
      await res.body?.cancel();
      const next = res.headers.get('location');
      if (!next) return reply({ error: 'no redirect' }, 502);
      url = new URL(next, url).href;
    }
    return reply({ url });
  } catch {
    return reply({ error: 'failed' }, 502);
  }
});
