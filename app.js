import { units, pictures, days, clean, key, empty, shift, monday, stamp, quantity, amountText, shopping, starter, readBook } from './planner.js'

import { fetchRecipe, parseIngredient, recipeLink } from './recipe.js'

const main = document.querySelector('main')
const nav = document.querySelector('nav')
const dialog = document.querySelector('dialog')
const notice = document.querySelector('#notice')
const storeKey = 'supper-planner-v1'
const tabs = {
  week: ['Week', 'calendar-days'],
  meals: ['Meals', 'cooking-pot'],
  shop: ['Shopping', 'shopping-basket']
}
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon = name => `<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`
const art = name => `<img class="art" alt="" src="assets/${name}.webp">`
const round = (action, name, label) => `<button type="button" class="round" data-act="${action}" aria-label="${label}">${icon(name)}</button>`
const primary = (action, label, symbol='plus') => `<button class="primary" data-act="${action}">${icon(symbol)}${label}</button>`
const tab = () => Object.hasOwn(tabs, location.hash.slice(1)) ? location.hash.slice(1) : 'week'
const mealAt = index => book.meals.find(meal => meal.id === plan()[index])
const week = () => stamp(start)
const plan = () => book.plans[week()] || Array(7).fill(null)
const date = (day, options) => day.toLocaleDateString('en-GB', options)
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
let start = monday()
let book, saved, notifyTimer
let offline = false
let draftDay = null

function toast(message) {
  clearTimeout(notifyTimer)
  notice.textContent = message
  notice.hidden = false
  notifyTimer = setTimeout(() => { notice.hidden = true }, 3400)
}

function error(message) {
  if (!dialog.open) return toast(message)
  const feedback = dialog.querySelector('.error')
  feedback.textContent = message
  feedback.scrollIntoView({block:'nearest'})
}

function load() {
  saved = localStorage.getItem(storeKey)
  book = saved === null ? starter() : readBook(saved)
  if (saved === null) {
    saved = JSON.stringify(book)
    localStorage.setItem(storeKey, saved)
  }
  render()
}

function change(edit, message) {
  try {
    const next = JSON.parse(JSON.stringify(book))
    edit(next)
    for (const date of Object.keys(next.checked)) {
      const valid = shopping(next, date).filter(item => item.done).map(item => item.token)
      if (valid.length) next.checked[date] = valid
      else delete next.checked[date]
    }
    if (localStorage.getItem(storeKey) !== saved) {
      error('The planner changed in another window. Reload before editing.')
      return
    }
    const value = JSON.stringify(next)
    localStorage.setItem(storeKey, value)
    saved = value
    book = next
    close()
    render()
    if (message) toast(message)
  } catch {
    error('Couldn’t save on this device. Check available storage and try again.')
  }
}

function go(page) {
  close()
  if (page !== tab()) history.pushState(null, '', '#' + page)
  render()
  window.scrollTo(0,0)
}

