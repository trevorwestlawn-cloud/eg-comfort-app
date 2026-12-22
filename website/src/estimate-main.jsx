import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './SavingsEstimator.css'
import SavingsEstimator from './SavingsEstimator.jsx'

createRoot(document.getElementById('estimator')).render(
  <StrictMode>
    <SavingsEstimator />
  </StrictMode>,
)
