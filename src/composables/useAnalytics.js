/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */

// getAnalyticsConfig reads runtime config from `window.__APP_CONFIG__` with build-time env fallback
export function getAnalyticsConfig() {
  const runtime = typeof window !== 'undefined' ? window.__APP_CONFIG__ : null;
  const scriptUrl = (runtime?.analyticsScriptUrl || import.meta.env.VITE_ANALYTICS_SCRIPT_URL || '').trim();
  const websiteId = (runtime?.analyticsWebsiteId || import.meta.env.VITE_ANALYTICS_WEBSITE_ID || '').trim();

  return { scriptUrl, websiteId };
}

// initAnalytics injects analytics script tag once when both `scriptUrl` and `websiteId` are set
export function initAnalytics() {
  if (typeof document === 'undefined') return false;

  const { scriptUrl, websiteId } = getAnalyticsConfig();
  if (!scriptUrl || !websiteId) return false;

  if (document.head.querySelector('script[data-analytics="true"]')) {
    return false;
  }

  const script = document.createElement('script');
  script.defer = true;
  script.src = scriptUrl;
  script.dataset.websiteId = websiteId;
  script.dataset.analytics = 'true';
  document.head.appendChild(script);
  return true;
}

// trackEvent sends custom event to `window.umami` if available and ignores errors
export function trackEvent(name, data) {
  try {
    if (typeof window !== 'undefined' && typeof window.umami?.track === 'function') {
      window.umami.track(name, data);
    }
  } catch {
    // ignore analytics errors so app flow never breaks
  }
}
