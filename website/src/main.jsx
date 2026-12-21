import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import EGComfortWebsite from './EGComfortWebsite'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <EGComfortWebsite />
    <Analytics />
  </React.StrictMode>
)
