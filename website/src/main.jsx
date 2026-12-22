import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import EGComfortWebsite, { ScorePage, LasVegasPage } from './EGComfortWebsite'
import { pageForPath } from './lib/pages.js'

const PAGE = { home: EGComfortWebsite, score: ScorePage, lv: LasVegasPage }
const Page = PAGE[pageForPath(window.location.pathname)] || EGComfortWebsite

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Page />
    <Analytics />
  </React.StrictMode>
)
