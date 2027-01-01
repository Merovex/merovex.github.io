// Trade Computer rules. Pure: no DOM, storage, clock, or Math.random.
// Callers pass in a random function (see mulberry32) and the current time.
// Functions that change a ship return a new one and leave the original alone.
// Rules text and tables are Open Game Content: see LICENSE-OGL.md.

import {
  GOODS, GOODS_BY_ID, GOODS_BY_D66, PRICE_TABLE, TRADE_CODES, LOCAL_BROKERS, TRAFFIC, REVENUE, MAIL_TONS,
} from "./data.js"

// ---------------------------------------------------------------------------
// Interpretations: the SRD leaves these open. Each is a default, not a rule.
// Two more are structural: refused deals cost no commission (add a manual ledger
// entry), and refused prices have no one-week lockout (the referee enforces it).
// ---------------------------------------------------------------------------
export const DEFAULTS = {
  rerollIllegalGoods: true,           // D66 61–65 with Black Market off: reroll, or drop if false
  localBrokerKeepsTraderDm: true,     // a local broker replaces skill only
  passagePerJump: true,               // passage × jumps
  freightPerJump: false,              // freight and mail are flat
  stewardCapacityShared: true,        // high and middle share the steward's capacity
  weeksPerJump: 2,
}
export const UNTRAINED_DM = -3
export const ESTIMATE_ROLL = 7
export const WEEKS_PER_MONTH = 4
export const DEFAULT_PORT_FEES = 100

// A rule or the ship's limits forbid the action. The message is fit to show.
export class TradeError extends Error {}

// ---------------------------------------------------------------------------
// Dice
// ---------------------------------------------------------------------------

export function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const die = (sides, random) => Math.floor(random() * sides) + 1

// Dice notation: "2d6", "2d6*5", "1d6-1", or a plain number.
export function rollDice(notation, random) {
  if (/^\d+$/.test(notation)) return Number(notation)
  const match = /^(\d+)d(\d+)(?:([*+-])(\d+))?$/.exec(notation)
  if (!match) throw new Error(`Bad dice notation: ${notation}`)
  let total = 0
  for (let i = 0; i < Number(match[1]); i++) total += die(Number(match[2]), random)
  const n = Number(match[4])
  if (match[3] === "*") total *= n
  if (match[3] === "+") total += n
  if (match[3] === "-") total -= n
  return total
}

const rollD66 = random => die(6, random) * 10 + die(6, random)

// ---------------------------------------------------------------------------
// Worlds
// ---------------------------------------------------------------------------

const HEX = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ" // no I or O
const DIGITS = ["size", "atmosphere", "hydrographics", "population", "government", "law", "tech"]

// Returns { world } or { error }.
export function parseUwp(text) {
  const clean = String(text ?? "").trim().toUpperCase()
  if (!clean) return { error: "Enter a UWP, such as A788899-C." }
  const match = /^(.)(.{6})-?(.)$/.exec(clean)
  if (!match || match[2].includes("-")) return { error: "A UWP has a starport, six digits, and a tech level, such as A788899-C." }
  const [, starport, body, tech] = match
  if (!"ABCDEX".includes(starport)) return { error: `Starport must be A, B, C, D, E, or X, not “${starport}”.` }
  const world = { uwp: `${starport}${body}-${tech}`, starport }
  for (const [index, char] of [...body, tech].entries()) {
    const value = HEX.indexOf(char)
    if (value < 0) return { error: `“${char}” is not a valid ${DIGITS[index]} digit. Use 0–9 or A–Z, without I or O.` }
    world[DIGITS[index]] = value
  }
  world.codes = tradeCodes(world)
  return { world }
}

const meets = (value, condition) =>
  condition.values ? condition.values.includes(value) : value >= condition.min && value <= condition.max

// Accepts a parsed world, or a UWP string.
export function tradeCodes(world) {
  if (typeof world === "string") {
    const parsed = parseUwp(world)
    if (parsed.error) throw new TradeError(parsed.error)
    return parsed.world.codes
  }
  return TRADE_CODES
    .filter(({ when }) => Object.entries(when).every(([digit, condition]) => meets(world[digit], condition)))
    .map(({ code }) => code)
}

