const $ = (selector) => document.querySelector(selector);
const API_BASE = "https://www.themealdb.com/api/json/v1/1/";
const fallbackCategories = [
  "Chicken",
  "Beef",
  "Lamb",
  "Seafood",
  "Vegan",
  "Vegetarian",
  "Dessert",
  "Starter",
  "Side",
  "Breakfast",
  "Pasta",
  "Pork",
  "Miscellaneous",
  "Goat",
];
const popularCuisines = [
  "Italian",
  "Spanish",
  "Greek",
  "Chinese",
  "Japanese",
  "Thai",
  "Vietnamese",
  "Mexican",
  "Turkish",
  "Moroccan",
  "British",
  "Canadian",
  "Jamaican",
  "Irish",
  "Polish",
  "Portuguese",
  "Egyptian",
  "Malaysian",
  "Filipino",
];
const fridgeStaples = [
  "Chicken",
  "Egg",
  "Garlic",
  "Tomato",
  "Rice",
  "Potatoes",
  "Onion",
  "Butter",
  "Carrots",
  "Beef",
  "Mushrooms",
  "Lemon",
];
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

let featured = collection[Math.floor(Math.random() * collection.length)];
const home = [
  ...collection.filter((meal) => meal.idMeal !== featured.idMeal),
  featured,
];
const pageSize = 6;

const apiCache = new Map();
const inFlight = new Map();
let categoryData = [];
let allCategories = [...fallbackCategories];
let allAreas = [...popularCuisines];
let allIngredients = [];
const ingredientMap = new Map();

let meals = home;
let page = 1;
let request = 0;
let detailRequest = 0;

const state = {
  mode: "browse",
  category: "All",
  cuisine: "",
  query: "",
  letter: "A",
  fridgeExact: false,
};

let fridge = [];
try {
  const saved = JSON.parse(localStorage.getItem("daily-dish-fridge") || "[]");
  if (Array.isArray(saved))
    fridge = saved.filter((item) => typeof item === "string" && item.trim());
} catch {}

