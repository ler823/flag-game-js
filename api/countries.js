export async function GET(request) {
  const url = new URL(request.url);
  const offset = Number(url.searchParams.get("offset")) || 0;
  const fields =
    "names.common,codes.alpha_2,flag.url_svg,flag.url_png,flag.description";

  const apiRes = await fetch(
    `https://api.restcountries.com/countries/v5?response_fields=${fields}&limit=100&offset=${offset}`,
    { headers: { Authorization: `Bearer ${process.env.RESTCOUNTRIES_KEY}` } },
  );

  return new Response(await apiRes.text(), {
    status: apiRes.status,
    headers: {
      "Content-Type": "application/json",
      // Vercel's CDN caches the response for a day, so most visits don't use up your quota
      "Cache-Control": "s-maxage=86400, stale-while-revalidate=3600",
    },
  });
}
