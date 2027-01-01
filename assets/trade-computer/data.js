// Rules tables for the Trade Computer. Open Game Content: see LICENSE-OGL.md.
//
// `tons` is dice notation. `purchase` and `sale` hold DMs by trade code.
// D66 result 66 (unusual cargo) has no entry; the engine handles it.

export const GOODS = [
  {"id":"basic_consumable_goods","d66":null,"name":"Basic Consumable Goods","basePrice":1000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"basic_electronics","d66":null,"name":"Basic Electronics","basePrice":25000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"basic_machine_parts","d66":null,"name":"Basic Machine Parts","basePrice":10000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"basic_manufactured_goods","d66":null,"name":"Basic Manufactured Goods","basePrice":20000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"basic_raw_materials","d66":null,"name":"Basic Raw Materials","basePrice":5000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"basic_unrefined_ore","d66":null,"name":"Basic Unrefined Ore","basePrice":2000,"tons":"2d6*5","purchase":{},"sale":{},"common":true,"illegal":false},
  {"id":"advanced_electronics","d66":11,"name":"Advanced Electronics","basePrice":100000,"tons":"1d6*5","purchase":{"Ht":2,"In":3},"sale":{"Ni":2,"Po":1},"common":false,"illegal":false},
  {"id":"advanced_manufactured_goods","d66":12,"name":"Advanced Manufactured Goods","basePrice":200000,"tons":"1d6*5","purchase":{"In":3,"Ri":2},"sale":{"Ag":1,"Ni":2},"common":false,"illegal":false},
  {"id":"agricultural_equipment","d66":13,"name":"Agricultural Equipment","basePrice":150000,"tons":"1d6","purchase":{"In":3,"Ri":2},"sale":{"Ag":2,"Ga":1},"common":false,"illegal":false},
  {"id":"animal_products","d66":14,"name":"Animal Products","basePrice":1500,"tons":"4d6*5","purchase":{"Ag":2,"Ga":3},"sale":{"Hi":2,"Ri":1},"common":false,"illegal":false},
  {"id":"collectibles","d66":15,"name":"Collectibles","basePrice":50000,"tons":"1d6","purchase":{"In":2,"Ri":3},"sale":{"Hi":2,"Ni":1},"common":false,"illegal":false},
  {"id":"computers_and_computer_parts","d66":16,"name":"Computers & Computer Parts","basePrice":150000,"tons":"2d6","purchase":{"Ht":3,"In":2},"sale":{"Na":1,"Ni":2},"common":false,"illegal":false},
  {"id":"crystals_and_gems","d66":21,"name":"Crystals & Gems","basePrice":20000,"tons":"1d6*5","purchase":{"Ni":3,"Na":2},"sale":{"In":1,"Ri":2},"common":false,"illegal":false},
  {"id":"cybernetic_parts","d66":22,"name":"Cybernetic Parts","basePrice":250000,"tons":"1d6*5","purchase":{"Ht":3,"Ri":2},"sale":{"Na":1,"Ni":2},"common":false,"illegal":false},
  {"id":"food_service_equipment","d66":23,"name":"Food Service Equipment","basePrice":4000,"tons":"2d6","purchase":{"In":3,"Na":2},"sale":{"Ag":1,"Ni":2},"common":false,"illegal":false},
  {"id":"furniture","d66":24,"name":"Furniture","basePrice":5000,"tons":"4d6","purchase":{"Ag":2,"Ga":3},"sale":{"Hi":1,"Ri":2},"common":false,"illegal":false},
  {"id":"gambling_devices_and_equipment","d66":25,"name":"Gambling Devices & Equipment","basePrice":4000,"tons":"1d6","purchase":{"Hi":2,"Ri":3},"sale":{"Na":2,"Ni":1},"common":false,"illegal":false},
  {"id":"grav_vehicles","d66":26,"name":"Grav Vehicles","basePrice":160000,"tons":"1d6","purchase":{"Ht":3,"Ri":2},"sale":{"Ni":2,"Po":1},"common":false,"illegal":false},
  {"id":"grocery_products","d66":31,"name":"Grocery Products","basePrice":6000,"tons":"1d6*5","purchase":{"Ag":3,"Ga":2},"sale":{"Hi":1,"Ri":2},"common":false,"illegal":false},
  {"id":"household_appliances","d66":32,"name":"Household Appliances","basePrice":12000,"tons":"4d6","purchase":{"Hi":2,"In":3},"sale":{"Na":1,"Ni":2},"common":false,"illegal":false},
  {"id":"industrial_supplies","d66":33,"name":"Industrial Supplies","basePrice":75000,"tons":"2d6","purchase":{"In":3,"Ri":2},"sale":{"Na":1,"Ni":2},"common":false,"illegal":false},
  {"id":"liquor_and_other_intoxicants","d66":34,"name":"Liquor & Other Intoxicants","basePrice":15000,"tons":"1d6*5","purchase":{"Ag":3,"Ga":2},"sale":{"In":1,"Ri":2},"common":false,"illegal":false},
  {"id":"luxury_goods","d66":35,"name":"Luxury Goods","basePrice":150000,"tons":"1d6","purchase":{"Ag":2,"Ga":3},"sale":{"In":1,"Ri":2},"common":false,"illegal":false},
  {"id":"manufacturing_equipment","d66":36,"name":"Manufacturing Equipment","basePrice":750000,"tons":"1d6*5","purchase":{"In":3,"Ri":2},"sale":{"Na":1,"Ni":2},"common":false,"illegal":false},
  {"id":"medical_equipment","d66":41,"name":"Medical Equipment","basePrice":50000,"tons":"1d6*5","purchase":{"Ht":2,"Ri":3},"sale":{"Hi":1,"In":2},"common":false,"illegal":false},
  {"id":"petrochemicals","d66":42,"name":"Petrochemicals","basePrice":10000,"tons":"2d6*5","purchase":{"Na":2,"Ni":3},"sale":{"Ag":1,"In":2},"common":false,"illegal":false},
  {"id":"pharmaceuticals","d66":43,"name":"Pharmaceuticals","basePrice":100000,"tons":"1d6","purchase":{"Ht":3,"Wa":2},"sale":{"In":2,"Ri":1},"common":false,"illegal":false},
  {"id":"polymers","d66":44,"name":"Polymers","basePrice":7000,"tons":"4d6*5","purchase":{"In":2,"Ri":3},"sale":{"Ni":2,"Va":1},"common":false,"illegal":false},
  {"id":"precious_metals","d66":45,"name":"Precious Metals","basePrice":50000,"tons":"1d6","purchase":{"As":3,"Ic":2},"sale":{"In":1,"Ri":2},"common":false,"illegal":false},
  {"id":"radioactives","d66":46,"name":"Radioactives","basePrice":1000000,"tons":"1d6","purchase":{"As":2,"Ni":3},"sale":{"In":2,"Ht":1},"common":false,"illegal":false},
  {"id":"robots_and_drones","d66":51,"name":"Robots & Drones","basePrice":500000,"tons":"1d6*5","purchase":{"Ht":3,"In":2},"sale":{"Ni":1,"Ri":2},"common":false,"illegal":false},
  {"id":"scientific_equipment","d66":52,"name":"Scientific Equipment","basePrice":50000,"tons":"1d6*5","purchase":{"Ht":3,"Ri":2},"sale":{"Hi":2,"Ni":1},"common":false,"illegal":false},
  {"id":"survival_gear","d66":53,"name":"Survival Gear","basePrice":4000,"tons":"2d6","purchase":{"Ga":3,"Ri":2},"sale":{"Fl":2,"Va":1},"common":false,"illegal":false},
  {"id":"textiles","d66":54,"name":"Textiles","basePrice":3000,"tons":"3d6*5","purchase":{"Ag":3,"Ni":2},"sale":{"Na":1,"Ri":2},"common":false,"illegal":false},
  {"id":"uncommon_raw_materials","d66":55,"name":"Uncommon Raw Materials","basePrice":50000,"tons":"2d6*5","purchase":{"Ag":3,"Ni":2},"sale":{"In":2,"Na":1},"common":false,"illegal":false},
  {"id":"uncommon_unrefined_ores","d66":56,"name":"Uncommon Unrefined Ores","basePrice":20000,"tons":"2d6*5","purchase":{"As":2,"Va":1},"sale":{"In":2,"Na":1},"common":false,"illegal":false},
  {"id":"illicit_luxury_goods","d66":61,"name":"Illicit Luxury Goods","basePrice":150000,"tons":"1d6","purchase":{"Ag":2,"Ga":3},"sale":{"In":4,"Ri":6},"common":false,"illegal":true},
  {"id":"illicit_pharmaceuticals","d66":62,"name":"Illicit Pharmaceuticals","basePrice":100000,"tons":"1d6","purchase":{"Ht":3,"Wa":2},"sale":{"In":6,"Ri":4},"common":false,"illegal":true},
  {"id":"medical_research_material","d66":63,"name":"Medical Research Material","basePrice":50000,"tons":"1d6*5","purchase":{"Ht":2,"Ri":3},"sale":{"In":6,"Na":4},"common":false,"illegal":true},
  {"id":"military_equipment","d66":64,"name":"Military Equipment","basePrice":150000,"tons":"2d6","purchase":{"Ht":3,"In":2},"sale":{"Hi":6,"Ni":4},"common":false,"illegal":true},
  {"id":"personal_weapons_and_armor","d66":65,"name":"Personal Weapons & Armor","basePrice":30000,"tons":"2d6","purchase":{"In":3,"Ri":2},"sale":{"Ni":6,"Po":4},"common":false,"illegal":true}
]

