const $ = (selector) => document.querySelector(selector);
const categories = ["All", "Chicken", "Beef", "Lamb", "Seafood", "Vegan", "Vegetarian", "Dessert", "Starter", "Side", "Breakfast"];
const cuisines = ["Italian", "Spanish", "Greek", "Chinese", "Japanese", "Thai", "Vietnamese", "Mexican", "Turkish", "Moroccan", "British", "Canadian", "Jamaican"];
const featured = collection[0];
const home = [...collection.slice(1), featured];
const pageSize = 6;
let meals = home;
let page = 1;
let request = 0;
let detailRequest = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function photo(meal, className) {
  const image = element("img", "", className);
  image.src = meal.strMealThumb;
  image.alt = "";
  return image;
}

function metadata(meal) {
  return [meal.strCategory, meal.strArea].filter(Boolean).join("  ·  ");
}

function render() {
  const cards = $("#cards");
  cards.replaceChildren();
  for (const meal of meals.slice((page - 1) * pageSize, page * pageSize)) {
    const card = element("button", "", "card");
    const thumb = element("div", "", "thumb");
    thumb.append(photo(meal));
    const title = element("div", meal.strMeal, "card-name");
    const arrow = element("span", "↗");
    arrow.setAttribute("aria-hidden", "true");
    title.append(arrow);
    card.append(thumb, element("p", metadata(meal), "eyebrow"), title);
    card.onclick = () => openRecipe(meal);
    cards.append(card);
  }
  const pages = $("#pages");
  pages.replaceChildren();
  const total = Math.ceil(meals.length / pageSize);
  if (total <= 1) return;
  function pageButton(label, delta) {
    const button = element("button", label);
    button.disabled = page + delta < 1 || page + delta > total;
    button.onclick = () => {
      page += delta;
      render();
      $("#recipes").scrollIntoView();
    };
    return button;
  }
  pages.append(pageButton("Previous", -1), element("span", page + " / " + total), pageButton("Next", 1));
}

async function fetchMeals(endpoint) {
  const response = await fetch("https://www.themealdb.com/api/json/v1/1/" + endpoint, {signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error("Recipes unavailable");
  return (await response.json()).meals || [];
}

async function browse(mode = "all", value = "") {
  const id = ++request;
  page = 1;
  $("#status").replaceChildren();
  $("#section-title").textContent = mode === "search" ? "Results for “" + value + "”" : "Recipe collection";
  if (mode !== "search") $("#query").value = "";
  $("#cuisine").value = mode === "cuisine" ? value : "";
  for (const chip of $("#filters").children) {
    chip.setAttribute("aria-pressed", chip.value === (mode === "all" ? "All" : mode === "category" ? value : ""));
  }
  if (mode === "all") {
    meals = home;
    render();
    return;
  }
  const field = mode === "category" ? "strCategory" : "strArea";
  const local = home.filter(meal => mode === "search"
    ? meal.strMeal.toLowerCase().includes(value.toLowerCase())
    : meal[field] === value);
  meals = local;
  render();
  $("#status").textContent = "Searching recipes…";
  const endpoint = mode === "search" ? "search.php?s=" : mode === "category" ? "filter.php?c=" : "filter.php?a=";
  try {
    const results = await fetchMeals(endpoint + encodeURIComponent(value));
    if (id !== request) return;
    meals = results.map(meal => collection.find(item => item.idMeal === meal.idMeal)
      || (mode === "search" ? meal : {...meal, [field]: value}));
    $("#status").textContent = meals.length ? "" : "No recipes found. Try another name or filter.";
  } catch {
    if (id !== request) return;
    $("#status").textContent = local.length ? "Showing matches from the local collection. " : "The recipe service is unavailable. ";
    const retry = element("button", "Try again");
    retry.onclick = () => browse(mode, value);
    $("#status").append(retry);
  }
  page = 1;
  render();
}

function displayRecipe(meal) {
  const copy = element("div", "", "detail-copy");
  const title = element("h2", meal.strMeal);
  title.id = "detail-title";
  const list = element("ul");
  for (let i = 1; i <= 20; i++) {
    const ingredient = meal["strIngredient" + i]?.trim();
    if (ingredient) list.append(element("li", [meal["strMeasure" + i]?.trim(), ingredient].filter(Boolean).join(" ")));
  }
  copy.append(element("p", metadata(meal), "eyebrow"), title, element("h3", "Ingredients"), list,
    element("h3", "Method"), element("p", meal.strInstructions, "method"));
  if (meal.strYoutube?.startsWith("https://")) {
    const link = element("a", "Watch the recipe ↗");
    link.href = meal.strYoutube;
    link.target = "_blank";
    link.rel = "noopener";
    copy.append(link);
  }
  $("#detail-body").replaceChildren(photo(meal, "detail-photo"), copy);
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
    const recipe = meal.strInstructions ? meal : (await fetchMeals("lookup.php?i=" + encodeURIComponent(meal.idMeal)))[0];
    if (id === detailRequest && dialog.open) displayRecipe(recipe);
  } catch {
    if (id !== detailRequest || !dialog.open) return;
    const retry = element("button", "Try again", "primary");
    retry.onclick = () => openRecipe(meal);
    box.replaceChildren(message, element("p", "The recipe could not be loaded."), retry);
  }
}

$("#close").onclick = () => $("#detail").close();
$("#detail").onclick = event => {
  if (event.target !== $("#detail")) return;
  const rect = event.target.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
};
$("#featured").onclick = () => openRecipe(featured);
for (const name of categories) {
  const button = element("button", name === "All" ? "All recipes" : name);
  button.value = name;
  button.onclick = () => browse(name === "All" ? "all" : "category", name);
  $("#filters").append(button);
}
for (const name of cuisines) $("#cuisine").add(new Option(name, name));
$("#cuisine").onchange = event => browse(event.target.value ? "cuisine" : "all", event.target.value);
$("#search").onsubmit = event => {
  event.preventDefault();
  const query = $("#query").value.trim();
  browse(query ? "search" : "all", query);
  $("#recipes").scrollIntoView();
};
function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").setAttribute("aria-pressed", dark);
}
let preferredTheme;
try { preferredTheme = localStorage.getItem("theme"); } catch {}
setTheme(preferredTheme ? preferredTheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
$("#theme").onclick = () => {
  const dark = !document.documentElement.classList.contains("dark");
  setTheme(dark);
  try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
};
browse();
