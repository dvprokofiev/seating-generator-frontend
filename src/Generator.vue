<script setup>
/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { ref, computed, onMounted, onUnmounted, watch, nextTick, toRaw } from "vue";
import { useSeating } from "./composables/useSeating";
import useClasses from "./composables/useClasses";
import { usePanZoom } from "./composables/usePanZoom";
import { trackEvent } from "./composables/useAnalytics";
import { exportSeatingToPDF } from "./utils/exportPdf";
import { useRoute, useRouter } from "vue-router";
import ClassMap from "./ClassMap.vue";

const route = useRoute();
const router = useRouter();
const { classes, loadClasses, saveSeating, saveClasses } = useClasses();
const {
  request,
  error,
  validateErrors,
  response,
  generateSeating,
  priorities,
} = useSeating();

const isLoaded = ref(false);
const isGenerating = ref(false);
const showPrioritiesDrawer = ref(false);
const viewportRef = ref(null);
const canvasContentRef = ref(null);

const activeClassName = computed(() => {
  const target = classes.value.find(
    (c) => String(c.id) === String(route.params.id)
  );
  return target?.name || "Класс";
});

const {
  scale,
  canvasStyle,
  zoomIn,
  zoomOut,
  fitToViewport,
  onWheel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
} = usePanZoom({
  initialScale: 1,
  minScale: 0.25,
  maxScale: 2.5,
  zoomStep: 0.15,
});

const handleFitView = () => {
  fitToViewport(viewportRef.value, canvasContentRef.value, 24, 1);
};

let resizeTimer = null;
const handleResize = () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    handleFitView();
  }, 150);
};

onMounted(async () => {
  await loadClasses();
  const classId = route.params.id;
  const targetClass = classes.value.find((c) => c.id == classId);
  if (!targetClass) {
    alert("Класс не найден!");
    router.push("/");
    return;
  }

  isLoaded.value = false;

  if (targetClass.priorities) {
    priorities.value = JSON.parse(JSON.stringify(targetClass.priorities));
  }

  await nextTick();
  isLoaded.value = true;

  if (targetClass.classConfig) {
    request.value.classConfig = JSON.parse(
      JSON.stringify(targetClass.classConfig)
    );
  }

  if (targetClass.students) {
    request.value.students = JSON.parse(JSON.stringify(targetClass.students));
  }

  if (targetClass.preferences)
    request.value.preferences = JSON.parse(
      JSON.stringify(targetClass.preferences)
    );
  if (targetClass.forbidden)
    request.value.forbidden = JSON.parse(JSON.stringify(targetClass.forbidden));

  await nextTick();
  handleFitView();
  window.addEventListener("resize", handleResize);
});

onUnmounted(() => {
  window.removeEventListener("resize", handleResize);
  clearTimeout(resizeTimer);
});

const handleGenerate = async () => {
  if (validateErrors.value.length > 0) {
    error.value = "Исправьте ошибки ввода перед генерацией";
    return;
  }
  error.value = "";
  isGenerating.value = true;
  try {
    await generateSeating();
    if (!error.value && response.value?.length) {
      trackEvent("seating_generated");
      await nextTick();
      handleFitView();
    }
  } finally {
    isGenerating.value = false;
  }
};

const isToastVisible = ref(false);
const isWarnToastVisible = ref(false);

const handleSave = () => {
  const result = saveSeating(
    route.params.id,
    response.value,
    request.value.classConfig
  );

  if (result.success) {
    trackEvent("seating_saved");
    isToastVisible.value = true;
    setTimeout(() => {
      isToastVisible.value = false;
    }, 2000);
  } else if (result.reason === "duplicate") {
    isWarnToastVisible.value = true;
    setTimeout(() => {
      isWarnToastVisible.value = false;
    }, 2000);
  }
};

