import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchDaily } from '../../lib/api';
import { formatUsd } from '../../lib/format';
import { useFetch } from '../../lib/useFetch';

const STATIC = [
  {
    label: 'A swap',
    title: 'A swap, explained',
    sub: 'See a real transaction in plain English',
    to: '/tx/ZP476wVeJhFq6cA9uNvpsDsAEuJc3xc6SUfwEnqtVmbcdpXk9qVkv9JoEobUeNLMzi47byMjjN5h8mTtJwBnzfz',
  },
  {
    label: 'A wallet',
    title: 'Look inside a wallet',
    sub: 'Holdings, history, perps and a recap',
    to: '/address/86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY',
  },
  {
    label: 'A token',
    title: 'BONK',
    sub: 'Price, holders and safety checks',
    to: '/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
];

export default function Examples() {
  const { data: daily } = useFetch(fetchDaily, []);
  const slides = [
    ...(daily
      ? [
          {
            label: 'Transaction of the day',
            title: `${Number(daily.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${daily.symbol}`,
            sub: daily.usd !== null ? `≈ ${formatUsd(daily.usd)} · read what happened` : 'Read what happened',
            to: `/tx/${daily.signature}`,
          },
        ]
      : []),
    ...STATIC,
  ];
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => setAt((i) => (i + 1) % slides.length), 4500);
    return () => window.clearInterval(timer);
  }, [slides.length]);
  const slide = slides[at % slides.length];
  return (
    <div className="example-carousel" aria-label="Start with an example">
      <span className="muted small">Start with an example</span>
      <Link to={slide.to} className="neu-raised neu-press example-slide">
        <span className="label">{slide.label}</span>
        <strong>{slide.title}</strong>
        <span className="muted small">{slide.sub}</span>
      </Link>
      <div className="example-dots" role="group" aria-label="Choose an example">
        {slides.map((s, i) => (
          <button
            key={s.to}
            type="button"
            aria-label={`Show ${s.label}`}
            aria-pressed={i === at % slides.length}
            className={i === at % slides.length ? 'active' : ''}
            onClick={() => setAt(i)}
          />
        ))}
      </div>
    </div>
  );
}
