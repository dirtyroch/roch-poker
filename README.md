# Roch 'Em (working title)

No-Limit Texas Hold'em + Bomb Pots for 2-10 players on phones or desktop. **Play money only**: free chips, free rebuys, nothing to buy, no cash-out.

- Rename the game in one place: `lib/config.js` (`GAME_NAME`, `TAGLINE`). The page reads it from `/config.js`.
- Room codes, no accounts (just a name). Host sets blinds, starting chips, bomb pots (off / every N hands / player vote, ante in big blinds), turn timer, adds bots, starts/pauses.
- Server-authoritative engine in `lib/engine.js` (blinds and heads-up rules, no-limit min-raise, short all-ins that don't reopen betting, side pots, split pots with odd chips left of the button, mucking, timeouts, sit-out, leave, reconnect). Hand evaluator in `lib/hand.js`. Bots in `lib/bot.js`.
- Character maker (male/female, hair, hats, outfits, faces, glasses, HSV color wheel + presets) saved in localStorage. Felt color and card backs are per-player view options.
- Casino chips with colors and edge stripes: 1, 5, 25, 100, 500, 1K, 5K (striped), 25K (gold), 100K (holographic).
- Chat (no word filter; links, emails and phone numbers masked) and 12 animated emotes.

## Run
```
npm install
npm start            # http://localhost:3000 , health check at /healthz
npm test             # engine, evaluator, chat and socket tests (about 3 s)
npm run shots        # headless screenshots into ../roch-poker-shots (needs Chrome at /usr/bin/google-chrome)
```

## Deploy (Render)
New Web Service from this repo (or Blueprint from `render.yaml`): Node, build `npm install --omit=dev`, start `npm start`, health check `/healthz`. No environment secrets needed.
