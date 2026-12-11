// Deliberately no Customer.io keys or person identifiers in browser telemetry.
export const STORAGE_KEY = 'takeshape.product-activity.v1';
export const APP_STORE_HOSTS = new Set(['apps.apple.com', 'testflight.apple.com']);
export type ProductEvent = { id: string; name: string; occurred_at: string; properties: Record<string, string> };
export type ProductState = { subject_id: string; subject_secret: string; owner: string | null; consent: boolean | null; consent_at: string; events: ProductEvent[] };
export const freshState = (consent: boolean | null = null, consent_at = new Date().toISOString()): ProductState => ({
  subject_id: crypto.randomUUID(), subject_secret: crypto.randomUUID(), owner: null, consent, consent_at, events: [],
});
export function restoreState(raw: string | null): ProductState {
  try {
    const value = JSON.parse(raw || 'null') as ProductState;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!value || !uuid.test(value.subject_id) || !uuid.test(value.subject_secret) ||
        ![true, false, null].includes(value.consent) || !Number.isFinite(Date.parse(value.consent_at)) ||
        !Array.isArray(value.events) || (value.owner !== null && !uuid.test(value.owner))) return freshState();
    value.events = value.events.filter(event => uuid.test(event.id) &&
      ['download_page_viewed', 'scan_link_clicked', 'app_download_clicked'].includes(event.name) &&
      Number.isFinite(Date.parse(event.occurred_at)) && Date.now() - Date.parse(event.occurred_at) < 29 * 86400000 &&
      event.properties && Object.values(event.properties).every(item => typeof item === 'string' && /^[A-Za-z0-9_.-]{0,100}$/.test(item))).slice(-200);
    if (!value.consent) value.events = [];
    return value;
  } catch { return freshState(); }
}
export function campaignProperties(search: string) {
  const params = new URLSearchParams(search);
  const properties: Record<string, string> = { platform: 'web' };
  for (const key of ['source', 'utm_source', 'utm_medium', 'utm_campaign', 'campaign_id', 'action_id', 'provider_id', 'outreach_batch_id']) {
    const value = params.get(key) || (key === 'outreach_batch_id' ? params.get('batch') : null);
    if (value && /^[A-Za-z0-9_.-]{1,100}$/.test(value)) properties[key] = value;
  }
  return properties;
}
export function downloadDestination(href: string, base: string, testflightPath = process.env.NEXT_PUBLIC_TAKESHAPE_TESTFLIGHT_PATH): string | null {
  try {
    const url = new URL(href, base);
    if (url.protocol !== 'https:' || !APP_STORE_HOSTS.has(url.hostname)) return null;
    // Exclude unrelated App Store apps; no full URL/query is collected.
    if (url.hostname === 'apps.apple.com' && !/\/id6782416239\/?$/.test(url.pathname)) return null;
    if (url.hostname === 'testflight.apple.com' && (!testflightPath || url.pathname !== testflightPath)) return null;
    return url.hostname === 'testflight.apple.com' ? 'testflight' : 'app_store';
  } catch { return null; }
}
export function appendEvent(state: ProductState, event: ProductEvent, now = Date.now()): ProductState {
  if (!state.consent || state.events.some(item => item.id === event.id)) return state;
  return { ...state, events: [...state.events, event].filter(item => now - Date.parse(item.occurred_at) < 29 * 86400000).slice(-200) };
}
