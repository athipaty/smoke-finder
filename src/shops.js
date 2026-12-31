// Shops, food and other named places, in small files by the first two letters of
// a word, so a phone only fetches the one it needs.
const SMALL = new Set(['the', 'and', 'of', 'at', 'by', 'in'])

// "Toast Box @ Café" -> ['toast', 'box', 'cafe']; "McDonald's" -> ['mcdonalds']
export const wordsOf = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f'’`.]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

// The files a name is in, and those to look in for what was typed.
export function filesOf(text) {
  const every = wordsOf(text)
  const words = every.filter((w) => w.length > 1)
  // "H&M" and "HM" are in the file "hm".
  if (every[0]?.length === 1) words.push(every.join(''))
  const telling = words.filter((w) => !SMALL.has(w))
  return [...new Set((telling.length ? telling : words).map((w) => w.slice(0, 2)))].filter((f) => /^[a-z0-9]{2}$/.test(f))
}

// What people type for a shop with another name on the map.
export const asOnMap = (typed) =>
  typed.replace(/\bntuc\s+(?=fair)/i, '').replace(/^\s*(7\s*-?\s*11|seven\s*-?\s*(eleven|11))\b/i, '7-eleven').replace(/^\s*macs?\s*$|^\s*mac\s?donald/i, 'mcdonald')

// Shops [name, detail, lat, lng] whose words start with every word typed, also
// with the mall ("uniqlo vivocity"). Names that start with it first, then the nearest.
export function searchShops(shops, typed, metresTo, limit = 5) {
  const words = wordsOf(typed)
  const whole = words.join('')
  if (whole.length < 2) return []
  const found = []
  for (const shop of shops) {
    const name = wordsOf(shop[0])
    const starts = name.join('').startsWith(whole)
    if (!starts) {
      const all = [...name, ...wordsOf(shop[1])]
      if (!words.every((w) => all.some((x) => x.startsWith(w))) || !words.some((w) => name.some((x) => x.startsWith(w)))) continue
    }
    found.push({ name: shop[0], detail: shop[1], lat: shop[2], lng: shop[3], rank: starts || name[0]?.startsWith(words[0]) ? 0 : 1, m: metresTo ? metresTo({ lat: shop[2], lng: shop[3] }) : 0 })
  }
  return found.sort((a, b) => a.rank - b.rank || a.m - b.m).slice(0, limit).map(({ rank, m, ...shop }) => shop)
}
