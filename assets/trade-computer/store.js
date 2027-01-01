// Saving, importing, and exporting ships. The storage object is passed in, so
// this runs under Node as well as in the browser.

import { GOODS_BY_ID } from "./data.js"
import { parseUwp } from "./engine.js"

export const SCHEMA_VERSION = 1
const INDEX_KEY = "trade-computer:index"
const shipKey = id => `trade-computer:ship:${id}`

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

// Each check returns a complaint, or nothing when the value is fine.
const integer = (min = -Infinity, max = Infinity) => value => {
  if (!Number.isSafeInteger(value)) return "must be a whole number"
  if (value < min) return min === 0 ? "can’t be negative" : `must be at least ${min}`
  if (value > max) return `must be at most ${max}`
}
const boolean = value => (typeof value === "boolean" ? undefined : "must be true or false")
const text = value => (typeof value === "string" ? undefined : "must be text")
const filled = value => text(value) ?? (value.trim() ? undefined : "can’t be empty")
const time = value => text(value) ?? (Number.isNaN(Date.parse(value)) ? "must be a date and time" : undefined)
const good = value => text(value) ?? (GOODS_BY_ID.has(value) ? undefined : `“${value}” is not a known good`)
const uwp = value => text(value) ?? (parseUwp(value).world?.uwp === value ? undefined : "must be a UWP such as A788899-C")
const oneOf = (...values) => value => (values.includes(value) ? undefined : `must be one of ${values.join(", ")}`)
const maybe = check => value => (value === null ? undefined : check(value))

const MARKET_LOT = { good_id: good, tons_available: integer(1), price_roll: integer(2, 12), price_override: maybe(integer(0)) }

const LEG = {
  origin_name: maybe(text), origin_uwp: maybe(text), destination_name: maybe(text), destination_uwp: maybe(text),
  jumps: integer(1), black_market: boolean, local_broker_skill: maybe(integer(1, 4)),
  supplier_dm: integer(), buyer_dm: integer(), fuel_cost: integer(0), port_fees: integer(0), seed: integer(0),
  freight_available: maybe(integer(0)), freight_accepted: integer(0),
  high_available: maybe(integer(0)), high_accepted: integer(0),
  middle_available: maybe(integer(0)), middle_accepted: integer(0),
  low_available: maybe(integer(0)), low_accepted: integer(0),
  mail_accepted: boolean, market_uwp: maybe(uwp), unusual_cargo: integer(0),
  market_lots: [MARKET_LOT],
}

const HOLD_LOT = {
  good_id: maybe(good), custom_name: maybe(text), base_price: integer(0), tons: integer(1), cost_per_ton: integer(0),
  bought_at: maybe(text), sale_roll: maybe(integer(2, 12)), price_override: maybe(integer(0)),
}

const LEDGER_ENTRY = {
  kind: oneOf("purchase", "sale", "freight", "passengers", "mail", "expenses", "fuel", "port", "adjustment"),
  description: text, amount: integer(), balance_after: integer(), created_at: time,
}

const SHIP = {
  schema_version: value => (value === SCHEMA_VERSION ? undefined : `is ${JSON.stringify(value)}; this tool reads version ${SCHEMA_VERSION}`),
  name: filled, credits: integer(),
  cargo_capacity: integer(0), crew_size: integer(0), crew_staterooms: integer(0), passenger_staterooms: integer(0), low_berths: integer(0),
  broker_skill: maybe(integer(0)), broker_characteristic_dm: integer(), steward_skill: maybe(integer(0)), mail_eligible: boolean,
  ship_price: maybe(integer(0)), mortgage_monthly: integer(0), maintenance_monthly: integer(0), salaries_monthly: integer(0),
  weeks_since_expenses: integer(0), created_at: time, updated_at: time,
  leg: LEG, hold_lots: [HOLD_LOT], ledger_entries: [LEDGER_ENTRY],
}

// What a field accepts, for checking a form input the same way as an import.
export const complaint = (table, field, value) => ({ ship: SHIP, leg: LEG, hold: HOLD_LOT, market: MARKET_LOT })[table][field](value)

const isObject = value => typeof value === "object" && value !== null && !Array.isArray(value)

// Copies only known fields, so nothing unexpected gets through.
function read(value, schema, path, where) {
  if (typeof schema === "function") {
    const problem = value === undefined ? "is missing" : schema(value)
    if (problem) throw new Error(`${where}: ${path} ${problem}.`)
    return value
  }
  if (Array.isArray(schema)) {
    if (!Array.isArray(value)) throw new Error(`${where}: ${path} must be a list.`)
    return value.map((item, index) => read(item, schema[0], `${path}[${index}]`, where))
  }
  if (!isObject(value)) throw new Error(`${where}: ${path || "the ship"} must be an object.`)
  return Object.fromEntries(Object.entries(schema).map(([key, inner]) => (
    [key, read(value[key], inner, path ? `${path}.${key}` : key, where)]
  )))
}