function saveFridge() {
  try {
    localStorage.setItem("daily-dish-fridge", JSON.stringify(fridge));
  } catch {}
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function ingredientThumbUrl(name, small = true) {
  const encoded = encodeURIComponent(name.trim());
  return `https://www.themealdb.com/images/ingredients/${encoded}${small ? "-small" : ""}.png`;
}

function makeThumb(name, className = "", size = 22) {
  const img = document.createElement("img");
  img.src = ingredientThumbUrl(name, true);
  img.alt = "";
  img.loading = "lazy";
  img.width = size;
  img.height = size;
  if (className) img.className = className;
  img.onerror = () => {
    img.hidden = true;
  };
  return img;
}

function photo(meal, className, lazy = false) {
  const image = element("img", "", className);
  image.src = meal.strMealThumb;
  image.alt = "";
  if (lazy) image.loading = "lazy";
  return image;
}

function metadata(meal) {
  return [meal.strCategory, meal.strArea].filter(Boolean).join("  ·  ");
}

async function fetchJson(endpoint) {
  if (apiCache.has(endpoint)) return apiCache.get(endpoint);
  if (inFlight.has(endpoint)) return inFlight.get(endpoint);
  const promise = fetch(API_BASE + endpoint, {
    signal: AbortSignal.timeout(10000),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error("Service unavailable");
      const data = await response.json();
      apiCache.set(endpoint, data);
      return data;
    })
    .finally(() => inFlight.delete(endpoint));
  inFlight.set(endpoint, promise);
  return promise;
}

async function fetchMeals(endpoint) {
  const data = await fetchJson(endpoint);
  return Array.isArray(data.meals) ? data.meals : [];
}

function isInFridge(ingredientName) {
  if (!fridge.length || !ingredientName) return false;
  const target = ingredientName.toLowerCase();
  return fridge.some((item) => {
    const f = item.toLowerCase();
    return target === f || target.includes(f) || f.includes(target);
  });
}

function updateFridgeBadge() {
  const badge = $("#fridge-count");
  badge.textContent = String(fridge.length);
  badge.hidden = fridge.length === 0;
  $("#fridge-clear").hidden = fridge.length === 0;
}

function renderSkeletons() {
  const cards = $("#cards");
  cards.replaceChildren();
  for (let i = 0; i < pageSize; i++) {
    const skel = element("div", "", "skeleton-card");
    skel.setAttribute("aria-hidden", "true");
    skel.append(
      element("div", "", "skeleton-thumb"),
      element("div", "", "skeleton-line"),
      element("div", "", "skeleton-line title"),
    );
    cards.append(skel);
  }
  $("#pages").replaceChildren();
}

function renderStatus(message, actionLabel, onAction) {
  const status = $("#status");
  status.replaceChildren();
  if (!message && !actionLabel) return;
  if (message) status.append(document.createTextNode(message + " "));
  if (actionLabel && onAction) {
    const btn = element("button", actionLabel);
    btn.type = "button";
    btn.onclick = onAction;
    status.append(btn);
  }
}

function render() {
  const cards = $("#cards");
  cards.replaceChildren();
  const visible = meals.slice((page - 1) * pageSize, page * pageSize);
  for (let i = 0; i < visible.length; i++) {
    const meal = visible[i];
    const card = element("button", "", "card");
    card.type = "button";
    const thumb = element("div", "", "thumb");
    thumb.append(photo(meal, "", true));
    if (Array.isArray(meal._matched) && meal._matched.length) {
      const total = meal._totalFridge || fridge.length;
      const isExact = meal._matched.length === total;
      const badge = element(
        "span",
        isExact
          ? `Exact match · ${meal._matched.length}/${total}`
          : `${meal._matched.length}/${total} in fridge`,
        isExact ? "match-badge exact" : "match-badge",
      );
      thumb.append(badge);
    }
    const title = element("div", meal.strMeal, "card-name");
    const arrow = element("span", "↗");
    arrow.setAttribute("aria-hidden", "true");
    title.append(arrow);
    card.append(thumb, element("p", metadata(meal), "eyebrow"), title);
    if (Array.isArray(meal._matched) && meal._matched.length) {
      card.append(
        element("p", "Has: " + meal._matched.join(", "), "card-matched-note"),
      );
    }
    card.onclick = () => openRecipe(meal);
    cards.append(card);
  }
  const pages = $("#pages");
  pages.replaceChildren();
  const total = Math.ceil(meals.length / pageSize);
  if (total <= 1) return;
  function pageButton(label, delta) {
    const button = element("button", label);
    button.type = "button";
    button.disabled = page + delta < 1 || page + delta > total;
    button.onclick = () => {
      page += delta;
      render();
      $("#recipes").scrollIntoView();
    };
    return button;
  }
  pages.append(
    pageButton("Previous", -1),
    element("span", page + " / " + total),
    pageButton("Next", 1),
  );
}

function renderCategoriesGrid() {
  const grid = $("#categories-grid");
  grid.replaceChildren();
  if (!categoryData.length) {
    grid.append(element("p", "Loading categories…"));
    return;
  }
  categoryData.forEach((cat, idx) => {
    const card = element("button", "", "cat-card");
    card.type = "button";
    const img = element("img", "", "cat-thumb");
    img.src = cat.strCategoryThumb;
    img.alt = "";
    img.loading = "lazy";
    const heading = element("h3", cat.strCategory);
    const arrow = element("span", "↗");
    arrow.setAttribute("aria-hidden", "true");
    heading.append(arrow);
    const desc = element("p", cat.strCategoryDescription || "", "cat-desc");
    card.append(img, heading, desc);
    card.onclick = () => {
      state.category = cat.strCategory;
      state.query = "";
      $("#query").value = "";
      setMode("browse");
    };
    grid.append(card);
  });
}

function renderCategoryChips() {
  const filters = $("#filters");
  filters.replaceChildren();
  for (const name of ["All", ...allCategories]) {
    const button = element("button", name === "All" ? "All recipes" : name);
    button.type = "button";
    button.value = name;
    button.setAttribute(
      "aria-pressed",
      String(!state.query && state.category === name),
    );
    button.onclick = () => {
      state.category = name;
      state.query = "";
      $("#query").value = "";
      browse();
    };
    filters.append(button);
  }
}

function renderCuisineOptions(filterText = "") {
  const container = $("#cuisine-options");
  container.replaceChildren();
  const term = filterText.trim().toLowerCase();

  function addOption(label, value) {
    const option = element("button", label, "select-option");
    option.type = "button";
    option.setAttribute("role", "option");
    option.dataset.value = value;
    option.setAttribute("aria-selected", String(state.cuisine === value));
    option.onclick = () => {
      toggleCuisineMenu(false);
      $("#cuisine").focus();
      state.cuisine = value;
      state.query = "";
      $("#query").value = "";
      if (state.mode === "categories") setMode("browse");
      else if (state.mode === "fridge") runFridgeMatch();
      else browse();
    };
    container.append(option);
  }

  if (!term) addOption("All cuisines", "");
  const popular = popularCuisines.filter(
    (name) =>
      allAreas.includes(name) && (!term || name.toLowerCase().includes(term)),
  );
  const others = allAreas.filter(
    (name) =>
      !popularCuisines.includes(name) &&
      (!term || name.toLowerCase().includes(term)),
  );

  if (popular.length) {
    container.append(element("div", "Popular", "select-group-label"));
    popular.forEach((name) => addOption(name, name));
  }
  if (others.length) {
    container.append(
      element(
        "div",
        popular.length ? "More regions" : "Regions",
        "select-group-label",
      ),
    );
    others.forEach((name) => addOption(name, name));
  }
  if (!popular.length && !others.length && term) {
    container.append(
      element("div", "No matching cuisines", "select-group-label"),
    );
  }
}

function setCuisineValue(value) {
  $("#cuisine .select-label").textContent = value || "All cuisines";
  $("#cuisine").dataset.active = value ? "true" : "false";
  for (const option of $("#cuisine-options").querySelectorAll(
    ".select-option",
  )) {
    option.setAttribute(
      "aria-selected",
      String(option.dataset.value === value),
    );
  }
}

function toggleCuisineMenu(open) {
  const trigger = $("#cuisine");
  const menu = $("#cuisine-menu");
  const next = typeof open === "boolean" ? open : menu.hidden;
  trigger.setAttribute("aria-expanded", String(next));
  menu.hidden = !next;
  if (next) {
    $("#cuisine-search").value = "";
    renderCuisineOptions("");
    $("#cuisine-search").focus();
  }
}

function renderFridgeBasket() {
  const basket = $("#fridge-basket");
  basket.replaceChildren();
  for (const name of fridge) {
    const chip = element("span", "", "fridge-chip");
    chip.append(makeThumb(name), element("span", name));
    const remove = element("button", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + name);
    remove.onclick = () => {
      fridge = fridge.filter(
        (item) => item.toLowerCase() !== name.toLowerCase(),
      );
      saveFridge();
      renderFridgeBasket();
      renderFridgeStaples();
      updateFridgeBadge();
      if (state.mode === "fridge") runFridgeMatch();
    };
    chip.append(remove);
    basket.append(chip);
  }
  updateFridgeBadge();
}

function renderFridgeStaples() {
  const wrap = $("#fridge-staples");
  wrap.replaceChildren();
  for (const name of fridgeStaples) {
    const active = fridge.some(
      (item) => item.toLowerCase() === name.toLowerCase(),
    );
    const btn = element("button", "", "staple-chip");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(active));
    btn.append(makeThumb(name), element("span", name));
    btn.onclick = () => {
      if (active) {
        fridge = fridge.filter(
          (item) => item.toLowerCase() !== name.toLowerCase(),
        );
      } else {
        fridge = [...fridge, name];
      }
      saveFridge();
      renderFridgeBasket();
      renderFridgeStaples();
      if (state.mode === "fridge") runFridgeMatch();
    };
    wrap.append(btn);
  }
}

