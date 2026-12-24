/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getAnalyticsConfig, initAnalytics, trackEvent } from './useAnalytics.js';

describe('useAnalytics', () => {
  beforeEach(() => {
    document.head.querySelectorAll('script[data-analytics="true"]').forEach((el) => el.remove());
    delete window.__APP_CONFIG__;
    delete window.umami;
  });

  it('does not inject script when unconfigured', () => {
    expect(getAnalyticsConfig()).toEqual({ scriptUrl: '', websiteId: '' });
    expect(initAnalytics()).toBe(false);
    expect(document.head.querySelector('script[data-analytics="true"]')).toBeNull();
  });

  it('does not inject script when only one field is configured', () => {
    window.__APP_CONFIG__ = { analyticsScriptUrl: 'https://stats.example.com/script.js' };
    expect(initAnalytics()).toBe(false);
    expect(document.head.querySelector('script[data-analytics="true"]')).toBeNull();
  });

  it('injects analytics script once when configured', () => {
    window.__APP_CONFIG__ = {
      analyticsScriptUrl: 'https://stats.example.com/script.js',
      analyticsWebsiteId: 'abc-123',
    };

    expect(initAnalytics()).toBe(true);
    expect(initAnalytics()).toBe(false);

    const scripts = document.head.querySelectorAll('script[data-analytics="true"]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe('https://stats.example.com/script.js');
    expect(scripts[0].dataset.websiteId).toBe('abc-123');
    expect(scripts[0].defer).toBe(true);
  });

  it('trackEvent is safe when window.umami is absent', () => {
    expect(() => trackEvent('seating_generated')).not.toThrow();
  });

  it('trackEvent forwards event when window.umami.track exists', () => {
    const track = vi.fn();
    window.umami = { track };

    trackEvent('seating_saved', { source: 'generator' });
    expect(track).toHaveBeenCalledWith('seating_saved', { source: 'generator' });
  });
});
