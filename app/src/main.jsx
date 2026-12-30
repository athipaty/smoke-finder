import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/nunito/wght.css'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './errors.js' // reports errors (Moderation > Errors) from the start
import './install.js' // starts listening for the install prompt right away

// Only used for rule-change alerts (push); registering it early lets alerts
// be turned on without waiting.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