function addFridgeIngredient(rawName) {
  const clean = rawName.trim();
  if (!clean) return;
  const canonical =
    ingredientMap.get(clean.toLowerCase())?.strIngredient || clean;
  if (!fridge.some((item) => item.toLowerCase() === canonical.toLowerCase())) {
    fridge = [...fridge, canonical];
    saveFridge();
  }
  $("#fridge-input").value = "";
  $("#fridge-suggestions").hidden = true;
  $("#fridge-input").setAttribute("aria-expanded", "false");
  renderFridgeBasket();
  renderFridgeStaples();
  if (state.mode === "fridge") runFridgeMatch();
}

function renderFridgeSuggestions(term) {
  const list = $("#fridge-suggestions");
  list.replaceChildren();
  const q = term.trim().toLowerCase();
  if (!q) {
    list.hidden = true;
    $("#fridge-input").setAttribute("aria-expanded", "false");
    return;
  }
  const source = allIngredients.length
    ? allIngredients.map((i) => i.strIngredient)
    : fridgeStaples;
  const matches = source
    .filter(
      (name) =>
        name.toLowerCase().includes(q) &&
        !fridge.some((f) => f.toLowerCase() === name.toLowerCase()),
    )
    .sort((a, b) => {
      const aStarts = a.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.localeCompare(b);
    })
    .slice(0, 10);

  if (!matches.length) {
    list.hidden = true;
    $("#fridge-input").setAttribute("aria-expanded", "false");
    return;
  }
  for (const name of matches) {
    const li = document.createElement("li");
    const btn = element("button", "", "fridge-suggestion");
    btn.type = "button";
    btn.setAttribute("role", "option");
    btn.append(makeThumb(name), element("span", name));
    btn.onclick = () => {
      addFridgeIngredient(name);
      $("#fridge-input").focus();
    };
    li.append(btn);
    list.append(li);
  }
  list.hidden = false;
  $("#fridge-input").setAttribute("aria-expanded", "true");
}

function renderAZBar() {
  const wrap = $("#az-letters");
  wrap.replaceChildren();
  for (const letter of letters) {
    const btn = element("button", letter, "az-btn");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(state.letter === letter));
    btn.onclick = () => {
      state.letter = letter;
      renderAZBar();
      runAZBrowse();
    };
    wrap.append(btn);
  }
}

function resetFilters() {
  state.category = "All";
  state.cuisine = "";
  state.query = "";
  $("#query").value = "";
  $("#clear-search").hidden = true;
  browse();
}

function setMode(nextMode) {
  state.mode = nextMode;
  for (const tab of document.querySelectorAll(".mode-tab")) {
    tab.setAttribute("aria-selected", String(tab.dataset.mode === nextMode));
  }
  $("#filters").hidden = nextMode !== "browse";
  $("#fridge-panel").hidden = nextMode !== "fridge";
  $("#az-panel").hidden = nextMode !== "az";
  $("#categories-grid").hidden = nextMode !== "categories";
  $("#cards").hidden = nextMode === "categories";
  $("#pages").hidden = nextMode === "categories";
  $("#cuisine-select").hidden = nextMode === "categories" || nextMode === "az";

  if (nextMode === "categories") {
    $("#section-title").textContent = "Browse categories";
    renderStatus("");
    renderCategoriesGrid();
  } else if (nextMode === "fridge") {
    $("#section-title").textContent = "From your fridge";
    renderFridgeBasket();
    renderFridgeStaples();
    runFridgeMatch();
  } else if (nextMode === "az") {
    renderAZBar();
    runAZBrowse();
  } else {
    browse();
  }
}

