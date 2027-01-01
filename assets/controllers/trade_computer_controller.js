import { Application, Controller } from "https://unpkg.com/@hotwired/stimulus/dist/stimulus.js"
import { GOODS, GOODS_BY_ID, TRADE_CODES } from "/assets/trade-computer/data.js"
import * as engine from "/assets/trade-computer/engine.js"
import { ShipStore, complaint, exportShips, ledgerCsv, parseImport } from "/assets/trade-computer/store.js"

const CODE_NAMES = Object.fromEntries(TRADE_CODES.map(({ code, name }) => [code, name]))

const whole = n => Math.round(n).toLocaleString("en-US")
const money = n => `${Math.round(n) < 0 ? "−" : ""}Cr${whole(Math.abs(n))}`
const signedMoney = n => (Math.round(n) > 0 ? `+${money(n)}` : money(n))
const signed = n => (n < 0 ? `−${-n}` : `+${n}`)
const now = () => new Date().toISOString()
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

// "Cr12,500" → 12500. NaN when it isn't a whole number.
function parseInteger(text) {
  const clean = text.trim().replace(/^cr/i, "").replace(/[,\s]/g, "").replace("−", "-")
  return /^[+-]?\d+$/.test(clean) ? Number(clean) : NaN
}

// Build an element. Children are text or nodes, never HTML.
function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue
    if (name === "value") element.value = value
    else element.setAttribute(name, value === true ? "" : value)
  }
  element.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false))
  return element
}

const action = (descriptor, params = {}) => ({
  "data-action": descriptor,
  ...Object.fromEntries(Object.entries(params).map(([name, value]) => [`data-trade-computer-${name}-param`, value])),
})

// Explicit roles keep this a table for screen readers when phones restyle it as cards.
function table(headings, rows) {
  const head = headings.map(heading => h("th", { role: "columnheader", scope: "col", class: heading.class, "aria-sort": heading.sort }, heading.label ?? heading))
  return h("div", { class: "table-scroll" }, h("table", { role: "table" },
    h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, head)),
    h("tbody", { role: "rowgroup" }, rows)))
}
const screenOnly = label => ({ label, class: "no-print" })
const row = (...cells) => h("tr", { role: "row" }, cells)
const cell = (label, ...children) => h("td", { role: "cell", "data-label": label }, ...children)
const inputCell = (label, ...children) => h("td", { role: "cell", "data-label": label, class: "no-print" }, ...children)

const terms = (list, entries) => list.replaceChildren(...entries.map(([term, value, kind]) => (
  h("div", { class: kind }, h("dt", {}, term), h("dd", {}, value))
)))

