import { clean, quantity } from './planner.js'

const aliases = {
  g:'g', gram:'g', grams:'g', kg:'kg', kilogram:'kg', kilograms:'kg',
  ml:'ml', millilitres:'ml', milliliters:'ml', l:'litres', litre:'litres',
  litres:'litres', liter:'litres', liters:'litres', tsp:'tsp', teasp:'tsp',
  teaspoon:'tsp', teaspoons:'tsp', tbsp:'tbsp', tablespoon:'tbsp', tablespoons:'tbsp',
  can:'tin', cans:'tin', tins:'tin', tin:'tin', pack:'pack', packs:'pack',
  cup:'cup', cups:'cup', ounce:'oz', ounces:'oz', oz:'oz', pound:'lb', pounds:'lb', lb:'lb', lbs:'lb'
}

export function parseIngredient(line) {
  const raw = clean(line.replace(/^\s*[-*•]\s*/, ''))
  const match = raw.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:[.,]\d+)?|[.,]\d+)\s*(.*)$/)
  const manual = {name: raw, amount: 1, unit: 'as needed'}
  if (!match || !match[2] || /^([-–—/]|to\s|\d|[x×]\s*\d)/i.test(match[2])) return manual
  const amount = quantity(match[1])
  if (!Number.isFinite(amount) || amount <= 0) return manual
  const [first] = match[2].split(/\s+/)
  const word = first.toLowerCase().replace(/\.$/, '')
  const unit = Object.hasOwn(aliases, word) ? aliases[word] : 'each'
  const name = unit === 'each' ? match[2] : match[2].slice(first.length).trim().replace(/^of\s+/i,'')
  if (/^[-–—]/.test(name)) return manual
  return name ? {name, amount, unit} : manual
}

// Decode entities and discard markup in inert template content. Only plain text
// leaves the template, and the UI escapes it again before displaying it.
export function plain(html) {
  const template = document.createElement('template')
  template.innerHTML = String(html || '')
  return clean(template.content.textContent)
}

export function servingsFor(value) {
  const match = String(Array.isArray(value) ? value[0] : value).trim()
    .match(/^(?:serves?\s+)?([1-9]\d{0,2})(?:\s+(?:people|servings?|portions?))?$/i)
  return match ? Number(match[1]) : undefined
}

function instructions(value) {
  if (Array.isArray(value)) return value.flatMap(instructions)
  if (typeof value === 'string') return [plain(value)].filter(Boolean)
  return value ? instructions(value.itemListElement || value.text) : []
}

export function recipeLink(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) {
    throw new Error('Enter a public HTTPS recipe link.')
  }
  return url.href
}

function findRecipe(data) {
  if (!data || typeof data !== 'object') return
  if (Array.isArray(data)) {
    for (const entry of data) {
      const recipe = findRecipe(entry)
      if (recipe) return recipe
    }
    return
  }
  const types = [data['@type']].flat()
  if (types.some(t => typeof t === 'string' && /(^|\/)Recipe$/i.test(t)) &&
      typeof data.name === 'string' && Array.isArray(data.recipeIngredient)) return data
  return findRecipe(data['@graph']) || findRecipe(data.mainEntity) || findRecipe(data.itemListElement)
}

export async function fetchRecipe(url, signal) {
  const response = await fetch(url, {signal, credentials:'omit', referrerPolicy:'no-referrer'})
  if (!response.ok) throw new Error('Page unavailable')
  const html = await response.text()
  // Read only structured recipe data. Never insert the remote HTML into the page.
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    let data
    try { data = JSON.parse(match[1]) } catch { continue }
    const recipe = findRecipe(data)
    if (!recipe) continue
    const items = recipe.recipeIngredient.filter(line => typeof line === 'string').map(plain).filter(Boolean)
    if (items.length) return {name:plain(recipe.name), items:items.map(parseIngredient), source:url,
      servings:servingsFor(recipe.recipeYield), steps:instructions(recipe.recipeInstructions)}
  }
  throw new Error('Recipe details unavailable')
}
