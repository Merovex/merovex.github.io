import { Application, Controller } from "https://unpkg.com/@hotwired/stimulus/dist/stimulus.js"
window.Stimulus = window.Stimulus || Application.start()
// Connects to data-controller="ship-name"
// Adjective + noun ship names for a faction and ship class. The word lists live in
// _data/bloc_names.json (faction → civilian/military → class → adjectives, nouns)
// and are inlined as a JSON script tag. The pills are built from that data, so a
// faction or class added there shows up here.
Stimulus.register("ship-name", class extends Controller {
  static targets = ["data", "factions", "dial", "list"];

  COUNT = 6;

  connect() {
    this.fleets = JSON.parse(this.dataTarget.textContent);
    this.selectFaction(Object.keys(this.fleets)[0]);
  }

  setFaction(event) { this.selectFaction(event.params.key); }

  setClass(event) {
    this.role = event.params.role;
    this.shipClass = event.params.key;
    this.render();
    this.roll();
  }

  selectFaction(faction) {
    this.faction = faction;
    // Keep the chosen class if the new faction has it; otherwise use its first one.
    const fleet = this.fleets[faction];
    if (!fleet[this.role]?.[this.shipClass]) {
      this.role = Object.keys(fleet)[0];
      this.shipClass = Object.keys(fleet[this.role])[0];
    }
    this.render();
    this.roll();
  }

  render() {
    this.fillPills(this.factionsTarget, Object.keys(this.fleets), "setFaction", (key) => key === this.faction);
    this.dialTargets.forEach((dial) => {
      const role = dial.dataset.role;
      const classes = Object.keys(this.fleets[this.faction][role] || {});
      dial.style.display = classes.length ? "" : "none";
      this.fillPills(dial.querySelector(".pillrow"), classes, "setClass",
        (key) => role === this.role && key === this.shipClass, role);
    });
  }

  // Updates pills in place when the set is unchanged, so keyboard focus survives a click.
  fillPills(row, keys, method, isPressed, role = "") {
    if ([...row.children].map((pill) => pill.dataset.shipNameKeyParam).join() !== keys.join()) {
      row.replaceChildren(...keys.map((key) => {
        const pill = this.button("pill", key, method);
        pill.dataset.shipNameKeyParam = key;
        pill.dataset.shipNameRoleParam = role;
        return pill;
      }));
    }
    [...row.children].forEach((pill) =>
      pill.setAttribute("aria-pressed", String(isPressed(pill.dataset.shipNameKeyParam))));
  }

  button(className, text, method) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.dataset.action = `ship-name#${method}`;
    return button;
  }

  // No word repeats within a block of names.
  roll() {
    const { adjectives, nouns } = this.fleets[this.faction][this.role][this.shipClass];
    const first = this.sample(adjectives);
    const second = this.sample(nouns);
    this.listTarget.replaceChildren(...first.map((adjective, i) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = `${adjective} ${second[i]}`;
      const button = this.button("copy", "Copy", "copy");
      button.dataset.shipNameTextParam = name.textContent;
      button.setAttribute("aria-label", `Copy ${name.textContent}`);
      item.append(name, button);
      return item;
    }));
  }

  sample(words) {
    const pool = [...words];
    return Array.from({ length: this.COUNT }, () =>
      pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }

  async copy(event) {
    const button = event.currentTarget;
    await navigator.clipboard.writeText(event.params.text);
    button.classList.add("copied");
    button.textContent = "Copied";
    setTimeout(() => {
      button.classList.remove("copied");
      button.textContent = "Copy";
    }, 1200);
  }
});
