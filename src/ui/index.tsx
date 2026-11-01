// React wrappers over Lucent markup. They only add structure and ARIA; all styling is Lucent's.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ title, summary, actions, className, children, style }: {
  title?: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <section className={cx('lc-card', className)} style={style}>
      {(title || actions) && (
        <div className="lc-card__head">
          <div>
            {title && <h3 className="lc-card__title">{title}</h3>}
            {summary && <p className="lc-card__summary">{summary}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Floating glass group of icon tools (Toolbar pattern). */
export function ToolGroup({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="lc-glass lc-group" data-lc-adaptive role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Tool({ icon, label, onClick, pressed }: { icon: IconName; label: string; onClick?: () => void; pressed?: boolean }) {
  return (
    <button className="lc-tool" aria-label={label} title={label} onClick={onClick} aria-pressed={pressed}>
      <Icon name={icon} />
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, glass }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  glass?: boolean;
}) {
  return (
    <div className={cx('lc-segmented', glass && 'lc-glass')} role="group" aria-label={label} data-lc-adaptive={glass || undefined}>
      {options.map((o) => (
        <button key={o.value} className="lc-segment" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Delta({ dir, children, ctx }: { dir: 'up' | 'down' | 'flat'; children: ReactNode; ctx?: ReactNode }) {
  return (
    <span className={`lc-delta lc-delta--${dir}`}>
      <span aria-hidden="true">{dir === 'up' ? '▲' : dir === 'down' ? '▼' : '●'}</span>
      {children}
      {ctx && <span className="lc-delta__ctx"> {ctx}</span>}
    </span>
  );
}

/** Lucent sparkline: a single 2px line, scaled to the data but never to less than `minSpan`. */
export function Sparkline({ values, label, minSpan = 0 }: { values: number[]; label: string; minSpan?: number }) {
  if (values.length < 2) return <div className="ft-spark-empty" aria-hidden="true" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, minSpan) || 1;
  const min = (lo + hi) / 2 - span / 2;
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 240).toFixed(1)},${(32 - ((v - min) / span) * 28).toFixed(1)}`)
    .join(' ');
  return (
    <svg className="lc-chart lc-spark" viewBox="0 0 240 36" preserveAspectRatio="none" role="img" aria-label={label}>
      <path className="line s1" d={d} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatTile({ label, value, delta, spark, hero }: { label: string; value: ReactNode; delta?: ReactNode; spark?: ReactNode; hero?: boolean }) {
  return (
    <div className="lc-card ft-stat">
      <div className="lc-stat__label">{label}</div>
      <div className={cx('lc-stat__value', hero && 'lc-stat__value--hero')}>{value}</div>
      {delta}
      {spark}
    </div>
  );
}

export function Spinner() {
  return <span className="lc-spinner" aria-hidden="true" />;
}

/** A trigger button plus a large-glass menu that closes on outside click or Escape. */
export function MenuButton({ icon, label, children }: { icon: IconName; label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="ft-menu-anchor">
      <button className="lc-tool" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name={icon} />
      </button>
      {open && (
        <div className="lc-glass lc-glass--large lc-menu lc-materialize ft-menu" role="menu" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuCheck({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button className="lc-menu-item" role="menuitemcheckbox" aria-checked={checked} onClick={onSelect}>
      {children}
    </button>
  );
}

export { cx, Icon };
