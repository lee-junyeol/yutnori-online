import posthog from 'posthog-js';

const key = import.meta.env.VITE_PUBLIC_POSTHOG_KEY;
export const isPostHogEnabled = Boolean(key);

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
