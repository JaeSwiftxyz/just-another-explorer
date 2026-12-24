/** Plain-language notes for each checklist row, keyed by the row title the API sends. */
export interface CheckHelp {
  what: string;
  link?: { to: string; label: string };
}

export const CHECK_HELP: Record<string, CheckHelp> = {
  'Transaction succeeded': {
    what: 'Solana ran the transaction and kept its result. If it had failed, every balance would be back where it started.',
  },
  "It didn't go through": {
    what: 'The transaction was rejected, so nothing moved except the fee. Nothing was half-done, and you can safely try again.',
    link: { to: '/learn/why-swaps-fail', label: 'Why transactions fail' },
  },
  'Fee paid': {
    what: 'Every Solana transaction pays a small fee to the network validators who process it. It is charged whether the transaction succeeds or fails, and it is not refunded.',
    link: { to: '/learn/fees-and-rent', label: 'More about fees' },
  },
  'Opened a perps trade': {
    what: 'A perps trade is a bet on a price using borrowed money, so gains and losses are magnified. This one was opened on a high-leverage market. It is not a spot swap and not a purchase of the token.',
  },
  'Closed a perps trade': {
    what: 'This closed a leveraged perps position and settled it, returning whatever was left of the margin plus any profit to the trader. A loss cannot exceed the margin put up.',
  },
  'Liquidated a perps position': {
    what: 'The price moved far enough against the position that the margin was used up, so the position was closed automatically. Liquidations are closed by the platform, not by the trader.',
  },
  'Perps trigger order': {
    what: 'A trigger order (or close timer) asks the platform to close the position later, when a price is reached or a time runs out. This transaction only set that order up.',
  },
  'Money moved': {
    what: 'We worked this out by comparing every account balance before and after the transaction. The amounts are facts from the chain, not estimates.',
  },
  'Tokens accounted for': {
    what: 'Every token in this transaction is on a public verified list, so the names and logos shown match the real token.',
  },
  'Unverified token': {
    what: 'This token is not on the verified list. Anyone can create a token and give it any name or logo, so treat it with care.',
  },
  'Signed by its wallet': {
    what: 'A transaction only works with a valid signature from the wallet that owns the funds. The signature proves the wallet approved it; it does not prove who was sitting at the keyboard.',
  },
  'Signed by its wallets': {
    what: 'This transaction needed more than one wallet to approve it, and every one of those signatures is valid.',
  },
  'SOL left for fees': {
    what: 'Solana needs a small amount of SOL in a wallet to keep it open and to pay future fees. This is what was left in the wallet that paid.',
    link: { to: '/learn/fees-and-rent', label: 'Why wallets need SOL' },
  },
  'Unnamed program': {
    what: 'A program is code that runs on Solana. This one is not on our list of known programs, so we can show what it did but not which app or service it belongs to. It is not a warning on its own.',
  },
  'Tiny transfer (dust)': {
    what: 'Scammers send a tiny amount to many wallets so their address appears in your history. If you later copy it by mistake, you send money to them. Do not copy addresses from history.',
    link: { to: '/learn/address-poisoning', label: 'How address poisoning works' },
  },
  'Look-alike addresses': {
    what: 'Two different addresses in this transaction start and end with the same characters. One may be pretending to be the other. Compare every character before sending anything.',
    link: { to: '/learn/address-poisoning', label: 'How address poisoning works' },
  },
  'Link in a memo': {
    what: 'Someone attached a web link to this transaction. Unsolicited links sent on-chain are usually a scam. Do not open it or connect a wallet there.',
  },
};