async function runAZBrowse() {
  const id = ++request;
  page = 1;
  const letter = state.letter;
  $("#section-title").textContent = `Starting with “${letter}”`;
  renderSkeletons();
  renderStatus(`Loading recipes starting with ${letter}…`);
  try {
    const results = await fetchMeals(
      "search.php?f=" + encodeURIComponent(letter.toLowerCase()),
    );
    if (id !== request || state.mode !== "az") return;
    meals = results.map(
      (meal) => collection.find((item) => item.idMeal === meal.idMeal) || meal,
    );
    renderStatus(
      meals.length
        ? `${meals.length} ${meals.length === 1 ? "recipe" : "recipes"} starting with ${letter}.`
        : `No recipes start with “${letter}”. Try another letter.`,
    );
  } catch {
    if (id !== request || state.mode !== "az") return;
    meals = home.filter((m) => m.strMeal.toUpperCase().startsWith(letter));
    renderStatus(
      meals.length
        ? "Showing local matches."
        : "The recipe service is unavailable.",
      "Try again",
      runAZBrowse,
    );
  }
  render();
}

function scoreLocalFridge() {
  return home
    .map((meal) => {
      const mealIngredients = [];
      for (let i = 1; i <= 20; i++) {
        const ing = meal["strIngredient" + i]?.trim();
        if (ing) mealIngredients.push(ing.toLowerCase());
      }
      const matched = fridge.filter((f) => {
        const q = f.toLowerCase();
        return mealIngredients.some(
          (mi) => mi === q || mi.includes(q) || q.includes(mi),
        );
      });
      return { ...meal, _matched: matched, _totalFridge: fridge.length };
    })
    .filter((m) =>
      state.fridgeExact
        ? m._matched.length === fridge.length
        : m._matched.length > 0,
    )
    .filter((m) => !state.cuisine || m.strArea === state.cuisine)
    .sort((a, b) => b._matched.length - a._matched.length);
}

async function runFridgeMatch() {
  const id = ++request;
  page = 1;
  setCuisineValue(state.cuisine);
  $("#section-title").textContent = "From your fridge";
  if (!fridge.length) {
    meals = [];
    render();
    renderStatus(
      "Add one or more ingredients above (or tap a quick-add staple) to discover matching recipes.",
    );
    return;
  }

  renderSkeletons();
  renderStatus(
    `Matching recipes with ${fridge.length} fridge ${fridge.length === 1 ? "ingredient" : "ingredients"}…`,
  );

  try {
    const requests = fridge.map((name) =>
      fetchMeals("filter.php?i=" + encodeURIComponent(name)),
    );
    if (state.cuisine)
      requests.push(
        fetchMeals("filter.php?a=" + encodeURIComponent(state.cuisine)),
      );
    const responses = await Promise.all(requests);
    if (id !== request || state.mode !== "fridge") return;

    const areaIds = state.cuisine
      ? new Set(responses.pop().map((m) => m.idMeal))
      : null;
    const byId = new Map();

    responses.forEach((list, idx) => {
      const ingName = fridge[idx];
      for (const raw of list) {
        if (areaIds && !areaIds.has(raw.idMeal)) continue;
        const existing = byId.get(raw.idMeal);
        if (existing) {
          if (!existing._matched.includes(ingName))
            existing._matched.push(ingName);
        } else {
          const base =
            collection.find((item) => item.idMeal === raw.idMeal) || raw;
          byId.set(raw.idMeal, {
            ...base,
            ...(state.cuisine && !base.strArea
              ? { strArea: state.cuisine }
              : {}),
            _matched: [ingName],
            _totalFridge: fridge.length,
          });
        }
      }
    });

    let ranked = [...byId.values()];
    if (state.fridgeExact) {
      ranked = ranked.filter((m) => m._matched.length === fridge.length);
    }
    ranked.sort(
      (a, b) =>
        b._matched.length - a._matched.length ||
        a.strMeal.localeCompare(b.strMeal),
    );
    meals = ranked;

    const exactCount = ranked.filter(
      (m) => m._matched.length === fridge.length,
    ).length;
    if (!ranked.length) {
      renderStatus(
        state.fridgeExact
          ? "No recipes contain every ingredient together."
          : "No recipes matched those ingredients.",
        state.fridgeExact ? "Show partial matches" : "Clear fridge",
        state.fridgeExact
          ? () => {
              state.fridgeExact = false;
              $("#match-best").setAttribute("aria-pressed", "true");
              $("#match-exact").setAttribute("aria-pressed", "false");
              runFridgeMatch();
            }
          : () => {
              fridge = [];
              saveFridge();
              renderFridgeBasket();
              renderFridgeStaples();
              runFridgeMatch();
            },
      );
    } else if (state.cuisine) {
      renderStatus(
        `Found ${ranked.length} ${state.cuisine} ${ranked.length === 1 ? "recipe" : "recipes"} (${exactCount} exact ${exactCount === 1 ? "match" : "matches"}).`,
      );
    } else {
      renderStatus(
        `Found ${ranked.length} ${ranked.length === 1 ? "recipe" : "recipes"} — ${exactCount} exact ${exactCount === 1 ? "match" : "matches"}.`,
      );
    }
  } catch {
    if (id !== request || state.mode !== "fridge") return;
    meals = scoreLocalFridge();
    renderStatus(
      meals.length
        ? "Showing matches from the local collection."
        : "Could not reach the recipe service.",
      "Try again",
      runFridgeMatch,
    );
  }
  render();
}

