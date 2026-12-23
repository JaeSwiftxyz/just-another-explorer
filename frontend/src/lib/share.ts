export function shareUrl(text: string, url: string): string {
  const short = text.length > 200 ? `${text.slice(0, 200).replace(/\s+\S*$/, '')}…` : text;
  return `https://x.com/intent/post?${new URLSearchParams({ text: short, url })}`;
}
