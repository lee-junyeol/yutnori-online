import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PostHogProvider } from 'posthog-js/react'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { I18nProvider } from './i18n.tsx'
import { analytics } from './lib/posthog.ts'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PostHogProvider client={analytics}>
      <ErrorBoundary>
        <I18nProvider>
          <App />
        </I18nProvider>
      </ErrorBoundary>
    </PostHogProvider>
  </StrictMode>,
)
