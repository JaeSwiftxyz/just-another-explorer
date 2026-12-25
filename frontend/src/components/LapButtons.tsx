import { Link } from 'react-router-dom';

const play = (
  <svg viewBox="0 0 11 12" aria-hidden="true">
    <path d="M1 .8v10.4L10.4 6z" />
  </svg>
);

export function LapLink({ address, mode }: { address: string; mode: 'hype' | 'roast' }) {
  return (
    <Link to={`/address/${address}/${mode === 'hype' ? 'victory-lap' : 'walk-of-shame'}`} className={`button lap-button ${mode}`}>
      {play}
      {mode === 'hype' ? 'Victory lap' : 'Walk of shame'}
    </Link>
  );
}

export default function LapButtons({ address }: { address: string }) {
  return (
    <div className="lap-buttons">
      <LapLink address={address} mode="hype" />
      <LapLink address={address} mode="roast" />
    </div>
  );
}
