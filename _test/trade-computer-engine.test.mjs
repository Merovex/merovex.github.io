import test from "node:test"
import assert from "node:assert/strict"
import { GOODS, GOODS_BY_ID, TRAFFIC } from "../assets/trade-computer/data.js"
import * as engine from "../assets/trade-computer/engine.js"

const NOW = "2027-01-01T00:00:00.000Z"
const ship = (changes = {}, leg = {}) => {
  const made = engine.newShip("Test", NOW)
  return { ...made, ...changes, leg: { ...made.leg, ...leg } }
}
const held = (changes = {}) => ({
  good_id: "textiles", custom_name: null, base_price: 3000, tons: 10, cost_per_ton: 1500,
  bought_at: null, sale_roll: null, price_override: null, ...changes,
})
const diceRange = notation => [() => 0, () => 0.999999].map(random => engine.rollDice(notation, random))

test("trade codes", () => {
  const cases = {
    "A788899-C": "Ga Ht Ri", "B7749A9-C": "Hi Ht In", "B9A5977-D": "Fl Hi Ht", "C867553-8": "Ag Ga Ni",
    "C000632-9": "As Na Ni Va", "D6A0468-5": "De Lt Ni", "E310000-0": "Ba Lt", "X525210-3": "Lo Lt",
  }
  for (const [uwp, codes] of Object.entries(cases)) assert.deepEqual(engine.tradeCodes(uwp).sort(), codes.split(" ").sort(), uwp)
})

test("UWP parsing", () => {
  for (const bad of ["A78889I-C", "F788899-C", "A78889-C", "", null, "A788899--C", "A7888-9C", "A788899-CC", "A78889O-C"]) {
    assert.ok(engine.parseUwp(bad).error, String(bad))
  }
  for (const good of ["A788899-C", " a788899c ", "A788899C"]) assert.equal(engine.parseUwp(good).world.uwp, "A788899-C")
  const { world } = engine.parseUwp("AAHJ899-C")
  assert.deepEqual([world.size, world.atmosphere, world.hydrographics], [10, 17, 18])
})

test("prices", () => {
  const cases = [
    ["Advanced Electronics", "B7749A9-C", "purchase", 7, 2, 1, 0, 13, 50, 50000],
    ["Advanced Electronics", "C867553-8", "sale", 7, 2, 1, 0, 12, 160, 160000],
    ["Textiles", "C867553-8", "purchase", 7, 2, 1, 0, 13, 50, 1500],
    ["Textiles", "A788899-C", "sale", 7, 2, 1, 0, 12, 160, 4800],
    ["Basic Consumable Goods", "A788899-C", "purchase", 7, 0, 0, 0, 7, 110, 1100],
    ["Agricultural Equipment", "A788899-C", "purchase", 5, -3, 0, 2, 1, 200, 300000],
    ["Radioactives", "C867553-8", "purchase", 12, 4, 2, 0, 21, 20, 200000],
    ["Personal Weapons & Armor", "C867553-8", "sale", 11, 4, 0, 0, 21, 400, 120000],
    ["Basic Raw Materials", "A788899-C", "sale", 2, -3, 0, 0, -1, 40, 2000],
  ]
  for (const [name, uwp, side, roll, skill, characteristicDm, otherDm, result, percent, perTon] of cases) {
    const good = GOODS.find(item => item.name === name)
    const quoted = engine.quote({ side, good, codes: engine.tradeCodes(uwp), roll, skill, characteristicDm, otherDm })
    assert.deepEqual([quoted.result, quoted.percent, quoted.perTon], [result, percent, perTon], `${name} ${side}`)
  }
})

test("same seed, same market", () => {
  const start = ship({ hold_lots: [held()] }, { origin_uwp: "A788899-C", black_market: true })
  assert.deepEqual(engine.generateLeg(start, 42), engine.generateLeg(start, 42))
  assert.notDeepEqual(engine.generateLeg(start, 42).leg.market_lots, engine.generateLeg(start, 43).leg.market_lots)
})

test("10,000 markets: no illegal goods, no repeated lots, sane rolls", () => {
  const { world } = engine.parseUwp("B7749A9-C")
  let merged = 0, unusual = 0
  for (let seed = 0; seed < 10000; seed++) {
    const market = engine.generateMarket(world, false, engine.mulberry32(seed))
    unusual += market.unusual
    assert.equal(new Set(market.lots.map(lot => lot.good_id)).size, market.lots.length)
    for (const lot of market.lots) {
      const good = GOODS_BY_ID.get(lot.good_id)
      assert.equal(good.illegal, false)
      assert.ok(lot.price_roll >= 2 && lot.price_roll <= 12)
      const [low, high] = diceRange(good.tons)
      assert.ok(lot.tons_available >= low)
      if (lot.tons_available > high) merged++
      assert.ok(lot.tons_available <= high * 6)
    }
  }
  assert.ok(merged > 0, "repeated goods add their tonnage")
  assert.ok(unusual > 0)
})

