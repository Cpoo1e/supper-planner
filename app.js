import { units, pictures, days, clean, key, empty, shift, monday, stamp, quantity, amountText, shopping, starter, readBook } from './planner.js'

const main = document.querySelector('main')
const nav = document.querySelector('nav')
const dialog = document.querySelector('dialog')
const notice = document.querySelector('#notice')
const storeKey = 'supper-planner-v1'
const tabs = {
  week: ['Week', 'calendar-days'],
  meals: ['Meals', 'cooking-pot'],
  cupboards: ['Cupboards', 'archive'],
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
  if (page !== tab()) location.hash = page
  else render()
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
    const today = stamp(when) === stamp(new Date())
    return `<article class="day ${today ? 'today':''} ${meal ? 'filled':'vacant'}">
      <div class="stamp" ${today ? 'aria-current="date"' : ''}><span>${day.slice(0,3)}</span>${when.getDate()}</div>
      <button class="meal-slot" data-act="pick" data-i="${index}" aria-label="${day}, ${meal ? escape(meal.name) : 'Add meal'}">
        ${meal ? art(meal.art) + `<span class="copy"><strong>${escape(meal.name)}</strong><small>${count(meal.items.length,'ingredient')}</small></span>`
        : `<span class="circle-plus">${icon('plus')}</span>Add meal`}
      </button>
      ${meal ? `<button class="more" data-act="dayMenu" data-i="${index}" aria-label="${day} options">${icon('ellipsis')}</button>` : ''}
    </article>`
  }).join('')
  return `<div class="dashboard"><div>${weekHeading(title)}<div class="days">${rows}</div></div>
    <aside>${shoppingCard(true)}</aside></div>`
}

function shoppingCard(preview) {
  const items = shopping(book, week())
  const left = items.filter(item => !item.done).length
  const subset = preview ? items.slice(0,6) : items
  const rows = subset.map((item,i) => `<button role="checkbox" aria-checked="${item.done}" class="check" data-act="tick" data-i="${i}">
    <span class="box">${icon('check')}</span><span>${escape(item.name)}</span><b>${amountText(item)}</b></button>`).join('')
  const summary = left ? count(left, 'item') + ' left' : (items.length ? 'All done!' : '')
  const emptyText = plan().some(Boolean) ? 'Your cupboards cover every meal this week.' : 'Choose a meal in Week to get started.'
  return `<section class="paper ${preview ? 'preview' : 'full'}">
    <div class="paper-head">${art('groceries')}<div><h2>${preview ? 'Shopping list' : 'To buy'}</h2>
      <small>${summary}</small></div></div>
    ${items.length ? rows : `<p class="empty">${emptyText}</p>`}
    ${preview ? `<button class="primary wide" data-act="shop">View shopping list ${icon('arrow-right')}</button>`
      : items.length ? `<button class="text reset" data-act="uncheck" ${items.length === left ? 'disabled' : ''}>Clear ticks</button>` : ''}
    </section>`
}

function collection(isMeal) {
  const records = isMeal ? book.meals : book.cupboards
  const name = isMeal ? 'Meal library' : 'In cupboards'
  const subtitle = isMeal ? count(records.length, 'saved meal') : 'Subtracted from each week’s shopping list'
  const cards = records.map((item,i) => {
    const caption = isMeal ? item.items.map(it => it.name).join(', ') : amountText(item)
    return `<button class="card" data-act="${isMeal?'editMeal':'editStock'}" data-i="${i}">
      ${isMeal ? art(item.art) : ''}<span class="copy"><strong>${escape(item.name)}</strong>
      <small>${escape(caption)}</small></span>${icon(isMeal ? 'chevron-right':'pencil')}</button>`
  }).join('')
  return `<div class="page-heading">
    <div><h1>${name}</h1><div class="range">${subtitle}</div></div>
    ${primary(isMeal?'newMeal':'newStock',isMeal?'Add meal':'Add item')}</div>
    ${records.length ? `<label class="search">${icon('search')}<input type="search" aria-label="Search" placeholder="Search ${isMeal?'meals or ingredients':'cupboards'}"></label>
    <div class="grid ${isMeal?'library':'stock'}">${cards}</div><p class="empty no-match" hidden>No matches found.</p>` :
    `<section class="empty-state">${art(isMeal?'pasta':'basil')}<h2>${isMeal?'Save your first meal':'What’s already at home?'}</h2>
    <p>${isMeal?'Add a meal once, then pick it for any day.':'Add what you have so you only buy what you need.'}</p></section>`}`
}

