<script setup>
/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { ref, computed, onMounted, nextTick } from "vue";
import { useRoute } from "vue-router";
import useClasses from "./composables/useClasses.js";
import { usePanZoom } from "./composables/usePanZoom.js";
import { trackEvent } from "./composables/useAnalytics.js";
import { exportSeatingToPDF } from "./utils/exportPdf.js";
import ClassMap from "./ClassMap.vue";

const route = useRoute();
const { classes, loadClasses, saveClasses } = useClasses();

const showModal = ref(false);
const activeSeatingData = ref(null);
const activeSeatingMeta = ref(null);
const selectedSeatingDate = ref("");
const viewportRef = ref(null);
const canvasContentRef = ref(null);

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
  initialScale: 0.7,
  minScale: 0.15,
  maxScale: 3,
  zoomStep: 0.15,
  centered: true,
});

const cls = computed(() =>
  classes.value.find((x) => String(x.id) === String(route.params.id))
);

const historyConfig = computed(() => {
  if (!cls.value) return {};
  const baseConfig = { ...cls.value.classConfig };
  if (activeSeatingMeta.value?.Rows)
    baseConfig.rows = activeSeatingMeta.value.Rows;
  if (activeSeatingMeta.value?.Columns)
    baseConfig.columns = activeSeatingMeta.value.Columns;
  return baseConfig;
});

const handleExportPDF = async (seatingId) => {
  const seatingData = cls.value?.seatings?.find((s) => s.Date === seatingId);
  if (!seatingData || !seatingData.Seating) return;

  const config = { ...cls.value.classConfig };
  if (seatingData.Rows) config.rows = seatingData.Rows;
  if (seatingData.Columns) config.columns = seatingData.Columns;

  const exported = await exportSeatingToPDF(
    cls.value.name,
    config,
    seatingData.Seating
  );
  if (exported) {
    trackEvent("seating_exported_pdf", { source: "history" });
  }
};

const handleFitView = () => {
  fitToViewport(viewportRef.value, canvasContentRef.value, 24, 1);
};

const formatFullDate = (ts) => {
  if (!ts) return { date: "—", time: "" };
  const d = new Date(ts * 1000);
  return {
    date: d.toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
  };
};

const openPreview = async (seating) => {
  activeSeatingData.value = seating.Seating || [];
  activeSeatingMeta.value = seating;
  const fd = formatFullDate(seating.Date);
  selectedSeatingDate.value = `${fd.date} в ${fd.time}`;
  showModal.value = true;
  await nextTick();
  setTimeout(handleFitView, 80);
};

const confirmDelete = (date) => {
  if (confirm("Удалить этот вариант рассадки из истории?")) {
    const classIdx = classes.value.findIndex(
      (c) => String(c.id) === String(route.params.id)
    );
    if (classIdx !== -1) {
      classes.value[classIdx].seatings = classes.value[
        classIdx
      ].seatings.filter((s) => s.Date !== date);
      saveClasses();
    }
  }
};

