import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

const SavingsEstimator = React.lazy(() => import('./SavingsEstimator'));

// "#/savings" opens the staff savings estimator; anything else is the sales
// presentation.
function Root() {
  const [hash, setHash] = React.useState(window.location.hash);
  React.useEffect(() => {
    const onChange = () => { setHash(window.location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  if (hash === '#/savings') return <React.Suspense fallback={null}><SavingsEstimator /></React.Suspense>;
  return <App />;
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
