/** What happens in Solana City: buses are real blocks, people are real transactions, limos are real big transfers. No drawing here. */

export type Place = 'meme' | 'swap' | 'casino' | 'post' | 'bank' | 'arcade' | 'works';
export interface Rider {
  sig: string;
  place: Place;
  ok: boolean;
  /** the app it used, or empty when we do not know its name */
  app: string;
  fee: number;
}
export interface CityBlock {
  slot: number;
  time: number;
  total: number;
  failed: number;
  places: Record<Place, number>;
  riders: Rider[];
}
export interface Lift {
  id: string;
  label: string;
}

export const WORLD = 2800;
export const HEIGHT = 640;
export const GROUND = 432; // where the buildings stand
export const BUS_W = 232;
export const LIMO_W = 236;

export const DOORS: Record<Place, number> = { meme: 300, swap: 705, casino: 1105, post: 1470, bank: 1815, arcade: 2180, works: 2560 };
export const PLACES = Object.keys(DOORS) as Place[];
export const PLACE_INFO: Record<Place, { name: string; what: string }> = {
  meme: { name: 'Meme Market', what: 'Launching and trading brand new coins, mostly on Pump.fun.' },
  swap: { name: 'The Exchange', what: 'Swapping one token for another on apps such as Jupiter, Raydium, Orca and Meteora.' },
  casino: { name: 'The Casino', what: 'Perps: betting on whether a price goes up or down, usually with borrowed money, on apps such as Phoenix and Jupiter Perps.' },
  post: { name: 'Post Office', what: 'Plain sending: SOL or tokens going from one wallet to another, with no other app involved.' },
  bank: { name: 'The Bank', what: 'Staking SOL to earn rewards, and lending or borrowing on apps such as Kamino and marginfi.' },
  arcade: { name: 'The Arcade', what: 'Games, NFTs and digital mining, on apps such as Star Atlas, Magic Eden and ORE.' },
  works: { name: 'The Workshops', what: 'Apps we do not know by name. Many are private programs that only one wallet uses, which usually means a bot.' },
};

export interface Person {
  rider: Rider;
  slot: number;
  x: number;
  y: number;
  speed: number;
  seed: number;
  /** walking to the door, being let in, being turned away, then trudging off */
  state: 'walk' | 'in' | 'no' | 'off';
  since: number;
  way: 1 | -1;
}
export interface Bus {
  block: CityBlock;
  x: number;
  queue: { rider: Rider; at: number; seed: number }[];
}
export interface Limo {
  lift: Lift;
  x: number;
}
export interface City {
  t: number;
  buses: Bus[];
  people: Person[];
  limos: Limo[];
}

export const newCity = (): City => ({ t: 0, buses: [], people: [], limos: [] });

const hash = (text: string) => [...text.slice(0, 16)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

export function addBus(city: City, block: CityBlock): void {
  const queue = block.riders.map((rider) => {
    const seed = hash(rider.sig);
    // people get off a little before or after their stop
    return { rider, seed, at: DOORS[rider.place] - 185 + (seed % 370) };
  });
  city.buses.push({ block, x: -BUS_W, queue: queue.sort((a, b) => a.at - b.at) });
}

export const addLimo = (city: City, lift: Lift): void => void city.limos.push({ lift, x: WORLD + 40 });

const BUS_SPEED = 165;
const LIMO_SPEED = 250;

export function step(city: City, dt: number): void {
  city.t += dt;
  for (const bus of city.buses) {
    bus.x += BUS_SPEED * dt;
    const door = bus.x + 62; // the platform at the back of the bus
    while (bus.queue.length && bus.queue[0].at <= door) {
      const { rider, seed } = bus.queue.shift()!;
      city.people.push({ rider, slot: bus.block.slot, x: door, y: 488, speed: 34 + (seed % 26), seed, state: 'walk', since: city.t, way: 1 });
    }
  }
  for (const limo of city.limos) limo.x -= LIMO_SPEED * dt;
  for (const p of city.people) {
    const spent = city.t - p.since;
    if (p.state === 'walk') {
      const dx = DOORS[p.rider.place] + ((p.seed >> 4) % 25) - 12 - p.x;
      const dy = GROUND + 5 - p.y;
      const far = Math.hypot(dx, dy);
      p.way = dx < 0 ? -1 : 1;
      if (far < 3) Object.assign(p, { state: p.rider.ok ? 'in' : 'no', since: city.t });
      else {
        p.x += (dx / far) * p.speed * dt;
        p.y += (dy / far) * p.speed * dt;
      }
    } else if (p.state === 'no' && spent > 0.9) {
      Object.assign(p, { state: 'off', since: city.t, way: p.seed % 2 ? 1 : -1 });
    } else if (p.state === 'off') {
      p.x += p.way * 26 * dt;
      p.y = Math.min(476, p.y + 12 * dt);
    }
  }
  city.people = city.people.filter((p) => !(p.state === 'in' && city.t - p.since > 0.4) && !(p.state === 'off' && city.t - p.since > 5));
  city.buses = city.buses.filter((b) => b.x < WORLD + 60);
  city.limos = city.limos.filter((l) => l.x > -LIMO_W - 60);
}

export type Hit = { kind: 'person'; person: Person } | { kind: 'bus'; bus: Bus } | { kind: 'limo'; limo: Limo } | { kind: 'place'; place: Place } | null;

/** What is under a point in the world, nearest the viewer first. */
export function hit(city: City, x: number, y: number): Hit {
  const limo = city.limos.find((l) => x > l.x && x < l.x + LIMO_W && y > 520 && y < 612);
  if (limo) return { kind: 'limo', limo };
  const bus = city.buses.find((b) => x > b.x && x < b.x + BUS_W && y > 424 && y < 566);
  if (bus) return { kind: 'bus', bus };
  let best: Person | null = null;
  let near = 24;
  for (const person of city.people) {
    const far = Math.hypot(person.x - x, person.y - 18 - y);
    if (far < near) [best, near] = [person, far];
  }
  if (best) return { kind: 'person', person: best };
  const place = PLACES.find((id) => Math.abs(DOORS[id] - x) < 160 && y > 130 && y < GROUND);
  return place ? { kind: 'place', place } : null;
}

export type Sky = 'clear' | 'cloudy' | 'rain' | 'storm';
/** The weather is how many transactions are failing. */
export const skyFor = (share: number): Sky => (share < 0.1 ? 'clear' : share < 0.25 ? 'cloudy' : share < 0.4 ? 'rain' : 'storm');
export const SKY_WORDS: Record<Sky, string> = { clear: 'Clear skies', cloudy: 'Cloudy', rain: 'Raining', storm: 'Stormy' };
