import { Application, Controller } from "https://unpkg.com/@hotwired/stimulus/dist/stimulus.js"
window.Stimulus = window.Stimulus || Application.start()

const SVG_NS = "http://www.w3.org/2000/svg"
const FRAME_MS = 1100
// Labels that still fit when the map is phone-sized
const NARROW_WIDTH = 620
const NARROW_LABELS = ["Asheville", "Charlotte", "Raleigh", "Wilmington"]
// Label offsets in font sizes, where the default (centered below) would collide
const LABEL_OFFSETS = {
  "Winston-Salem": [-2, -0.9],
  "Durham": [-1, -0.9],
  "Raleigh": [1, 1.6],
}

// Connects to data-controller="population-map"
// Data format: assets/nc-half-population/README.md
Stimulus.register("population-map", class extends Controller {
  static targets = ["map", "canvas", "state", "outline", "counties", "regions", "labels",
    "year", "population", "area", "countyCount", "play", "slider", "ticks"]
  static values = { url: String }

  async connect() {
    try {
      const response = await fetch(this.urlValue)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      this.census = await response.json()
    } catch (error) {
      console.error("population-map:", error)
      this.mapTarget.textContent = "The map data did not load. Reload the page to try again."
      return
    }
    if (!this.element.isConnected) return

    this.buildMap()
    this.show(0)
    this.playTarget.disabled = this.sliderTarget.disabled = false

    this.resizeObserver = new ResizeObserver(() => { this.drawDots(); this.drawLabels() })
    this.resizeObserver.observe(this.mapTarget)
    // Canvas pixels don't follow CSS, so redraw when the theme changes
    this.themeObserver = new MutationObserver(() => this.drawDots())
    this.themeObserver.observe(document.documentElement, { attributeFilter: ["data-color-scheme"] })
  }

  disconnect() {
    this.stop()
    this.resizeObserver?.disconnect()
    this.themeObserver?.disconnect()
  }

  // Actions
  slide() {
    this.stop()
    this.show(Number(this.sliderTarget.value))
  }

  toggle() {
    if (this.timer) return this.stop()
    if (this.index === this.lastIndex) this.show(0)
    this.playTarget.textContent = "Pause"
    this.timer = setInterval(() => {
      this.show(this.index + 1)
      if (this.index === this.lastIndex) this.stop()
    }, FRAME_MS)
  }

  stop() {
    clearInterval(this.timer)
    this.timer = null
    this.playTarget.textContent = "Play"
  }

  get lastIndex() { return this.census.years.length - 1 }

  buildMap() {
    const { state, counties, years } = this.census
    this.stateTarget.setAttribute("d", state)
    this.outlineTarget.setAttribute("d", state)
    this.countiesTarget.setAttribute("d", counties)
    this.regionsTarget.replaceChildren(...years.map(year =>
      this.svg("path", { d: year.d, class: "region", "fill-rule": "evenodd" })))
    this.ticksTarget.replaceChildren(...years.map(year => {
      const tick = document.createElement("span")
      tick.textContent = year.y
      return tick
    }))
  }

  show(index) {
    this.index = index
    const year = this.census.years[index]
    this.sliderTarget.value = index
    this.sliderTarget.setAttribute("aria-valuetext", year.y)
    for (const list of [this.regionsTarget, this.ticksTarget]) {
      [...list.children].forEach((child, i) => child.classList.toggle("on", i === index))
    }
    this.yearTarget.textContent = year.y
    this.populationTarget.textContent = `${(year.pop / 1e6).toFixed(1)} million`
    this.areaTarget.textContent = `${year.area.toFixed(1)}%`
    this.countyCountTarget.textContent = `${year.n} of 100`
    this.drawDots()
  }

  drawDots() {
    const { clientWidth: width, clientHeight: height } = this.mapTarget
    const ratio = window.devicePixelRatio || 1
    const scale = width / this.census.w
    const radius = Math.max(0.55, 1.05 * scale)
    const canvas = this.canvasTarget
    canvas.width = width * ratio
    canvas.height = height * ratio

    const context = canvas.getContext("2d")
    context.scale(ratio, ratio)
    context.fillStyle = getComputedStyle(canvas).color
    context.globalAlpha = 0.72
    context.beginPath()
    for (const [counts, points] of this.census.dots) {
      for (let i = 0; i < counts[this.index]; i++) {
        const x = points[2 * i] * scale
        const y = points[2 * i + 1] * scale
        context.moveTo(x + radius, y)
        context.arc(x, y, radius, 0, 2 * Math.PI)
      }
    }
    context.fill()
  }

  drawLabels() {
    const width = this.mapTarget.clientWidth
    const size = 13 * this.census.w / width // 13px on screen at any map size
    const labels = this.census.labels.filter(([name]) => width >= NARROW_WIDTH || NARROW_LABELS.includes(name))
    this.labelsTarget.replaceChildren(...labels.map(([name, x, y]) => {
      const [dx, dy] = LABEL_OFFSETS[name] || [0, 1.6]
      const text = this.svg("text", { x: x + dx * size, y: y + dy * size, "font-size": size })
      text.textContent = name
      return text
    }))
  }

  svg(tag, attributes) {
    const element = document.createElementNS(SVG_NS, tag)
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
    return element
  }
})
