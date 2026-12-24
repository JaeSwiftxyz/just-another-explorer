# Swift Explorer
**A Solana explorer, with plain-English explanations.** Paste a transaction, wallet, token or slot and see what happened, with the evidence underneath.

Every transaction on Solana is public, but that doesn't mean you can read it. Open one in a typical blockchain explorer and you get long strings of letters and numbers, program names and raw instructions. Swift Explorer was built to fix that. Paste in a transaction, wallet address, token or block number, and it tells you what happened in normal sentences. The full on-chain details are still underneath, so you can check everything for yourself.

[![Swift Explorer: typing an address, a transaction explained in plain English, money flow and the validator globe](media/preview.gif)](media/swift-explorer-promo.mp4)

Transactions are the heart of it. Swift Explorer writes a short explanation of who sent what, who received it and what it cost, with every wallet and token clickable. If you're new to crypto, press "Explain like I'm new" and it rewrites the explanation in everyday words, explaining terms as it goes. Below that, an animated money flow shows tokens moving from one wallet to another, so you can follow a swap at a glance. You can also see what the amounts were worth when the transaction happened, next to what they're worth today.

When a transaction fails, most explorers leave you with an error code. Swift Explorer looks at the error and tells you the likely reason, such as the price moving too far or not having enough SOL, then suggests what to try next. It also points out common warning signs, including tiny "dust" transfers, links hidden in memos, unverified tokens and look-alike addresses designed to trick you into sending money to the wrong place.

Look up any wallet and you'll see its SOL balance, its tokens, an estimated total value and its recent activity, described in plain English. The wallet check shows whether another address has permission to spend its tokens, and whether any SOL is locked up in empty token accounts that could be reclaimed. A wallet story shows how old it is, how many transactions it has made and its biggest recent receipt. You can also create a 30-day recap with activity, swaps, fees and biggest move, save it as an image to share, and see a map of the wallets it deals with.

Every token has its own page with its price, market cap, supply and holder count, plus charts running from the last 24 hours to the past year. Safety checks tell you whether more tokens can be created, whether your tokens could be frozen, and whether the token is on a verified list. You can also see how much the ten biggest holders own, which helps you judge how easily a few wallets could move the price.

Swift Explorer also shows you Solana itself, live. Watch new blocks arrive, see how many transactions the network is handling each second, and check how long is left in the current epoch. Explore the validators that keep Solana running, sort and filter them, and spin a globe showing where they are in the world. The homepage also features trending verified tokens and a transaction of the day.

You can make it your own, too. Give wallets private nicknames like "Trading Wallet" or "Cold wallet", and add wallets, tokens and validators to a watchlist that shows what's new with your wallets and tokens since your last visit. There are a few themes and a Learn hub with 39 short guides about Solana itself: how it works, tokens and trading, fees, staying safe, and how to read the explorer. The guides have diagrams, labelled screenshots, small calculators, live examples, a glossary and search. You can also add it to your phone's home screen like an app.

Swift Explorer is free and there's no account to create. Your nicknames, watchlist and recent searches are saved in your own browser. Connecting a wallet is optional and read-only: it lets you jump straight to your own wallet, and it never asks you to sign anything or approve a transaction.

**[Try it live](https://jaeswift.xyz/explorer/)** · Free, no account.

## TL:DR?

**Transactions**
- A tick-list note when a transaction opened, closed or liquidated a 1000x or Jupiter Perps trade, with the closed trade's profit or loss
- A 1000x badge and profit/loss on 1000x trades in wallet history
- Step through a transaction one real transfer at a time, with the wallet's balance changing as it goes
- A one-line summary, then a tick list of what the data confirms and flags, each with its own "Explain this" note
- The full plain-English explanation, plus an "Explain like I'm new" version
- An animated money flow showing who sent what to whom
- Value at the time and value today
- Why a transaction failed, and what to try
- Warnings in the list for dust, links in memos, look-alike addresses and unverified tokens

**Wallets**
- NFTs held by the wallet
- Open perps trades: 1000x positions read from the chain, Jupiter Perps positions from its public API, and GUM (Jupiter Perps Beta markets) via api.gum.ag
- Portfolio total (SOL, verified tokens and perps account value: margin plus open P&L), refreshed while the page is open and token holdings, with unverified spam tokens hidden
- Checks for token delegates and SOL locked in empty accounts
- A wallet story: age, transaction count, active days, busiest day, fees, swaps and biggest moves
- Follow the money: tap any connected wallet to open it and keep following, with a trail of where you have been
- A 30-day recap you can download as an image, and a map of wallet connections
- Private nicknames and a watchlist, saved only in your browser

**Swaps**
- Swap one token for another on the Swap page: live quotes, minimum received, price impact, slippage choice, warnings for unverified tokens
- Your wallet signs and sends; the server only prepares the transaction and never holds keys
- Network fee estimate shown with every quote

**Tokens and network**
- Price charts from 24 hours to a year, safety checks and top holders
- Live blocks, transactions per second, epoch countdown and a validator globe
- A Learn hub of 39 guides about Solana with a glossary, search and calculators, six themes and an installable phone app

Connecting a wallet is read-only. It never asks for a signature or a transaction.

## How it is built

A React and TypeScript single-page app over a small PHP 8 JSON API. There is no database and there are no Composer packages. Chain data comes from an RPC aggregator that picks the fastest working node at the time (public nodes are the fallback), plus free public price and token APIs, cached on disk.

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
- Our hosted Swift Explorer uses Venice.ai API - #1 for uncensored and unrestricted intelligence.
