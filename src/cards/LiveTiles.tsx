// Live telemetry: altitude, ground speed, vertical speed and heading, with sparklines from the trail.
import type { LiveResponse } from '@shared/types';
import { useUnits } from '../hooks/ui';
import { compass, fmtAltitude, fmtSpeed, fmtVerticalRate } from '../lib/format';
import { Delta, Sparkline, StatTile } from '../ui';

export function LiveTiles({ live }: { live: LiveResponse | undefined }) {
  const { units } = useUnits();
  const p = live?.position ?? null;
  const trail = (live?.trail ?? []).slice(-90);
  const series = (k: 'alt' | 'gs') => trail.map((t) => t[k]).filter((v): v is number => v != null);
  const vr = p?.verticalRateFpm ?? 0;
  const state = !p || p.onGround ? null : vr > 300 ? 'Climbing' : vr < -300 ? 'Descending' : 'Level';
  const stale = live?.coverage === 'stale';
  const waiting = !p ? <span className="lc-delta lc-delta--flat">Not broadcasting yet</span> : undefined;

  return (
    <div className="ft-tiles">
      <StatTile
        label="Altitude"
        value={p?.onGround ? 'On ground' : fmtAltitude(p?.altitudeFt, units)}
        delta={p?.selectedAltitudeFt && !p.onGround ? <span className="lc-delta lc-delta--flat">Selected {fmtAltitude(p.selectedAltitudeFt, units)}</span> : waiting}
        spark={<Sparkline values={series('alt')} minSpan={3000} label="Altitude over the last part of the flight" />}
      />
      <StatTile
        label="Ground speed"
        value={fmtSpeed(p?.groundSpeedKt, units)}
        delta={stale ? <span className="lc-delta lc-delta--flat">Last known</span> : undefined}
        spark={<Sparkline values={series('gs')} minSpan={60} label="Ground speed over the last part of the flight" />}
      />
      <StatTile
        label="Vertical speed"
        value={state === 'Level' || !p ? (p ? 'Level' : '—') : fmtVerticalRate(vr, units)}
        delta={state && state !== 'Level' ? <Delta dir={vr > 0 ? 'up' : 'down'}>{state}</Delta> : undefined}
      />
      <StatTile
        label="Track"
        value={p?.track != null ? `${Math.round(p.track)}°` : '—'}
        delta={p?.track != null ? <span className="lc-delta lc-delta--flat">Heading {compass(p.track)}</span> : undefined}
      />
    </div>
  );
}
