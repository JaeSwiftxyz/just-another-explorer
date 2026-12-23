import { describe, expect, it } from 'vitest';
import { solanaWallets } from './wallets';

const wallet = (name: string, chains: string[], features: string[]) => ({ name, chains, features });

describe('solanaWallets', () => {
  it('keeps only Solana wallets that can connect', () => {
    const list = [
      wallet('Phantom', ['solana:mainnet'], ['standard:connect', 'standard:disconnect']),
      wallet('NoDisconnect', ['solana:mainnet'], ['standard:connect']),
      wallet('SuiOnly', ['sui:mainnet'], ['standard:connect']),
      wallet('NoConnect', ['solana:mainnet'], []),
    ];
    expect(solanaWallets(list).map((w) => w.name)).toEqual(['Phantom', 'NoDisconnect']);
  });
});
