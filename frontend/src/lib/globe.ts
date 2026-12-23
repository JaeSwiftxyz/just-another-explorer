const RAD = Math.PI / 180;

/** Orthographic projection on a unit sphere. z below 0 is the far side. */
export function project(lon: number, lat: number, spin: number, tilt: number) {
  const l = (lon + spin) * RAD;
  const p = lat * RAD;
  const t = tilt * RAD;
  return {
    x: Math.cos(p) * Math.sin(l),
    y: -(Math.sin(p) * Math.cos(t) - Math.cos(p) * Math.cos(l) * Math.sin(t)),
    z: Math.sin(p) * Math.sin(t) + Math.cos(p) * Math.cos(l) * Math.cos(t),
  };
}
