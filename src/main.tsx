import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PostHogProvider } from '@posthog/react'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { I18nProvider } from './i18n.tsx'

const posthogApiKey = import.meta.env.VITE_PUBLIC_POSTHOG_KEY
const options = {
  api_host: import.meta.env.VITE_PUBLIC_POSTHOG_HOST,
  defaults: '2026-01-30',
} as const

const appTree = (
  <ErrorBoundary>
    <I18nProvider>
      <App />
    </I18nProvider>
  </ErrorBoundary>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {posthogApiKey ? (
      <PostHogProvider apiKey={posthogApiKey} options={options}>
        {appTree}
      </PostHogProvider>
    ) : appTree}
  </StrictMode>,
)
