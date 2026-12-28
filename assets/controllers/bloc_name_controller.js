import { Application, Controller } from "https://unpkg.com/@hotwired/stimulus/dist/stimulus.js"
import { sample, showNames } from "/assets/js/name_list.js"
window.Stimulus = window.Stimulus || Application.start()
// Connects to data-controller="bloc-name"
// Character names (first + surname) for a faction. The lists live in
// _data/bloc_people.json (faction → male, female, surname) and are inlined as a
// JSON script tag.
Stimulus.register("bloc-name", class extends Controller {
  static targets = ["data", "factionPill", "formPill", "list"];

  COUNT = 6;

  connect() {
    this.people = JSON.parse(this.dataTarget.textContent);
    this.faction = Object.keys(this.people)[0];
    this.form = "any";
    this.roll();
  }

  setFaction(event) {
    this.faction = event.params.key;
    this.press(this.factionPillTargets, event.currentTarget);
    this.roll();
  }

  setForm(event) {
    this.form = event.params.key;
    this.press(this.formPillTargets, event.currentTarget);
    this.roll();
  }

  press(pills, chosen) {
    pills.forEach((pill) => pill.setAttribute("aria-pressed", String(pill === chosen)));
  }

  // No first name or surname repeats within a block of names.
  roll() {
    const { male, female, surname } = this.people[this.faction];
    const firsts = sample({ male, female, any: [...male, ...female] }[this.form], this.COUNT);
    // A few names are on both lists (Juma, Liang); skip those so nobody is "Juma Juma".
    const lasts = sample(surname.filter((name) => !firsts.includes(name)), this.COUNT);
    showNames(this.listTarget, firsts.map((first, i) => `${first} ${lasts[i]}`));
  }
});
