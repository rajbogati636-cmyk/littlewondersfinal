import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

type WidgetApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
type TurnstileWindow = Window & { turnstile?: WidgetApi };
const SITE_KEY = '0x4AAAAAAGtEAVWA6r11dIc2';
let loading: Promise<WidgetApi> | undefined;

export function isFormPreview(): boolean {
  return /^[a-z0-9-]+\.littlewondersfinal\.pages\.dev$/.test(window.location.hostname);
}

function loadWidget(): Promise<WidgetApi> {
  const win = window as TurnstileWindow;
  if (win.turnstile) return Promise.resolve(win.turnstile);
  if (!loading) {
    loading = new Promise<WidgetApi>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      const fail = () => { window.clearTimeout(timer); script.remove(); reject(new Error('Security check unavailable')); };
      const timer = window.setTimeout(fail, 15000);
      script.onload = () => {
        if (!win.turnstile) { fail(); return; }
        window.clearTimeout(timer);
        resolve(win.turnstile);
      };
      script.onerror = fail;
      document.head.appendChild(script);
    }).catch(error => { loading = undefined; throw error; });
  }
  return loading;
}

export type TurnstileHandle = { reset: () => void };

const TurnstileField = forwardRef<TurnstileHandle, { action: string; honeypot?: boolean }>(
  function TurnstileField({ action, honeypot = true }, ref) {
    const container = useRef<HTMLDivElement>(null);
    const widget = useRef<{ api: WidgetApi; id: string } | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [attempt, setAttempt] = useState(0);

    useImperativeHandle(ref, () => ({
      reset() {
        if (widget.current) { setStatus('loading'); widget.current.api.reset(widget.current.id); }
      },
    }), []);

    useEffect(() => {
      let active = true;
      void loadWidget().then(api => {
        if (!active || !container.current) return;
        const id = api.render(container.current, {
          sitekey: SITE_KEY,
          action,
          theme: 'light',
          size: 'flexible',
          'refresh-expired': 'auto',
          callback: () => { if (active) setStatus('ready'); },
          'expired-callback': () => { if (active) setStatus('loading'); },
          'error-callback': () => { if (active) setStatus('error'); },
        });
        widget.current = { api, id };
      }).catch(() => { if (active) setStatus('error'); });
      return () => {
        active = false;
        if (widget.current) {
          widget.current.api.remove(widget.current.id);
          widget.current = null;
        }
      };
    }, [action, attempt]);

    return <div style={{ margin: '16px 0', maxWidth: 380 }}>
      {honeypot && <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label>Leave this field blank<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>}
      {isFormPreview() && <p role="note" style={{ fontSize: '0.85rem' }}>Preview mode: submissions are validated but no emails are sent.</p>}
      <div ref={container} />
      {status === 'loading' && <p role="status" style={{ fontSize: '0.85rem' }}>Completing security verification…</p>}
      {status === 'error' && <p role="alert" style={{ fontSize: '0.85rem' }}>Security verification is unavailable. <button type="button" onClick={() => { setStatus('loading'); setAttempt(n => n + 1); }}>Retry verification</button></p>}
    </div>;
  }
);
export default TurnstileField;
