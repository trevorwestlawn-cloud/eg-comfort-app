import { renderToString } from 'react-dom/server'
import EGComfortWebsite from './EGComfortWebsite'

export function render() {
  return renderToString(<EGComfortWebsite />)
}
