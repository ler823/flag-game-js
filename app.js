const answers = document.getElementById("answers");
const flagFrame = document.getElementById("flag-frame");
const flagImg = document.getElementById("flag");
const loadingStatus = document.getElementById("status");
const dots = document.querySelectorAll(".round-dot");
const playAgainBtn = document.getElementById("play-again");

let allCountries = [];
let preloaded = [];
let selectionMade = false;

const TOTAL_ROUNDS = 10;
let correctCountries = [];
let round = 0;
let score = 0;

const CACHE_KEY = "flag-quiz-countries-v1";
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days, in milliseconds

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null; // nothing saved yet

    const { savedAt, countries } = JSON.parse(raw);
    if (Date.now() - savedAt > CACHE_MAX_AGE) return null; // too old
    if (!Array.isArray(countries)) return null; // corrupted

    return countries;
  } catch {
    return null; // storage blocked or invalid JSON: just fetch fresh
  }
}

function writeCache(countries) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), countries }),
    );
  } catch {
    // storage full or blocked: the game still works, it just won't be cached
  }
}

// Keep only the fields the game uses, so the saved data stays small
function slimCountry(c) {
  return {
    names: { common: c.names.common },
    flag: { url_svg: c.flag?.url_svg, url_png: c.flag?.url_png },
  };
}

// Fisher–Yates shuffle (unbiased, unlike sort(() => Math.random() - 0.5))
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandom(arr, n) {
  const copy = [...arr];
  return shuffle(copy).slice(0, n);
}

async function preloadFlag(country) {
  const urls = [country.flag.url_svg, country.flag.url_png].filter(Boolean);

  for (const url of urls) {
    const img = new Image();
    img.src = url;
    try {
      await img.decode(); // waits for download; THROWS if the image is broken
      return img; // success: stop here and hand back the working image
    } catch {
      // this URL failed, so the loop moves on to the next one
      console.warn(`Flag failed to load for ${country.names.common}: ${url}`);
    }
  }

  // 3. Every URL failed
  return null;
}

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

async function init() {
  const cached = readCache();
  if (cached) {
    allCountries = cached;
    loadingStatus.textContent = "";
    startGame();
    return; // no network request needed
  }

  try {
    const data = await fetchAllCountries();
    allCountries = data
      .filter((c) => c.flag?.url_svg || c.flag?.url_png)
      .map(slimCountry)
      .sort((a, b) => a.names.common.localeCompare(b.names.common));

    writeCache(allCountries);
    loadingStatus.textContent = "";
    startGame();
  } catch (err) {
    console.log(err);
    loadingStatus.textContent = `Couldn't load countries: ${err.message}`;
  }
}

function startGame() {
  flagFrame.style.display = "block";
  flagImg.hidden = false;
  loadingStatus.textContent = "";
  playAgainBtn.hidden = true;
  correctCountries = pickRandom(allCountries, 10);
  preloaded = correctCountries.map(preloadFlag); // array of promises
  round = 0;
  score = 0;
  generateRound();
}

function updateRoundTracker(index) {
  // index 0–9
  dots.forEach((dot, i) => {
    dot.classList.toggle("current", i + 1 === index);
    dot.classList.toggle("done", i + 1 < index);
  });
}

async function generateRound() {
  selectionMade = false;
  answers.replaceChildren();
  updateRoundTracker(round + 1);
  flagImg.style.visibility = "hidden";

  let img = await preloaded[round];

  // Keep replacing the country until one has a flag that loads
  while (!img) {
    const replacement = pickReplacement();
    if (!replacement) {
      loadingStatus.textContent =
        "Couldn't load enough flags. Try again later.";
      return;
    }
    correctCountries[round] = replacement;
    preloaded[round] = preloadFlag(replacement);
    img = await preloaded[round];
  }

  const correct = correctCountries[round];
  flagImg.src = img.src; // whichever URL actually worked (SVG or PNG)
  flagImg.style.visibility = "visible";

  const others = allCountries.filter((c) => c !== correct);
  renderAnswers(correct, pickRandom(others, 3));
}

const failedCountries = new Set();

// this will be called from generateRound when a country's flag fails to load
function pickReplacement() {
  failedCountries.add(correctCountries[round]);
  const candidates = allCountries.filter(
    (c) => !correctCountries.includes(c) && !failedCountries.has(c),
  );
  return candidates.length ? pickRandom(candidates, 1)[0] : null;
}

function renderAnswers(correct, incorrect) {
  const buttons = generateButtons(correct, incorrect);
  answers.replaceChildren(...buttons);
}

function generateButtons(correct, incorrect) {
  const countries = [correct, ...incorrect];
  const answerButtons = countries.map((c) => {
    const li = document.createElement("li");
    li.addEventListener("click", (e) =>
      selectAnswer(e, correct, answerButtons),
    );
    li.classList.add("answer");
    li.textContent = c.names.common;
    return li;
  });
  return shuffle(answerButtons);
}

function selectAnswer(e, correct, choices) {
  if (selectionMade) return;
  selectionMade = true;
  const selected = e.currentTarget;

  if (selected.textContent === correct.names.common) {
    score++;
  } else {
    selected.classList.add("incorrect");
  }

  choices.forEach((choice) => {
    if (choice.textContent === correct.names.common) {
      choice.classList.add("correct");
    }
  });

  setTimeout(nextRound, 1200);
}

function nextRound() {
  round++;
  if (round < TOTAL_ROUNDS) {
    generateRound();
  } else {
    endGame();
  }
}

function endGame() {
  flagFrame.style.display = "none";
  flagImg.hidden = true;
  updateRoundTracker(TOTAL_ROUNDS + 1); // marks every dot as done
  answers.replaceChildren();
  loadingStatus.textContent = `You scored ${score}/${TOTAL_ROUNDS}`;
  playAgainBtn.hidden = false;
}

playAgainBtn.addEventListener("click", startGame);
init();
