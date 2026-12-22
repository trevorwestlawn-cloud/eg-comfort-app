import { renderToString } from 'react-dom/server'
import EGComfortWebsite, { ScorePage } from './EGComfortWebsite'

// key: "home" or "score" (see src/lib/pages.js)
export function render(key = 'home') {
  return renderToString(key === 'score' ? <ScorePage /> : <EGComfortWebsite />)
}