function render() {
  const page = tab()
  nav.innerHTML = Object.entries(tabs).map(([id,[label,symbol]]) =>
    `<a href="#${id}" ${id===page?'aria-current="page"':''}>${icon(symbol)}${label}</a>`).join('')
  if (page === 'week') main.innerHTML = weekPage()
  else if (page === 'shop') main.innerHTML = `<div class="list-page">${weekHeading('Shopping list')}${shoppingCard(false)}</div>`
  else main.innerHTML = collection(page === 'meals')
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
}

function ingredientRow(item = {}, removable = true) {
  return `<div class="ingredient">
    <input aria-label="Ingredient name" autocomplete="off" placeholder="Ingredient" list="known" value="${escape(item.name || '')}">
    <input aria-label="Quantity" placeholder="Qty" value="${item.amount || ''}">
    <select aria-label="Unit">${units.map(u=>`<option ${u===item.unit?'selected':''}>${u}</option>`).join('')}</select>
    ${removable ? round('removeIngredient','minus','Remove ingredient') : ''}
  </div>`
}

function editor(isMeal, index = -1, day = null) {
  const original = (isMeal ? book.meals : book.cupboards)[index]
  const known = new Set([...book.meals.flatMap(m=>m.items),...book.cupboards].map(item=>item.name))
  const list = Array.from(known).sort().map(name=>`<option value="${escape(name)}"></option>`).join('')
  const title = (original?'Edit ':'Add ') + (isMeal?'meal':'cupboard item')
  const items = isMeal ? original?.items || [{}] : [original]
  open(title, `<form>
    <datalist id="known">${list}</datalist>
    ${isMeal ? `<label class="field">Meal name<input id="name" value="${escape(original?.name || '')}" placeholder="e.g. Mushroom risotto"></label>
      <div class="art-choice">${pictures.slice(0,8).map(p=>`<label><input type="radio" name="art" aria-label="${p}" value="${p}" ${p===(original?.art || 'basil')?'checked':''}>${art(p)}</label>`).join('')}</div>
      <h3>Ingredients</h3>` : ''}
    <div id="entries">${items.map(item => ingredientRow(item,isMeal)).join('')}</div>
    ${isMeal ? `<button type="button" class="text add-row" data-act="addIngredient">${icon('plus')} Add ingredient</button>` : ''}
    <div class="actions">
      ${original ? round('delete','trash-2',isMeal?'Delete meal':'Remove item') : ''}
      <button class="primary" type="submit">${day !== null ? 'Save & plan meal' : isMeal ? 'Save meal' : 'Save item'}</button>
    </div></form>`)
  const form = dialog.querySelector('form')
  form.oninput = () => { dialog.querySelector('.error').textContent = '' }
  const deletion = form.querySelector('[data-act="delete"]')
  if (deletion) deletion.onclick = () => {
    const text = isMeal ? 'This removes it from your library and all weekly plans.' : 'The shopping list will be recalculated.'
    confirmChange('Remove ' + original.name + '?', text, 'Remove', () => change(next => {
      if (isMeal) {
        next.meals.splice(index,1)
        for (const entries of Object.values(next.plans)) {
          entries.forEach((id,i)=> { if (id === original.id) entries[i] = null })
        }
      } else next.cupboards.splice(index,1)
    }))
  }
  form.onsubmit = event => {
    event.preventDefault()
    const entries = []
    const name = isMeal ? clean(form.querySelector('#name').value) : ''
    if (isMeal && !name) return error('Enter a meal name.')
    if (isMeal && book.meals.some((m,i)=> i!==index && key(m.name)===key(name))) return error('That meal is already saved.')
    for (const row of form.querySelectorAll('.ingredient')) {
      const [field, qty] = row.querySelectorAll('input')
      const amount = quantity(qty.value)
      if (!clean(field.value) || !(amount > 0) || !Number.isFinite(amount)) {
        return error('Each ingredient needs a name and a positive quantity, like 2 or 1/2.')
      }
      entries.push({name:clean(field.value),amount,unit:row.querySelector('select').value})
    }
    if (!entries.length) return error('Add at least one ingredient.')
    change(next => {
      if (isMeal) {
        const id = original?.id || crypto.randomUUID()
        const meal = {id,name,art:form.elements.art.value,items:entries}
        if (original) next.meals[index] = meal
        else next.meals.push(meal)
        if (day !== null) assign(next,day,id)
      } else if (original) next.cupboards[index] = entries[0]
      else next.cupboards.push(entries[0])
    }, isMeal ? 'Meal saved' : 'Cupboard updated')
  }
}

