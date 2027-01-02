export const units = ['each','g','kg','ml','litres','tsp','tbsp','tin','pack','cup','oz','lb','as needed']
export const pictures = ['pasta','curry','tacos','salmon','ramen','pizza','basil','tomato','groceries']
export const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
export const clean = text => text.trim().replace(/\s+/g, ' ')
export const key = text => clean(text).toLowerCase()
export const empty = () => ({meals: [], plans: {}, sides: {}, extras: {}, cupboards: [], checked: {}})

export function shift(date, days) {
  const result = new Date(date)
  result.setHours(12,0,0,0)
  result.setDate(result.getDate() + days)
  return result
}

export function monday(date = new Date()) {
  return shift(date, -(date.getDay() + 6) % 7)
}

export function stamp(date) {
  const pad = n => String(n).padStart(2,'0')
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`
}

export function quantity(value) {
  const fractions = {'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'}
  const text = clean(value).replace(',', '.').replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/, f=>' '+fractions[f]).trim()
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (fraction) return Number(fraction[1] || 0) + Number(fraction[2]) / Number(fraction[3])
  return /^\d*(\.\d+)?$/.test(text) ? Number(text) : NaN
}

export function amountText({amount, unit}) {
  if (unit === 'as needed') return 'As needed'
  if (['g','ml'].includes(unit) && amount >= 1000) {
    unit = unit === 'g' ? 'kg' : 'litres'
    amount /= 1000
  }
  const value = readableQuantity(amount)
  if (unit === 'each') return value
  const plural = ['pack','tin','cup'].includes(unit) && amount > 1 ? 's' : ''
  return `${value} ${unit === 'litres' ? 'L' : unit}${plural}`
}

export function readableQuantity(amount) {
  // Keep common thirds readable after a change in serving size.
  const thirds = Math.round(amount * 3)
  if (thirds % 3 && Math.abs(amount - thirds / 3) < 1e-7) {
    return (Math.floor(thirds / 3) || '') + (thirds % 3 === 1 ? '⅓' : '⅔')
  }
  return String(Number(amount.toPrecision(8)))
}

export function shopping(book, week) {
  const totals = new Map()
  function add(item) {
    const scale = ['kg','litres'].includes(item.unit) ? 1000 : 1
    const unit = ({kg:'g', litres:'ml'})[item.unit] || item.unit
    const id = JSON.stringify([key(item.name), unit])
    if (!totals.has(id)) totals.set(id, {name: item.name, unit, amount: 0})
    totals.get(id).amount += item.amount * scale
  }
  const plan = book.plans[week] || []
  for (const [day,id] of plan.entries()) {
    const meal = book.meals.find(m => m.id === id)
    if (!meal) continue
    meal.items.forEach(add)
    book.sides[week]?.[day]?.forEach(add)
  }
  const list = []
  for (const [id, total] of totals) {
    const token = id + ':' + total.amount.toPrecision(10)
    list.push({...total, token, done: book.checked[week]?.includes(token) || false})
  }
  return list.sort((a,b) => a.name.localeCompare(b.name))
}

export function starter() {
  const book = empty()
  function meal(art, name, items) {
    book.meals.push({id: art, art, name, items: items.map(([name, amount, unit='each']) => ({name, amount, unit}))})
  }
  meal('pasta','Tomato & basil spaghetti', [
    ['Spaghetti',200,'g'],['Cherry tomatoes',300,'g'],['Garlic cloves',2],['Basil',15,'g'],['Olive oil',2,'tbsp']
  ])
  meal('curry','Chicken tikka masala', [
    ['Chicken breast',300,'g'],['Rice',150,'g'],['Onion',1],['Garlic cloves',2],['Chopped tomatoes',1,'tin'],['Tikka paste',2,'tbsp'],['Single cream',100,'ml']
  ])
  meal('tacos','Black bean tacos', [
    ['Black beans',1,'tin'],['Tortillas',6],['Avocado',1],['Lime',1],['Cherry tomatoes',150,'g'],['Onion',0.5]
  ])
  meal('salmon','Lemon & herb salmon', [
    ['Salmon fillets',2],['Lemon',1],['Asparagus',150,'g'],['Baby potatoes',400,'g'],['Olive oil',1,'tbsp'],['Dill',10,'g']
  ])
  meal('ramen','Mushroom ramen', [
    ['Noodles',200,'g'],['Eggs',2],['Mushrooms',200,'g'],['Spring onions',2],['Miso paste',2,'tbsp'],['Garlic cloves',2]
  ])
  meal('pizza','Margherita pizza', [
    ['Pizza bases',2],['Passata',150,'ml'],['Mozzarella',200,'g'],['Basil',10,'g'],['Olive oil',1,'tbsp']
  ])
  book.plans[stamp(monday())] = ['pasta','curry','tacos',null,'salmon',null,null]
  book.starter = true
  return book
}

// Accept the original Scriptable file as well as exports made on this device.
export function readBook(text) {
  const data = JSON.parse(text)
  const result = empty()
  const require = ok => { if (!ok) throw Error('Choose a valid Supper or Meal Planner JSON file.') }
  const name = value => {
    require(typeof value === 'string' && clean(value))
    return clean(value)
  }
  const item = i => {
    require(units.includes(i.unit) && Number.isFinite(i.amount) && i.amount > 0)
    return {name:name(i.name), amount:i.amount, unit:i.unit}
  }
  const ids = new Set()
  require(Array.isArray(data.meals) && data.plans && typeof data.plans === 'object' && !Array.isArray(data.plans))
  result.meals = data.meals.map(m => {
    require(typeof m.id === 'string' && m.id && !ids.has(m.id) && Array.isArray(m.items) && m.items.length)
    ids.add(m.id)
    const meal = {id:m.id, name:name(m.name), art:pictures.includes(m.art) ? m.art : 'basil', items:m.items.map(item)}
    if (Number.isInteger(m.servings) && m.servings > 0) meal.servings = m.servings
    if (Number.isInteger(m.originalServings) && m.originalServings > 0) meal.originalServings = m.originalServings
    if (Array.isArray(m.steps)) meal.steps = m.steps.map(name)
    if (typeof m.source === 'string' && m.source.startsWith('https://')) {
      const url = new URL(m.source)
      require(!url.username && !url.password)
      meal.source = url.href
    }
    return meal
  })
  // Retain previous stock records for backup compatibility only.
  result.cupboards = (data.cupboards ?? []).map(item)
  // A shopping list can exist even if the week has no planned meals.
  const extras = data.extras ?? {}
  require(typeof extras === 'object' && !Array.isArray(extras))
  for (const [week, items] of Object.entries(extras)) {
    require(/^\d{4}-\d{2}-\d{2}$/.test(week) && Array.isArray(items))
    result.extras[week] = items.map(entry => {
      require(typeof entry.quantity === 'string' && typeof entry.done === 'boolean')
      return {name:name(entry.name), quantity:clean(entry.quantity), done:entry.done}
    })
  }
  for (const [week, plan] of Object.entries(data.plans)) {
    require(/^\d{4}-\d{2}-\d{2}$/.test(week) && Array.isArray(plan) && plan.length === 7)
    require(plan.every(id => id === null || ids.has(id)))
    result.plans[week] = plan
    for (const [day, sides] of Object.entries(data.sides?.[week] || {})) {
      require(/^[0-6]$/.test(day) && plan[day] && Array.isArray(sides))
      result.sides[week] ??= {}
      result.sides[week][day] = sides.map(item)
    }
    const checks = data.checked?.[week]
    if (Array.isArray(checks)) result.checked[week] = checks.filter(x => typeof x === 'string')
  }
  if (data.starter === true) result.starter = true
  return result
}