// The world prices are worked out for: where the market was rolled, or the
// origin as typed when there is no market yet. Null if there is neither.
export function currentWorld(leg) {
  return parseUwp(leg.market_uwp ?? leg.origin_uwp).world ?? null
}

// The origin changed after the market was rolled.
export function marketIsStale(leg) {
  return leg.market_uwp !== null && parseUwp(leg.origin_uwp).world?.uwp !== leg.market_uwp
}

// ---------------------------------------------------------------------------
// New records
// ---------------------------------------------------------------------------

export function newLeg() {
  return {
    origin_name: null, origin_uwp: null, destination_name: null, destination_uwp: null,
    jumps: 1, black_market: false, local_broker_skill: null, supplier_dm: 0, buyer_dm: 0,
    fuel_cost: 0, port_fees: DEFAULT_PORT_FEES, seed: 0,
    freight_available: null, freight_accepted: 0,
    high_available: null, high_accepted: 0,
    middle_available: null, middle_accepted: 0,
    low_available: null, low_accepted: 0,
    mail_accepted: false,
    market_uwp: null,     // UWP the market was rolled for; null before Generate
    unusual_cargo: 0,     // number of D66 results of 66
    market_lots: [],
  }
}

export function newShip(name, now) {
  return {
    schema_version: 1, name, credits: 0,
    cargo_capacity: 0, crew_size: 0, crew_staterooms: 0, passenger_staterooms: 0, low_berths: 0,
    broker_skill: null, broker_characteristic_dm: 0, steward_skill: null, mail_eligible: false,
    ship_price: null, mortgage_monthly: 0, maintenance_monthly: 0, salaries_monthly: 0,
    weeks_since_expenses: 0,
    created_at: now, updated_at: now,
    leg: newLeg(), hold_lots: [], ledger_entries: [],
  }
}

// ---------------------------------------------------------------------------
// Generate
// ---------------------------------------------------------------------------

export function generateMarket(world, blackMarket, random) {
  const tons = new Map() // good id → tons, in the order first seen
  const add = good => tons.set(good.id, (tons.get(good.id) ?? 0) + rollDice(good.tons, random))

  GOODS.filter(good => good.common).forEach(add)
  if (blackMarket) {
    GOODS.filter(good => good.illegal && world.codes.some(code => code in good.purchase)).forEach(add)
  }

  let unusual = 0
  for (let count = rollDice("1d6", random); count > 0; count--) {
    let roll = rollD66(random)
    while (!blackMarket && DEFAULTS.rerollIllegalGoods && GOODS_BY_D66.get(roll)?.illegal) roll = rollD66(random)
    if (roll === 66) { unusual++; continue }
    const good = GOODS_BY_D66.get(roll)
    if (good.illegal && !blackMarket) continue
    add(good)
  }

  const lots = [...tons].map(([good_id, tons_available]) => (
    { good_id, tons_available, price_roll: rollDice("2d6", random), price_override: null }
  ))
  return { lots, unusual }
}

export function generateTraffic(starport, random) {
  const dice = TRAFFIC[starport]
  const roll = kind => Math.max(0, rollDice(dice[kind], random))
  return { freight: roll("freight"), high: roll("high"), middle: roll("middle"), low: roll("low") }
}

// Roll the whole leg from one seed: market, traffic, then sale rolls for hold
// lots that lack one.
export function generateLeg(ship, seed) {
  const { world, error } = parseUwp(ship.leg.origin_uwp)
  if (error) throw new TradeError(`Origin world: ${error}`)
  const random = mulberry32(seed)
  const market = generateMarket(world, ship.leg.black_market, random)
  const traffic = generateTraffic(world.starport, random)

  const next = structuredClone(ship)
  Object.assign(next.leg, { seed, market_uwp: world.uwp, market_lots: market.lots, unusual_cargo: market.unusual })
  for (const kind of TRAFFIC_KINDS) {
    next.leg[`${kind}_available`] = traffic[kind]
    next.leg[`${kind}_accepted`] = 0
  }
  for (const lot of next.hold_lots) lot.sale_roll ??= rollDice("2d6", random)
  return next
}

