'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { takeshapeAppSupabaseBrowser, hasTakeShapeAppSupabaseBrowserEnv } from '@/lib/supabase/takeshape-app-browser';
import { STORAGE_KEY, freshState, restoreState, appendEvent, campaignProperties, downloadDestination } from '@/lib/customerio/product-events';

export function ProductActivity() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [changeConsent, setChangeConsent] = useState<((value: boolean) => void) | null>(null);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_PRODUCT_ANALYTICS_ENABLED !== 'true') return;
    let state = freshState();
    try { state = restoreState(localStorage.getItem(STORAGE_KEY)); } catch { /* private browsing */ }
    const optedOut = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true || navigator.doNotTrack === '1';
    if (optedOut) { state.consent = false; state.consent_at = new Date().toISOString(); state.events = []; }
    let stopped = false, sending = false, viewed = false, failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const persist = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* still usable without storage */ } };
    const schedule = (delay = 1000) => { clearTimeout(timer); timer = setTimeout(() => void flush(), delay); };
    const flush = async () => {
      if (stopped || sending || state.consent === null || !navigator.onLine) return;
      sending = true;
      const subject = state.subject_id;
      try {
        const session = hasTakeShapeAppSupabaseBrowserEnv() ? (await takeshapeAppSupabaseBrowser.auth.getSession()).data.session : null;
        const owner = session?.user.id || null;
        if (state.owner && state.owner !== owner) state = freshState(state.consent, state.consent_at);
        state.owner = owner;
        persist();
        const batch = { subject_id: state.subject_id, subject_secret: state.subject_secret, consent: state.consent, consent_at: state.consent_at, events: state.events.slice(0, 50) };
        while (batch.events.length > 1 && JSON.stringify(batch).length > 30000) batch.events.pop();
        const response = await fetch('/api/product-activity', { method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', ...(session ? { 'X-Homeowner-Token': session.access_token } : {}) }, body: JSON.stringify(batch) });
        if (response.status === 409) { state = freshState(state.consent, state.consent_at); persist(); schedule(); return; }
        if (!response.ok) throw new Error('Deferred');
        const receipt = await response.json() as { accepted: string[] };
        if (stopped || subject !== state.subject_id) return;
        const sent = new Set(batch.events.map(event => event.id));
        const accepted = new Set(receipt.accepted.filter(id => sent.has(id)));
        state.events = state.events.filter(event => !accepted.has(event.id));
        persist(); failures = 0;
        if (state.events.length) schedule();
      } catch { failures = Math.min(failures + 1, 8); schedule(Math.min(1800000, 5000 * 2 ** failures)); }
      finally { sending = false; }
    };
    const track = (name: string, extra: Record<string, string> = {}) => {
      state = appendEvent(state, { id: crypto.randomUUID(), name, occurred_at: new Date().toISOString(), properties: { ...campaignProperties(location.search), ...extra } });
      persist(); schedule();
    };
    const recordPage = () => {
      if (!viewed && state.consent && Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).some(a => downloadDestination(a.href, location.href))) {
        viewed = true; track('download_page_viewed');
        if (new URLSearchParams(location.search).get('source') === 'customerio') track('scan_link_clicked');
      }
    };
    const choose = (value: boolean) => {
      state.consent = value && !optedOut;
      state.consent_at = new Date().toISOString();
      if (!state.consent) state.events = [];
      setConsent(state.consent); persist(); recordPage(); schedule();
      if (!state.consent) { sending = false; void flush(); }
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest<HTMLAnchorElement>('a[href]');
      const destination = anchor && downloadDestination(anchor.href, location.href);
      if (destination && state.consent) { track('app_download_clicked', { destination }); void flush(); }
      // Never preventDefault, delay navigation, or relabel a click as an install.
    };
    const online = () => schedule();
    const visibility = () => { if (document.visibilityState === 'hidden') void flush(); };
    const observer = new MutationObserver(recordPage); observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', click); document.addEventListener('visibilitychange', visibility); window.addEventListener('online', online);
    const authListener = hasTakeShapeAppSupabaseBrowserEnv() ? takeshapeAppSupabaseBrowser.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { state = freshState(state.consent, state.consent_at); persist(); }
      schedule();
    }).data.subscription : null;
    setConsent(state.consent); setReady(true); setChangeConsent(() => choose); recordPage(); schedule();
    return () => { stopped = true; clearTimeout(timer); observer.disconnect(); authListener?.unsubscribe(); document.removeEventListener('click', click); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('online', online); };
  }, [pathname]);
  if (!ready) return null;
  return <aside aria-label="Product activity preference" style={{ position: 'fixed', bottom: 12, left: 12, maxWidth: 360, padding: 12, background: '#fff', color: '#222', border: '1px solid #ddd', borderRadius: 10, zIndex: 40, fontSize: 13 }}>
    {consent === null ? <><p>Help improve TakeShape by sharing page visits and download-button clicks with TakeShape and Customer.io. No chat text, scans or addresses.</p><button onClick={() => changeConsent?.(true)}>Allow product activity</button>{' · '}<button onClick={() => changeConsent?.(false)}>No thanks</button></> :
      <label><input type="checkbox" checked={consent} onChange={e => changeConsent?.(e.target.checked)} /> Share product activity</label>}
  </aside>;
}