const handleExportPDF = async () => {
  const exported = await exportSeatingToPDF(
    activeClassName.value,
    request.value.classConfig,
    response.value
  );
  if (exported) {
    trackEvent("seating_exported_pdf");
  }
};

watch(
  () => priorities.value,
  (newVal) => {
    if (!isLoaded.value) return;

    const classIdx = classes.value.findIndex(
      (c) => String(c.id) === String(route.params.id)
    );

    if (classIdx !== -1) {
      classes.value[classIdx].priorities = { ...toRaw(newVal) };

      saveClasses();
    }
  },
  { deep: true }
);
</script>
<template>
  <BApp>
    <div class="generator-page d-flex flex-column flex-grow-1 min-h-0">
      <div
        class="toast-container position-fixed top-0 end-0 p-3"
        style="z-index: 2000"
      >
        <BToast
          v-model="isToastVisible"
          variant="success"
          :delay="2000"
        >
          <div class="d-flex align-items-center">
            <i-bi-check-circle-fill />
            Рассадка успешно сохранена!
          </div>
        </BToast>

        <BToast
          v-model="isWarnToastVisible"
          variant="warning"
          :delay="2000"
        >
          <div class="d-flex align-items-center">
            <i-bi-exclamation-triangle-fill />
            Такая рассадка уже есть в сохраненных!
          </div>
        </BToast>
      </div>

      <div class="d-lg-none bg-white border-bottom p-2 shadow-sm flex-shrink-0">
        <div class="d-flex flex-wrap gap-2">
          <button
            class="btn btn-success fw-bold flex-grow-1 d-flex align-items-center justify-content-center gap-1"
            :disabled="isGenerating"
            @click="handleGenerate"
          >
            <span v-if="!isGenerating"><i-bi-magic /> Рассадить!</span>
            <span v-else><span class="spinner-border spinner-border-sm me-1" />Думаю...</span>
          </button>

          <BButton
            variant="outline-secondary"
            class="d-flex align-items-center gap-1"
            @click="showPrioritiesDrawer = true"
          >
            <i-bi-sliders /> Приоритеты
          </BButton>
        </div>

        <div
          v-if="response && response.length > 0"
          class="d-flex gap-2 mt-2"
        >
          <BButton
            variant="outline-primary"
            size="sm"
            class="flex-fill"
            @click="handleSave"
          >
            Сохранить
          </BButton>
          <BButton
            variant="primary"
            size="sm"
            class="flex-fill d-flex align-items-center justify-content-center gap-1"
            @click="handleExportPDF"
          >
            <i-bi-file-pdf /> PDF
          </BButton>
        </div>

        <div
          v-if="error"
          class="alert alert-danger alert-dismissible fade show py-2 px-3 small mt-2 mb-0"
          role="alert"
        >
          {{ error }}
          <button
            type="button"
            class="btn-close py-2"
            aria-label="Закрыть"
            @click="error = ''"
          />
        </div>

        <div
          v-if="validateErrors.length"
          class="alert alert-danger mt-2 mb-0 py-2 small"
        >
          <ul class="mb-0 ps-3">
            <li
              v-for="e in validateErrors"
              :key="e"
            >
              {{ e }}
            </li>
          </ul>
        </div>
      </div>

      <BOffcanvas
        v-model="showPrioritiesDrawer"
        title="Приоритеты рассадки"
        placement="bottom"
        class="priorities-offcanvas"
      >
        <div class="slider-group mb-3">
          <label
            class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
          >
            <span>Медицина</span>
            <span class="badge bg-primary fs-6">{{ priorities.medical }}</span>
          </label>
          <input
            v-model.number="priorities.medical"
            type="range"
            class="form-range"
            min="0"
            max="1"
            step="0.05"
          >
        </div>

        <div class="slider-group mb-3">
          <label
            class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
          >
            <span>Друзья вместе</span>
            <span class="badge bg-success fs-6">{{ priorities.friends }}</span>
          </label>
          <input
            v-model.number="priorities.friends"
            type="range"
            class="form-range"
            min="0"
            max="1"
            step="0.05"
          >
        </div>

        <div class="slider-group mb-3">
          <label
            class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
          >
            <span>Запрещенные пары</span>
            <span class="badge bg-danger fs-6">{{ priorities.enemies }}</span>
          </label>
          <input
            v-model.number="priorities.enemies"
            type="range"
            class="form-range"
            min="0"
            max="1"
            step="0.05"
          >
        </div>

        <div class="slider-group mb-3">
          <label
            class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
          >
            <span>Предпочтения по рядам и партам</span>
            <span class="badge bg-warning fs-6">{{ priorities.preferences }}</span>
          </label>
          <input
            v-model.number="priorities.preferences"
            type="range"
            class="form-range"
            min="0"
            max="1"
            step="0.05"
          >
        </div>

        <div class="slider-group mb-3">
          <label
            class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
          >
            <span>Плотность заполнения</span>
            <span class="badge bg-info fs-6">{{ priorities.fill }}</span>
          </label>
          <input
            v-model.number="priorities.fill"
            type="range"
            class="form-range"
            min="0"
            max="1"
            step="0.05"
          >
        </div>

        <BButton
          variant="primary"
          class="w-100 mt-2"
          @click="showPrioritiesDrawer = false"
        >
          Готово
        </BButton>
      </BOffcanvas>

      <BContainer
        fluid
        class="main-container p-0 flex-grow-1 d-flex flex-column min-h-0"
      >
        <BRow class="main-row flex-grow-1 g-0 min-h-0">
          <BCol
            lg="3"
            class="d-none d-lg-flex flex-column settings-panel bg-light border-end p-3"
          >
            <div class="slider-group mb-3">
              <label
                class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
              >
                <span>Медицина</span>
                <span class="badge bg-primary fs-6">{{
                  priorities.medical
                }}</span>
              </label>
              <input
                v-model.number="priorities.medical"
                type="range"
                class="form-range"
                min="0"
                max="1"
                step="0.05"
              >
            </div>

            <div class="slider-group mb-3">
              <label
                class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
              >
                <span>Друзья вместе</span>
                <span class="badge bg-success fs-6">{{
                  priorities.friends
                }}</span>
              </label>
              <input
                v-model.number="priorities.friends"
                type="range"
                class="form-range"
                min="0"
                max="1"
                step="0.05"
              >
            </div>

            <div class="slider-group mb-3">
              <label
                class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
              >
                <span>Запрещенные пары</span>
                <span class="badge bg-danger fs-6">{{ priorities.enemies }}</span>
              </label>
              <input
                v-model.number="priorities.enemies"
                type="range"
                class="form-range"
                min="0"
                max="1"
                step="0.05"
              >
            </div>

            <div class="slider-group mb-3">
              <label
                class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
              >
                <span>Предпочтения по рядам и партам</span>
                <span class="badge bg-warning fs-6">{{
                  priorities.preferences
                }}</span>
              </label>
              <input
                v-model.number="priorities.preferences"
                type="range"
                class="form-range"
                min="0"
                max="1"
                step="0.05"
              >
            </div>
            <div class="slider-group mb-3">
              <label
                class="form-label fw-bold mb-1 d-flex justify-content-between align-items-center"
              >
                <span>Плотность заполнения</span>
                <span class="badge bg-info fs-6">{{ priorities.fill }}</span>
              </label>
              <input
                v-model.number="priorities.fill"
                type="range"
                class="form-range"
                min="0"
                max="1"
                step="0.05"
              >
            </div>

            <div class="d-grid gap-2 mt-1">
              <button
                class="btn btn-success btn-lg shadow fw-bold py-2 generate-btn"
                :disabled="isGenerating"
                @click="handleGenerate"
              >
                <span v-if="!isGenerating"><i-bi-magic />Рассадить!</span>
                <span v-else><span class="spinner-border spinner-border-sm me-2" />Думаю...</span>
              </button>
              <BButton
                :disabled="!response || response.length === 0"
                variant="outline-primary"
                @click="handleSave"
              >
                Сохранить рассадку
              </BButton>
              <BButton
                :disabled="!response || response.length === 0"
                variant="primary"
                class="d-flex align-items-center justify-content-center gap-2"
                @click="handleExportPDF"
              >
                <i-bi-file-pdf /> Скачать PDF
              </BButton>
            </div>

            <div
              v-if="error"
              class="alert alert-danger alert-dismissible fade show mt-3 small"
              role="alert"
            >
              {{ error }}
              <button
                type="button"
                class="btn-close"
                aria-label="Закрыть"
                @click="error = ''"
              />
            </div>

            <div
              v-if="validateErrors.length"
              class="alert alert-danger mt-3 small"
            >
              <ul
                v-if="validateErrors.length"
                class="mb-0 ps-3 mt-1"
              >
                <li
                  v-for="e in validateErrors"
                  :key="e"
                >
                  {{ e }}
                </li>
              </ul>
            </div>
          </BCol>

          <BCol class="canvas-col p-0 position-relative bg-secondary-subtle overflow-hidden">
            <div
              class="canvas-controls position-absolute top-0 end-0 m-2 m-lg-3 btn-group shadow bg-white rounded z-3"
            >
              <button
                class="btn btn-light border btn-sm px-3"
                title="Уменьшить"
                @click="zoomOut"
              >
                -
              </button>
              <button
                class="btn btn-light border btn-sm px-2 px-lg-3"
                title="Подогнать по экрану"
                @click="handleFitView"
              >
                {{ Math.round(scale * 100) }}%
              </button>
              <button
                class="btn btn-light border btn-sm px-3"
                title="Увеличить"
                @click="zoomIn"
              >
                +
              </button>
            </div>
            <div
              class="position-absolute bottom-0 start-0 m-2 m-lg-3 z-3 text-muted small user-select-none pe-2"
            >
              <span class="d-none d-lg-inline">Тяните мышкой для перемещения • Колесо для зума</span>
              <span class="d-lg-none">Тяните пальцем • Щипок для зума</span>
            </div>
            <div
              ref="viewportRef"
              class="viewport w-100 h-100 d-flex align-items-center justify-content-center"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="onPointerCancel"
              @wheel.prevent="onWheel"
            >
              <div
                ref="canvasContentRef"
                :style="canvasStyle"
              >
                <ClassMap
                  :config="request.classConfig"
                  :seating="response"
                />
              </div>
            </div>
          </BCol>
        </BRow>
      </BContainer>
    </div>
  </BApp>
</template>

<style scoped>
.generate-btn {
  transition: all 0.2s;
}

.generate-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(25, 135, 84, 0.4);
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

.min-h-0 {
  min-height: 0;
}

.generator-page {
  min-height: 0;
}

.canvas-col {
  min-width: 0;
  min-height: 65dvh;
}

@media (min-width: 992px) {
  .generator-page {
    height: 100%;
    overflow: hidden;
  }

  .main-container,
  .main-row {
    height: 100%;
    min-height: 0;
    flex-wrap: nowrap;
  }

  .settings-panel {
    flex: 0 0 280px;
    width: 280px;
    height: 100%;
    overflow-y: auto;
  }

  .canvas-col {
    flex: 1 1 0%;
    width: auto;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }
}

.viewport {
  cursor: grab;
  background-color: rgb(223, 223, 223);
  touch-action: none;
}

.viewport:active {
  cursor: grabbing;
}

.priorities-offcanvas {
  height: auto !important;
  max-height: 85dvh;
}

.form-select-xs {
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
}
.student-name {
  max-width: 100%;
  display: block;
  line-height: 1.2;
  white-space: nowrap;
}
</style>