// One sale roll, for a lot added to the hold after Generate.
export function rollSale(ship, index, seed) {
  const next = structuredClone(ship)
  next.hold_lots[index].sale_roll ??= rollDice("2d6", mulberry32(seed))
  return next
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

export function brokersAt(starport) {
  return LOCAL_BROKERS.filter(broker => broker.starports.includes(starport))
}

// Who haggles: the local broker if one is hired and this starport offers that
// skill, otherwise the trader.
export function negotiator(ship) {
  const world = currentWorld(ship.leg)
  const local = world && brokersAt(world.starport).find(broker => broker.skill === ship.leg.local_broker_skill)
  if (local) {
    return {
      label: "Local broker", skill: local.skill, commission: local.commission,
      dm: DEFAULTS.localBrokerKeepsTraderDm ? ship.broker_characteristic_dm : 0,
    }
  }
  return trader(ship)
}

function trader(ship) {
  return {
    label: ship.broker_skill === null ? "Untrained" : "Broker skill",
    skill: ship.broker_skill ?? UNTRAINED_DM, commission: 0, dm: ship.broker_characteristic_dm,
  }
}

// Largest matching DM. DMs in one column never stack.
export function best(dms, codes) {
  let found = { value: 0, code: null }
  for (const code of codes) if (dms?.[code] > found.value) found = { value: dms[code], code }
  return found
}

// Price for one good. `side` is "purchase" or "sale"; `good` needs basePrice and
// may have purchase and sale DMs. `steps` lists everything added to the roll.
export function quote({ side, good, codes, roll, skill, skillLabel = "Skill", characteristicDm = 0, otherDm = 0, override = null }) {
  const other = side === "purchase" ? "sale" : "purchase"
  const gain = best(good[side], codes)
  const loss = best(good[other], codes)
  const steps = [
    { label: "2D6 roll", value: roll },
    { label: skillLabel, value: skill },
    { label: "Characteristic DM", value: characteristicDm },
    { label: `${side === "purchase" ? "Purchase" : "Sale"} DM (${gain.code ?? "none"})`, value: gain.value },
    { label: `${side === "purchase" ? "Sale" : "Purchase"} DM (${loss.code ?? "none"})`, value: 0 - loss.value },
    { label: side === "purchase" ? "Supplier DM" : "Buyer DM", value: 0 - otherDm },
  ]
  const result = steps.reduce((sum, step) => sum + step.value, 0)
  const percent = PRICE_TABLE[Math.min(16, Math.max(2, result))][side]
  const rolledPrice = good.basePrice * percent / 100
  return { side, steps, result, percent, rolledPrice, overridden: override !== null, perTon: override ?? rolledPrice }
}

// Money for a whole deal, rounded once. `total` is what changes hands.
export function dealTotals(side, perTon, tons, commissionPercent) {
  const goods = Math.round(perTon * tons)
  const commission = Math.round(perTon * tons * commissionPercent / 100)
  return { goods, commission, total: side === "purchase" ? goods + commission : goods - commission }
}

const CUSTOM_GOOD = lot => ({ name: lot.custom_name, basePrice: lot.base_price, purchase: {}, sale: {} })
export const holdGood = lot => (
  lot.good_id === null ? CUSTOM_GOOD(lot) : { ...GOODS_BY_ID.get(lot.good_id), basePrice: lot.base_price }
)

export function purchaseQuote(ship, lot) {
  const who = negotiator(ship)
  return quote({
    side: "purchase", good: GOODS_BY_ID.get(lot.good_id), codes: currentWorld(ship.leg).codes, roll: lot.price_roll,
    skill: who.skill, skillLabel: who.label, characteristicDm: who.dm, otherDm: ship.leg.supplier_dm, override: lot.price_override,
  })
}

// Null until the lot has a sale roll or an override, and there is a world to sell on.
export function saleQuote(ship, lot) {
  const world = currentWorld(ship.leg)
  if (!world) return null
  if (lot.sale_roll === null) {
    return lot.price_override === null ? null
      : { side: "sale", steps: [], result: null, percent: null, rolledPrice: null, overridden: true, perTon: lot.price_override }
  }
  const who = negotiator(ship)
  return quote({
    side: "sale", good: holdGood(lot), codes: world.codes, roll: lot.sale_roll,
    skill: who.skill, skillLabel: who.label, characteristicDm: who.dm, otherDm: ship.leg.buyer_dm, override: lot.price_override,
  })
}

// Estimate only: a roll of 7, the trader's own skill, and no buyer DM.
export function projectedSale(ship, good) {
  const { world } = parseUwp(ship.leg.destination_uwp)
  if (!world) return null
  const who = trader(ship)
  return quote({
    side: "sale", good, codes: world.codes, roll: ESTIMATE_ROLL,
    skill: who.skill, skillLabel: who.label, characteristicDm: who.dm,
  })
}

// ---------------------------------------------------------------------------
// Capacity
// ---------------------------------------------------------------------------

export const TRAFFIC_KINDS = ["freight", "high", "middle", "low"]
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0)

