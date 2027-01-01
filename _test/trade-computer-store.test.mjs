import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import * as engine from "../assets/trade-computer/engine.js"
import { ShipStore, exportShips, ledgerCsv, parseImport } from "../assets/trade-computer/store.js"

const NOW = "2027-01-01T00:00:00.000Z"
const fakeStorage = () => {
  const data = new Map()
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
}
const makeStore = storage => {
  let id = 0
  return new ShipStore(() => storage, () => `s${++id}`)
}
function busyShip(name = "Busy") {
  let ship = engine.adjustCredits({ ...engine.newShip(name, NOW), cargo_capacity: 200 }, 5000000, "Start", NOW)
  ship.leg.origin_uwp = "A788899-C"
  ship.leg.destination_uwp = "C867553-8"
  ship = engine.buy(engine.generateLeg(ship, 5), 0, 3, NOW)
  return engine.addHoldLot(ship, { custom_name: "Relics", base_price: 333, tons: 2 })
}

test("export then import returns an identical ship", () => {
  const ships = [busyShip(), engine.newShip("Empty", NOW)]
  assert.deepEqual(parseImport(exportShips(ships)), ships)
})

test("bad imports name the field", () => {
  const broken = (change, pattern) => {
    const ship = busyShip()
    change(ship)
    assert.throws(() => parseImport(exportShips([engine.newShip("Fine", NOW), ship])), pattern)
  }
  broken(ship => { ship.cargo_capacity = -1 }, /Busy.*cargo_capacity/)
  broken(ship => { ship.credits = "12" }, /credits/)
  broken(ship => { ship.schema_version = 2 }, /schema_version/)
  broken(ship => { ship.hold_lots[0].good_id = "spice" }, /hold_lots\[0\]\.good_id/)
  broken(ship => { ship.leg.market_lots[1].price_roll = 13 }, /leg\.market_lots\[1\]\.price_roll/)
  broken(ship => { ship.hold_lots[1].custom_name = null }, /custom_name/)
  broken(ship => { delete ship.leg.jumps }, /leg\.jumps is missing/)
  broken(ship => { ship.credits += 1 }, /ledger/)
  assert.throws(() => parseImport("{"), /JSON/)
  assert.throws(() => parseImport('{"schema_version":9,"ships":[]}'), /schema_version/)
  assert.throws(() => parseImport("null"), /export/)
})

test("ships survive a reload", () => {
  const storage = fakeStorage()
  const store = makeStore(storage)
  store.add(engine.newShip("One", NOW))
  const id = store.add(busyShip())
  const again = makeStore(storage)
  again.load()
  assert.equal(again.ships.size, 2)
  assert.equal(again.currentId, id)
  assert.deepEqual(again.current, busyShip())
  again.remove(id)
  assert.equal(again.current.name, "One")
  assert.equal(storage.data.size, 2)
})

test("unreadable ships are reported and kept", () => {
  const storage = fakeStorage()
  const store = makeStore(storage)
  store.add(engine.newShip("One", NOW))
  storage.data.set("trade-computer:ship:s1", "{oops")
  const again = new ShipStore(() => storage, () => "new")
  again.load()
  assert.deepEqual(again.unreadable, ["s1"])
  again.add(engine.newShip("Two", NOW))
  assert.equal(storage.data.get("trade-computer:ship:s1"), "{oops")
  assert.ok(storage.data.get("trade-computer:index").includes("s1"))
})

test("works in memory when storage fails", () => {
  const store = new ShipStore(() => { throw new Error("denied") }, () => "a")
  store.load()
  store.add(engine.newShip("One", NOW))
  assert.equal(store.current.name, "One")
  assert.equal(store.saving, false)
})

test("unique names", () => {
  const store = makeStore(fakeStorage())
  store.add(engine.newShip("One", NOW))
  store.add(engine.newShip("One (2)", NOW))
  assert.equal(store.uniqueName("one"), "one (3)")
})

test("CSV neutralizes formulas in text but not amounts", () => {
  let ship = engine.newShip("One", NOW)
  for (const text of ["=1+1", "+1", "-1", "@x", 'say "hi", ok']) ship = engine.adjustCredits(ship, -5, text, NOW)
  const lines = ledgerCsv(ship).split("\r\n")
  assert.deepEqual(lines.slice(1, 5).map(line => line.split(",")[2]), [`"'=1+1"`, `"'+1"`, `"'-1"`, `"'@x"`])
  assert.ok(lines[1].endsWith(",-5,-5"))
  assert.ok(lines[5].includes('"say ""hi"", ok"'))
})

test("the license on the page matches LICENSE-OGL.md", () => {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8")
  assert.ok(read("../LICENSE-OGL.md").includes(read("../_includes/ogl.txt")))
})
