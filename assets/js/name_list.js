// Shared by the name generators: random picks, and a list of names with Copy buttons
// (styled by assets/name-generator.css).

// Picks `count` different words.
export function sample(words, count) {
  const pool = [...words];
  return Array.from({ length: Math.min(count, pool.length) }, () =>
    pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

export function showNames(list, names) {
  list.replaceChildren(...names.map((text) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = text;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = "Copy";
    button.setAttribute("aria-label", `Copy ${text}`);
    button.addEventListener("click", () => copy(button, text));
    item.append(name, button);
    return item;
  }));
}

async function copy(button, text) {
  await navigator.clipboard.writeText(text);
  button.classList.add("copied");
  button.textContent = "Copied";
  setTimeout(() => {
    button.classList.remove("copied");
    button.textContent = "Copy";
  }, 1200);
}
