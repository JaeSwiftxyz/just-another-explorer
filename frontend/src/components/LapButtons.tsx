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
      <Link to={`/card/${address}`} className="button lap-button trade">
        <svg viewBox="0 0 11 12" aria-hidden="true">
          <path d="M1.500 0h8A1.500 1.500 0 0 1 11 1.500v9A1.500 1.500 0 0 1 9.500 12h-8A1.500 1.500 0 0 1 0 10.500v-9A1.500 1.500 0 0 1 1.500 0zm.500 2v4h7V2z" />
        </svg>
        Trading card
      </Link>
    </div>
  );
}