async function browse() {
  const id = ++request;
  page = 1;
  const { category, cuisine, query } = state;
  const hasFilters = category !== "All" || Boolean(cuisine) || Boolean(query);

  $("#status").replaceChildren();
  $("#section-title").textContent = query
    ? `Results for “${query}”`
    : "Recipe collection";
  $("#clear-search").hidden = !$("#query").value;
  setCuisineValue(cuisine);
  for (const chip of $("#filters").children) {
    chip.setAttribute(
      "aria-pressed",
      String(chip.value === (query ? "" : category)),
    );
  }

  if (!hasFilters) {
    meals = home;
    render();
    return;
  }

  const local = home.filter((meal) => {
    if (query)
      return (
        meal.strMeal.toLowerCase().includes(query.toLowerCase()) ||
        (meal.strTags || "").toLowerCase().includes(query.toLowerCase())
      );
    if (category !== "All" && meal.strCategory !== category) return false;
    if (cuisine && meal.strArea !== cuisine) return false;
    return true;
  });

  if (local.length) {
    meals = local;
    render();
    renderStatus("Searching recipes…");
  } else {
    renderSkeletons();
    renderStatus("Searching recipes…");
  }

  try {
    let results;
    if (query) {
      results = await fetchMeals("search.php?s=" + encodeURIComponent(query));
    } else if (category !== "All" && cuisine) {
      const [byCat, byArea] = await Promise.all([
        fetchMeals("filter.php?c=" + encodeURIComponent(category)),
        fetchMeals("filter.php?a=" + encodeURIComponent(cuisine)),
      ]);
      const areaIds = new Set(byArea.map((m) => m.idMeal));
      results = byCat.filter((m) => areaIds.has(m.idMeal));
    } else if (category !== "All") {
      results = await fetchMeals(
        "filter.php?c=" + encodeURIComponent(category),
      );
    } else {
      results = await fetchMeals("filter.php?a=" + encodeURIComponent(cuisine));
    }
    if (id !== request || state.mode !== "browse") return;
    meals = results.map(
      (meal) =>
        collection.find((item) => item.idMeal === meal.idMeal) || {
          ...meal,
          ...(category !== "All" && !meal.strCategory
            ? { strCategory: category }
            : {}),
          ...(cuisine && !meal.strArea ? { strArea: cuisine } : {}),
        },
    );
    if (!meals.length) {
      const msg =
        cuisine && category === "All" && !query
          ? `No recipes listed for ${cuisine} yet.`
          : "No recipes found. Try another name or filter.";
      renderStatus(msg, "Clear filters", resetFilters);
    } else if (category !== "All" && cuisine) {
      renderStatus(
        `Showing ${meals.length} ${cuisine} ${category.toLowerCase()} ${meals.length === 1 ? "recipe" : "recipes"}.`,
        "Clear filters",
        resetFilters,
      );
    } else {
      renderStatus("");
    }
  } catch {
    if (id !== request || state.mode !== "browse") return;
    meals = local;
    renderStatus(
      local.length
        ? "Showing matches from the local collection."
        : "The recipe service is unavailable.",
      "Try again",
      browse,
    );
  }
  page = 1;
  render();
}

function formatSteps(instructions) {
  const raw = (instructions || "")
    .split(/\r?\n+/)
    .map((line) =>
      line.replace(/^(?:step\s*\d+[:.\-\s]*|\d+[.)]\s*)/i, "").trim(),
    )
    .filter((line) => line.length > 2);
  const steps = raw.length ? raw : [instructions || ""];
  const ol = element("ol", "", "method-steps");
  steps.forEach((text, index) => {
    const li = element("li");
    const num = element("span", String(index + 1), "step-num");
    num.setAttribute("aria-hidden", "true");
    const body = element("div", "", "step-body");
    const colonMatch = text.match(/^([^:]{3,42}):\s+([\s\S]+)$/);
    if (colonMatch) {
      body.append(
        element("strong", colonMatch[1].trim(), "step-title"),
        element("span", colonMatch[2].trim()),
      );
    } else {
      body.append(element("span", text));
    }
    li.append(num, body);
    ol.append(li);
  });
  return { list: ol, count: steps.length };
}