onMounted(loadClasses);
</script>
<template>
  <BApp>
    <div
      v-if="cls"
      class="container py-5 min-vh-100"
    >
      <div class="d-flex align-items-center justify-content-between mb-5">
        <div class="d-flex align-items-center">
          <BButton
            :to="`/`"
            variant="light"
            class="me-4 border shadow-sm hover-lift"
          >
            <i-bi-arrow-left />
          </BButton>
          <div>
            <h2 class="fw-bold mb-0 text-dark">
              Архив рассадок
            </h2>
            <p class="text-muted mb-0 small">
              {{ cls.name }} • {{ cls.students?.length }} учеников
            </p>
          </div>
        </div>
      </div>

      <div
        v-if="cls.seatings?.length"
        class="row g-4"
      >
        <div
          v-for="(seating, index) in [...cls.seatings].reverse()"
          :key="seating.Date"
          class="col-md-6 col-lg-4 fade-in-up"
          :style="{ animationDelay: index * 0.05 + 's' }"
        >
          <div class="card h-100 border-0 shadow-sm history-card">
            <div class="card-body p-4">
              <div
                class="d-flex justify-content-between align-items-start mb-3"
              >
                <div class="variant-badge">
                  Вариант №{{ cls.seatings.length - index }}
                </div>
                <BButton
                  variant="link"
                  class="p-0 text-danger opacity-50 hover-opacity-100"
                  @click="confirmDelete(seating.Date)"
                >
                  <i-bi-trash />
                </BButton>
              </div>

              <div class="mb-4">
                <div class="d-flex align-items-center text-dark fw-medium">
                  <i-bi-calendar3 class="me-2 text-primary" />
                  {{ formatFullDate(seating.Date).date }}
                </div>
                <div class="small text-muted ms-4">
                  {{ formatFullDate(seating.Date).time }}
                </div>
              </div>

              <BButton
                variant="primary"
                class="w-100 rounded-3 py-2 fw-bold d-flex align-items-center justify-content-center btn-view"
                @click="openPreview(seating)"
              >
                Посмотреть схему
                <i-bi-eye class="ms-2" />
              </BButton>
            </div>
          </div>
        </div>
      </div>

      <div
        v-else
        class="text-center py-5"
      >
        <div class="empty-state-icon mb-3">
          <i-bi-folder2-open class="display-1 text-light" />
        </div>
        <h4 class="text-muted">
          История пуста
        </h4>
        <p class="text-secondary">
          Здесь будут появляться сохраненные варианты рассадки.
        </p>
      </div>
    </div>

    <BModal
      v-model="showModal"
      size="xl"
      centered
      :hide-footer="true"
      footer-class="d-none"
      body-class="p-0 overflow-hidden"
      content-class="border-0 shadow-2xl glass-modal"
    >
      <template #modal-header>
        <div
          class="d-flex flex-wrap align-items-center justify-content-between gap-2 w-100 px-2"
        >
          <div>
            <h5 class="modal-title fw-bold mb-0">
              {{ selectedSeatingDate }}
            </h5>
            <span class="badge bg-primary-subtle text-primary small">Просмотр архива</span>
          </div>

          <div class="canvas-tools">
            <div class="btn-group bg-white p-1 rounded-3 border shadow-sm">
              <button
                class="btn btn-sm btn-light-hover rounded-2 px-3"
                @click="zoomOut"
              >
                -
              </button>
              <div
                class="d-flex align-items-center px-2 px-sm-3 fw-bold text-primary small border-start border-end"
              >
                {{ Math.round(scale * 100) }}%
              </div>
              <button
                class="btn btn-sm btn-light-hover rounded-2 px-3"
                @click="zoomIn"
              >
                +
              </button>
              <button
                class="btn btn-sm btn-light-hover rounded-2 ms-1 text-muted"
                title="Подогнать по экрану"
                @click="handleFitView"
              >
                <i-bi-arrow-counterclockwise />
              </button>
            </div>
          </div>
        </div>
      </template>

      <div class="d-flex flex-column bg-white">
        <div
          ref="viewportRef"
          class="canvas-viewport"
        >
          <div
            class="grab-surface"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerCancel"
            @wheel.prevent="onWheel"
          >
            <div
              ref="canvasContentRef"
              class="canvas-content"
              :style="canvasStyle"
            >
              <ClassMap
                v-if="activeSeatingData"
                :config="historyConfig"
                :seating="activeSeatingData"
              />
            </div>
          </div>
          <div class="canvas-hint text-nowrap">
            <i-bi-arrows-move class="me-2" />
            <span class="d-none d-md-inline">Левая клавиша мыши для перемещения • Колесо для зума</span>
            <span class="d-md-none">Тяните пальцем • Щипок для зума</span>
          </div>
        </div>

        <div
          class="px-3 px-sm-4 py-3 bg-white border-top d-flex flex-wrap gap-2 justify-content-between align-items-center"
        >
          <BButton
            variant="light"
            class="rounded-pill px-4 border"
            @click="showModal = false"
          >
            Закрыть
          </BButton>

          <BButton
            variant="primary"
            class="rounded-pill px-4 fw-bold shadow-sm"
            @click="handleExportPDF(activeSeatingMeta.Date)"
          >
            <i-bi-file-pdf class="me-2" /> Скачать PDF
          </BButton>
        </div>
      </div>
    </BModal>
  </BApp>
</template>

<style scoped>
.history-card {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  border: 1px solid rgba(0, 0, 0, 0.05) !important;
}

.history-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.1) !important;
}

.variant-badge {
  background: #eef2ff;
  color: #4f46e5;
  padding: 4px 12px;
  border-radius: 8px;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}

.btn-view {
  background: #4f46e5;
  border: none;
  transition: all 0.2s;
}

.btn-view:hover {
  background: #4338ca;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
}

.canvas-viewport {
  width: 100%;
  height: 60dvh;
  position: relative;
  overflow: hidden !important;
  background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
  background-size: 24px 24px;
  background-color: #f8fafc;
}

@media (min-width: 768px) {
  .canvas-viewport {
    height: 75vh;
  }
}

.grab-surface {
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
}

.grab-surface:active {
  cursor: grabbing;
}

.canvas-hint {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.8);
  backdrop-filter: blur(8px);
  color: white;
  padding: 8px 20px;
  border-radius: 50px;
  font-size: 0.85rem;
  pointer-events: none;
  display: flex;
  align-items: center;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
}

.fade-in-up {
  animation: fadeInUp 0.5s ease backwards;
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.hover-lift {
  transition: transform 0.2s;
}
.hover-lift:hover {
  transform: translateY(-2px);
}

.btn-light-hover:hover {
  background-color: #f1f5f9;
}
</style>
