const grid = document.getElementById("grid");
const status = document.getElementById("status");
const search = document.getElementById("search");
let countries = [];

async function fetchAllCountries() {
  const all = [];
  let offset = 0;
  while (true) {
    const res = await fetch(`/api/countries?offset=${offset}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { data } = await res.json();
    all.push(...data.objects);
    if (!data.meta.more) break;
    offset += 100;
  }
  return all;
}

function render(list) {
  grid.innerHTML = "";
  list.forEach((c) => {
    const card = document.createElement("div");
    card.className = "card";
    const img = document.createElement("img");
    img.src = c.flag.url_svg || c.flag.url_png;
    img.alt = c.flag.description || `Flag of ${c.names.common}`;
    img.loading = "lazy";
    const name = document.createElement("p");
    name.textContent = c.names.common;
    card.append(img, name);
    grid.appendChild(card);
  });
}

search.addEventListener("input", (e) => {
  const q = e.target.value.toLowerCase();
  render(countries.filter((c) => c.names.common.toLowerCase().includes(q)));
});

fetchAllCountries()
  .then((data) => {
    countries = data.sort((a, b) =>
      a.names.common.localeCompare(b.names.common),
    );
    status.textContent = "";
    render(countries);
  })
  .catch((err) => {
    status.textContent = `Couldn't load countries: ${err.message}`;
  });
