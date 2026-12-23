const STEPS = [
  ['Paste anything', 'A transaction signature, wallet, token or slot number. No account needed.'],
  ['Read it in English', 'One sentence says what happened, written from the on-chain data.'],
  ['Check the evidence', 'Every instruction, balance change and account is listed underneath.'],
];

export default function HowItWorks() {
  return (
    <section className="home-section" aria-labelledby="how-heading">
      <h2 id="how-heading" className="label">
        How it works
      </h2>
      <ol className="steps">
        {STEPS.map(([title, body]) => (
          <li key={title} className="neu-raised card">
            <strong>{title}</strong>
            <p className="muted">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