window.Stimulus = window.Stimulus || Application.start()
window.Stimulus.register("trade-computer", class extends Controller {
  static targets = [
    "storageNotice", "shipOnly", "shipSelect", "newShip", "credits", "overdrawn", "weeks", "emptyNotice", "importFile", "details", "field",
    "crewWarning", "originCodes", "destinationCodes", "localBroker", "generate", "generateHint", "staleNotice",
    "hold", "holdSpace", "addGood", "addGoodSelect", "customName", "addGoodError", "market", "sortButton",
    "traffic", "trafficHint", "mail", "capacity", "totals", "expenses", "expensesDue", "blockers", "complete",
    "ledger", "message", "dialog", "dialogTitle", "dialogBody", "dialogButtons",
  ]

  connect() {
    this.resetDrafts()
    this.sortByMargin = false
    this.store = new ShipStore(() => window.localStorage, () => (
      [...crypto.getRandomValues(new Uint8Array(8))].map(byte => byte.toString(16).padStart(2, "0")).join("")
    ))
    this.store.load()
    for (const field of this.fieldTargets) this.addErrorSlot(field)
    this.addGoodSelectTarget.replaceChildren(
      ...GOODS.map(good => h("option", { value: good.id }, good.illegal ? `${good.name} (illegal)` : good.name)),
      h("option", { value: "" }, "Custom good…"),
    )
    this.pickGood()
    this.openDetailsIfUnset()
    this.render()
  }

  disconnect() {
    clearTimeout(this.messageTimer)
  }

  get ship() { return this.store.current }

  // Save a changed ship and redraw.
  commit(ship) {
    this.store.put(this.store.currentId, { ...ship, updated_at: now() })
    this.render()
  }

  // Run something that may break a trade rule, showing the reason if it does.
  attempt(change, onError = message => this.say(message)) {
    try {
      this.commit(change())
      return true
    } catch (error) {
      if (!(error instanceof engine.TradeError)) throw error
      onError(error.message)
      return false
    }
  }

  say(text) {
    this.messageTarget.textContent = text
    clearTimeout(this.messageTimer)
    this.messageTimer = setTimeout(() => { this.messageTarget.textContent = "" }, 6000)
  }

  // Half-typed tons and prices, rule messages, and open breakdowns, by element id.
  resetDrafts() {
    this.drafts = new Map()
    this.rowErrors = new Map()
    this.opened = new Set()
  }

  openDetailsIfUnset() {
    this.detailsTarget.open = this.ship?.cargo_capacity === 0
  }

  syncTabs({ key }) {
    if (!this.store.owns(key)) return
    const before = this.store.currentId
    this.store.load()
    if (this.store.ships.has(before)) this.store.currentId = before // each tab keeps its own ship
    this.resetDrafts()
    this.render()
  }

  // ===========================================================================
  // Ship bar
  // ===========================================================================

  switchedShip() {
    this.resetDrafts()
    this.openDetailsIfUnset()
    for (const field of this.fieldTargets) this.showError(field, null)
    this.render()
  }

  selectShip() {
    this.store.select(this.shipSelectTarget.value)
    this.switchedShip()
  }

  async createShip() {
    const answer = await this.ask({
      title: "New ship",
      fields: [{ name: "name", label: "Name", value: this.store.uniqueName("New Ship") }, { name: "credits", label: "Starting credits", value: "0", numeric: true }],
      buttons: [["create", "Create"]],
      check: ({ name, credits }) => this.nameProblem(name) ?? (Number.isSafeInteger(parseInteger(credits)) ? null : "Credits must be a whole number."),
    })
    if (!answer) return
    const ship = engine.newShip(answer.fields.name.trim(), now())
    const credits = parseInteger(answer.fields.credits)
    this.store.add(credits ? engine.adjustCredits(ship, credits, "Starting credits", now()) : ship)
    this.switchedShip()
  }

  nameProblem(name, exceptId = null) {
    if (!name.trim()) return "Enter a name."
    const taken = this.store.idForName(name.trim())
    return taken && taken !== exceptId ? "Another ship has that name." : null
  }

  async renameShip() {
    const id = this.store.currentId
    const answer = await this.ask({
      title: "Rename ship",
      fields: [{ name: "name", label: "Name", value: this.ship.name }],
      buttons: [["rename", "Rename"]],
      check: ({ name }) => this.nameProblem(name, id),
    })
    if (answer) this.commit({ ...this.ship, name: answer.fields.name.trim() })
  }

  duplicateShip() {
    const time = now()
    this.store.add({ ...structuredClone(this.ship), name: this.store.uniqueName(this.ship.name), created_at: time, updated_at: time })
    this.switchedShip()
    this.say(`Now using ${this.ship.name}.`)
  }

  async deleteShip() {
    const answer = await this.ask({
      title: `Delete ${this.ship.name}?`,
      lines: ["This removes the ship, its hold, and its ledger from this browser. Export it first if you might want it back."],
      buttons: [["delete", "Delete ship"]],
    })
    if (!answer) return
    this.store.remove(this.store.currentId)
    this.switchedShip()
  }

  async adjustCredits() {
    const answer = await this.ask({
      title: "Adjust credits",
      lines: ["Adds a ledger entry. Use a minus sign to take credits away."],
      fields: [{ name: "amount", label: "Amount", value: "", numeric: true }, { name: "description", label: "Reason", value: "" }],
      buttons: [["save", "Save"]],
      check: ({ amount }) => (parseInteger(amount) ? null : "Enter a whole number of credits, other than 0."),
    })
    if (answer) this.attempt(() => engine.adjustCredits(this.ship, parseInteger(answer.fields.amount), answer.fields.description.trim(), now()))
  }

  // ===========================================================================
  // Files
  // ===========================================================================

  download(name, type, contents) {
    const url = URL.createObjectURL(new Blob([contents], { type }))
    h("a", { href: url, download: name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  get fileName() { return this.ship.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "ship" }

  exportShip() { this.download(`${this.fileName}.json`, "application/json", exportShips([this.ship])) }
  exportAll() { this.download("trade-computer-ships.json", "application/json", exportShips([...this.store.ships.values()])) }
  exportCsv() { this.download(`${this.fileName}-ledger.csv`, "text/csv;charset=utf-8", ledgerCsv(this.ship)) }
  chooseImport() { this.importFileTarget.click() }

  async importShips() {
    const [file] = this.importFileTarget.files
    if (!file) return
    let ships
    try {
      ships = parseImport(await file.text())
    } catch (error) {
      await this.ask({ title: "Nothing was imported", lines: [error.message], buttons: [], cancel: "Close" })
      return
    } finally {
      this.importFileTarget.value = ""
    }

    // Settle every clash before changing anything.
    const replacing = new Map()
    for (const ship of ships) {
      const id = this.store.idForName(ship.name)
      if (!id || [...replacing.values()].includes(id)) continue
      const answer = await this.ask({
        title: `You already have a ship called ${ship.name}`,
        lines: ["Replace it with the one in the file, or keep both?"],
        buttons: [["both", "Keep both"], ["replace", "Replace"]],
        cancel: "Cancel import",
      })
      if (!answer) return
      if (answer.choice === "replace") replacing.set(ship, id)
    }
    for (const ship of ships) {
      if (replacing.has(ship)) {
        this.store.put(replacing.get(ship), ship)
        this.store.select(replacing.get(ship))
      } else {
        this.store.add({ ...ship, name: this.store.uniqueName(ship.name) })
      }
    }
    this.switchedShip()
    this.say(`Imported ${ships.length === 1 ? ships[0].name : `${ships.length} ships`}.`)
  }

  // ===========================================================================
  // Ship and leg fields: each input names its place in the data, e.g. "leg.jumps"
  // ===========================================================================

  addErrorSlot(field) {
    if (field.type === "checkbox") return
    const slot = h("p", { class: "error", id: `${field.id}-error`, hidden: true })
    field.closest(".field").append(slot)
    field.setAttribute("aria-describedby", slot.id)
  }

  showError(field, message) {
    if (field.type === "checkbox") return
    const slot = document.getElementById(`${field.id}-error`)
    slot.textContent = message ?? ""
    slot.hidden = !message
    if (message) field.setAttribute("aria-invalid", "true")
    else field.removeAttribute("aria-invalid")
  }

  edit({ target }) {
    const [record, name] = target.dataset.field.split(".")
    const text = target.value.trim()
    let value
    if (target.type === "checkbox") value = target.checked
    else if ("uwp" in target.dataset) value = engine.parseUwp(text).world?.uwp ?? (text || null)
    else if ("text" in target.dataset) value = text || null
    else value = text === "" && "optional" in target.dataset ? null : parseInteger(text)

    const problem = complaint(record, name, value)
    this.showError(target, problem ? `This ${problem}.` : null)
    if (problem) return

    const ship = structuredClone(this.ship)
    const owner = record === "leg" ? ship.leg : ship
    owner[name] = value
    if (name === "mail_eligible" && !value) ship.leg.mail_accepted = false
    this.commit(ship)
  }

  // Leaving a field shows the value in use. It must not redraw the tables: that
  // would replace a button between the mouse going down and coming up.
  settle({ target }) {
    if (target.getAttribute("aria-invalid") === "true" && !("uwp" in target.dataset)) {
      this.showError(target, null)
      this.say("That wasn’t a valid number, so the earlier value was kept.")
    }
    target.value = this.fieldText(target)
  }

  fieldText(field) {
    const [record, name] = field.dataset.field.split(".")
    const value = (record === "leg" ? this.ship.leg : this.ship)[name]
    return typeof value === "number" ? whole(value) : value ?? ""
  }

  renderFields() {
    for (const field of this.fieldTargets) {
      if (field.type === "checkbox") {
        const [record, name] = field.dataset.field.split(".")
        field.checked = (record === "leg" ? this.ship.leg : this.ship)[name]
        continue
      }
      if (field !== document.activeElement) field.value = this.fieldText(field)
      if ("uwp" in field.dataset) this.showError(field, field.value.trim() ? engine.parseUwp(field.value).error : null)
    }
  }

  calculateCosts() {
    if (this.ship.ship_price === null) return this.say("Enter a ship price first.")
    const { mortgage, maintenance } = engine.mortgageAndMaintenance(this.ship.ship_price)
    this.commit({ ...this.ship, mortgage_monthly: mortgage, maintenance_monthly: maintenance })
  }

  hireBroker() {
    const skill = this.localBrokerTarget.value
    this.commit({ ...this.ship, leg: { ...this.ship.leg, local_broker_skill: skill ? Number(skill) : null } })
  }

  // ===========================================================================
  // Running a leg
  // ===========================================================================

  async generate() {
    if (this.ship.leg.market_uwp !== null) {
      const answer = await this.ask({
        title: "Replace this market?",
        lines: ["This rolls new goods, freight, and passengers, and clears any you have accepted. Sale rolls for goods in the hold stay as they are."],
        buttons: [["replace", "Replace market"]],
      })
      if (!answer) return
    }
    if (this.attempt(() => engine.generateLeg(this.ship, randomSeed()))) {
      this.resetDrafts()
      this.render()
      this.say("Market, freight, and passengers rolled.")
    }
  }

  acceptMost({ params: { kind } }) {
    this.commit({ ...this.ship, leg: { ...this.ship.leg, [`${kind}_accepted`]: engine.mostAccepted(this.ship, kind) } })
  }

  async completeLeg() {
    const { ship } = this
    const totals = engine.legTotals(ship)
    const answer = await this.ask({
      title: "Complete this leg?",
      lines: [
        `Travel to ${ship.leg.destination_name || ship.leg.destination_uwp}, ${ship.leg.jumps} ${ship.leg.jumps === 1 ? "jump" : "jumps"}, ${ship.leg.jumps * engine.DEFAULTS.weeksPerJump} weeks.`,
        engine.marketIsStale(ship.leg) && "The origin UWP has changed since this market was rolled.",
        "Goods left in the market, and freight and passengers you didn’t accept, will be gone.",
      ].filter(Boolean),
      entries: [
        ["Freight", money(totals.freight)], ["Passengers", money(totals.passengers)], ["Mail", money(totals.mail)],
        ["Fuel", money(-totals.fuel)], ["Port fees", money(-totals.port)],
        ["Net", money(totals.net), "sum"], ["Credits after", money(ship.credits + totals.net), "sum"],
      ],
      buttons: [["complete", "Complete leg"]],
    })
    if (answer && this.attempt(() => engine.completeLeg(this.ship, now()))) {
      this.resetDrafts()
      this.render()
      this.say(`Arrived at ${this.ship.leg.origin_name || this.ship.leg.origin_uwp}.`)
    }
  }

  payExpenses() {
    const { total } = engine.monthlyExpenses(this.ship)
    this.commit(engine.payExpenses(this.ship, now()))
    this.say(`Paid ${money(total)} in monthly expenses.`)
  }

  // ===========================================================================
  // Hold and market rows
  // ===========================================================================

  toggleSort() {
    this.sortByMargin = !this.sortByMargin
    this.render()
  }

  draft({ target }) {
    this.drafts.set(target.id, target.value)
    this.rowErrors.delete(target.id)
    this.render()
  }

  // A referee's price. Blank goes back to the rolled one.
  override({ target, params: { list, index } }) {
    this.drafts.set(target.id, target.value)
    const value = target.value.trim() === "" ? null : parseInteger(target.value)
    const problem = complaint("hold", "price_override", value)
    if (problem) {
      this.rowErrors.set(target.id, `Price ${problem}.`)
      return this.render()
    }
    this.rowErrors.delete(target.id)
    const ship = structuredClone(this.ship)
    const lots = list === "market" ? ship.leg.market_lots : ship.hold_lots
    lots[index].price_override = value
    this.commit(ship)
  }

  toggled({ target }) {
    if (target.open) this.opened.add(target.id)
    else this.opened.delete(target.id)
  }

  deal({ params: { list, index, tons: tonsId } }) {
    const tons = parseInteger(document.getElementById(tonsId).value)
    const trade = list === "market" ? engine.buy : engine.sell
    const before = this.ship.credits
    const done = this.attempt(() => trade(this.ship, index, tons, now()), message => {
      this.rowErrors.set(tonsId, message)
      this.render()
    })
    if (!done) return
    // Rows may have moved, so nothing typed still belongs to them.
    this.resetDrafts()
    this.render()
    this.say(`${list === "market" ? "Bought" : "Sold"} ${tons} t for ${money(Math.abs(this.ship.credits - before))}.`)
  }

  rollSale({ params: { index } }) {
    this.commit(engine.rollSale(this.ship, index, randomSeed()))
  }

  async removeLot({ params: { index } }) {
    const lot = this.ship.hold_lots[index]
    const answer = await this.ask({
      title: `Remove ${whole(lot.tons)} t ${engine.holdGood(lot).name}?`,
      lines: ["The goods leave the hold. No credits change hands."],
      buttons: [["remove", "Remove"]],
    })
    if (!answer) return
    this.resetDrafts()
    this.commit({ ...this.ship, hold_lots: this.ship.hold_lots.filter((_, at) => at !== index) })
  }

  pickGood() {
    const form = this.addGoodSelectTarget.form
    const good = GOODS_BY_ID.get(form.elements.good_id.value)
    this.customNameTarget.hidden = Boolean(good)
    form.elements.base_price.value = good ? whole(good.basePrice) : ""
  }

  addGood(event) {
    event.preventDefault()
    const { elements } = event.target
    const showProblem = message => {
      this.addGoodErrorTarget.textContent = message ?? ""
      this.addGoodErrorTarget.hidden = !message
    }
    const added = this.attempt(() => engine.addHoldLot(this.ship, {
      good_id: elements.good_id.value || null,
      custom_name: elements.custom_name.value.trim() || null,
      base_price: parseInteger(elements.base_price.value),
      tons: parseInteger(elements.tons.value),
      cost_per_ton: parseInteger(elements.cost_per_ton.value),
      bought_at: elements.bought_at.value.trim() || null,
    }), showProblem)
    if (!added) return
    showProblem(null)
    event.target.reset()
    this.pickGood()
    this.say("Added to the hold.")
  }

  // The price, opening to show its arithmetic.
  priceCell(label, id, quote, base) {
    const steps = quote.steps.map(step => h("li", {}, h("span", {}, step.label), step === quote.steps[0] ? String(step.value) : signed(step.value)))
    if (quote.result !== null) {
      steps.push(h("li", { class: "sum" }, h("span", {}, "Result"), String(quote.result).replace("-", "−")))
      steps.push(h("li", {}, h("span", {}, `${quote.percent}% of ${money(base)}`), money(quote.rolledPrice)))
    }
    if (quote.overridden) steps.push(h("li", { class: "sum" }, h("span", {}, "Referee price used"), money(quote.perTon)))
    return cell(label, h("details", { id, open: this.opened.has(id), ...action("toggle->trade-computer#toggled") },
      h("summary", {}, `${money(quote.perTon)} (${quote.overridden ? "referee" : `${quote.percent}%`})`),
      h("ul", { class: "steps" }, steps)))
  }

  overrideCell(list, index, id, lot, name) {
    const error = this.rowErrors.get(id)
    return inputCell("Referee price",
      h("input", {
        id, class: "fld price", type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": `Referee price per ton for ${name}`,
        "aria-invalid": error && "true", "aria-describedby": error && `${id}-error`,
        value: this.drafts.get(id) ?? (lot.price_override === null ? "" : whole(lot.price_override)),
        ...action("input->trade-computer#override", { list, index }),
      }),
      error && h("span", { class: "error", id: `${id}-error` }, error))
  }

  // Tons, the button, and what the deal comes to.
  dealCell(list, index, id, name, standard, totalsFor, disabled) {
    const verb = list === "market" ? "Buy" : "Sell"
    const text = this.drafts.get(id) ?? (standard ? String(standard) : "")
    const tons = parseInteger(text)
    const error = this.rowErrors.get(id)
    const totals = tons > 0 ? totalsFor(tons) : null
    return inputCell(verb,
      h("div", { class: "deal" },
        h("input", {
          id, class: "fld tons", type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": `Tons of ${name} to ${verb.toLowerCase()}`,
          "aria-describedby": `${id}-note`, value: text, ...action("input->trade-computer#draft"),
        }),
        h("button", {
          id: `${id}-go`, type: "button", class: "ghost", disabled, "aria-label": `${verb} ${name}`,
          ...action("trade-computer#deal", { list, index, tons: id }),
        }, verb)),
      error ? h("span", { class: "error", id: `${id}-note`, role: "alert" }, error)
        : h("span", { class: "hint", id: `${id}-note` }, totals
          ? `${money(totals.total)}${totals.commission ? `, ${list === "market" ? "with" : "after"} ${money(totals.commission)} commission` : ""}` : ""))
  }

  renderMarket(stale) {
    const { ship } = this
    const { leg } = ship
    if (leg.market_uwp === null) {
      this.marketTarget.replaceChildren(h("p", { class: "hint" }, "Enter the origin world, then Generate."))
      return
    }
    const lots = leg.market_lots.map((lot, index) => {
      const good = GOODS_BY_ID.get(lot.good_id)
      const estimate = engine.projectedSale(ship, good)
      return { lot, index, good, estimate, margin: estimate && estimate.perTon - engine.purchaseTotals(ship, index, 1).total }
    })
    if (this.sortByMargin) lots.sort((a, b) => b.margin - a.margin)

    const rows = lots.map(({ lot, index, good, estimate, margin }) => {
      const id = `tc-market-${good.id}`
      return row(
        h("td", { role: "cell" }, good.name, good.illegal && h("span", { class: "hint" }, "Illegal")),
        cell("Tons", whole(lot.tons_available)),
        cell("Base price", money(good.basePrice)),
        this.priceCell("Price per ton", `${id}-price`, engine.purchaseQuote(ship, lot), good.basePrice),
        estimate ? this.priceCell("Estimate: sale price", `${id}-estimate`, estimate, good.basePrice) : cell("Estimate: sale price", "—"),
        cell("Estimate: margin per ton", estimate ? signedMoney(margin) : "—"),
        this.overrideCell("market", index, `${id}-override`, lot, good.name),
        this.dealCell("market", index, `${id}-tons`, good.name, engine.mostBuyable(ship, index), tons => engine.purchaseTotals(ship, index, tons), stale),
      )
    })
    const notes = []
    if (leg.unusual_cargo) notes.push(h("p", {}, `Unusual cargo${leg.unusual_cargo > 1 ? ` ×${leg.unusual_cargo}` : ""}: the referee decides what it is and what it costs.`))
    if (rows.length) notes.push(h("p", { class: "hint" }, engine.parseUwp(leg.destination_uwp).world
      ? "Estimates assume a roll of 7 at the destination, the trader’s own skill, and no buyer DM." : "Enter a destination UWP to see estimated sale prices."))
    this.marketTarget.replaceChildren(
      rows.length ? table([
        "Good", "Tons", "Base price", "Price per ton", "Estimate: sale price",
        { label: "Estimate: margin per ton", sort: this.sortByMargin && "descending" }, screenOnly("Referee price"), screenOnly("Buy"),
      ], rows) : h("p", { class: "hint" }, "Everything here has been bought."),
      ...notes,
    )
  }

  renderHold(stale) {
    const { ship } = this
    if (!ship.hold_lots.length) {
      this.holdTarget.replaceChildren(h("p", { class: "hint" }, "The hold is empty."))
      return
    }
    const rows = ship.hold_lots.map((lot, index) => {
      const id = `tc-hold-${index}`
      const { name } = engine.holdGood(lot)
      const quote = engine.saleQuote(ship, lot)
      const profit = quote && engine.saleTotals(ship, index, lot.tons).total - lot.cost_per_ton * lot.tons
      const unpriced = ship.leg.market_uwp === null ? "Generate first"
        : h("button", { type: "button", id: `${id}-roll`, class: "ghost", disabled: stale, "aria-label": `Roll a sale price for ${name}`, ...action("trade-computer#rollSale", { index }) }, "Roll price")
      return row(
        h("td", { role: "cell" }, name, lot.bought_at && h("span", { class: "hint" }, `From ${lot.bought_at}`)),
        cell("Tons", whole(lot.tons)),
        cell("Cost per ton", money(lot.cost_per_ton)),
        quote ? this.priceCell("Price here", `${id}-price`, quote, lot.base_price) : cell("Price here", unpriced),
        cell("Profit on all", quote ? signedMoney(profit) : "—"),
        this.overrideCell("hold", index, `${id}-override`, lot, name),
        this.dealCell("hold", index, `${id}-tons`, name, lot.tons, tons => engine.saleTotals(ship, index, tons), stale || !quote),
        h("td", { role: "cell", class: "no-print" }, h("button", { type: "button", class: "ghost", "aria-label": `Remove ${name} from the hold`, ...action("trade-computer#removeLot", { index }) }, "Remove")),
      )
    })
    this.holdTarget.replaceChildren(table(["Good", "Tons", "Cost per ton", "Price here", "Profit on all", screenOnly("Referee price"), screenOnly("Sell"), screenOnly(h("span", { class: "sr-only" }, "Remove"))], rows))
  }

  // ===========================================================================
  // Drawing the page
  // ===========================================================================

  render() {
    const { store, ship } = this
    const problems = []
    if (!store.saving) problems.push("This browser isn’t letting the page save. Your changes last until you close it, so export your ships.")
    if (store.unreadable.length) problems.push(`${store.unreadable.length} saved ${store.unreadable.length === 1 ? "ship" : "ships"} couldn’t be read. The data has been left alone.`)
    this.notice(this.storageNoticeTarget, problems.join(" "))
    for (const element of this.shipOnlyTargets) element.hidden = !ship
    this.emptyNoticeTarget.hidden = Boolean(ship)
    this.newShipTarget.className = ship ? "ghost" : "primary"
    this.weeksTarget.textContent = ""
    if (!ship) return this.notice(this.staleNoticeTarget, "")

    const focus = this.rememberFocus()
    const { leg } = ship
    const stale = engine.marketIsStale(leg)
    const capacity = engine.checkCapacity(ship)

    this.shipSelectTarget.replaceChildren(...[...store.ships].map(([id, { name }]) => h("option", { value: id }, name)))
    this.shipSelectTarget.value = store.currentId
    this.creditsTarget.textContent = money(ship.credits)
    this.overdrawnTarget.hidden = ship.credits >= 0
    this.weeksTarget.textContent = `${whole(ship.weeks_since_expenses)} weeks since expenses were paid`

    this.renderFields()
    this.notice(this.crewWarningTarget, capacity.warnings.join(" "))
    this.renderLeg(stale)
    this.renderHold(stale)
    this.holdSpaceTarget.textContent = `${whole(Math.max(0, capacity.cargo.free))} of ${whole(ship.cargo_capacity)} tons free`
    this.renderMarket(stale)
    this.sortButtonTarget.setAttribute("aria-pressed", this.sortByMargin)
    this.renderTraffic(capacity)
    this.renderSummary(capacity)
    this.renderLedger()
    this.restoreFocus(focus)
  }

  notice(element, text) {
    if (element.textContent !== text) element.textContent = text
    element.hidden = !text
  }

  renderLeg(stale) {
    const { leg } = this.ship
    for (const [list, uwp] of [[this.originCodesTarget, leg.origin_uwp], [this.destinationCodesTarget, leg.destination_uwp]]) {
      const { world } = engine.parseUwp(uwp)
      list.replaceChildren(...(world?.codes ?? []).map(code => h("li", {}, h("b", {}, code), ` ${CODE_NAMES[code]}`)))
      if (world && !world.codes.length) list.append(h("li", {}, "No trade codes"))
    }
    const world = engine.currentWorld(leg)
    const brokers = world ? engine.brokersAt(world.starport) : []
    this.localBrokerTarget.replaceChildren(
      h("option", { value: "" }, world && !brokers.length ? "None at this starport" : "None"),
      ...brokers.map(({ skill, commission }) => h("option", { value: skill }, `Skill ${skill}, ${commission}% commission`)),
    )
    this.localBrokerTarget.value = brokers.some(({ skill }) => skill === leg.local_broker_skill) ? leg.local_broker_skill : ""

    this.generateTarget.disabled = Boolean(engine.parseUwp(leg.origin_uwp).error)
    this.generateHintTarget.textContent = leg.market_uwp ? `Rolled for ${leg.market_uwp}, seed ${leg.seed}` : "Needs an origin UWP"
    if (!leg.market_uwp && !this.generateTarget.disabled) this.generateHintTarget.textContent = "Rolls goods, freight, and passengers"
    this.notice(this.staleNoticeTarget, stale
      ? `The origin has changed. These prices are for ${leg.market_uwp}. Generate again, or restore that UWP, to buy and sell.` : "")
  }

  renderTraffic(capacity) {
    const { ship } = this
    const totals = engine.legTotals(ship)
    this.trafficHintTarget.hidden = ship.leg.market_uwp !== null
    this.mailTarget.hidden = !ship.mail_eligible && !ship.leg.mail_accepted
    for (const kind of [...engine.TRAFFIC_KINDS, "mail"]) {
      const find = name => this.trafficTarget.querySelector(`[data-${name}="${kind}"]`)
      const available = find("available")
      if (available) available.textContent = whole(ship.leg[`${kind}_available`] ?? 0)
      find("revenue").textContent = money(totals[kind])
      this.notice(find("limit"), capacity.errors.filter(error => error.field === kind).map(error => error.message).join(" "))
    }
  }

  renderSummary({ cargo, staterooms, low, steward }) {
    const { ship } = this
    const totals = engine.legTotals(ship)
    const expenses = engine.monthlyExpenses(ship)
    const use = ({ used, capacity }, unit = "") => `${whole(used)} / ${whole(capacity)}${unit}${used > capacity ? " ⚠ over" : ""}`
    terms(this.capacityTarget, [
      ["Goods", `${whole(cargo.hold)} t`], ["Freight", `${whole(cargo.freight)} t`], ["Mail", `${cargo.mail} t`],
      ["Cargo used", use(cargo, " t"), "sum"],
      ["Passenger staterooms", use(staterooms)], ["Low berths", use(low)],
      ["Steward levels", `${steward.used} / ${steward.capacity}${steward.used > steward.capacity ? " ⚠ over" : ""}`],
    ])
    terms(this.totalsTarget, [
      ["Freight", money(totals.freight)], ["Passengers", money(totals.passengers)], ["Mail", money(totals.mail)],
      ["Revenue", money(totals.revenue), "sum"],
      ["Fuel", money(-totals.fuel)], ["Port fees", money(-totals.port)],
      ["Net", money(totals.net), "sum"],
    ])
    terms(this.expensesTarget, [
      ["Mortgage", money(expenses.mortgage)], ["Maintenance", money(expenses.maintenance)], ["Salaries", money(expenses.salaries)],
      ["Life support", money(expenses.lifeSupport)], ["Total per month", money(expenses.total), "sum"],
    ])
    this.notice(this.expensesDueTarget, ship.weeks_since_expenses >= engine.WEEKS_PER_MONTH
      ? `Expenses are due: ${whole(ship.weeks_since_expenses)} weeks since they were last paid.` : "")
    const blockers = engine.legBlockers(ship)
    this.blockersTarget.replaceChildren(...blockers.map(text => h("li", {}, text)))
    this.completeTarget.disabled = blockers.length > 0
  }

  renderLedger() {
    const entries = this.ship.ledger_entries.toReversed()
    this.ledgerTarget.replaceChildren(entries.length
      ? table(["Date", "Entry", "Amount", "Balance"], entries.map(entry => row(
        cell("Date", new Date(entry.created_at).toLocaleDateString("en-US")),
        cell("Entry", entry.description),
        cell("Amount", signedMoney(entry.amount)),
        cell("Balance", money(entry.balance_after)),
      )))
      : h("p", { class: "hint" }, "No entries yet."))
  }

  // Redrawing replaces rows, so put the cursor back where it was.
  rememberFocus() {
    const active = document.activeElement
    if (!this.holdTarget.contains(active) && !this.marketTarget.contains(active)) return null
    return {
      id: active.id, heading: this.holdTarget.contains(active) ? "tc-hold-heading" : "tc-market-heading",
      range: active.tagName === "INPUT" ? [active.selectionStart, active.selectionEnd] : null,
    }
  }

  restoreFocus(focus) {
    if (!focus) return
    const element = (focus.id && document.getElementById(focus.id)) || document.getElementById(focus.heading)
    element.focus({ preventScroll: true })
    if (focus.range && element.tagName === "INPUT") element.setSelectionRange(...focus.range)
  }

  // ===========================================================================
  // Dialog: ask() resolves to { choice, fields }, or null if the user backs out
  // ===========================================================================

  ask({ title, lines = [], entries = null, fields = [], buttons, cancel = "Cancel", check = () => null }) {
    this.dialogTitleTarget.textContent = title
    const list = h("dl")
    if (entries) terms(list, entries)
    this.dialogError = h("p", { class: "error", role: "alert", hidden: true })
    this.dialogBodyTarget.replaceChildren(
      ...lines.map(line => h("p", {}, line)),
      ...(entries ? [list] : []),
      ...fields.map(({ name, label, value, numeric }) => h("div", { class: "field" },
        h("label", { for: `tc-dialog-${name}` }, label),
        h("input", { id: `tc-dialog-${name}`, name, class: "fld", type: "text", autocomplete: "off", inputmode: numeric && "numeric", value }))),
      this.dialogError,
    )
    // The first button answers the Enter key.
    this.dialogButtonsTarget.replaceChildren(
      ...buttons.map(([value, label], index) => h("button", { type: "submit", class: index ? "ghost" : "primary", value }, label)),
      h("button", { type: "button", class: "ghost", ...action("trade-computer#cancelDialog") }, cancel),
    )
    this.dialogCheck = check
    this.dialogAnswer = null
    this.dialogTarget.showModal()
    return new Promise(resolve => { this.dialogResolve = resolve })
  }

  cancelDialog() { this.dialogTarget.close() }

  dialogSubmitted(event) {
    const fields = Object.fromEntries(new FormData(event.target))
    const problem = this.dialogCheck(fields)
    if (problem) {
      event.preventDefault()
      this.dialogError.textContent = problem
      this.dialogError.hidden = false
      return
    }
    this.dialogAnswer = { choice: event.submitter?.value, fields }
  }

  dialogClosed() {
    this.dialogResolve?.(this.dialogAnswer)
    this.dialogResolve = null
  }
})
