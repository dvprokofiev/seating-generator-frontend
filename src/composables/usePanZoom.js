/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { ref, computed } from 'vue';

// clampScale keeps `value` between `min` and `max`
export function clampScale(value, min = 0.25, max = 2.5) {
  return Math.min(Math.max(value, min), max);
}

// getPinchDistance returns Euclidean distance between two points `p1` and `p2`
export function getPinchDistance(p1, p2) {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

// computeFitScale calculates scale to fit `contentWidth`/`contentHeight` inside viewport without upscaling above `max`
export function computeFitScale(
  viewportWidth,
  viewportHeight,
  contentWidth,
  contentHeight,
  padding = 24,
  min = 0.25,
  max = 1
) {
  if (!viewportWidth || !viewportHeight || !contentWidth || !contentHeight) {
    return max;
  }
  const availableWidth = Math.max(viewportWidth - padding * 2, 1);
  const availableHeight = Math.max(viewportHeight - padding * 2, 1);
  const ratio = Math.min(availableWidth / contentWidth, availableHeight / contentHeight);
  return clampScale(Math.min(ratio, max), min, max);
}

// usePanZoom provides pointer-based pan, pinch-to-zoom, wheel zoom and fit-to-viewport helpers
export function usePanZoom(options = {}) {
  const {
    initialScale = 1,
    minScale = 0.25,
    maxScale = 2.5,
    zoomStep = 0.15,
    centered = false,
  } = options;

  const scale = ref(initialScale);
  const translateX = ref(0);
  const translateY = ref(0);
  const isPanning = ref(false);

  const activePointers = new Map();
  let panStartX = 0;
  let panStartY = 0;
  let initialPinchDistance = 0;
  let initialPinchScale = 1;
  let initialPinchMidX = 0;
  let initialPinchMidY = 0;
  let initialPinchTranslateX = 0;
  let initialPinchTranslateY = 0;

  const canvasStyle = computed(() => {
    const baseTransform = centered
      ? `translate3d(calc(-50% + ${translateX.value}px), calc(-50% + ${translateY.value}px), 0) scale(${scale.value})`
      : `translate3d(${translateX.value}px, ${translateY.value}px, 0) scale(${scale.value})`;

    return {
      transform: baseTransform,
      transformOrigin: 'center center',
      ...(centered ? { position: 'absolute', left: '50%', top: '50%' } : {}),
      transition: isPanning.value ? 'none' : 'transform 0.18s cubic-bezier(0.25, 0.8, 0.5, 1)',
      userSelect: 'none',
    };
  });

  const zoomIn = () => {
    scale.value = clampScale(scale.value + zoomStep, minScale, maxScale);
  };

  const zoomOut = () => {
    scale.value = clampScale(scale.value - zoomStep, minScale, maxScale);
  };

  const resetView = () => {
    scale.value = initialScale;
    translateX.value = 0;
    translateY.value = 0;
  };

  // fitToViewport fits `contentEl` inside `viewportEl` and resets translation
  const fitToViewport = (viewportEl, contentEl, padding = 24, maxFitScale = 1) => {
    if (!viewportEl || !contentEl) return;
    const viewportRect = viewportEl.getBoundingClientRect();
    const contentWidth = contentEl.scrollWidth || contentEl.offsetWidth;
    const contentHeight = contentEl.scrollHeight || contentEl.offsetHeight;
    if (!viewportRect.width || !viewportRect.height || !contentWidth || !contentHeight) {
      return;
    }
    scale.value = computeFitScale(
      viewportRect.width,
      viewportRect.height,
      contentWidth,
      contentHeight,
      padding,
      minScale,
      maxFitScale
    );
    translateX.value = 0;
    translateY.value = 0;
  };

  const onWheel = (e) => {
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    scale.value = clampScale(scale.value + delta, minScale, maxScale);
  };

  const syncSinglePointerStart = () => {
    const [point] = activePointers.values();
    if (!point) return;
    panStartX = point.x - translateX.value;
    panStartY = point.y - translateY.value;
  };

  const syncPinchStart = () => {
    const [p1, p2] = activePointers.values();
    if (!p1 || !p2) return;
    initialPinchDistance = Math.max(getPinchDistance(p1, p2), 1);
    initialPinchScale = scale.value;
    initialPinchMidX = (p1.x + p2.x) / 2;
    initialPinchMidY = (p1.y + p2.y) / 2;
    initialPinchTranslateX = translateX.value;
    initialPinchTranslateY = translateY.value;
  };

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.currentTarget?.setPointerCapture) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }
    }

    isPanning.value = true;
    if (activePointers.size === 1) {
      syncSinglePointerStart();
    } else if (activePointers.size === 2) {
      syncPinchStart();
    }
  };

  const onPointerMove = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      const [point] = activePointers.values();
      translateX.value = point.x - panStartX;
      translateY.value = point.y - panStartY;
    } else if (activePointers.size >= 2) {
      const [p1, p2] = activePointers.values();
      const distance = getPinchDistance(p1, p2);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      scale.value = clampScale(
        initialPinchScale * (distance / initialPinchDistance),
        minScale,
        maxScale
      );
      translateX.value = initialPinchTranslateX + (midX - initialPinchMidX);
      translateY.value = initialPinchTranslateY + (midY - initialPinchMidY);
    }
  };

  const endPointer = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);

    if (e.currentTarget?.releasePointerCapture) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore if pointer capture was already released
      }
    }

    if (activePointers.size === 1) {
      syncSinglePointerStart();
    } else if (activePointers.size === 0) {
      isPanning.value = false;
    }
  };

  return {
    scale,
    translateX,
    translateY,
    isPanning,
    canvasStyle,
    zoomIn,
    zoomOut,
    resetView,
    fitToViewport,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp: endPointer,
    onPointerCancel: endPointer,
  };
}
