import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import EGComfortWebsite, { ScorePage } from './EGComfortWebsite'
import { pageForPath } from './lib/pages.js'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {pageForPath(window.location.pathname) === 'score' ? <ScorePage /> : <EGComfortWebsite />}
    <Analytics />
  </React.StrictMode>
)
