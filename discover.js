import {clean, key} from './planner.js'
import {parseIngredient, plain, recipeLink, servingsFor} from './recipe.js'

export const sites = [
  {name:'BBC Good Food', host:'www.bbcgoodfood.com', immediate:true},
  {name:'olive', host:'www.olivemagazine.com', immediate:true},
  {name:'RecipeTin Eats', host:'www.recipetineats.com'},
  {name:'Skinnytaste', host:'www.skinnytaste.com'},
  {name:'Spend With Pennies', host:'www.spendwithpennies.com'},
  {name:'Love & Lemons', host:'www.loveandlemons.com'}
]

function checkedURL(value, hosts) {
  try {
    const url = new URL(recipeLink(value))
    if (!url.port && hosts.includes(url.hostname)) return url.href
  } catch {}
  return ''
}

function photo(site, value) {
  const hosts = site.immediate ? ['images.immediate.co.uk','images.production.immediate.co.uk'] : [site.host]
  const href = checkedURL(value,hosts)
  if (!href) return ''
  const url = new URL(href)
  if (site.immediate || url.pathname.startsWith('/tachyon/')) {
    url.searchParams.set('resize','480,320')
    url.searchParams.set('quality','75')
  }
  return url.href
}

// Both UK magazines publish recipe cards as JSON on their search pages.
// Read the data without loading the rest of the page or executing its scripts.
function magazineResults(site, html) {
  const block = html.match(/<script\b[^>]*\bid=["']__POST_CONTENT__["'][^>]*>([\s\S]*?)<\/script>/i)
  const items = block && JSON.parse(block[1]).searchResults?.items
  if (!Array.isArray(items)) throw Error('Search format unavailable')
  const results = []
  for (const card of items) {
    if (card.postType !== 'recipe' || card.isPremium || !card.title) continue
    const source = checkedURL(card.url, [site.host])
    if (!source) continue
    const time = card.terms?.find(term => term.slug === 'time')?.display
    results.push({name:plain(card.title), site:site.name, source,
      image:photo(site,card.image?.url), time:plain(time)})
  }
  return results
}

function ingredient(row) {
  const part = field => clean(row.querySelector('.wprm-recipe-ingredient-'+field)?.textContent || '')
  const name = part('name')
  const unit = part('unit')
  const amount = part('amount')
    .replace(/\s*\/\s*\d.*$/i, (tail,offset,text) => /[a-z]$/i.test(text.slice(0,offset)) ? '' : tail)
    .replace(/\s*\(\d[\d.]*\s*(?:g|ml|oz|lb)\)$/i,'')
  if (!name) return parseIngredient(clean(row.textContent))
  return parseIngredient([amount, unit, name].filter(Boolean).join(' '))
}

function blogResults(site, posts) {
  if (!Array.isArray(posts)) throw Error('Search format unavailable')
  const results = []
  for (const post of posts) {
    const source = checkedURL(post.link,[site.host])
    const html = post.content?.rendered
    if (!source || !html?.includes('wprm-recipe-ingredient')) continue
    // Template contents are inert. Never attach the publisher's DOM to the app.
    const template = document.createElement('template')
    template.innerHTML = html
    const card = template.content.querySelector('.wprm-recipe')
    if (!card) continue
    const text = selector => clean(card.querySelector(selector)?.textContent || '')
    const name = text('.wprm-recipe-name') || plain(post.title?.rendered)
    const items = [...card.querySelectorAll('.wprm-recipe-ingredient')].map(ingredient).filter(i=>i.name)
    if (!items.length || !name) continue
    const steps = [...card.querySelectorAll('.wprm-recipe-instruction-text')].map(node=>clean(node.textContent)).filter(Boolean)
    const servings = servingsFor(text('.wprm-recipe-servings'))
    const hours = parseInt(text('.wprm-recipe-total_time-hours'))
    const mins = parseInt(text('.wprm-recipe-total_time-minutes'))
    const time = [hours && hours+' hr',mins && mins+' mins'].filter(Boolean).join(' ')
    const image = photo(site,post.yoast_head_json?.og_image?.[0]?.url)
    results.push({name, site:site.name, source, image, time, recipe:{name,items,source,servings,steps}})
  }
  return results
}

export async function searchSite(site, query, signal) {
  const url = new URL(site.immediate ? '/search' : '/wp-json/wp/v2/posts', 'https://'+site.host)
  const params = site.immediate ? {q:query, tab:'recipe'} :
    {search:query, per_page:8, orderby:'relevance', _fields:'title,link,content.rendered,yoast_head_json.og_image'}
  url.search = new URLSearchParams(params)
  const response = await fetch(url, {signal, credentials:'omit', referrerPolicy:'no-referrer'})
  if (!response.ok) throw Error('Search unavailable')
  return site.immediate ? magazineResults(site,await response.text()) : blogResults(site,await response.json())
}

// Prefer title matches and rotate between sites at similar ranks.
export function ranked(groups, query) {
  const words = key(query).split(' ')
  const seen = new Set()
  return groups.flatMap(group => group.map((card,i) => {
    const title = key(card.name)
    const score = words.filter(word=>title.includes(word)).length
    return {card,score,i}
  })).sort((a,b) => b.score-a.score || a.i-b.i)
    .map(entry=>entry.card)
    .filter(card => !seen.has(card.source) && seen.add(card.source))
}
