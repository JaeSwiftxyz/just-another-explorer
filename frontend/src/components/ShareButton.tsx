import { shareUrl } from '../lib/share';

export default function ShareButton({ text }: { text: string }) {
  return (
    <a
      className="button share-button"
      href={shareUrl(text, window.location.origin + window.location.pathname)}
      target="_blank"
      rel="noopener noreferrer"
    >
      Share on X
    </a>
  );
}