// `errors` block the leg and carry the field at fault; `warnings` don't.
export function checkCapacity(ship) {
  const { leg } = ship
  const hold = sum(ship.hold_lots, lot => lot.tons)
  const mail = leg.mail_accepted ? MAIL_TONS : 0
  const cargo = { hold, freight: leg.freight_accepted, mail, used: hold + leg.freight_accepted + mail, capacity: ship.cargo_capacity }
  cargo.free = cargo.capacity - cargo.used
  const staterooms = { used: leg.high_accepted + leg.middle_accepted, capacity: ship.passenger_staterooms }
  const low = { used: leg.low_accepted, capacity: ship.low_berths }

  const levels = ship.steward_skill === null ? 0 : ship.steward_skill + 1
  // Tenths of a level, so the sums stay whole: a high passenger is 1/2, a middle 1/5.
  const highLoad = leg.high_accepted * 5
  const middleLoad = leg.middle_accepted * 2
  const load = DEFAULTS.stewardCapacityShared ? highLoad + middleLoad : Math.max(highLoad, middleLoad)
  const steward = { used: load / 10, capacity: levels }

  const errors = []
  const names = { freight: "tons of freight", high: "high passengers", middle: "middle passengers", low: "low passengers" }
  for (const kind of TRAFFIC_KINDS) {
    const available = leg[`${kind}_available`] ?? 0
    if (leg[`${kind}_accepted`] > available) errors.push({ field: kind, message: `Only ${available} ${names[kind]} on offer.` })
  }
  if (cargo.free < 0) errors.push({ field: "freight", message: `Cargo is ${-cargo.free} tons over capacity.` })
  if (staterooms.used > staterooms.capacity) {
    errors.push({ field: leg.middle_accepted ? "middle" : "high", message: `${staterooms.used} passengers need staterooms; the ship has ${staterooms.capacity}.` })
  }
  if (low.used > low.capacity) errors.push({ field: "low", message: `The ship has ${low.capacity} low berths.` })
  if (load > levels * 10) {
    errors.push({
      field: leg.high_accepted ? "high" : "middle",
      message: levels ? `The steward can’t look after this many: ${steward.used} levels needed, ${levels} available.`
        : `These passengers need ${steward.used} levels of steward, and the ship has no steward.`,
    })
  }
  if (leg.mail_accepted && !ship.mail_eligible) errors.push({ field: "mail", message: "Mail needs an armed ship with a gunner." })

  const warnings = []
  if (ship.crew_size > ship.crew_staterooms * 2) {
    warnings.push(`${ship.crew_size} crew is more than two to a stateroom in ${ship.crew_staterooms} crew staterooms.`)
  }
  return { cargo, staterooms, low, steward, errors, warnings }
}

