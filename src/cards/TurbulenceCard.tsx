// Turbulence for the rest of the flight: the chance, how strong, when, and why.
import { useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import type { Severity, TurbulenceForecast, TurbulenceSegment } from '@shared/types';
import { fmtClock, fmtDuration, pct } from '../lib/format';
import { SEVERITY_LABEL } from '../map/layers';
import { Spinner } from '../ui';

const RANK: Record<Severity, number> = { none: 0, light: 1, moderate: 2, severe: 3 };
const EDR_MAX = 0.5;
const BANDS: { sev: Severity; from: number; to: number }[] = [
  { sev: 'light', from: 0.1, to: 0.2 },
  { sev: 'moderate', from: 0.2, to: 0.45 },
  { sev: 'severe', from: 0.45, to: EDR_MAX },
];

interface Stretch {
  from: TurbulenceSegment;
  to: TurbulenceSegment;
  severity: Severity;
  pLight: number;
  pModerate: number;
  driver?: string;
  fl: number;
}

/** Group neighbouring segments where bumps are likely into stretches people can read. */
function stretches(t: TurbulenceForecast): Stretch[] {
  const out: Stretch[] = [];
  let cur: Stretch | null = null;
  for (const s of t.segments) {
    const notable = s.pLight >= 0.3 || RANK[s.severity] >= 1;
    if (!notable) {
      cur = null;
      continue;
    }
    if (!cur) {
      cur = { from: s, to: s, severity: s.severity, pLight: s.pLight, pModerate: s.pModerate, driver: s.drivers[0], fl: s.flightLevel };
      out.push(cur);
    } else {
      cur.to = s;
      if (RANK[s.severity] > RANK[cur.severity]) cur.severity = s.severity;
      if (s.pLight > cur.pLight) cur.pLight = s.pLight;
      if (s.pModerate > cur.pModerate) {
        cur.pModerate = s.pModerate;
        cur.driver = s.drivers[0] ?? cur.driver;
        cur.fl = s.flightLevel;
      }
    }
  }
  return out.sort((a, b) => b.pModerate + b.pLight - (a.pModerate + a.pLight)).slice(0, 4).sort((a, b) => a.from.index - b.from.index);
}

function Profile({ t }: { t: TurbulenceForecast }) {
  const segs = t.segments;
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const W = 640, H = 210, x0 = 8, x1 = 560, y0 = 12, y1 = 180;
  const maxMin = Math.max(10, segs[segs.length - 1].minutesFromNow);
  const x = scaleLinear().domain([Math.max(0, segs[0].minutesFromNow), maxMin]).range([x0, x1]);
  const y = scaleLinear().domain([0, EDR_MAX]).range([y1, y0]).clamp(true);
  const lineD = line<TurbulenceSegment>().x((s) => x(s.minutesFromNow)).y((s) => y(s.edr)).curve(curveMonotoneX)(segs) ?? '';
  const areaD = area<TurbulenceSegment>().x((s) => x(s.minutesFromNow)).y0(y1).y1((s) => y(s.edr)).curve(curveMonotoneX)(segs) ?? '';
  // Keep tick labels clear of the "Now" and "Landing" labels at either end.
  const ticks = x.ticks(5).filter((m) => x(m) - x0 > 56 && x1 - x(m) > 80);
  const worst = t.overall.worstSegment != null ? segs[t.overall.worstSegment] : null;
  const h = hover != null ? segs[hover] : null;
  const summary = `Turbulence intensity along the rest of the route. ${worst ? `Strongest: ${SEVERITY_LABEL[worst.severity]} in ${worst.minutesFromNow} minutes at FL${worst.flightLevel}.` : 'Smooth throughout.'}`;

  const onMove = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    segs.forEach((s, i) => Math.abs(x(s.minutesFromNow) - mx) < Math.abs(x(segs[best].minutesFromNow) - mx) && (best = i));
    setHover(best);
  };

  return (
    <div className="lc-chart-wrap">
      <svg ref={svg} className="lc-chart ft-turb-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {BANDS.map((b) => (
          <g key={b.sev}>
            <rect className={`ft-band ft-band--${b.sev}`} x={x0} width={x1 - x0} y={y(b.to)} height={y(b.from) - y(b.to)} />
            <text className="axis" x={x1 + 8} y={(y(b.from) + y(b.to)) / 2 + 4}>{SEVERITY_LABEL[b.sev]}</text>
          </g>
        ))}
        <text className="axis" x={x1 + 8} y={(y(0) + y(0.1)) / 2 + 4}>Smooth</text>
        {[0.1, 0.2, 0.45].map((v) => <line key={v} className="grid" x1={x0} x2={x1} y1={y(v)} y2={y(v)} />)}
        <line className="grid" x1={x0} x2={x1} y1={y1} y2={y1} />
        <path className="wash" d={areaD} />
        <path className="line s1" d={lineD} />
        {worst && worst.severity !== 'none' && (
          <g>
            <circle className="dot f1" cx={x(worst.minutesFromNow)} cy={y(worst.edr)} r={5} />
            <text className="label" x={Math.min(x1 - 60, x(worst.minutesFromNow) + 8)} y={y(worst.edr) - 10}>
              {SEVERITY_LABEL[worst.severity]} · FL{worst.flightLevel}
            </text>
          </g>
        )}
        <text className="axis" x={x0} y={H - 4}>Now</text>
        {ticks.map((m) => (
          <text key={m} className="axis" x={x(m)} y={H - 4} textAnchor="middle">+{fmtDuration(m * 60_000)}</text>
        ))}
        <text className="axis" x={x1} y={H - 4} textAnchor="end">Landing</text>
        {h && <line className="crosshair on" x1={x(h.minutesFromNow)} x2={x(h.minutesFromNow)} y1={y0} y2={y1} />}
      </svg>
      {h && (
        <div className="lc-tooltip" style={{ left: `min(calc(${(x(h.minutesFromNow) / W) * 100}% + 12px), calc(100% - 260px))`, top: 8 }}>
          <b>{h.minutesFromNow <= 2 ? 'Now' : `In ${fmtDuration(h.minutesFromNow * 60_000)}`} · {fmtClock(h.eta)}</b>
          <br />
          FL{h.flightLevel} · {h.phase} · {SEVERITY_LABEL[h.severity]}
          <br />
          <span className="lc-secondary">Light or worse {pct(h.pLight)} · Moderate or worse {pct(h.pModerate)}</span>
          {h.drivers[0] && (
            <>
              <br />
              <span className="lc-secondary">{h.drivers[0]}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function TurbulenceCard({ t, loading, error }: { t?: TurbulenceForecast; loading: boolean; error?: string }) {
  const list = useMemo(() => (t ? stretches(t) : []), [t]);
  if (!t) {
    return (
      <section className="lc-card ft-turb" aria-label="Turbulence forecast">
        <h3 className="lc-card__title">Turbulence forecast</h3>
        <p className="lc-card__summary">
          {loading ? (
            <>
              <Spinner /> Reading winds, shear and storms along the route…
            </>
          ) : (
            error ?? 'No forecast for this flight.'
          )}
        </p>
      </section>
    );
  }
  const o = t.overall;
  const likely: Severity = o.pModerate >= 0.35 ? 'moderate' : o.pLight >= 0.5 ? 'light' : 'none';
  return (
    <section className="lc-card ft-turb" aria-label="Turbulence forecast">
      <div className="lc-card__head">
        <div>
          <h3 className="lc-card__title">Turbulence forecast</h3>
          <p className="lc-card__summary">{o.summary}</p>
        </div>
      </div>
      <div className="ft-turb__body">
        <div className="ft-turb__headline">
          <div className="lc-stat__label">Chance of turbulence</div>
          <div className="lc-stat__value">{pct(o.pLight)}</div>
          <div className="ft-turb__strength">
            Most likely: <span className={`ft-sev ft-sev--${likely}`}>{SEVERITY_LABEL[likely]}</span>
          </div>
          <dl className="ft-odds">
            {(['light', 'moderate', 'severe'] as const).map((k) => {
              const p = k === 'light' ? o.pLight : k === 'moderate' ? o.pModerate : o.pSevere;
              return (
                <div key={k} className="ft-odds__row">
                  <dt>{SEVERITY_LABEL[k]} or worse</dt>
                  <dd className="lc-num">{pct(p)}</dd>
                  <div className="ft-odds__bar"><i className={`ft-sev-fill--${k}`} style={{ width: p > 0 ? `${Math.max(1, p * 100)}%` : 0 }} /></div>
                </div>
              );
            })}
          </dl>
          {o.minutesLight > 0 && <p className="lc-card__summary">About {o.minutesLight} min of the remaining flight may be bumpy.</p>}
        </div>
        <div className="ft-turb__chart">{t.segments.length > 1 && <Profile t={t} />}</div>
      </div>

      {list.length > 0 && (
        <ul className="ft-stretches">
          {list.map((s) => (
            <li key={s.from.index}>
              <span className={`ft-sev ft-sev--${s.severity === 'none' ? 'light' : s.severity}`}>{SEVERITY_LABEL[s.severity === 'none' ? 'light' : s.severity]}</span>
              <span className="ft-stretches__when lc-num">
                {fmtClock(s.from.eta)}
                {s.to.index !== s.from.index && `–${fmtClock(s.to.eta)}`}
                <span className="lc-secondary"> · {s.from.minutesFromNow <= 2 ? 'now' : `in ${fmtDuration(s.from.minutesFromNow * 60_000)}`} · FL{s.fl}</span>
              </span>
              <span className="ft-stretches__why lc-secondary">{s.driver ?? 'Background turbulence'}</span>
              <span className="ft-stretches__p lc-num">{pct(s.pModerate >= 0.1 ? s.pModerate : s.pLight)} <span className="lc-secondary">{s.pModerate >= 0.1 ? 'moderate' : 'light'}</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="ft-footnote">
        {t.sources.join(' · ')}. Updated {fmtClock(t.generatedAt)}. {t.disclaimer}
      </p>
    </section>
  );
}
