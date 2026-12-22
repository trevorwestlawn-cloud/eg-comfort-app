import { renderToString } from 'react-dom/server'
import EGComfortWebsite, { ScorePage, LasVegasPage } from './EGComfortWebsite'

const PAGE = { home: EGComfortWebsite, score: ScorePage, lv: LasVegasPage }

// key: "home", "score" or "lv" (see src/lib/pages.js)
export function render(key = 'home') {
  const Page = PAGE[key] || EGComfortWebsite
  return renderToString(<Page />)
}