// Returns a clean copy of the ship, or throws an Error naming the bad field.
export function validateShip(data, position = "") {
  const label = typeof data?.name === "string" && data.name ? `“${data.name}”` : ["Ship", position].join(" ").trim()
  const ship = read(data, SHIP, "", label)
  ship.hold_lots.forEach((lot, index) => {
    if (lot.good_id === null && !lot.custom_name?.trim()) throw new Error(`${label}: hold_lots[${index}].custom_name can’t be empty for a custom good.`)
  })
  if (ship.leg.market_uwp === null && ship.leg.market_lots.length) throw new Error(`${label}: leg.market_uwp is missing, but there are goods for sale.`)
  const total = ship.ledger_entries.reduce((sum, entry) => sum + entry.amount, 0)
  if (total !== ship.credits) throw new Error(`${label}: credits is ${ship.credits}, but the ledger adds up to ${total}.`)
  return ship
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export const exportShips = ships => JSON.stringify({ schema_version: SCHEMA_VERSION, ships }, null, 2)

// Checks every ship before returning any.
export function parseImport(json) {
  let data
  try { data = JSON.parse(json) } catch { throw new Error("That file isn’t valid JSON.") }
  if (!isObject(data)) throw new Error("That file isn’t a Trade Computer export.")
  if (data.schema_version !== SCHEMA_VERSION) {
    throw new Error(`schema_version is ${JSON.stringify(data.schema_version) ?? "missing"}; this tool reads version ${SCHEMA_VERSION}.`)
  }
  if (!Array.isArray(data.ships) || !data.ships.length) throw new Error("ships must be a list with at least one ship.")
  return data.ships.map((ship, index) => validateShip(ship, index + 1))
}

// A leading =, +, -, or @ would run as a formula in a spreadsheet.
const csvText = value => {
  const safe = /^[\s]*[=+\-@]/.test(value) || /^[\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

export function ledgerCsv(ship) {
  const rows = ship.ledger_entries.map(entry => (
    [csvText(entry.created_at), csvText(entry.kind), csvText(entry.description), entry.amount, entry.balance_after].join(",")
  ))
  return ["created_at,kind,description,amount,balance_after", ...rows].join("\r\n") + "\r\n"
}

// ---------------------------------------------------------------------------
// Ships in the browser
// ---------------------------------------------------------------------------

export class ShipStore {
  // `getStorage` is a function because merely touching localStorage can throw.
  constructor(getStorage, makeId) {
    this.getStorage = getStorage
    this.makeId = makeId
    this.ships = new Map() // id → ship
    this.currentId = null
    this.unreadable = []   // ids whose data won't load; kept, never overwritten
    this.saving = true     // false once storage has failed
  }

  attempt(action) {
    try {
      return action(this.getStorage())
    } catch {
      this.saving = false
      return undefined
    }
  }

  load() {
    this.ships = new Map()
    this.unreadable = []
    const raw = this.attempt(storage => storage.getItem(INDEX_KEY))
    let index = {}
    try { index = JSON.parse(raw ?? "{}") ?? {} } catch { /* treated as empty */ }
    for (const id of Array.isArray(index.ids) ? index.ids : []) {
      const data = this.attempt(storage => storage.getItem(shipKey(id)))
      if (data === null) continue // deleted in another tab
      try { this.ships.set(id, validateShip(JSON.parse(data))) } catch { this.unreadable.push(id) }
    }
    this.currentId = this.ships.has(index.current) ? index.current : this.ships.keys().next().value ?? null
  }

  get current() { return this.ships.get(this.currentId) ?? null }

  writeIndex(storage) {
    storage.setItem(INDEX_KEY, JSON.stringify({ ids: [...this.ships.keys(), ...this.unreadable], current: this.currentId }))
  }

  saveIndex() { this.attempt(storage => this.writeIndex(storage)) }

  select(id) {
    this.currentId = id
    this.saveIndex()
  }

  add(ship) {
    const id = this.makeId()
    this.put(id, ship)
    this.select(id)
    return id
  }

  put(id, ship) {
    this.ships.set(id, ship)
    this.attempt(storage => {
      storage.setItem(shipKey(id), JSON.stringify(ship))
      this.writeIndex(storage)
      this.saving = true // recovered, if an earlier save failed
    })
  }

  remove(id) {
    this.ships.delete(id)
    if (this.currentId === id) this.currentId = this.ships.keys().next().value ?? null
    this.saveIndex()
    this.attempt(storage => storage.removeItem(shipKey(id)))
  }

  idForName(name) {
    for (const [id, ship] of this.ships) if (ship.name.toLowerCase() === name.toLowerCase()) return id
    return null
  }

  uniqueName(name) {
    if (!this.idForName(name)) return name
    let n = 2
    while (this.idForName(`${name} (${n})`)) n++
    return `${name} (${n})`
  }

  owns(key) { return key === null || key === INDEX_KEY || key.startsWith(shipKey("")) }
}
