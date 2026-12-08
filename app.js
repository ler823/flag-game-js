const answers = document.getElementById("answers");
const flagFrame = document.getElementById("flag-frame");
const flagImg = document.getElementById("flag");
const loadingStatus = document.getElementById("status");
const dots = document.querySelectorAll(".round-dot");
const playAgainBtn = document.getElementById("play-again");
const nextBtn = document.getElementById("next");
const roundLabel = document.getElementById("round-label");

let allCountries = [];
let preloaded = [];
let selectionMade = false;

const TOTAL_ROUNDS = 10;
let correctCountries = [];
let round = 0;
let score = 0;

const CACHE_KEY = "flag-quiz-countries-v1";
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days, in milliseconds

// ignoreAge: accept an expired copy too (used when the API is down or out of quota)
function readCache({ ignoreAge = false } = {}) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null; // nothing saved yet

    const { savedAt, countries } = JSON.parse(raw);
    if (!ignoreAge && Date.now() - savedAt > CACHE_MAX_AGE) return null; // too old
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

// Shows gray placeholder shapes for the flag and the 4 answers while something loads,
// so the layout doesn't jump and no empty/broken image is ever drawn.
function setLoading(isLoading) {
  flagFrame.classList.toggle("loading", isLoading);
  flagImg.hidden = isLoading;
  if (isLoading) {
    const placeholders = Array.from({ length: 4 }, () => {
      const bar = document.createElement("div");
      bar.className = "answer skeleton";
      bar.setAttribute("aria-hidden", "true"); // decorative; not focusable
      return bar;
    });
    answers.replaceChildren(...placeholders);
  }
}

// Used when loading fails: drop the skeleton so it doesn't sit next to the error
function showLoadError(message) {
  setLoading(false);
  answers.replaceChildren();
  flagFrame.style.display = "none";
  loadingStatus.textContent = message;
}

async function init() {
  setLoading(true);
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
    console.warn("Country API failed, using a fallback list:", err);
    const fallback = readCache({ ignoreAge: true }) ?? (await fetchSnapshot());
    if (fallback) {
      // Not written to the cache, so the next visit tries the API again
      allCountries = fallback;
      loadingStatus.textContent = "";
      startGame();
    } else {
      showLoadError(`Couldn't load countries: ${err.message}`);
    }
  }
}

// countries.json is a bundled copy of the list, for when the API is unavailable
// (e.g. the REST Countries quota has run out). Returns null if it can't be loaded.
async function fetchSnapshot() {
  try {
    const res = await fetch("/countries.json");
    if (!res.ok) return null;
    const countries = await res.json();
    return Array.isArray(countries) && countries.length ? countries : null;
  } catch {
    return null;
  }
}

// moveFocus is false on page load (don't yank focus before the user does anything)
// and true when the user starts a new game with Play Again.
function startGame(moveFocus = false) {
  flagFrame.style.display = ""; // back to the stylesheet's layout
  loadingStatus.textContent = "";
  playAgainBtn.hidden = true;
  nextBtn.hidden = true;
  correctCountries = pickRandom(allCountries, TOTAL_ROUNDS);
  preloaded = correctCountries.map(preloadFlag); // array of promises
  round = 0;
  score = 0;
  generateRound(moveFocus);
}

function updateRoundTracker(index) {
  // index 1–10; the dots are visual only, so screen readers get roundLabel instead
  dots.forEach((dot, i) => {
    dot.classList.toggle("current", i + 1 === index);
    dot.classList.toggle("done", i + 1 < index);
  });
  roundLabel.textContent =
    index <= TOTAL_ROUNDS
      ? `Round ${index} of ${TOTAL_ROUNDS}: which country does this flag belong to?`
      : "Game over";
}

async function generateRound(moveFocus = false) {
  selectionMade = false;
  setLoading(true);
  nextBtn.hidden = true;
  loadingStatus.textContent = "";
  updateRoundTracker(round + 1);

  let img = await preloaded[round];

  // Keep replacing the country until one has a flag that loads
  while (!img) {
    const replacement = pickReplacement();
    if (!replacement) {
      showLoadError("Couldn't load enough flags. Try again later.");
      return;
    }
    correctCountries[round] = replacement;
    preloaded[round] = preloadFlag(replacement);
    img = await preloaded[round];
  }

  const correct = correctCountries[round];
  flagImg.src = img.src; // whichever URL actually worked (SVG or PNG)
  setLoading(false);

  const others = allCountries.filter((c) => c !== correct);
  renderAnswers(correct, pickRandom(others, 3));

  // Put keyboard/screen reader users on the new choices instead of leaving
  // focus on the (now hidden) Next or Play Again button.
  if (moveFocus) answers.querySelector("button").focus();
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
  const choices = countries.map((country) => {
    // A real <button> is focusable, works with Enter/Space and is announced as a button
    const button = document.createElement("button");
    button.type = "button";
    button.className = "answer";
    button.textContent = country.names.common;
    button.addEventListener("click", () =>
      selectAnswer(button, country, correct, choices),
    );
    return { button, country };
  });
  return shuffle(choices.map((c) => c.button));
}

// Prepends a ✓ or ✗ so the result isn't shown by color alone.
// The symbol is hidden from screen readers, which hear the status message instead.
function markChoice(button, symbol) {
  const icon = document.createElement("span");
  icon.className = "answer-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = symbol;
  button.prepend(icon);
}

function selectAnswer(selected, chosen, correct, choices) {
  if (selectionMade) return;
  selectionMade = true;

  const isCorrect = chosen === correct;
  if (isCorrect) {
    score++;
  } else {
    selected.classList.add("incorrect");
    markChoice(selected, "✗");
  }

  choices.forEach(({ button, country }) => {
    if (country === correct) {
      button.classList.add("correct");
      markChoice(button, "✓");
    }
    button.disabled = true; // the round is decided; stop the choices looking clickable
  });

  // role="status" announces this to screen readers
  loadingStatus.textContent = isCorrect
    ? `Correct! It's ${correct.names.common}.`
    : `Not quite. It's ${correct.names.common}.`;

  // Wait for the player instead of advancing on a timer
  nextBtn.textContent = round + 1 < TOTAL_ROUNDS ? "Next" : "See score";
  nextBtn.hidden = false;
  nextBtn.focus();
}

function nextRound() {
  round++;
  if (round < TOTAL_ROUNDS) {
    generateRound(true);
  } else {
    endGame();
  }
}

function endGame() {
  flagFrame.style.display = "none";
  nextBtn.hidden = true;
  updateRoundTracker(TOTAL_ROUNDS + 1); // marks every dot as done
  answers.replaceChildren();
  loadingStatus.textContent = `You scored ${score}/${TOTAL_ROUNDS}`;
  playAgainBtn.hidden = false;
  playAgainBtn.focus();
}

// Registered once here; adding it in endGame() stacked a new listener every game
playAgainBtn.addEventListener("click", () => startGame(true));
nextBtn.addEventListener("click", nextRound);

init();
