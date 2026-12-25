import { useEffect, useMemo, useRef, type PointerEvent } from 'react';
import land from '../data/land.json';
import type { ValidatorInfo } from '../lib/api';
import { project } from '../lib/globe';
import { stillMotion } from '../lib/motion';

const SIZE = 560;
const R = SIZE / 2 - 12;

export default function ValidatorGlobe({ validators }: { validators: ValidatorInfo[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ spin: -10, tilt: 25, drag: null as null | [number, number] });

  const { places, countries, located } = useMemo(() => {
    const byPlace = new Map<string, { lat: number; lon: number; count: number }>();
    const byCountry = new Map<string, number>();
    let located = 0;
    let total = 0;
    for (const v of validators) {
      total += Number(v.stake_sol);
      if (v.country) byCountry.set(v.country, (byCountry.get(v.country) ?? 0) + Number(v.stake_sol));
      if (v.lat === null || v.lon === null) continue;
      located++;
      const key = `${v.lat.toFixed(1)},${v.lon.toFixed(1)}`;
      const place = byPlace.get(key) ?? { lat: v.lat, lon: v.lon, count: 0 };
      place.count++;
      byPlace.set(key, place);
    }
    const countries = [...byCountry].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, stake]) => [name, total ? (stake / total) * 100 : 0] as const);
    return { places: [...byPlace.values()], countries, located };
  }, [validators]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const still = stillMotion();
    let frame = 0;
    function draw() {
      const style = getComputedStyle(el!);
      const accent = style.getPropertyValue('--accent').trim() || '#10b981';
      const muted = style.getPropertyValue('--muted').trim() || '#64748b';
      const { spin, tilt, drag } = view.current;
      const c = SIZE / 2;
      ctx!.clearRect(0, 0, SIZE, SIZE);
      ctx!.strokeStyle = muted;
      ctx!.globalAlpha = 0.35;
      ctx!.beginPath();
      ctx!.arc(c, c, R, 0, Math.PI * 2);
      ctx!.stroke();
      ctx!.globalAlpha = 0.6;
      ctx!.beginPath();
      for (const ring of land as number[][][]) {
        let pen = false;
        for (const [lon, lat] of ring) {
          const p = project(lon, lat, spin, tilt);
          if (p.z <= 0) pen = false;
          else if (pen) ctx!.lineTo(c + p.x * R, c + p.y * R);
          else {
            ctx!.moveTo(c + p.x * R, c + p.y * R);
            pen = true;
          }
        }
      }
      ctx!.stroke();
      ctx!.fillStyle = accent;
      for (const place of places) {
        const p = project(place.lon, place.lat, spin, tilt);
        if (p.z <= 0) continue;
        const size = 2.5 + Math.sqrt(place.count) * 1.4;
        ctx!.globalAlpha = 0.2 * p.z;
        ctx!.beginPath();
        ctx!.arc(c + p.x * R, c + p.y * R, size * 2.2, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.globalAlpha = 0.4 + 0.6 * p.z;
        ctx!.beginPath();
        ctx!.arc(c + p.x * R, c + p.y * R, size, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      if (!still && !drag) view.current.spin += 0.12;
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [places]);

  function move(e: PointerEvent) {
    const v = view.current;
    if (!v.drag) return;
    v.spin += (e.clientX - v.drag[0]) * 0.4;
    v.tilt = Math.max(-60, Math.min(60, v.tilt + (e.clientY - v.drag[1]) * 0.4));
    v.drag = [e.clientX, e.clientY];
  }

  if (located === 0) return null;
  return (
    <section className="neu-raised card globe-card" aria-labelledby="globe-heading">
      <h2 id="globe-heading" className="label">
        Where the validators are
      </h2>
      <div className="globe-layout">
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          className="globe"
          role="img"
          aria-label={`Globe showing ${located} validators. The countries with the most stake are listed beside it.`}
          onPointerDown={(e) => {
            view.current.drag = [e.clientX, e.clientY];
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={() => (view.current.drag = null)}
          onPointerCancel={() => (view.current.drag = null)}
        />
        <div>
          <p className="muted small">Share of stake by country</p>
          <ul className="rows">
            {countries.map(([name, share]) => (
              <li key={name} className="row country">
                <span className="meter" style={{ width: `${(share / countries[0][1]) * 100}%` }} aria-hidden="true" />
                <span>{name}</span>
                <span className="amount">{share.toFixed(1)}%</span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            {located} validators located. Bigger dots mean more in one place. Drag to turn.
          </p>
        </div>
      </div>
    </section>
  );
}
