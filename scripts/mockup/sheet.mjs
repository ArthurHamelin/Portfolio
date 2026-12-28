/**
 * Makes the page Arthur goes through before a release (issue 260): every board beside its screen, in .mockup/sheet/.
 * Usage: pnpm test:mockup && pnpm mockup:render && node scripts/mockup/sheet.mjs. Nothing in it is committed or published
 * by CI: the folder is a page of its own, to open or to publish as it is.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { chromium } from '@playwright/test'

const ROOT = new URL('../../', import.meta.url).pathname
/** The two sides of each comparison, written by the gate. */
const SIDES = `${ROOT}.mockup/sides/`
/** The boards alone, drawn by `pnpm mockup:render`. */
const DRAWN = `${ROOT}.mockup/reference/`
const OUTPUT = `${ROOT}.mockup/sheet/`
/** Widest image of the page, in pixels: a computer board keeps its small text readable. */
const WIDEST = 1600

/** The groups of the page, in the order Arthur goes through them, and the start of the names of their boards. */
const GROUPS = [
  { id: 'accueil', title: 'Page d’accueil', names: /^(Main|MainSombre|Tablette|Mobile\d?|Chargement\w*)$/ },
  { id: 'etats', title: 'Fenêtres et états du site', names: /^(Etat(?!CV)|Mobile(?!Erreur)|Ascenseur)/ },
  { id: 'annexes', title: 'Pages annexes', names: /^(Erreur|MobileErreur|Legal|Opposition)/ },
  { id: 'prive', title: 'Espace privé', names: /^(Admin|Connexion|Installation)/ },
  { id: 'cv-lettres', title: 'CV et lettres', names: /^(Cv|EtatCV|Lettre)/ },
  { id: 'e-mails', title: 'E-mails', names: /^Mail/ },
  { id: 'partage', title: 'Aperçus de partage', names: /^Partage/ },
]

/** Boards without a screen to put beside them, and what checks them instead. */
const ALONE = {
  AscenseurEtats: 'Fiche d’explication, dessins agrandis : la ligne et le bateau sont comparés sur Ascenseur et AscenseurMobile.',
  PartageApercus: 'Rendu par LinkedIn, WhatsApp, Slack… : à essayer en vrai une fois en ligne. Les balises sont testées.',
  PartageGoogle: 'Rendu par Google. Titres et descriptions sont testés.',
  PartageImages: 'Les images du site sont dessinées avec le même dessin (public/og/), un test vérifie leur texte.',
  PartagePrive: 'Un lien de l’espace privé ne montre aucun aperçu : testé.',
  PartageProjet: 'Rendu par WhatsApp et LinkedIn : à essayer en vrai une fois en ligne. Les balises sont testées.',
}

/**
 * Lists the boards compared by the last run of the gate.
 * @returns {string[]} Their names, in the order of the coverage tables.
 */
