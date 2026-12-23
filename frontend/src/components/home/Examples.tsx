import { Link } from 'react-router-dom';

const EXAMPLES = [
  ['A swap', '/tx/ZP476wVeJhFq6cA9uNvpsDsAEuJc3xc6SUfwEnqtVmbcdpXk9qVkv9JoEobUeNLMzi47byMjjN5h8mTtJwBnzfz'],
  ['A wallet', '/address/86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY'],
  ['A token', '/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
];

export default function Examples() {
  return (
    <p className="examples">
      <span className="muted small">Try one:</span>
      {EXAMPLES.map(([label, to]) => (
        <Link key={to} to={to} className="button">
          {label}
        </Link>
      ))}
    </p>
  );
}