function displayRecipe(meal) {
  const layout = element("div", "", "detail-layout");
  const media = element("div", "", "detail-media");
  const header = element("div", "", "detail-header");
  const content = element("div", "", "detail-content");

  const title = element("h2", meal.strMeal);
  title.id = "detail-title";
  header.append(element("p", metadata(meal), "eyebrow"), title);

  const method = formatSteps(meal.strInstructions);

  const ingredients = [];
  const list = element("ul", "", "ingredient-list");
  let checkedCount = 0;

  const prepWrap = element("div", "", "prep-wrap");
  const prepLabel = element("div", "", "prep-label");
  const prepCountEl = element("span", "");
  const prepHintEl = element("span", "Check off as you go");
  prepLabel.append(prepCountEl, prepHintEl);
  const prepTrack = element("div", "", "prep-track");
  const prepFill = element("div", "", "prep-fill");
  prepTrack.append(prepFill);
  prepWrap.append(prepLabel, prepTrack);

  function updatePrep() {
    const total = ingredients.length || 1;
    prepCountEl.textContent = `${checkedCount} of ${ingredients.length} prepped`;
    prepFill.style.width = Math.round((checkedCount / total) * 100) + "%";
  }

  for (let i = 1; i <= 20; i++) {
    const ingredient = meal["strIngredient" + i]?.trim();
    if (!ingredient) continue;
    const measure = meal["strMeasure" + i]?.trim() || "";
    const text = [measure, ingredient].filter(Boolean).join(" ");
    ingredients.push(text);
    const li = element("li");
    const row = element("div", "", "ingredient-row");
    const btn = element("button", "", "ingredient-item");
    btn.type = "button";
    btn.setAttribute("aria-pressed", "false");
    const box = element("span", "✓", "ingredient-box");
    box.setAttribute("aria-hidden", "true");
    const textWrap = element("span", "", "ingredient-text");
    textWrap.append(element("span", ingredient, "ingredient-name"));
    if (measure)
      textWrap.append(element("span", measure, "ingredient-measure"));
    btn.append(box, makeThumb(ingredient, "ingredient-thumb", 42), textWrap);
    btn.onclick = () => {
      const next = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(next));
      checkedCount += next ? 1 : -1;
      updatePrep();
    };
    row.append(btn);

    if (isInFridge(ingredient)) {
      row.append(element("span", "In fridge", "in-fridge-pill"));
    }

    const infoData = ingredientMap.get(ingredient.toLowerCase());
    const infoBtn = element("button", "i", "ingredient-info-btn");
    infoBtn.type = "button";
    infoBtn.setAttribute("aria-label", "About " + ingredient);
    infoBtn.setAttribute("aria-expanded", "false");
    const descBox = element("div", "", "ingredient-desc");
    descBox.hidden = true;
    const descText = infoData?.strDescription
      ? infoData.strDescription.split(/\r?\n/)[0].slice(0, 260) +
        (infoData.strDescription.length > 260 ? "…" : "")
      : `Find more recipes that use ${ingredient}.`;
    const findBtn = element("button", `Use ${ingredient} in fridge matcher →`);
    findBtn.type = "button";
    findBtn.onclick = () => {
      $("#detail").close();
      addFridgeIngredient(ingredient);
      setMode("fridge");
      $("#recipes").scrollIntoView();
    };
    descBox.append(element("span", descText), findBtn);
    infoBtn.onclick = () => {
      const open = descBox.hidden;
      descBox.hidden = !open;
      infoBtn.setAttribute("aria-expanded", String(open));
    };
    row.append(infoBtn);

    li.append(row, descBox);
    list.append(li);
  }

  const stats = element("div", "", "detail-stats");
  stats.append(
    element(
      "span",
      `${ingredients.length} ${ingredients.length === 1 ? "ingredient" : "ingredients"}`,
    ),
    element("span", "·", "stat-dot"),
    element("span", `${method.count} ${method.count === 1 ? "step" : "steps"}`),
  );
  header.append(stats);

  if (meal.strTags) {
    const tags = meal.strTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length) {
      const tagRow = element("div", "", "recipe-tags");
      for (const tag of tags) {
        const tagBtn = element("button", "#" + tag, "recipe-tag");
        tagBtn.type = "button";
        tagBtn.onclick = () => {
          $("#detail").close();
          state.query = tag;
          state.category = "All";
          state.cuisine = "";
          $("#query").value = tag;
          setMode("browse");
          $("#recipes").scrollIntoView();
        };
        tagRow.append(tagBtn);
      }
      header.append(tagRow);
    }
  }

  if (ingredients.length) {
    updatePrep();
    header.append(prepWrap);
  }

  const links = element("div", "", "detail-links");
  if (meal.strYoutube?.startsWith("https://")) {
    const link = element(
      "a",
      "Watch the recipe ↗",
      "detail-link-btn accent-link",
    );
    link.href = meal.strYoutube;
    link.target = "_blank";
    link.rel = "noopener";
    links.append(link);
  }
  if (meal.strSource?.startsWith("https://")) {
    const srcLink = element("a", "Original source ↗", "detail-link-btn");
    srcLink.href = meal.strSource;
    srcLink.target = "_blank";
    srcLink.rel = "noopener";
    links.append(srcLink);
  }
  if (links.children.length) header.append(links);

  media.append(photo(meal, "detail-photo"), header);

  const ingHead = element("div", "", "ingredients-head");
  const copyBtn = element("button", "Copy ingredients", "copy-btn");
  copyBtn.type = "button";
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(ingredients.join("\n"));
      copyBtn.textContent = "Copied!";
    } catch {
      copyBtn.textContent = "Copy failed";
    }
    setTimeout(() => {
      copyBtn.textContent = "Copy ingredients";
    }, 1800);
  };
  ingHead.append(element("h3", "Ingredients", "detail-section-title"), copyBtn);

  const methodSec = element("section", "", "method-section");
  methodSec.append(
    element("h3", "Method", "detail-section-title"),
    method.list,
  );

  content.append(ingHead, list, methodSec);
  layout.append(media, content);
  $("#detail-body").replaceChildren(layout);
}

