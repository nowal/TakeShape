import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  if (process.env.PRODUCT_ANALYTICS_ENABLED !== 'true') return new NextResponse(null, { status: 503 });
  if (request.headers.get('origin') !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  if (Number(request.headers.get('content-length') || 0) > 32768) return new NextResponse(null, { status: 413 });
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 32768) { await reader.cancel(); return new NextResponse(null, { status: 413 }); }
        chunks.push(value);
      }
    } catch { return new NextResponse(null, { status: 400 }); }
  }
  const body = Buffer.concat(chunks).toString('utf8');
  try {
    // Fixed server-side destination. No URL, recipient or privileged key from callers.
    const base = process.env.PRODUCT_ANALYTICS_PROCESSOR_URL || 'https://lidarai-processor.onrender.com';
    const token = request.headers.get('x-homeowner-token');
    const upstream = await fetch(new URL('/api/v1/analytics/events', base), { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Homeowner-Token': token } : {}) },
      body, signal: AbortSignal.timeout(10000), cache: 'no-store' });
    if (upstream.status !== 202) return new NextResponse(null, { status: [401, 409, 422, 429].includes(upstream.status) ? upstream.status : 503 });
    return NextResponse.json(await upstream.json(), { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch { return new NextResponse(null, { status: 503 }); }
}