export const GOODS_BY_ID = new Map(GOODS.map(good => [good.id, good]))
export const GOODS_BY_D66 = new Map(GOODS.filter(good => good.d66).map(good => [good.d66, good]))

// Percentage of base price by modified 2D6 result, 2 through 16.
export const PRICE_TABLE = {
  2: { purchase: 200, sale: 40 },
  3: { purchase: 180, sale: 50 },
  4: { purchase: 160, sale: 60 },
  5: { purchase: 140, sale: 70 },
  6: { purchase: 120, sale: 80 },
  7: { purchase: 110, sale: 90 },
  8: { purchase: 100, sale: 100 },
  9: { purchase: 90, sale: 110 },
  10: { purchase: 80, sale: 120 },
  11: { purchase: 70, sale: 140 },
  12: { purchase: 60, sale: 160 },
  13: { purchase: 50, sale: 180 },
  14: { purchase: 40, sale: 200 },
  15: { purchase: 30, sale: 300 },
  16: { purchase: 20, sale: 400 },
}

// Each condition is a list of accepted values or a [min, max] range object.
const range = (min, max = Infinity) => ({ min, max })
const only = (...values) => ({ values })

export const TRADE_CODES = [
  { code: "Ag", name: "Agricultural", when: { atmosphere: range(4, 9), hydrographics: range(4, 8), population: range(5, 7) } },
  { code: "As", name: "Asteroid", when: { size: only(0), atmosphere: only(0), hydrographics: only(0) } },
  { code: "Ba", name: "Barren", when: { population: only(0), government: only(0), law: only(0) } },
  { code: "De", name: "Desert", when: { atmosphere: range(2), hydrographics: only(0) } },
  { code: "Fl", name: "Fluid Oceans", when: { atmosphere: range(10), hydrographics: range(1) } },
  { code: "Ga", name: "Garden", when: { atmosphere: only(5, 6, 8), hydrographics: range(4, 9), population: range(4, 8) } },
  { code: "Hi", name: "High Population", when: { population: range(9) } },
  { code: "Ht", name: "High Technology", when: { tech: range(12) } },
  { code: "Ic", name: "Ice-Capped", when: { atmosphere: range(0, 1), hydrographics: range(1) } },
  { code: "In", name: "Industrial", when: { atmosphere: only(0, 1, 2, 4, 7, 9), population: range(9) } },
  { code: "Lo", name: "Low Population", when: { population: range(1, 3) } },
  { code: "Lt", name: "Low Technology", when: { tech: range(0, 5) } },
  { code: "Na", name: "Non-Agricultural", when: { atmosphere: range(0, 3), hydrographics: range(0, 3), population: range(6) } },
  { code: "Ni", name: "Non-Industrial", when: { population: range(4, 6) } },
  { code: "Po", name: "Poor", when: { atmosphere: range(2, 5), hydrographics: range(0, 3) } },
  { code: "Ri", name: "Rich", when: { atmosphere: only(6, 8), population: range(6, 8) } },
  { code: "Wa", name: "Water World", when: { hydrographics: only(10) } },
  { code: "Va", name: "Vacuum", when: { atmosphere: only(0) } },
]

export const LOCAL_BROKERS = [
  { skill: 1, commission: 5, starports: "ABCDE" },
  { skill: 2, commission: 10, starports: "ABC" },
  { skill: 3, commission: 15, starports: "AB" },
  { skill: 4, commission: 20, starports: "A" },
]

// Freight (tons) and passengers on offer, by origin starport.
export const TRAFFIC = {
  A: { freight: "3d6*10", high: "3d6", middle: "3d6", low: "3d6*3" },
  B: { freight: "3d6*5", high: "2d6", middle: "3d6", low: "3d6*3" },
  C: { freight: "3d6*2", high: "1d6-1", middle: "2d6", low: "3d6" },
  D: { freight: "3d6", high: "0", middle: "1d6-1", low: "2d6" },
  E: { freight: "1d6", high: "0", middle: "1d3-1", low: "1d6-1" },
  X: { freight: "0", high: "0", middle: "0", low: "0" },
}

// Passage is per passenger per jump; freight is per ton, flat; mail is per trip.
export const REVENUE = { freight: 1000, high: 10000, middle: 8000, low: 1000, mail: 25000 }
export const MAIL_TONS = 5