test("black market adds every illegal good with a matching purchase DM", () => {
  const { world } = engine.parseUwp("B7749A9-C") // Hi Ht In
  const ids = engine.generateMarket(world, true, engine.mulberry32(1)).lots.map(lot => lot.good_id)
  for (const id of ["illicit_pharmaceuticals", "medical_research_material", "military_equipment", "personal_weapons_and_armor"]) assert.ok(ids.includes(id), id)
})

test("dice stay within range for every good and starport", () => {
  const random = engine.mulberry32(9)
  for (const good of GOODS) {
    const [low, high] = diceRange(good.tons)
    for (let i = 0; i < 300; i++) {
      const tons = engine.rollDice(good.tons, random)
      assert.ok(tons >= low && tons <= high, good.name)
    }
  }
  for (const starport of Object.keys(TRAFFIC)) {
    for (let i = 0; i < 1000; i++) {
      for (const [kind, count] of Object.entries(engine.generateTraffic(starport, random))) {
        const [low, high] = diceRange(TRAFFIC[starport][kind])
        assert.ok(count >= 0 && count >= low && count <= high, `${starport} ${kind}`)
      }
    }
  }
})

test("changing Broker skill moves the price, not the roll", () => {
  const before = engine.generateLeg(ship({ broker_skill: 0 }, { origin_uwp: "A788899-C" }), 7)
  const after = { ...before, broker_skill: 3 }
  const [lot] = before.leg.market_lots
  assert.equal(engine.purchaseQuote(after, lot).result, engine.purchaseQuote(before, lot).result + 3)
  assert.equal(after.leg.market_lots[0].price_roll, lot.price_roll)
})

const trading = (changes, leg) => ship({ credits: 100000, cargo_capacity: 100, ...changes }, { origin_uwp: "A788899-C", market_uwp: "A788899-C", ...leg })

test("buying through a skill 2 local broker", () => {
  const start = trading({}, {
    local_broker_skill: 2, market_lots: [{ good_id: "textiles", tons_available: 30, price_roll: 7, price_override: 1500 }],
  })
  const once = engine.buy(start, 0, 10, NOW)
  assert.equal(once.credits, 100000 - 16500)
  assert.equal(once.ledger_entries[0].amount, -16500)
  assert.equal(once.hold_lots[0].cost_per_ton, 1650)
  assert.equal(once.leg.market_lots[0].tons_available, 20)
  const all = engine.buy(once, 0, 20, NOW)
  assert.deepEqual([all.hold_lots.length, all.hold_lots[0].tons, all.leg.market_lots.length], [1, 30, 0])
  assert.equal(start.hold_lots.length, 0, "the original ship is untouched")
})

test("selling through a skill 2 local broker", () => {
  const start = trading({ hold_lots: [held({ tons: 15, price_override: 4800 })] }, { local_broker_skill: 2 })
  const sold = engine.sell(start, 0, 10, NOW)
  assert.equal(sold.credits, 100000 + 43200)
  assert.equal(sold.hold_lots[0].tons, 5)
})

test("a local broker the starport doesn't offer is ignored", () => {
  assert.equal(engine.negotiator(trading({}, { local_broker_skill: 4, market_uwp: "B7749A9-C" })).commission, 0)
  assert.deepEqual(engine.brokersAt("X"), [])
})

test("purchases are blocked by credits, space, and a stale market", () => {
  const lots = [{ good_id: "textiles", tons_available: 90, price_roll: 7, price_override: 1500 }]
  assert.throws(() => engine.buy(trading({ credits: 14999 }, { market_lots: lots }), 0, 10, NOW), /credits/)
  assert.throws(() => engine.buy(trading({ cargo_capacity: 9 }, { market_lots: lots }), 0, 10, NOW), /9 tons of cargo space/)
  const stale = trading({ hold_lots: [held({ sale_roll: 7 })] }, { market_lots: lots, origin_uwp: "A788899-D" })
  assert.throws(() => engine.buy(stale, 0, 1, NOW), /changed/)
  assert.throws(() => engine.sell(stale, 0, 1, NOW), /changed/)
  for (const tons of [0, -1, 1.5, NaN]) assert.throws(() => engine.buy(trading({}, { market_lots: lots }), 0, tons, NOW), /whole number/)
  assert.equal(engine.mostBuyable(trading({ credits: 14999 }, { market_lots: lots }), 0), 9)
  assert.equal(engine.mostBuyable(trading({ credits: -5 }, { market_lots: lots }), 0), 0)
})