// The most of one kind that fits alongside everything already accepted.
export function mostAccepted(ship, kind) {
  const trial = structuredClone(ship)
  const key = `${kind}_accepted`
  trial.leg[key] = 0
  // Problems that were there already don't count, unless this makes them worse.
  const before = new Set(checkCapacity(trial).errors.map(error => error.message))
  let count = trial.leg[`${kind}_available`] ?? 0
  for (; count > 0; count--) {
    trial.leg[key] = count
    if (checkCapacity(trial).errors.every(error => before.has(error.message))) break
  }
  return count
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

export function mortgageAndMaintenance(shipPrice) {
  return { mortgage: Math.round(shipPrice / 240), maintenance: Math.round(shipPrice / 12000) }
}

export function monthlyExpenses(ship) {
  const lifeSupport = 2000 * (ship.crew_staterooms + ship.passenger_staterooms) + 100 * ship.low_berths
  const parts = {
    mortgage: ship.mortgage_monthly, maintenance: ship.maintenance_monthly, salaries: ship.salaries_monthly, lifeSupport,
  }
  return { ...parts, total: sum(Object.values(parts), n => n) }
}

export function legTotals(ship) {
  const { leg } = ship
  const passage = DEFAULTS.passagePerJump ? leg.jumps : 1
  const freight = leg.freight_accepted * REVENUE.freight * (DEFAULTS.freightPerJump ? leg.jumps : 1)
  const high = leg.high_accepted * REVENUE.high * passage
  const middle = leg.middle_accepted * REVENUE.middle * passage
  const low = leg.low_accepted * REVENUE.low * passage
  const mail = leg.mail_accepted ? REVENUE.mail : 0
  const passengers = high + middle + low
  const revenue = freight + passengers + mail
  const costs = leg.fuel_cost + leg.port_fees
  return { freight, high, middle, low, passengers, mail, revenue, fuel: leg.fuel_cost, port: leg.port_fees, costs, net: revenue - costs }
}

function post(ship, kind, description, amount, now) {
  if (amount === 0) return
  ship.credits += amount
  ship.ledger_entries.push({ kind, description, amount, balance_after: ship.credits, created_at: now })
}

export function adjustCredits(ship, amount, description, now) {
  if (!Number.isSafeInteger(amount) || amount === 0) throw new TradeError("Enter a whole number of credits, other than 0.")
  const next = structuredClone(ship)
  post(next, "adjustment", description || "Adjustment", amount, now)
  return next
}

export function payExpenses(ship, now) {
  const next = structuredClone(ship)
  post(next, "expenses", "One month of ship expenses", -monthlyExpenses(ship).total, now)
  next.weeks_since_expenses = Math.max(0, ship.weeks_since_expenses - WEEKS_PER_MONTH)
  return next
}

// ---------------------------------------------------------------------------
// Buying and selling
// ---------------------------------------------------------------------------

const worldLabel = leg => leg.origin_name || leg.market_uwp || leg.origin_uwp || ""
const at = leg => (worldLabel(leg) ? ` at ${worldLabel(leg)}` : "")
const requireTons = (tons, limit) => {
  if (!Number.isSafeInteger(tons) || tons < 1) throw new TradeError("Enter a whole number of tons, 1 or more.")
  if (tons > limit) throw new TradeError(`Only ${limit} tons here.`)
}
const requireFreshMarket = leg => {
  if (marketIsStale(leg)) throw new TradeError("The origin world has changed. Generate again, or restore its UWP.")
}

export function purchaseTotals(ship, index, tons) {
  return dealTotals("purchase", purchaseQuote(ship, ship.leg.market_lots[index]).perTon, tons, negotiator(ship).commission)
}

export function saleTotals(ship, index, tons) {
  const price = saleQuote(ship, ship.hold_lots[index])
  return price && dealTotals("sale", price.perTon, tons, negotiator(ship).commission)
}

// The most tons the ship can both carry and pay for.
export function mostBuyable(ship, index) {
  const limit = Math.min(ship.leg.market_lots[index].tons_available, checkCapacity(ship).cargo.free)
  const perTon = purchaseTotals(ship, index, 1).total
  let tons = Math.max(0, perTon > 0 ? Math.min(limit, Math.floor(ship.credits / perTon) + 1) : limit)
  while (tons > 0 && purchaseTotals(ship, index, tons).total > ship.credits) tons--
  return tons
}

export function buy(ship, index, tons, now) {
  const lot = ship.leg.market_lots[index]
  requireFreshMarket(ship.leg)
  requireTons(tons, lot.tons_available)
  const free = Math.max(0, checkCapacity(ship).cargo.free)
  if (tons > free) throw new TradeError(`Only ${free} tons of cargo space free.`)
  const { total } = purchaseTotals(ship, index, tons)
  if (total > ship.credits) throw new TradeError("Not enough credits for that.")

  const next = structuredClone(ship)
  const good = GOODS_BY_ID.get(lot.good_id)
  const bought = {
    good_id: good.id, custom_name: null, base_price: good.basePrice, tons, cost_per_ton: Math.round(total / tons),
    bought_at: worldLabel(ship.leg) || null, sale_roll: null, price_override: null,
  }
  const same = next.hold_lots.find(held => (
    ["good_id", "base_price", "cost_per_ton", "bought_at", "sale_roll", "price_override"].every(key => held[key] === bought[key])
  ))
  if (same) same.tons += tons
  else next.hold_lots.push(bought)

  next.leg.market_lots[index].tons_available -= tons
  if (next.leg.market_lots[index].tons_available === 0) next.leg.market_lots.splice(index, 1)
  post(next, "purchase", `Bought ${tons} t ${good.name}${at(ship.leg)}`, -total, now)
  return next
}

export function sell(ship, index, tons, now) {
  const lot = ship.hold_lots[index]
  requireFreshMarket(ship.leg)
  requireTons(tons, lot.tons)
  const totals = saleTotals(ship, index, tons)
  if (!totals) throw new TradeError("No sale price yet. Generate this world first.")

  const next = structuredClone(ship)
  next.hold_lots[index].tons -= tons
  if (next.hold_lots[index].tons === 0) next.hold_lots.splice(index, 1)
  post(next, "sale", `Sold ${tons} t ${holdGood(lot).name}${at(ship.leg)}`, totals.total, now)
  return next
}

// Goods entered by hand. No credits change hands.
export function addHoldLot(ship, { good_id = null, custom_name = null, base_price, tons, cost_per_ton = 0, bought_at = null }) {
  if (good_id === null && !custom_name) throw new TradeError("Name the custom good.")
  for (const [label, value, min] of [["Base price", base_price, 0], ["Tons", tons, 1], ["Cost per ton", cost_per_ton, 0]]) {
    if (!Number.isSafeInteger(value) || value < min) throw new TradeError(`${label} must be a whole number, ${min} or more.`)
  }
  const free = Math.max(0, checkCapacity(ship).cargo.free)
  if (tons > free) throw new TradeError(`Only ${free} tons of cargo space free.`)
  const next = structuredClone(ship)
  next.hold_lots.push({
    good_id, custom_name: good_id === null ? custom_name : null, base_price, tons, cost_per_ton, bought_at, sale_roll: null, price_override: null,
  })
  return next
}

// ---------------------------------------------------------------------------
// Completing a leg
// ---------------------------------------------------------------------------

// Reasons the leg can't be completed yet; empty when it can.
export function legBlockers(ship) {
  const blockers = checkCapacity(ship).errors.map(error => error.message)
  if (parseUwp(ship.leg.origin_uwp).error) blockers.unshift("Enter a valid origin UWP.")
  if (parseUwp(ship.leg.destination_uwp).error) blockers.unshift("Enter a valid destination UWP.")
  return blockers
}

export function completeLeg(ship, now) {
  const blockers = legBlockers(ship)
  if (blockers.length) throw new TradeError(blockers.join(" "))

  const next = structuredClone(ship)
  const { leg } = ship
  const totals = legTotals(ship)
  const route = `${leg.origin_name || leg.origin_uwp} to ${leg.destination_name || leg.destination_uwp}`
  const passengers = ["high", "middle", "low"].filter(kind => leg[`${kind}_accepted`]).map(kind => `${leg[`${kind}_accepted`]} ${kind}`)
  post(next, "freight", `${leg.freight_accepted} t freight, ${route}`, totals.freight, now)
  post(next, "passengers", `Passengers (${passengers.join(", ")}), ${route}`, totals.passengers, now)
  post(next, "mail", `Mail, ${route}`, totals.mail, now)
  post(next, "fuel", `Fuel, ${route}`, -totals.fuel, now)
  post(next, "port", `Port fees, ${route}`, -totals.port, now)

  next.weeks_since_expenses += DEFAULTS.weeksPerJump * leg.jumps
  // Options that describe the trader or the table carry over; the rest starts fresh.
  next.leg = {
    ...newLeg(),
    origin_name: leg.destination_name, origin_uwp: leg.destination_uwp,
    jumps: leg.jumps, black_market: leg.black_market, supplier_dm: leg.supplier_dm, buyer_dm: leg.buyer_dm,
    fuel_cost: leg.fuel_cost, port_fees: leg.port_fees,
  }
  for (const lot of next.hold_lots) {
    lot.sale_roll = null
    lot.price_override = null // an override belongs to the world it was set for
  }
  return next
}
