import type { Page } from '@playwright/test'
import { packResources } from '../../../modules/resources/list'
import type { ResourcesAnswer } from '../../../shared/admin/resources'
import { cvsAnswer } from '../../cvsAnswer'
import { answerWith, NOTE, SESSION, shellPairs, TODAY } from '../admin'
import type { Entry, Pair } from '../manifest'

// The screen "Ressources" (issue 259), with the real files of the kit. The kit holds eight visuals more than its board,
// those that Spec 27 asks for: the sections under it start lower, and are measured from the title of the business card.

const { list, files } = packResources('.')
const answer: ResourcesAnswer = { ...list, cvs: cvsAnswer().files.map(({ id, fileName, pages }) => ({ id, fileName, pages })) }

/**
 * Answers the API of the area, small pictures included.
 * @param page The page.
 */
async function prepare(page: Page) {
  await answerWith({ ...SESSION, resources: answer })(page)
  await page.route('**/api/admin/resources/*', route => route.fulfill({ contentType: 'image/webp', body: files.get(new URL(route.request().url()).pathname.split('/').at(-1)!)!.content }))
}

/**
 * Finds the line of a resource.
 * @param title Its title.
 * @returns What finds it on the site.
 */
const line = (title: string): Pair['site'] => page => page.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) })

const pairs: Pair[] = [
  ...shellPairs,
  { name: 'current entry', board: '.sb nav .cur', site: page => page.locator('#admin-menu [aria-current]') },
  { name: 'languages', board: '.seg', site: page => page.getByRole('group', { name: 'Langue des fichiers' }) },
  { name: 'themes', board: '.seg >> nth=1', site: page => page.getByRole('group', { name: 'Thème des fichiers' }) },
  { name: 'chosen theme', board: '.seg >> nth=1 >> .on', site: page => page.getByRole('button', { name: 'Clair', exact: true }) },
  { name: 'lead', board: '.lead2', site: page => page.getByText('Tes fichiers au même endroit') },
  { name: 'search', board: '#search', site: page => page.getByRole('searchbox') },
  // As wide as its count, which the eight visuals more change.
  { name: 'family in use', board: '.flt.on', site: page => page.getByRole('button', { name: /^Tout/ }), ignored: ['width'] },
  { name: 'kit title', board: '.grp h2', site: page => page.getByRole('heading', { name: /^Kit de marque/ }), ignored: ['width'] },
  { name: 'archive', board: '.grp .ub', site: page => page.getByRole('link', { name: /tout le kit/ }) },
  { name: 'kit', board: '.rsl', site: page => page.getByRole('main').getByRole('list').first(), ignored: ['height'] },
  { name: 'banner', board: '.rs', site: line('Bannière LinkedIn') },
  { name: 'banner picture', board: '.rs .well', site: page => line('Bannière LinkedIn')(page).locator('.resource__well') },
  { name: 'banner title', board: '.rs .who b', site: page => page.getByText('Bannière LinkedIn', { exact: true }) },
  { name: 'banner details', board: '.rs .who span', site: page => page.getByText('1584 × 396 px · PNG en double densité') },
  { name: 'option', board: '.opt', site: page => page.locator('.resource__option') },
  { name: 'download', board: '.rs .dls .ub', site: page => line('Bannière LinkedIn')(page).getByRole('link').first() },
  { name: 'file', board: '.rs >> nth=1', site: line('Image de partage') },
  { name: 'business card title', board: '.grp h2 >> nth=1', site: page => page.getByRole('heading', { name: /^Carte de visite/ }), ignored: ['y', 'width'] },
  { name: 'business card', within: 'business card title', board: '.rsl >> nth=1', site: page => page.getByRole('main').getByRole('list').nth(1) },
  { name: 'CV title', within: 'business card title', board: '.grp h2 >> nth=2', site: page => page.getByRole('heading', { name: /^CV/ }), ignored: ['width'] },
  { name: 'CVs', within: 'business card title', board: '.rsl >> nth=2', site: page => page.getByRole('main').getByRole('list').nth(2) },
  { name: 'CV', within: 'business card title', board: '.rw', site: page => page.getByRole('main').getByRole('list').nth(2).getByRole('listitem') },
  { name: 'CV checks', within: 'business card title', board: '.rn', site: page => page.getByText(/^Leurs contrôles/) },
  { name: 'drawings title', within: 'business card title', board: '.grp h2 >> nth=3', site: page => page.getByRole('heading', { name: /^Illustrations du site/ }), ignored: ['width'] },
  { name: 'drawing', within: 'business card title', board: '.rsl >> nth=3 >> .rs', site: line('Le voilier') },
  // A button on the site, which has the height of its line; the board draws a link.
  { name: 'other drawings', within: 'business card title', board: '.rn a:text("Voir les")', site: page => page.getByRole('button', { name: 'Voir les 24 autres illustrations' }), ignored: ['height'] },
  { name: 'letters', within: 'business card title', board: '.rn >> nth=-1', site: page => page.locator('.resources__letters') },
]

// The ceiling is that of the eight visuals more, which push the sections under the kit.
export const resourceEntries: Entry[] = [
  { board: 'AdminRessources', url: '/admin/ressources', theme: 'light', date: TODAY, masks: [NOTE], maxDifference: 0.08, prepare, pairs },
]