test("steward capacity", () => {
  const load = (high, middle, steward_skill = 2) => engine.checkCapacity(ship(
    { steward_skill, passenger_staterooms: 30 },
    { high_available: 30, high_accepted: high, middle_available: 30, middle_accepted: middle },
  )).errors.length
  assert.equal(load(4, 5), 0)
  assert.equal(load(4, 6), 1)
  assert.equal(load(6, 0), 0)
  assert.equal(load(0, 15), 0)
  assert.equal(load(1, 0, null), 1)
  assert.equal(load(0, 0, null), 0)
})

test("the most that can be accepted", () => {
  const start = ship({ cargo_capacity: 50, steward_skill: 2, passenger_staterooms: 10, hold_lots: [held()] }, {
    freight_available: 90, high_available: 18, middle_available: 9, middle_accepted: 5, mail_accepted: true,
  })
  assert.equal(engine.mostAccepted(start, "freight"), 35)
  assert.equal(engine.mostAccepted(start, "high"), 4)
  assert.equal(engine.mostAccepted({ ...start, cargo_capacity: 5 }, "freight"), 0)
  assert.equal(engine.mostAccepted({ ...start, steward_skill: null }, "high"), 0)
})

test("expenses", () => {
  assert.deepEqual(engine.mortgageAndMaintenance(36000000), { mortgage: 150000, maintenance: 3000 })
  const start = ship({ crew_staterooms: 2, passenger_staterooms: 4, low_berths: 10, weeks_since_expenses: 6 })
  assert.equal(engine.monthlyExpenses(start).lifeSupport, 13000)
  const paid = engine.payExpenses(start, NOW)
  assert.deepEqual([paid.credits, paid.weeks_since_expenses], [-13000, 2])
  assert.equal(engine.payExpenses(paid, NOW).weeks_since_expenses, 0)
})

test("regenerating keeps sale rolls and clears accepted loads", () => {
  const once = engine.generateLeg(trading({ hold_lots: [held()] }), 1)
  once.leg.freight_accepted = 5
  const twice = engine.generateLeg(once, 2)
  assert.ok(once.hold_lots[0].sale_roll)
  assert.equal(twice.hold_lots[0].sale_roll, once.hold_lots[0].sale_roll)
  assert.equal(twice.leg.freight_accepted, 0)
})

test("completing a leg", () => {
  const start = ship({
    cargo_capacity: 50, passenger_staterooms: 6, low_berths: 4, steward_skill: 1, mail_eligible: true,
    hold_lots: [held({ sale_roll: 8, price_override: 9 })],
  }, {
    origin_uwp: "A788899-C", destination_uwp: "C867553-8", destination_name: "Next", market_uwp: "A788899-C", jumps: 2,
    local_broker_skill: 1, fuel_cost: 500, mail_accepted: true,
    freight_available: 30, freight_accepted: 20, high_available: 2, high_accepted: 2, middle_available: 5, middle_accepted: 3, low_available: 9, low_accepted: 4,
  })
  const done = engine.completeLeg(start, NOW)
  assert.equal(done.credits, 20000 + 40000 + 48000 + 8000 + 25000 - 500 - 100)
  assert.equal(done.ledger_entries.reduce((sum, entry) => sum + entry.amount, 0), done.credits)
  assert.equal(done.ledger_entries.at(-1).balance_after, done.credits)
  assert.equal(done.weeks_since_expenses, 4)
  const { leg } = done
  assert.deepEqual(
    [leg.origin_name, leg.origin_uwp, leg.destination_uwp, leg.market_uwp, leg.local_broker_skill, leg.mail_accepted, leg.freight_available],
    ["Next", "C867553-8", null, null, null, false, null],
  )
  assert.deepEqual([done.hold_lots[0].sale_roll, done.hold_lots[0].price_override], [null, null])
  assert.throws(() => engine.completeLeg({ ...start, cargo_capacity: 30 }, NOW), /over capacity/)
  assert.throws(() => engine.completeLeg(done, NOW), /destination/)
})

test("projected sale ignores the local broker and buyer", () => {
  const start = trading({ broker_skill: 2, broker_characteristic_dm: 1 }, { destination_uwp: "A788899-C", local_broker_skill: 4, buyer_dm: 3 })
  assert.equal(engine.projectedSale(start, GOODS_BY_ID.get("textiles")).perTon, 4800)
  assert.equal(engine.projectedSale(trading(), GOODS_BY_ID.get("textiles")), null)
})
