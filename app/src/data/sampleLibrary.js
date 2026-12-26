import { captureItem } from '../utils/captureItem'

// url, title, description, image, tags. Hardcoded so adding them sends nothing anywhere.
const SAMPLES = [
  ['https://en.wikipedia.org/wiki/Pale_Blue_Dot',
    'Pale Blue Dot', 'Earth photographed by Voyager 1 from about six billion kilometres away.',
    'https://upload.wikimedia.org/wikipedia/commons/7/73/Pale_Blue_Dot.png', ['space', 'perspective']],
  ['https://www.youtube.com/watch?v=jNQXAC9IVRw',
    'Me at the zoo', 'The first video uploaded to YouTube.',
    'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg', ['history', 'internet']],
  ['https://science.nasa.gov/image-article/apod-1995-june-16-neutron-star-earth/',
    'APOD: Neutron Star Earth', 'The first Astronomy Picture of the Day, from June 1995.',
    'https://assets.science.nasa.gov/dynamicimage/assets/science/astro/programs/cosmic-origins/images/misc/news-thumbnail.png?w=594&h=516&fit=clip', ['space', 'science']],
  ['https://www.gutenberg.org/ebooks/1342',
    'Pride and Prejudice by Jane Austen', 'Free to read at Project Gutenberg.',
    'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg', ['books', 'reading']],
  ['https://paulgraham.com/greatwork.html',
    'How to Do Great Work', 'A long essay on choosing what to work on.',
    '', ['essay', 'work']],
  ['https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout',
    'CSS grid layout', 'The MDN guide to laying out a page in rows and columns.',
    'https://developer.mozilla.org/mdn-social-image.46ac2375.png', ['design', 'web']],
  ['https://en.wikipedia.org/wiki/Kintsugi',
    'Kintsugi', 'The Japanese art of repairing broken pottery with lacquer and gold.',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/Tea_bowl%2C_Korea%2C_Joseon_dynasty%2C_16th_century_AD%2C_Mishima-hakeme_type%2C_buncheong_ware%2C_stoneware_with_white_engobe_and_translucent%2C_greenish-gray_glaze%2C_gold_lacquer_-_Ethnological_Museum%2C_Berlin_-_DSC02061.JPG/1280px-thumbnail.jpg', ['craft', 'design']],
  ['https://www.openstreetmap.org/',
    'OpenStreetMap', 'A map of the world that anyone can edit.',
    'https://www.openstreetmap.org/assets/osm_logo_256-ed028f90468224a272961c380ecee0cfb73b8048b34f4b4b204b7f0d1097875d.png', ['maps', 'community']],
]

// Otherwise these would be labelled by their first hostname part ("en", "developer")
const SOURCES = { 'en.wikipedia.org': 'wikipedia', 'developer.mozilla.org': 'mdn', 'science.nasa.gov': 'nasa' }

export function buildSampleItems(now = Date.now()) {
  return SAMPLES.map(([url, title, description, thumbnail, tags], i) => ({
    ...captureItem({ url, title, description, thumbnail, tags, source: SOURCES[new URL(url).hostname], origin: 'sample' }),
    createdAt: now - i * 60_000,
    sample: true,
  }))
}
