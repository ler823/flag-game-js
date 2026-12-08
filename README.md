# Flag Game

A small browser quiz: you see a flag and pick the country it belongs to from four choices. Each game is 10 rounds, and you get your score at the end.

**Play it here: [flag-game-js.vercel.app](https://flag-game-js.vercel.app)**

## Features

- 10 rounds per game, with a progress tracker
- Four answer choices per round, with instant ✓ / ✗ feedback
- Flags preload in the background, with a fallback if one fails to load
- Works with a keyboard and screen readers
- Country list is cached in the browser for 7 days, so return visits load instantly

## How it works

The game is plain HTML, CSS and JavaScript, with no build step and no dependencies.

| File | What it does |
| --- | --- |
| `index.html` | Page layout |
| `style.css` | Styles |
| `app.js` | Game logic |
| `api/countries.js` | Vercel serverless function that fetches country data from the [REST Countries](https://restcountries.com) API |

The API function keeps the API key on the server and lets Vercel's CDN cache responses for a day, so most visits don't count against your API quota.

If the API fails (for example, when the quota runs out), the game falls back to an older copy saved in the browser, then to `countries.json`, a bundled snapshot of the country list. To refresh that snapshot, save the three pages from `/api/countries?offset=0`, `?offset=100` and `?offset=200`, then run the same filter, slim and sort as `init()` in `app.js`.

## Running locally

You need the [Vercel CLI](https://vercel.com/docs/cli) and a REST Countries API key.

1. Create a `.env.local` file in the project root:

   ```
   RESTCOUNTRIES_KEY=your-api-key
   ```

2. Start the dev server:

   ```sh
   vercel dev
   ```

3. Open the URL it prints (usually http://localhost:3000).

## Deploying

Deploy with Vercel:

```sh
vercel --prod
```

Add `RESTCOUNTRIES_KEY` as an environment variable in your Vercel project settings first.