function open(title, content) {
  notice.hidden = true
  dialog.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${escape(title)}</h2>
    ${round('close','x','Close')}</div><div class="error" role="alert"></div>
    <div class="sheet-body">${content}</div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function close() {
  if (dialog.open) dialog.close()
}

function range() {
  const end = shift(start, 6)
  const same = start.getMonth() === end.getMonth()
  const first = same ? start.getDate() : date(start,{day:'numeric',month:'short'})
  return `${first} – ${date(end,{day:'numeric',month:'short',year:'numeric'})}`
}

function weekHeading(title) {
  const current = week() === stamp(monday())
  return `<div class="page-heading">
    <div><h1>${title}</h1><div class="range">${range()}
      ${current ? '' : '<button class="text" data-act="today">Today</button>'}</div></div>
    <div class="controls">${round('prev','chevron-left','Previous week')+round('next','chevron-right','Next week')}
      ${tab() === 'week' ? round('options','ellipsis','Week options') : ''}</div>
    </div>`
}

function weekPage() {
  const distance = Math.round((start - monday()) / 604800000)
  const title = ({0:'This week',1:'Next week','-1':'Last week'})[distance] || 'Weekly plan'
  const rows = days.map((day,index) => {
    const when = shift(start,index)
    const meal = mealAt(index)
    const sides = book.sides[week()]?.[index] || []
    const sideLabel = sides.length ? sides.map(side => side.name + ' · ' + amountText(side)).join(', ') : 'Add side'
    const today = stamp(when) === stamp(new Date())
    return `<article class="day ${today ? 'today':''} ${meal ? 'filled':'vacant'}">
      <div class="stamp" ${today ? 'aria-current="date"' : ''}><span>${day.slice(0,3)}</span>${when.getDate()}</div>
      ${meal ? `<div class="planned">
        <button class="meal-slot" data-act="pick" data-i="${index}" aria-label="${day}, ${escape(meal.name)}">
          ${art(meal.art)}<strong>${escape(meal.name)}</strong>
        </button>
        <button class="side-link" data-act="sides" data-i="${index}" aria-label="${day} sides, ${escape(sideLabel)}">
          ${icon(sides.length?'pencil':'plus')}<span>${escape(sideLabel)}</span>
        </button>
      </div><button class="more" data-act="dayMenu" data-i="${index}" aria-label="${day} options">${icon('ellipsis')}</button>`
      : `<button class="meal-slot" data-act="pick" data-i="${index}" aria-label="${day}, Add meal">
        <span class="circle-plus">${icon('plus')}</span>Add meal</button>`}
    </article>`
  }).join('')
  return `<div class="dashboard"><div>${weekHeading(title)}<div class="days">${rows}</div></div>
    <aside>${shoppingCard(true)}</aside></div>`
}

function shoppingCard(preview) {
  const extras = book.extras[week()] || []
  const items = shopping(book, week())
  const total = extras.length + items.length
  const left = [...extras, ...items].filter(item => !item.done).length
  const summary = left ? count(left, 'item') + ' left' : (total ? 'All done!' : '')
  function row(item, i, extra) {
    const label = escape(item.name)
    const amount = extra ? escape(item.quantity) : amountText(item)
    const check = `<button role="checkbox" aria-checked="${item.done}" class="check" data-act="${extra?'tickExtra':'tick'}" data-i="${i}">
      <span class="box">${icon('check')}</span><span>${label}</span>${amount ? `<b>${amount}</b>` : ''}</button>`
    if (!extra || preview) return check
    return `<div class="extra-row">${check}
      <button class="round" data-act="editExtra" data-i="${i}" aria-label="Edit ${label}">${icon('pencil')}</button></div>`
  }
  const groups = !preview && extras.length && items.length
  const rows = [
    groups ? '<h3>Other items</h3>' : '',
    ...extras.slice(0, preview ? 6 : extras.length).map((item,i) => row(item,i,true)),
    groups ? '<h3>From meals</h3>' : '',
    ...items.slice(0, preview ? Math.max(0,6-extras.length) : items.length).map((item,i) => row(item,i,false))
  ].join('')
  const emptyText = preview ? 'Add a meal or an item to your shopping list.' : 'Add anything you need, like washing-up liquid or bin bags. Planned meals add their ingredients here too.'
  return `<section class="paper ${preview ? 'preview' : 'full'}">
    <div class="paper-head">${art('groceries')}<div><h2>${preview ? 'Shopping list' : 'To buy'}</h2>
      <small>${summary}</small></div>${preview ? '' : primary('addExtra','Add item')}</div>
    ${total ? rows : `<p class="empty">${emptyText}</p>`}
    ${preview ? `<button class="primary wide" data-act="shop">View shopping list ${icon('arrow-right')}</button>`
      : total ? `<button class="text reset" data-act="uncheck" ${total === left ? 'disabled' : ''}>Clear ticks</button>` : ''}
    </section>`
}

function extraEditor(index = -1) {
  const date = week()
  const items = book.extras[date] || []
  const original = items[index]
  open(original ? 'Edit item' : 'Add item', `<form class="extra-form">
    <p>Shopping list · ${range()}</p>
    <label class="field">Item name<input name="item" autocomplete="off" placeholder="e.g. Bin bags" value="${escape(original?.name || '')}"></label>
    <label class="field">Quantity <span>(optional)</span><input name="quantity" autocomplete="off" placeholder="e.g. 2 rolls" value="${escape(original?.quantity || '')}"></label>
    <div class="actions">
      ${original ? round('delete','trash-2','Remove item') : ''}
      <button class="primary" type="submit">${original ? 'Save changes' : 'Add to list'}</button>
    </div></form>`)
  const form = dialog.querySelector('form')
  const itemName = form.elements.namedItem('item')
  itemName.focus()
  form.oninput = () => { dialog.querySelector('.error').textContent = '' }
  if (original) form.querySelector('[data-act="delete"]').onclick = () => {
    confirmChange('Remove ' + original.name + '?', 'This removes the item from this week’s shopping list.', 'Remove', () =>
      change(next => {
        next.extras[date].splice(index,1)
        if (!next.extras[date].length) delete next.extras[date]
      }))
  }
  form.onsubmit = event => {
    event.preventDefault()
    const name = clean(itemName.value)
    const quantity = clean(form.elements.quantity.value)
    if (!name) return error('Enter an item name.')
    if (items.some((item,i) => i !== index && key(item.name) === key(name))) {
      return error('Already on your list. Tap the pencil beside the item to change its quantity.')
    }
    const done = !!original && original.done && key(original.name) === key(name) && original.quantity === quantity
    change(next => {
      const list = next.extras[date] ??= []
      if (original) list[index] = {name, quantity, done}
      else list.unshift({name, quantity, done})
    }, original ? 'Item saved' : 'Added to shopping list')
  }
}

function library() {
  const cards = book.meals.map((meal,i) => {
    const caption = meal.items.map(item => item.name).join(', ')
    return `<button class="card" data-act="editMeal" data-i="${i}">
      ${art(meal.art)}<span class="copy"><strong>${escape(meal.name)}</strong>
      <small>${escape(caption)}</small></span>${icon('chevron-right')}</button>`
  }).join('')
  return `<div class="page-heading">
    <div><h1>Meal library</h1><div class="range">${count(book.meals.length, 'saved meal')}</div></div>
    ${primary('newMeal','Add meal')}</div>
    <div class="library-tools">
      ${book.meals.length ? `<label class="search">${icon('search')}<input type="search" aria-label="Search" placeholder="Search meals or ingredients"></label>` : ''}
      <button class="text" data-act="recipeImport">${icon('download')}Import recipe</button>
    </div>
    ${book.meals.length ? `<div class="grid library">${cards}</div><p class="empty no-match" hidden>No matches found.</p>` :
    `<section class="empty-state">${art('pasta')}<h2>Save your first meal</h2>
    <p>Add a meal once, then pick it for any day.</p></section>`}`
}

function render() {
  const page = tab()
  if (!nav.childElementCount) {
    nav.innerHTML = Object.entries(tabs).map(([id,[label,symbol]]) =>
      `<a href="#${id}">${icon(symbol)}${label}</a>`).join('')
  }
  for (const link of nav.children) {
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  if (page === 'week') main.innerHTML = weekPage()
  else if (page === 'shop') main.innerHTML = `<div class="list-page">${weekHeading('Shopping list')}${shoppingCard(false)}</div>`
  else main.innerHTML = library()
}

function option(action, label, symbol, danger=false) {
  return `<button class="option ${danger?'danger':''}" data-act="${action}">${icon(symbol)}${label}${icon('chevron-right')}</button>`
}

function pick(index) {
  draftDay = index
  const rows = book.meals.map((meal,i) =>
    `<button class="pick card" data-act="assign" data-i="${i}">${art(meal.art)}
      <span class="copy"><strong>${escape(meal.name)}</strong><small>${count(meal.items.length,'ingredient')}</small></span>
      ${icon(plan()[index] === meal.id ? 'check' : 'plus')}</button>`).join('')
  open(days[index] + ', ' + date(shift(start,index),{day:'numeric',month:'short'}), `
    ${book.meals.length > 5 ? `<label class="search">${icon('search')}<input type="search" aria-label="Find a meal" placeholder="Find a meal"></label>` : ''}
    ${primary('createHere','Create a meal')}<div class="picker">${rows}</div>
    <p class="empty no-match" hidden>No matches found.</p>`)
}

function assign(next, index, id) {
  const updated = plan().slice()
  updated[index] = id
  next.plans[week()] = updated
  if (!id) delete next.sides[week()]?.[index]
}

function ingredientRow(item = {}) {
  return `<div class="ingredient">
    <input aria-label="Ingredient name" autocomplete="off" placeholder="Ingredient" list="known" value="${escape(item.name || '')}">
    <input aria-label="Quantity" placeholder="Qty" value="${item.amount || ''}">
    <select aria-label="Unit">${units.map(u=>`<option ${u===item.unit?'selected':''}>${u}</option>`).join('')}</select>
    ${round('removeIngredient','minus','Remove ingredient')}
  </div>`
}

function editor({index = -1, day = null, sideDay = null, recipe = null} = {}) {
  const sides = sideDay !== null
  const original = book.meals[index]
  const meal = original || recipe
  const known = new Set(book.meals.flatMap(m => m.items.map(item => item.name)))
  for (const group of Object.values(book.sides)) {
    for (const items of Object.values(group)) items.forEach(item => known.add(item.name))
  }
  const list = Array.from(known).sort().map(name => `<option value="${escape(name)}"></option>`).join('')
  let title = original ? 'Edit meal' : 'Add meal'
  if (recipe) title = 'Review recipe'
  if (sides) title = days[sideDay] + ' sides'
  const items = sides ? book.sides[week()]?.[sideDay] : meal?.items
  const rows = items?.length ? items : [{}]
  const mealFields = sides ? `<p>${escape(mealAt(sideDay).name)} · ${date(shift(start,sideDay),{day:'numeric',month:'short'})}</p>` :
    `${recipe ? '<p>Check the ingredients and fill in any missing quantities before saving.</p>' : ''}
    ${meal?.source ? `<a class="text source" href="${escape(meal.source)}" target="_blank" rel="noopener noreferrer">Open original recipe ${icon('arrow-right')}</a>` : ''}
    <label class="field">Meal name<input id="name" value="${escape(meal?.name || '')}" placeholder="e.g. Mushroom risotto"></label>
    <div class="art-choice">${pictures.slice(0,8).map(p=>`<label><input type="radio" name="art" aria-label="${p}" value="${p}" ${p===(meal?.art || 'basil')?'checked':''}>${art(p)}</label>`).join('')}</div>
    <h3>Ingredients</h3>`
  open(title, `<form>
    <datalist id="known">${list}</datalist>
    ${mealFields}
    <div id="entries">${rows.map(item => ingredientRow(item)).join('')}</div>
    <button type="button" class="text add-row" data-act="addIngredient">${icon('plus')} ${sides?'Add another side':'Add ingredient'}</button>
    <div class="actions">
      ${original ? round('delete','trash-2','Delete meal') : ''}
      <button class="primary" type="submit">${sides ? 'Save sides' : day !== null ? 'Save & plan meal' : 'Save meal'}</button>
    </div></form>`)
  const form = dialog.querySelector('form')
  form.oninput = () => { dialog.querySelector('.error').textContent = '' }
  const deletion = form.querySelector('[data-act="delete"]')
  if (deletion) deletion.onclick = () => {
    const text = 'This removes the meal from your library and all weekly plans, including its sides.'
    confirmChange('Remove ' + original.name + '?', text, 'Remove', () => change(next => {
      next.meals.splice(index,1)
      for (const [date, entries] of Object.entries(next.plans)) {
        entries.forEach((id,i) => {
          if (id === original.id) {
            entries[i] = null
            delete next.sides[date]?.[i]
          }
        })
      }
    }))
  }
  form.onsubmit = event => {
    event.preventDefault()
    const entries = []
    const name = sides ? '' : clean(form.querySelector('#name').value)
    if (!sides && !name) return error('Enter a meal name.')
    if (!sides && book.meals.some((m,i)=> i!==index && key(m.name)===key(name))) return error('That meal is already saved.')
    for (const row of form.querySelectorAll('.ingredient')) {
      const [field, qty] = row.querySelectorAll('input')
      const amount = quantity(qty.value)
      if (!clean(field.value) || !(amount > 0) || !Number.isFinite(amount)) {
        return error('Each ingredient needs a name and a positive quantity, like 2 or 1/2.')
      }
      entries.push({name:clean(field.value),amount,unit:row.querySelector('select').value})
    }
    if (sides) {
      return change(next => {
        next.sides[week()] ??= {}
        if (entries.length) next.sides[week()][sideDay] = entries
        else delete next.sides[week()][sideDay]
      }, entries.length ? 'Sides saved' : 'Sides removed')
    }
    if (!entries.length) return error('Add at least one ingredient.')
    change(next => {
      const id = original?.id || crypto.randomUUID()
      const updated = {id,name,art:form.elements.art.value,items:entries}
      if (meal?.source) updated.source = meal.source
      if (original) next.meals[index] = updated
      else next.meals.push(updated)
      if (day !== null) assign(next,day,id)
    }, 'Meal saved')
  }
}

function recipeImport() {
  open('Import recipe', `<form>
    <label class="field">Recipe link<input type="url" placeholder="https://…" name="link" autocomplete="off"></label>
    <p>Some sites block imports. You can also paste the ingredients below, one per line.</p>
    <label class="field">Ingredients<textarea name="lines" rows="5" placeholder="200 g broccoli&#10;2 carrots"></textarea></label>
    <button class="primary wide" type="submit">Review recipe</button>
  </form>`)
  const form = dialog.querySelector('form')
  const submit = form.querySelector('button')
  form.onsubmit = async event => {
    event.preventDefault()
    const url = form.elements.link.value.trim()
    const lines = form.elements.lines.value.split('\n').filter(line => line.trim())
    let source = ''
    try {
      if (url) source = recipeLink(url)
    } catch {
      return error('Enter an HTTPS link or leave the link blank to paste ingredients.')
    }
    if (lines.length) return editor({recipe:{items:lines.map(parseIngredient), source}})
    if (!source) return error('Enter a recipe link or paste ingredients.')
    submit.disabled = true
    submit.textContent = 'Reading recipe…'
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    try {
      const recipe = await fetchRecipe(source, controller.signal)
      if (form.isConnected && dialog.open) editor({recipe})
    } catch {
      if (form.isConnected && dialog.open) error('Couldn’t read this page. Paste its ingredient list below to continue.')
    } finally {
      clearTimeout(timeout)
      submit.disabled = false
      submit.textContent = 'Review recipe'
    }
  }
}

function confirmChange(title, text, label, onConfirm) {
  open(title, `<p>${escape(text)}</p><div class="actions"><button data-act="close">Cancel</button>
    <button class="primary" id="confirm">${label}</button></div>`)
  dialog.querySelector('#confirm').onclick = onConfirm
}

function settings() {
  open('Settings', `<p>Your meals, plans, sides and shopping lists are stored on this device.</p>
    ${option('install','Add to Home Screen','share')}
    ${option('export','Save a backup','download')}
    ${option('import','Import meals & plans','upload')}
    ${option('reset',book.starter?'Start with an empty planner':'Reset planner','trash-2',true)}
    <p class="foot">Supper v4 · <span id="offline">${offline?'Ready for offline use':'Connect to finish offline setup.'}</span></p>
    <p class="foot"><a href="./update.html">Check for updates</a></p>`)
}

function exportData() {
  const url = URL.createObjectURL(new Blob([saved], {type:'application/json'}))
  const link = document.createElement('a')
  link.href = url
  link.download = `supper-${stamp(new Date())}.json`
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

function importData() {
  open('Import meals & plans', `<p>Choose a Supper backup or the file exported from Scriptable.</p>
    <label class="primary wide">Choose JSON file<input type="file" accept=".json,application/json" id="backup"></label>
    <h3>Moving from Scriptable?</h3>
    <p>Open the transfer script in Scriptable on the iPhone with your recipes. Run it once, save the file to Files, then choose it above.</p>
    <a class="text" href="Transfer.scriptable" download>Download transfer script ${icon('download')}</a>`)
  dialog.querySelector('#backup').onchange = async event => {
    const file = event.target.files[0]
    if (!file) return
    try {
      const imported = readBook(await file.text())
      if (!event.target.isConnected || !dialog.open) return
      const weeks = new Set([...Object.keys(imported.plans), ...Object.keys(imported.extras)])
      const summary = [count(imported.meals.length,'meal'),count(weeks.size,'week')]
      confirmChange('Import this planner?', summary.join(', ') + '. This replaces the planner on this device, including shopping lists.', 'Import', () => {
        change(next => {
          delete next.starter
          Object.assign(next, imported)
        }, 'Planner imported')
      })
    } catch {
      error('That file could not be read. Choose a Supper or Meal Planner backup.')
      event.target.value = ''
    }
  }
}

const actions = {
  home() { start = monday(); go('week') },
  close, settings, pick, recipeImport,
  sides: i => editor({sideDay:i}),
  sideMenu: () => editor({sideDay:draftDay}),
  shop: () => go('shop'),
  next() { start = shift(start,7); render() },
  prev() { start = shift(start,-7); render() },
  today() { start = monday(); render() },
  dayMenu(i) {
    draftDay = i
    open(mealAt(i).name, option('sideMenu','Add or edit sides','salad') + option('replace','Swap meal','rotate-ccw') +
      option('editHere','Edit recipe','pencil') + option('clearDay','Remove from ' + days[i],'minus',true))
  },
  clearDay: () => change(next => assign(next,draftDay,null)),
  replace: () => pick(draftDay),
  assign: i => change(next => assign(next,draftDay,book.meals[i].id)),
  createHere: () => editor({day:draftDay}),
  editHere: () => editor({index:book.meals.indexOf(mealAt(draftDay))}),
  newMeal: () => editor(),
  editMeal: index => editor({index}),
  addIngredient() {
    const entries = dialog.querySelector('#entries')
    entries.insertAdjacentHTML('beforeend',ingredientRow())
    dialog.querySelector('.error').textContent = ''
    entries.lastElementChild.querySelector('input').focus()
  },
  removeIngredient(i, button) { button.closest('.ingredient').remove() },
  addExtra: () => extraEditor(),
  editExtra: i => extraEditor(i),
  tickExtra(i) {
    change(next => {
      const item = next.extras[week()][i]
      item.done = !item.done
    })
    main.querySelector(`[data-act="tickExtra"][data-i="${i}"]`)?.focus({preventScroll:true})
  },
  tick(i) {
    const item = shopping(book,week())[i]
    change(next => {
      const checked = new Set(next.checked[week()])
      if (item.done) checked.delete(item.token)
      else checked.add(item.token)
      next.checked[week()] = [...checked]
    })
    main.querySelector(`[data-act="tick"][data-i="${i}"]`)?.focus({preventScroll:true})
  },
  uncheck: () => change(next => {
    delete next.checked[week()]
    for (const item of next.extras[week()] || []) item.done = false
  }),
  options() {
    open(range(), option('copy','Copy last week','calendar-plus') + option('clear','Clear this week','trash-2',true))
  },
  copy() {
    const lastWeek = stamp(shift(start,-7))
    const previous = book.plans[lastWeek]
    if (!previous?.some(Boolean)) return error('The previous week has no planned meals.')
    confirmChange('Copy last week?', 'This replaces meals and sides for ' + range() + '.', 'Copy meals', () =>
      change(next => {
        next.plans[week()] = previous.slice()
        next.sides[week()] = JSON.parse(JSON.stringify(book.sides[lastWeek] || {}))
        delete next.checked[week()]
      }))
  },
  clear() {
    confirmChange('Clear this week?', 'Your saved recipes and manually added shopping items will stay.', 'Clear week', () =>
      change(next => {delete next.plans[week()]; delete next.sides[week()]; delete next.checked[week()]}))
  },
  export: exportData,
  import: importData,
  reset() {
    confirmChange('Start fresh?', 'This deletes every meal, plan, side and shopping list on this device. You can save a backup in Settings first.', 'Reset planner', () =>
      change(next => { delete next.starter; Object.assign(next,empty()) }))
  },
  install() {
    open('Add to Home Screen', `<h3>iPhone</h3><p>In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if available and tap Add.</p>
    <h3>Android</h3><p>In Chrome, open the ⋮ menu, then tap Add to Home screen or Install app.</p>
    <p>Open Supper from its icon while online before importing meals. Your Home Screen app may have its own storage.</p>`)
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-act]')
  if (button) actions[button.dataset.act]?.(Number(button.dataset.i), button)
})
document.addEventListener('input',event => {
  if (event.target.type !== 'search') return
  const root = event.target.closest('main, dialog')
  const cards = [...root.querySelectorAll('.card')]
  const query = key(event.target.value)
  cards.forEach(card => {card.hidden = !key(card.textContent).includes(query)})
  root.querySelector('.no-match').hidden = cards.some(card=> !card.hidden)
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const box = dialog.getBoundingClientRect()
  if (event.clientY < box.top || event.clientX < box.left || event.clientX > box.right || event.clientY > box.bottom) close()
})
nav.addEventListener('click', event => {
  const link = event.target.closest('a')
  if (!link) return
  event.preventDefault()
  go(link.hash.slice(1))
})
window.addEventListener('hashchange', () => go(tab()))
window.addEventListener('storage', event => {
  if (event.key !== storeKey) return
  if (dialog.open) error('Your planner changed elsewhere. Close this form and reload.')
  else load()
})
try {
  load()
} catch {
  main.innerHTML = '<p>Unable to open the planner. Check that local storage is enabled and reload.</p>'
}
if ('serviceWorker' in navigator) {
  const workers = navigator.serviceWorker
  if (workers.controller) {
    // Keep in-progress edits intact when a newer release takes over.
    function refresh() {
      if (dialog.open) dialog.addEventListener('close', refresh, {once:true})
      else location.reload()
    }
    workers.addEventListener('controllerchange', refresh, {once:true})
  }
  workers.register('./sw.js', {updateViaCache:'none'}).then(() => workers.ready).then(() => {
    offline = true
    const label = document.querySelector('#offline')
    if (label) label.textContent = 'Ready for offline use'
  }).catch(() => toast('Offline setup failed. Reopen while connected to retry.'))
}