async function openRecipe(meal) {
  const id = ++detailRequest;
  const dialog = $("#detail");
  const message = element("h2", meal.strMeal);
  message.id = "detail-title";
  const box = element("div", "", "detail-copy");
  box.append(message, element("p", "Loading recipe…"));
  $("#detail-body").replaceChildren(box);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  try {
    const recipe = meal.strInstructions
      ? meal
      : (
          await fetchMeals("lookup.php?i=" + encodeURIComponent(meal.idMeal))
        )[0];
    if (!recipe) throw new Error("Recipe not found");
    if (id === detailRequest && dialog.open) displayRecipe(recipe);
  } catch {
    if (id !== detailRequest || !dialog.open) return;
    const retry = element("button", "Try again", "primary");
    retry.type = "button";
    retry.onclick = () => openRecipe(meal);
    box.replaceChildren(
      message,
      element("p", "The recipe could not be loaded."),
      retry,
    );
  }
}

function describeMeal(meal) {
  const items = [];
  for (let i = 1; i <= 20 && items.length < 3; i++) {
    const ing = meal["strIngredient" + i]?.trim();
    if (ing) items.push(ing.toLowerCase());
  }
  const kind = [meal.strArea, meal.strCategory?.toLowerCase()]
    .filter(Boolean)
    .join(" ");
  const lead = kind ? `A ${kind} favourite` : "A flavourful dish";
  if (!items.length) return `${lead} from our kitchen.`;
  const list =
    items.length === 1
      ? items[0]
      : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  return `${lead} made with ${list}.`;
}

function renderFeatured(meal) {
  featured = meal;
  const title = $("#featured-title");
  title.replaceChildren();
  const words = meal.strMeal.trim().split(/\s+/);
  const last = words.pop();
  if (words.length) {
    title.append(
      document.createTextNode(words.join(" ")),
      document.createElement("br"),
    );
  }
  title.append(element("em", last + "."));
  $(".feature .description").textContent = describeMeal(meal);
  const pill = $("#featured-pill");
  if (pill) {
    const meta = metadata(meal);
    pill.textContent = meta;
    pill.hidden = !meta;
  }
  const img = $(".feature-photo");
  img.src = meal.strMealThumb;
  img.alt = meal.strMeal;
}

async function bootstrapCatalog() {
  const [catsRes, catListRes, areasRes, ingRes] = await Promise.allSettled([
    fetchJson("categories.php"),
    fetchMeals("list.php?c=list"),
    fetchMeals("list.php?a=list"),
    fetchMeals("list.php?i=list"),
  ]);

  if (
    catsRes.status === "fulfilled" &&
    Array.isArray(catsRes.value.categories)
  ) {
    categoryData = catsRes.value.categories;
    allCategories = categoryData.map((c) => c.strCategory).filter(Boolean);
    renderCategoryChips();
    if (state.mode === "categories") renderCategoriesGrid();
  } else if (catListRes.status === "fulfilled" && catListRes.value.length) {
    allCategories = catListRes.value.map((c) => c.strCategory).filter(Boolean);
    renderCategoryChips();
  }

  if (areasRes.status === "fulfilled" && areasRes.value.length) {
    allAreas = areasRes.value
      .map((a) => a.strArea)
      .filter((a) => a && a !== "Unknown");
    renderCuisineOptions($("#cuisine-search").value);
  }

  if (ingRes.status === "fulfilled" && ingRes.value.length) {
    allIngredients = ingRes.value.filter((i) => i.strIngredient);
    ingredientMap.clear();
    for (const item of allIngredients) {
      ingredientMap.set(item.strIngredient.toLowerCase(), item);
    }
    if (document.activeElement === $("#fridge-input")) {
      renderFridgeSuggestions($("#fridge-input").value);
    }
  }
}

// Event bindings
$("#close").onclick = () => $("#detail").close();
$("#detail").onclick = (event) => {
  if (event.target !== $("#detail")) return;
  const rect = event.target.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    event.target.close();
};

$("#featured").onclick = () => openRecipe(featured);
$("#shuffle-featured").onclick = async () => {
  const btn = $("#shuffle-featured");
  btn.disabled = true;
  btn.textContent = "Picking…";
  try {
    apiCache.delete("random.php");
    const [randomMeal] = await fetchMeals("random.php");
    if (randomMeal && randomMeal.idMeal !== featured.idMeal) {
      renderFeatured(randomMeal);
    } else {
      const pool = collection.filter((m) => m.idMeal !== featured.idMeal);
      renderFeatured(
        pool[Math.floor(Math.random() * pool.length)] || collection[0],
      );
    }
  } catch {
    const pool = collection.filter((m) => m.idMeal !== featured.idMeal);
    renderFeatured(
      pool[Math.floor(Math.random() * pool.length)] || collection[0],
    );
  } finally {
    btn.disabled = false;
    const icon = element("span", "↻", "spin-icon");
    icon.setAttribute("aria-hidden", "true");
    btn.replaceChildren(document.createTextNode("Surprise me "), icon);
  }
};

