export function stripVietnamese(input = '') {
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

// Bilingual Vietnamese <-> English keyword map for seamless storefront search
const BILINGUAL_SYNONYMS = [
  ['ghe', 'chair', 'sofa', 'armchair'],
  ['sofa', 'sofa', 'couch'],
  ['giuong', 'bed'],
  ['ban', 'table', 'desk', 'nightstand'],
  ['noi that', 'furniture', 'sofa', 'bed', 'chair', 'table'],
  ['trang tri', 'decor', 'decoration', 'frame', 'mirror', 'plant', 'pot', 'swing', 'vase'],
  ['den', 'lamp', 'light', 'lighting'],
  ['guong', 'mirror'],
  ['ao', 'shirt', 'top', 'blouse', 'tee', 't-shirt', 'dress', 'sweater', 'jacket', 'frock'],
  ['vay', 'dress', 'gown', 'frock', 'skirt'],
  ['dam', 'dress', 'gown', 'frock'],
  ['quan', 'pants', 'jeans', 'trousers', 'shorts'],
  ['giay', 'shoe', 'shoes', 'sneaker', 'heels', 'boot', 'sandal', 'footwear'],
  ['tui', 'bag', 'handbag', 'backpack', 'purse', 'wallet', 'clutch'],
  ['dong ho', 'watch', 'watches', 'smartwatch'],
  ['kinh', 'sunglasses', 'glasses', 'eyewear'],
  ['trang suc', 'jewellery', 'jewelry', 'ring', 'necklace', 'bracelet', 'earring'],
  ['dien thoai', 'phone', 'smartphone', 'iphone', 'samsung', 'oppo', 'realme', 'vivo'],
  ['may tinh', 'laptop', 'macbook', 'computer', 'notebook', 'pc'],
  ['laptop', 'laptop', 'macbook', 'notebook'],
  ['may tinh bang', 'tablet', 'ipad'],
  ['tai nghe', 'earphone', 'earbuds', 'headphone', 'airpods', 'beats'],
  ['sac', 'charger', 'cable', 'powerbank', 'adapter'],
  ['bep', 'kitchen', 'pan', 'pot', 'knife', 'blender', 'kettle', 'plate', 'bowl', 'spoon', 'mug', 'cup'],
  ['noi', 'pot', 'pan', 'cooker', 'wok', 'skillet'],
  ['chao', 'pan', 'skillet', 'wok'],
  ['dao', 'knife', 'knives', 'chopper', 'blender'],
  ['ly', 'cup', 'mug', 'glass', 'tumbler', 'bottle'],
  ['coc', 'cup', 'mug', 'glass', 'tumbler'],
  ['binh', 'bottle', 'kettle', 'thermos', 'jug'],
  ['dia', 'plate', 'dish', 'platter'],
  ['chen', 'bowl', 'cup'],
  ['bat', 'bowl', 'dish'],
  ['gia dung', 'kitchen', 'home', 'holder', 'rack', 'tray', 'board'],
  ['the thao', 'sports', 'ball', 'bat', 'racket', 'golf', 'football', 'basketball', 'tennis', 'cricket', 'volleyball'],
  ['bong', 'ball', 'football', 'basketball', 'soccer', 'volleyball', 'tennis'],
  ['nam', 'men', 'mens', 'male'],
  ['nu', 'women', 'womens', 'female', 'lady'],
]

export function expandSearchTerms(rawQuery = '') {
  const norm = stripVietnamese(rawQuery)
  if (!norm) return []
  const terms = new Set([norm])
  for (const group of BILINGUAL_SYNONYMS) {
    if (group.some((kw) => norm.includes(kw) || kw === norm)) {
      group.forEach((kw) => terms.add(kw))
    }
  }
  return Array.from(terms)
}

export function roundThousand(value) {
  return Math.max(1000, Math.round(Number(value) / 1000) * 1000)
}

export function csvCell(value) {
  let str = value === null || value === undefined ? '' : String(value)
  // Neutralize spreadsheet formula injection (OWASP / FarmTable TC65)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

export function makeOrderCode() {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const rand = Math.floor(10000 + Math.random() * 90000)
  return `SM${yy}${mm}${dd}${rand}`
}

export function shortHash(input = '') {
  let h = 2166136261
  const s = String(input)
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `u_${(h >>> 0).toString(16).padStart(8, '0')}`
}
