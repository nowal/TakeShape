import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../../app/api/product-activity/route';

async function main() {
  const request = (body: string, origin = 'https://web.test') => new NextRequest('https://web.test/api/product-activity', {
    method: 'POST', headers: { origin, 'X-Homeowner-Token': 'test-proof' }, body,
  });
  const previousFetch = globalThis.fetch;
  process.env.PRODUCT_ANALYTICS_ENABLED = 'false';
  assert.equal((await POST(request('{}'))).status, 503);
  process.env.PRODUCT_ANALYTICS_ENABLED = 'true';
  assert.equal((await POST(request('{}', 'https://other.test'))).status, 403);
  assert.equal((await POST(request('x'.repeat(32769)))).status, 413);
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), 'https://lidarai-processor.onrender.com/api/v1/analytics/events');
      assert.deepEqual(init?.headers, { 'Content-Type': 'application/json', 'X-Homeowner-Token': 'test-proof' });
      return new Response('{"accepted":["test-id"]}', { status: 202 });
    };
    const response = await POST(request('{}'));
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { accepted: ['test-id'] });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    globalThis.fetch = async () => new Response(null, { status: 502 });
    assert.equal((await POST(request('{}'))).status, 503);
  } finally { globalThis.fetch = previousFetch; }
  console.log('PASS: disabled collector, same-origin guard, streamed body limit, fixed destination, scoped authentication, receipt and retry responses');
}
void main();