for (const tab of document.querySelectorAll(".mode-tab")) {
  tab.onclick = () => setMode(tab.dataset.mode);
}

$("#cuisine").onclick = () => toggleCuisineMenu();
$("#cuisine").onkeydown = (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    toggleCuisineMenu(true);
  } else if (event.key === "Escape") {
    toggleCuisineMenu(false);
  }
};
$("#cuisine-search").oninput = (event) =>
  renderCuisineOptions(event.target.value);
$("#cuisine-search").onkeydown = (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    $("#cuisine-options").querySelector(".select-option")?.focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    toggleCuisineMenu(false);
    $("#cuisine").focus();
  }
};
$("#cuisine-options").onkeydown = (event) => {
  const options = [...$("#cuisine-options").querySelectorAll(".select-option")];
  const index = options.indexOf(document.activeElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    options[(index + 1) % options.length]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (index === 0) $("#cuisine-search").focus();
    else options[(index - 1 + options.length) % options.length]?.focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    toggleCuisineMenu(false);
    $("#cuisine").focus();
  }
};

$("#fridge-input").oninput = (event) =>
  renderFridgeSuggestions(event.target.value);
$("#fridge-input").onkeydown = (event) => {
  const list = $("#fridge-suggestions");
  if (event.key === "Enter") {
    event.preventDefault();
    const first = !list.hidden
      ? list.querySelector(".fridge-suggestion")
      : null;
    if (first) first.click();
    else addFridgeIngredient($("#fridge-input").value);
  } else if (event.key === "ArrowDown" && !list.hidden) {
    event.preventDefault();
    list.querySelector(".fridge-suggestion")?.focus();
  } else if (event.key === "Escape") {
    list.hidden = true;
    $("#fridge-input").setAttribute("aria-expanded", "false");
  }
};
$("#fridge-suggestions").onkeydown = (event) => {
  const opts = [
    ...$("#fridge-suggestions").querySelectorAll(".fridge-suggestion"),
  ];
  const index = opts.indexOf(document.activeElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    opts[(index + 1) % opts.length]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (index === 0) $("#fridge-input").focus();
    else opts[(index - 1 + opts.length) % opts.length]?.focus();
  } else if (event.key === "Escape") {
    $("#fridge-suggestions").hidden = true;
    $("#fridge-input").focus();
  }
};
$("#fridge-add").onclick = () => addFridgeIngredient($("#fridge-input").value);
$("#fridge-clear").onclick = () => {
  fridge = [];
  saveFridge();
  renderFridgeBasket();
  renderFridgeStaples();
  if (state.mode === "fridge") runFridgeMatch();
};
$("#match-best").onclick = () => {
  state.fridgeExact = false;
  $("#match-best").setAttribute("aria-pressed", "true");
  $("#match-exact").setAttribute("aria-pressed", "false");
  runFridgeMatch();
};
$("#match-exact").onclick = () => {
  state.fridgeExact = true;
  $("#match-exact").setAttribute("aria-pressed", "true");
  $("#match-best").setAttribute("aria-pressed", "false");
  runFridgeMatch();
};

document.addEventListener("click", (event) => {
  if (
    !$("#cuisine-select").contains(event.target) &&
    !$("#cuisine-menu").hidden
  ) {
    toggleCuisineMenu(false);
  }
  if (
    !$(".fridge-input-wrap").contains(event.target) &&
    !$("#fridge-suggestions").hidden
  ) {
    $("#fridge-suggestions").hidden = true;
    $("#fridge-input").setAttribute("aria-expanded", "false");
  }
});

$("#query").oninput = () => {
  $("#clear-search").hidden = !$("#query").value;
};
$("#clear-search").onclick = () => {
  $("#query").value = "";
  $("#clear-search").hidden = true;
  if (state.query) {
    state.query = "";
    setMode("browse");
  }
  $("#query").focus();
};
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey)
    return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || $("#detail").open) return;
  event.preventDefault();
  $("#query").focus();
});
$("#search").onsubmit = (event) => {
  event.preventDefault();
  const query = $("#query").value.trim();
  state.query = query;
  if (query) {
    state.category = "All";
    state.cuisine = "";
  }
  setMode("browse");
  $("#recipes").scrollIntoView();
};

function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").setAttribute("aria-pressed", dark);
}
let preferredTheme;
try {
  preferredTheme = localStorage.getItem("theme");
} catch {}
setTheme(
  preferredTheme
    ? preferredTheme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches,
);
$("#theme").onclick = () => {
  const dark = !document.documentElement.classList.contains("dark");
  setTheme(dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {}
};

// Initial render & API hydration
renderFeatured(featured);
renderCategoryChips();
renderCuisineOptions("");
renderFridgeBasket();
renderFridgeStaples();
renderAZBar();
browse();
bootstrapCatalog();
