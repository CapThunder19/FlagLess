import type { ReactNode } from 'react';

/** A terminal window: title bar with traffic lights + body. */
export function Term({
  title,
  right,
  children,
  className = '',
  tone,
}: {
  title: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: 'ok' | 'warn' | 'bad';
}) {
  return (
    <section className={`term ${tone ? `tone-${tone}` : ''} ${className}`}>
      <header className="term-bar">
        <span className="lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="term-title">{title}</span>
        {right && <span className="term-right">{right}</span>}
      </header>
      <div className="term-body">{children}</div>
    </section>
  );
}

/** `key ······ value` row. */
export function Kv({ k, v, tone }: { k: ReactNode; v: ReactNode; tone?: 'ok' | 'warn' | 'bad' | 'dim' }) {
  return (
    <div className={`kv ${tone ?? ''}`}>
      <span className="kv-k">{k}</span>
      <span className="kv-dots" aria-hidden="true" />
      <span className="kv-v">{v}</span>
    </div>
  );
}
