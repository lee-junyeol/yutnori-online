import posthog from 'posthog-js';

const key = import.meta.env.VITE_PUBLIC_POSTHOG_KEY;
const host = import.meta.env.VITE_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

export const isPostHogEnabled = Boolean(key);

if (isPostHogEnabled) {
  posthog.init(key, {
    api_host: host,
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    debug: import.meta.env.DEV,
  });
}

export const analytics = posthog;

export const captureEvent = (eventName: string, properties?: Record<string, unknown>) => {
  if (!isPostHogEnabled) return;
  posthog.capture(eventName, properties);
};

export const identifyUser = (distinctId: string, properties?: Record<string, unknown>) => {
  if (!isPostHogEnabled) return;
  posthog.identify(distinctId, properties);
};

export const resetUser = () => {
  if (!isPostHogEnabled) return;
  posthog.reset();
};