function confirmChange(title, text, label, onConfirm) {
  open(title, `<p>${escape(text)}</p><div class="actions"><button data-act="close">Cancel</button>
    <button class="primary" id="confirm">${label}</button></div>`)
  dialog.querySelector('#confirm').onclick = onConfirm
}

function settings() {
  open('Settings', `<p>Your meals, cupboard and shopping ticks are stored on this device.</p>
    ${option('install','Add to Home Screen','share')}
    ${option('export','Save a backup','download')}
    ${option('import','Import meals & plans','upload')}
    ${option('reset',book.starter?'Start with an empty planner':'Reset planner','trash-2',true)}
    <p class="foot" id="offline">${offline?'Ready for offline use':'Connect to finish offline setup.'}</p>`)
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
      const summary = [count(imported.meals.length,'meal'),count(Object.keys(imported.plans).length,'week'),count(imported.cupboards.length,'cupboard item')]
      confirmChange('Import this planner?', summary.join(', ') + '. This replaces the planner on this device, including shopping ticks.', 'Import', () => {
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
  close, settings, pick,
  shop: () => go('shop'),
  next() { start = shift(start,7); render() },
  prev() { start = shift(start,-7); render() },
  today() { start = monday(); render() },
  dayMenu(i) {
    draftDay = i
    open(mealAt(i).name, option('replace','Swap meal','rotate-ccw') +
      option('editHere','Edit recipe','pencil') + option('clearDay','Remove from ' + days[i],'minus',true))
  },
  clearDay: () => change(next => assign(next,draftDay,null)),
  replace: () => pick(draftDay),
  assign: i => change(next => assign(next,draftDay,book.meals[i].id)),
  createHere: () => editor(true,-1,draftDay),
  editHere: () => editor(true,book.meals.indexOf(mealAt(draftDay))),
  newMeal: () => editor(true),
  editMeal: i => editor(true,i),
  newStock: () => editor(false),
  editStock: i => editor(false,i),
  addIngredient() {
    const entries = dialog.querySelector('#entries')
    entries.insertAdjacentHTML('beforeend',ingredientRow())
    dialog.querySelector('.error').textContent = ''
    entries.lastElementChild.querySelector('input').focus()
  },
  removeIngredient(i, button) { button.closest('.ingredient').remove() },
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
  uncheck: () => change(next => { delete next.checked[week()] }),
  options() {
    open(range(), option('copy','Copy last week','calendar-plus') + option('clear','Clear this week','trash-2',true))
  },
  copy() {
    const previous = book.plans[stamp(shift(start,-7))]
    if (!previous?.some(Boolean)) return error('The previous week has no planned meals.')
    confirmChange('Copy last week?', 'This replaces the meals planned for ' + range() + '.', 'Copy meals', () =>
      change(next => {next.plans[week()] = previous.slice(); delete next.checked[week()]}))
  },
  clear() {
    confirmChange('Clear this week?', 'Your recipes will stay in the meal library.', 'Clear week', () =>
      change(next => {delete next.plans[week()]; delete next.checked[week()]}))
  },
  export: exportData,
  import: importData,
  reset() {
    confirmChange('Start fresh?', 'This deletes every meal, plan and cupboard item on this device. You can save a backup in Settings first.', 'Reset planner', () =>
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
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    offline = true
    const label = document.querySelector('#offline')
    if (label) label.textContent = 'Ready for offline use'
  }).catch(() => toast('Offline setup failed. Reopen while connected to retry.'))
}
