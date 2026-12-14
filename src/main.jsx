import { registerServiceWorker } from './lib/serviceWorkerRegistration';
import { installSentryWeb } from './lib/sentryWeb';

installSentryWeb();
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

registerServiceWorker();