function comparedBoards() {
  const documents = ['docs/mockup/AUDIT-V1.md', 'docs/plan/PLAN-V2.md'].map(file => readFileSync(ROOT + file, 'utf8')).join('\n')
  const named = [...documents.matchAll(/\| `?([A-Z]\w+)`?(?:, folded and opened)?(?: \([^|]*)? \|/g)].map(([, name]) => name)
  const names = named.flatMap(name => [name, `${name}-deplie`])
  return [...new Set(names)].filter(name => existsSync(`${SIDES}${name}-site.png`) || (name in ALONE && existsSync(`${DRAWN}${name}.png`)))
}

/**
 * Turns an image into a lighter one.
 * @param {import('@playwright/test').Page} page A page used as the drawing tool.
 * @param {string} source The PNG file.
 * @returns {Promise<{ data: string, width: number, height: number }>} The WebP image as an address, and its size.
 */
async function lighten(page, source) {
  return await page.evaluate(async ([data, widest]) => {
    const image = new Image()
    image.src = data
    await image.decode()
    const width = Math.min(widest, image.width)
    const canvas = Object.assign(document.createElement('canvas'), { width, height: Math.round(image.height * width / image.width) })
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    return { data: canvas.toDataURL('image/webp', 0.82), width: canvas.width, height: canvas.height }
  }, [`data:image/png;base64,${readFileSync(source, 'base64')}`, WIDEST])
}

/** The images made, by board and side: “Main-site”. */
const images = new Map()

/**
 * Writes one side of a board.
 * @param {string} name The board.
 * @param {'board' | 'site'} side The side.
 * @param {string} label What is said above it.
 * @returns {string} Its HTML; the image itself comes with those of its group.
 */
function sideHtml(name, side, label) {
  const { width, height } = images.get(`${name}-${side}`)
  return `<figure><figcaption>${label}</figcaption><img data-image="${name}-${side}" width="${width}" height="${height}" alt="${name}, ${label.toLowerCase()}"></figure>`
}

/**
 * Writes the part of the page that shows one board.
 * @param {string} name The board.
 * @returns {string} Its HTML.
 */
function boardHtml(name) {
  const note = ALONE[name] ? `<p>${ALONE[name]}</p>` : ''
  const phone = /^Mobile|Mobile$/.test(name.replace('-deplie', '')) ? ' class="phone"' : ''
  return `<article id="${name}"${phone}><h3>${name.replace('-deplie', ', déplié')}</h3>${note}<div>${sideHtml(name, 'board', 'Maquette')}${ALONE[name] ? '' : sideHtml(name, 'site', 'Site')}</div></article>`
}

const boards = comparedBoards()
rmSync(OUTPUT, { recursive: true, force: true })
mkdirSync(OUTPUT, { recursive: true })

const browser = await chromium.launch()
const waiting = boards.flatMap(name => [
  [ALONE[name] ? `${DRAWN}${name}.png` : `${SIDES}${name}-board.png`, `${name}-board`],
  ...(ALONE[name] ? [] : [[`${SIDES}${name}-site.png`, `${name}-site`]]),
])
await Promise.all(Array.from({ length: Math.min(3, cpus().length) }, async () => {
  const page = await browser.newPage()
  for (let next = waiting.shift(); next; next = waiting.shift()) images.set(next[1], await lighten(page, next[0]))
}))
await browser.close()

const left = new Set(boards)
const groups = GROUPS.map((group) => {
  const names = boards.filter(name => left.has(name) && group.names.test(name))
  names.forEach(name => left.delete(name))
  return { ...group, names }
})
if (left.size > 0) throw new Error(`No group for ${[...left].join(', ')}`)

// One file of images per group, loaded when Arthur comes near it: a page of 170 separate files is slow to publish.
for (const { id, names } of groups) {
  const own = [...images].filter(([key]) => names.includes(key.replace(/-(board|site)$/, ''))).map(([key, { data }]) => [key, data])
  writeFileSync(`${OUTPUT}${id}.js`, `for (const [name, data] of Object.entries(${JSON.stringify(Object.fromEntries(own))})) document.querySelector('[data-image="' + name + '"]').src = data\n`)
}

writeFileSync(`${OUTPUT}index.html`, `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Maquette et site V2</title>
<meta name="claude:search" content="Every board of a website mockup beside the screen that was built from it, grouped by part of the site. One goes through it to spot what differs before a release. Side-by-side visual comparison, design review sheet.">
<meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Chewy&display=swap">
<style>
:root{color-scheme:light dark;--ground:light-dark(#fff,#0b1626);--ink:light-dark(#0f172b,#f1f5f9);--sea:light-dark(#b8e6fe,#0b3a5c);--link:light-dark(#005d8f,#74d4ff)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}html{scroll-padding-top:72px}
body{margin:0;background:var(--ground);color:var(--ink);font:17px/1.55 "Atkinson Hyperlegible",system-ui,sans-serif;overflow-x:clip}
header,section{padding:clamp(24px,4vw,56px) max(4vw,16px)}header{background:var(--sea)}
h1,h2{font-family:Chewy,system-ui,sans-serif;font-weight:400;line-height:1.05;margin:0}h1{font-size:clamp(36px,6vw,52px)}h2{font-size:34px}
header p{max-width:66ch;margin:14px 0 0}article{margin-top:36px}h3{margin:0 0 8px;font-size:18px}article p{margin:0 0 8px;max-width:70ch}
nav{position:sticky;top:0;z-index:1;display:flex;gap:4px;overflow-x:auto;background:var(--ground);padding:6px max(4vw,16px);border-bottom:2px solid var(--sea)}
nav a{flex:none;padding:10px 12px;color:var(--link)}
article div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}.phone div{max-width:820px}
figure{margin:0}figcaption{font-size:15px;padding-bottom:4px}img{display:block;width:100%;height:auto;border:1px solid var(--sea)}
@media(max-width:640px){article:not(.phone) div{grid-template-columns:minmax(0,1fr)}}
</style></head><body>
<header><h1>La maquette et le site, côte à côte</h1>
<p>${boards.length} planches de la V2, photographiées sur la version candidate, avec des données inventées. À gauche la maquette, à droite le site. Les textes, les photos et le nombre de projets diffèrent là où le vrai contenu remplace les exemples.</p>
<p>La scène du bateau est masquée des deux côtés, parce qu’elle bouge : elle se regarde sur staging.arthurhamelin.fr.</p>
<p>Pour signaler un écart, donne le nom écrit au-dessus de l’image.</p></header>
<nav>${groups.map(({ id, title, names }) => `<a href="#${id}">${title} (${names.length})</a>`).join('')}</nav>
${groups.map(({ id, title, names }) => `<section id="${id}"><h2>${title}</h2>${names.map(boardHtml).join('')}</section>`).join('\n')}
<script>
const near = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue
    near.unobserve(target)
    document.body.append(Object.assign(document.createElement('script'), { src: target.id + '.js' }))
  }
}, { rootMargin: '1500px' })
document.querySelectorAll('section').forEach(section => near.observe(section))
</script>
</body></html>
`)
console.log(`${boards.length} boards in .mockup/sheet/index.html`)
