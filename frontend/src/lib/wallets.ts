import { getWalletAccountFeature, type UiWalletAccount } from '@wallet-standard/react';
import { base58, base64ToBytes } from './swap';

/** The wallet hooks throw during render for a missing feature, so never hand them such a wallet. */
export function solanaWallets<T extends { chains: readonly string[]; features: readonly string[] }>(
  wallets: readonly T[],
): T[] {
  return wallets.filter(
    (wallet) => wallet.features.includes('standard:connect') && wallet.chains.some((chain) => chain.startsWith('solana:')),
  );
}

type SignAndSend = {
  signAndSendTransaction: (input: { account: unknown; chain: string; transaction: Uint8Array }) => Promise<{ signature: Uint8Array }[]>;
};

export const canSign = (account: UiWalletAccount | null) => !!account && account.features.includes('solana:signAndSendTransaction');

/** Hands an unsigned transaction to the wallet, which shows it, signs it and sends it. Resolves to the signature. */
export async function signAndSend(account: UiWalletAccount, transaction: string): Promise<string> {
  const feature = getWalletAccountFeature(account, 'solana:signAndSendTransaction') as unknown as SignAndSend;
  const out = await feature.signAndSendTransaction({ account, chain: 'solana:mainnet', transaction: base64ToBytes(transaction) });
  return base58(out[0].signature);
}

export const walletRefused = (e: unknown) => e instanceof Error && /reject|denied|cancel/i.test(e.message);
