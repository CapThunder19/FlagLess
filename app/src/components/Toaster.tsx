import { dismiss, toasts$ } from '../lib/toast';
import { useObservable } from '../hooks';
import { Icon } from './Icon';

export function Toaster() {
  const toasts = useObservable(toasts$, []);
  return (
    <div className="toaster" role="region" aria-label="Notifications">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
          <Icon name={t.kind === 'error' ? 'x' : t.kind === 'success' ? 'check' : 'bolt'} />
          <div>
            <strong>{t.title}</strong>
            {t.body && <p>{t.body}</p>}
          </div>
          <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
