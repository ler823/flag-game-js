const PAGE_SIZE = 100;

// The only URLs this route answers. ~250 countries exist, so the game needs
// just these three pages. Every other query (extra params, "1e2", "0100", no
// query at all) would be a new, uncached URL that hits the upstream API with
// our key, so it is rejected. If the list ever grows past 300, the client's
// request for ?offset=300 fails and it falls back to countries.json.
const ALLOWED_QUERIES = new Map([
  ["?offset=0", 0],
  ["?offset=100", 100],
  ["?offset=200", 200],
]);

export async function GET(request) {
  const url = new URL(request.url);
  const offset = ALLOWED_QUERIES.get(url.search);

  if (offset === undefined) {
    return new Response(JSON.stringify({ error: "Invalid offset" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const fields =
    "names.common,codes.alpha_2,flag.url_svg,flag.url_png,flag.description";

  const apiRes = await fetch(
    `https://api.restcountries.com/countries/v5?response_fields=${fields}&limit=${PAGE_SIZE}&offset=${offset}`,
    { headers: { Authorization: `Bearer ${process.env.RESTCOUNTRIES_KEY}` } },
  );

  return new Response(await apiRes.text(), {
    status: apiRes.status,
    headers: {
      "Content-Type": "application/json",
      // Successful responses are cached by Vercel's CDN for a day, so most visits
      // don't use up your quota. Errors are never cached, so a temporary upstream
      // failure or a bad key doesn't keep the game broken for a whole day.
      "Cache-Control": apiRes.ok
        ? "s-maxage=86400, stale-while-revalidate=3600"
        : "no-store",
    },
  });
}
