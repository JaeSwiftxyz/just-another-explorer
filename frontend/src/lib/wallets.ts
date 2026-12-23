/** The wallet hooks throw during render for a missing feature, so never hand them such a wallet. */
export function solanaWallets<T extends { chains: readonly string[]; features: readonly string[] }>(
  wallets: readonly T[],
): T[] {
  return wallets.filter(
    (wallet) => wallet.features.includes('standard:connect') && wallet.chains.some((chain) => chain.startsWith('solana:')),
  );
}
