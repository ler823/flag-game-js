const PAGE_SIZE = 100;
const MAX_OFFSET = 500; // ~250 countries exist, so real requests never go past 200

export async function GET(request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("offset") ?? "0";
  const offset = Number(raw);

  // Only allow page boundaries (0, 100, 200, ...) so every valid URL is one the
  // CDN can cache; arbitrary offsets would each hit the upstream API with our key.
  // Extra params or alternate spellings ("1e2", "0100") would also be new,
  // uncached URLs, so those are rejected too.
  const onlyOffsetParam = [...url.searchParams.keys()].every((k) => k === "offset");
  if (
    !onlyOffsetParam ||
    url.searchParams.getAll("offset").length > 1 ||
    String(offset) !== raw || offset < 0 || offset > MAX_OFFSET || offset % PAGE_SIZE !== 0
  ) {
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
