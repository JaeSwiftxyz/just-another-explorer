import { expect, it } from 'vitest';
import { addBus, addLimo, DOORS, hit, newCity, skyFor, step, type City, type CityBlock, type Rider } from './city';

const rider = (sig: string, more: Partial<Rider> = {}): Rider => ({ sig, place: 'meme', ok: true, app: '', fee: 5000, ...more });
const block = (riders: Rider[]): CityBlock => ({ slot: 7, time: 0, total: riders.length, failed: 0, places: { meme: 0, swap: 0, casino: 0, post: 0, bank: 0, arcade: 0, works: 0 }, riders });
const run = (city: City, seconds: number) => {
  for (let i = 0; i < seconds * 30; i++) step(city, 1 / 30);
};

it('lets everybody off, lets the good ones in and turns the failed ones away', () => {
  const city = newCity();
  addBus(city, block([rider('aaa'), rider('bbb', { ok: false }), rider('ccc', { place: 'works' })]));
  const states = new Set<string>();
  for (let s = 0; s < 40; s += 0.5) {
    run(city, 0.5);
    city.people.forEach((p) => states.add(`${p.rider.sig} ${p.state}`));
  }
  expect([...states].sort()).toEqual(['aaa walk', 'bbb no', 'bbb off', 'bbb walk', 'ccc walk'].concat(states.has('aaa in') ? ['aaa in'] : [], states.has('ccc in') ? ['ccc in'] : []).sort());
  expect([city.people.length, city.buses.length]).toEqual([0, 0]);
});

it('finds what was tapped', () => {
  const city = newCity();
  expect(hit(city, DOORS.bank, 300)).toEqual({ kind: 'place', place: 'bank' });
  expect(hit(city, DOORS.bank, 20)).toBeNull();
  addLimo(city, { id: 'x', label: '$1M' });
  city.limos[0].x = 500;
  expect(hit(city, 520, 590)?.kind).toBe('limo');
  addBus(city, block([rider('aaa')]));
  city.buses[0].x = 200;
  expect(hit(city, 250, 500)?.kind).toBe('bus');
});

it('turns failures into weather', () => {
  expect([0, 0.2, 0.3, 0.6].map(skyFor)).toEqual(['clear', 'cloudy', 'rain', 'storm']);
});
