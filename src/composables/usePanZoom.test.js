/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { describe, it, expect } from 'vitest';
import { clampScale, getPinchDistance, computeFitScale } from './usePanZoom.js';

describe('usePanZoom math helpers', () => {
  describe('clampScale', () => {
    it('clamps below min', () => {
      expect(clampScale(0.1, 0.25, 2.5)).toBe(0.25);
    });

    it('clamps above max', () => {
      expect(clampScale(5, 0.25, 2.5)).toBe(2.5);
    });

    it('keeps values within bounds', () => {
      expect(clampScale(1.2, 0.25, 2.5)).toBe(1.2);
    });
  });

  describe('getPinchDistance', () => {
    it('computes Euclidean distance', () => {
      expect(getPinchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    });

    it('returns 0 for identical points', () => {
      expect(getPinchDistance({ x: 10, y: 20 }, { x: 10, y: 20 })).toBe(0);
    });
  });

  describe('computeFitScale', () => {
    it('scales down wide content to fit mobile viewport', () => {
      const scale = computeFitScale(375, 500, 750, 300, 24, 0.25, 1);
      expect(scale).toBeCloseTo((375 - 48) / 750, 4);
    });

    it('does not upscale small content past max', () => {
      expect(computeFitScale(1200, 800, 300, 200, 24, 0.25, 1)).toBe(1);
    });

    it('respects min scale floor', () => {
      expect(computeFitScale(200, 200, 5000, 5000, 24, 0.25, 1)).toBe(0.25);
    });

    it('returns max when dimensions are zero', () => {
      expect(computeFitScale(0, 500, 750, 300, 24, 0.25, 1)).toBe(1);
    });
  });
});
