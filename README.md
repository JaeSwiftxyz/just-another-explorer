# SwiftExplorer

**Read Solana in plain English.** Paste a transaction, wallet, token or slot and see what happened, with the evidence underneath.

**[Try it live](https://jaeswift.xyz/explorer/)** · Free, no account.

[![SwiftExplorer: typing an address, a transaction explained in plain English, money flow and the validator globe](media/preview.gif)](media/swift-explorer-promo.mp4)

**[Watch the full 42-second video](media/swift-explorer-promo.mp4)** (with sound)

## What it does

**Transactions**
- A plain-English explanation, plus an "Explain like I'm new" version
- An animated money flow showing who sent what to whom
- Value at the time and value today
- Why a transaction failed, and what to try
- Warnings for dust, links in memos, look-alike addresses and unverified tokens

**Wallets**
- Portfolio total and token holdings
- Checks for token delegates and SOL locked in empty accounts
- A 30-day recap you can download as an image, and a map of wallet connections
- Private nicknames and a watchlist, saved only in your browser

**Tokens and network**
- Price charts from 24 hours to a year, safety checks and top holders
- Live blocks, transactions per second, epoch countdown and a validator globe
- Short Learn articles, six themes and an installable phone app

Connecting a wallet is read-only. It never asks for a signature or a transaction.

## How it is built

A React and TypeScript single-page app over a small PHP 8 JSON API. There is no database and there are no Composer packages. Chain data comes from public Solana RPC nodes and free public price and token APIs, cached on disk.

```
index.php     front controller: JSON API, logos, share cards, app shell
lib/          the API, one small file per job
assets/       program logos and share-card fonts
frontend/     the React app (Vite)
tests/        PHP tests, no framework
```

Balances, money flow, failure reasons and warnings are worked out from chain data by plain rules. A language model writes only the explanation sentences, and every page works without one.

## Run it

You need PHP 8.1 or newer with `curl`, `gd` and `mbstring`, and Node 22 or newer.

```sh
cd frontend
npm ci
npm run build
cd ..
cp -R frontend/dist app
```

Serve this folder at `/explorer/`, sending every path that is not a file to `index.php`. With nginx:

```nginx
location ^~ /explorer/data/ { deny all; }
location /explorer/ {
    try_files $uri $uri/ /explorer/index.php?$args;
}
```

## Settings

All optional, set as environment variables for PHP.

| Variable | Purpose |
|---|---|
| `LLM_API_KEY` | key for the explanation writer; without it, pages show the facts only |
| `LLM_BASE_URL` | a chat-completions API to use for the writer |
| `SX_LLM_FILE` | path to a JSON file holding `api_key` and `base_url` instead |
| `SX_RPC_URL` | your own `https://` Solana RPC, tried before the public ones |
| `SX_CACHE` | cache folder, `data/cache` by default |

The model name is set in `lib/explain.php`. Keep keys out of the web root and out of git.

## Tests

```sh
php tests/run.php
cd frontend && npm test
```

## Good to know

- Warnings and checks cover known patterns only. A clean result does not prove that a wallet or token is safe.
- Nothing here is financial advice.
