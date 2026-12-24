<script setup>
/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import useClasses from "./composables/useClasses.js";
import { trackEvent } from "./composables/useAnalytics.js";
import Papa from "papaparse";

const route = useRoute();
const {
  classes,
  loadClasses,
  checkName,
  getValidationErrors,
  saveClasses,
} = useClasses();
const showVisualizer = ref(false);
const showBulkModal = ref(false);
const bulkStudentsText = ref("");
const currentStudent = ref(null);
const editMode = ref("");
const selection = ref({ rows: [], cols: [] });

const cls = computed(() => {
  const c = classes.value.find((x) => x.id == route.params.id);
  if (c) {
    if (!c.students) c.students = [];
    if (!c.preferences) c.preferences = [];
    if (!c.forbidden) c.forbidden = [];
    if (!c.classConfig)
      c.classConfig = { rows: 3, columns: 2, deskType: "double" };
  }
  return c;
});

const validationErrors = computed(() => {
  if (!cls.value) return [];
  return getValidationErrors(cls.value);
});

const hasValidationErrors = computed(() => validationErrors.value.length > 0);

const handleSave = () => {
  if (hasValidationErrors.value) return false;
  saveClasses();
  showSuccessToast.value = true;
  return true;
};

const addStudent = () => {
  cls.value.students.push({
    id: Date.now() + Math.floor(Math.random() * 1000),
    name: "",
    preferredRows: "",
    preferredColumns: "",
    medicalPreferredRow: "",
    medicalPreferredColumn: "",
  });
};

// addBulkStudents parses non-empty lines from `bulkStudentsText` and appends students
const addBulkStudents = () => {
  if (!cls.value) return;
  const names = bulkStudentsText.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (names.length === 0) return;

  const baseId = Date.now();
  names.forEach((name, idx) => {
    cls.value.students.push({
      id: baseId + idx,
      name,
      preferredRows: "",
      preferredColumns: "",
      medicalPreferredRow: "",
      medicalPreferredColumn: "",
    });
  });

  bulkStudentsText.value = "";
  showBulkModal.value = false;
  saveClasses();
  trackEvent("students_bulk_added", { count: names.length });
};

const openVisualizer = (student, mode) => {
  currentStudent.value = student;
  editMode.value = mode;
  selection.value.rows = [];
  selection.value.cols = [];

  const rVal =
    mode === "prefs" ? student.preferredRows : student.medicalPreferredRow;
  const cVal =
    mode === "prefs"
      ? student.preferredColumns
      : student.medicalPreferredColumn;

  if (rVal) {
    rVal.split(",").forEach((r) => {
      const num = parseInt(r.trim());
      if (!isNaN(num)) selection.value.rows.push(num);
    });
  }
  if (cVal) {
    cVal.split(",").forEach((c) => {
      const num = parseInt(c.trim());
      if (!isNaN(num)) selection.value.cols.push(num);
    });
  }
  showVisualizer.value = true;
};

const getSeatIndices = (colNum) => {
  if (cls.value.classConfig.deskType === "double") {
    return [colNum * 2 - 1, colNum * 2];
  }
  return [colNum];
};

const isColSelected = (colNum) => {
  const indices = getSeatIndices(colNum);
  return indices.every((idx) => selection.value.cols.includes(idx));
};

const toggleCol = (colNum) => {
  const indices = getSeatIndices(colNum);
  const alreadySelected = isColSelected(colNum);

  if (alreadySelected) {
    selection.value.cols = selection.value.cols.filter(
      (id) => !indices.includes(id)
    );
  } else {
    indices.forEach((idx) => {
      if (!selection.value.cols.includes(idx)) {
        selection.value.cols.push(idx);
      }
    });
  }
};

const toggleRow = (rowNum) => {
  const idx = selection.value.rows.indexOf(rowNum);
  if (idx > -1) {
    selection.value.rows.splice(idx, 1);
  } else {
    selection.value.rows.push(rowNum);
  }
};

const saveVisualSelection = () => {
  if (!currentStudent.value) return;
  const rRes = selection.value.rows.sort((a, b) => a - b).join(", ");
  const cRes = selection.value.cols.sort((a, b) => a - b).join(", ");

  if (editMode.value === "prefs") {
    currentStudent.value.preferredRows = rRes;
    currentStudent.value.preferredColumns = cRes;
  } else {
    currentStudent.value.medicalPreferredRow = rRes;
    currentStudent.value.medicalPreferredColumn = cRes;
  }
};
const exportToCSV = () => {
  const configHeader = `CONFIG;${cls.value.name};${cls.value.classConfig.rows};${cls.value.classConfig.columns};${cls.value.classConfig.deskType}`;
  const data = cls.value.students.map((s) => {
    const friendPair = cls.value.preferences.find((p) => p.includes(s.name));
    const friendName = friendPair
      ? friendPair.find((name) => name !== s.name)
      : "";

    const enemyPair = cls.value.forbidden?.find((p) => p.includes(s.name));
    const enemyName = enemyPair
      ? enemyPair.find((name) => name !== s.name)
      : "";

    return {
      Имя: s.name,
      Парты: s.preferredRows,
      Ряды: s.preferredColumns,
      Мед_Парты: s.medicalPreferredRow,
      Мед_Ряды: s.medicalPreferredColumn,
      Дружит_с: friendName,
      Враждует_с: enemyName,
    };
  });

  const csvData = Papa.unparse(data);

  const finalContent = configHeader + "\n" + csvData;

  const blob = new Blob(["\ufeff" + finalContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${cls.value.name}.csv`);
  link.click();
};
const showSuccessToast = ref(false);
const showErrorsModal = ref(false);
onMounted(() => loadClasses());
</script>
<template>
  <div
    class="toast-container position-fixed top-0 end-0 p-3"
    style="z-index: 2000"
  >
    <BToast
      v-model="showSuccessToast"
      variant="success"
      :delay="2000"
    >
      <div class="d-flex align-items-center">
        <i-bi-check-circle-fill />
        Класс успешно сохранён!
      </div>
    </BToast>
  </div>
  <div
    v-if="cls"
    class="p-2 p-sm-3 p-md-4"
  >
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 mb-md-4">
      <div class="d-flex flex-wrap align-items-center gap-2 gap-sm-3 min-w-0">
        <BButton
          variant="outline-secondary"
          size="sm"
          @click="$router.back()"
        >
          &larr;
        </BButton>
        <h2 class="h4 h-md-2 m-0 text-truncate">
          {{ cls.name }}
        </h2>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <BButton
          v-if="hasValidationErrors"
          variant="danger"
          size="sm"
          class="d-flex align-items-center gap-1"
          @click="showErrorsModal = true"
        >
          <i-bi-exclamation-triangle-fill />
          <span>Ошибки ({{ validationErrors.length }})</span>
        </BButton>
        <BButton
          variant="outline-primary"
          size="sm"
          :disabled="hasValidationErrors"
          @click="handleSave"
        >
          Сохранить класс
        </BButton>
      </div>
    </div>

    <BTabs content-class="mt-3">
      <BTab
        title="Ученики"
        class="p-2 p-sm-3 p-md-4 bg-light"
      >
        <div class="d-flex flex-column flex-sm-row justify-content-between align-items-start align-items-sm-center gap-2 mb-3 mb-md-4">
          <div>
            <h5 class="fw-bold mb-1">
              Список класса
            </h5>
            <div class="text-muted small">
              Всего учеников: {{ cls.students.length }}
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <BButton
              variant="outline-primary"
              size="sm"
              @click="showBulkModal = true"
            >
              <i-bi-list-ul class="me-1" /> Добавить списком
            </BButton>
            <BButton
              variant="outline-success"
              size="sm"
              @click="exportToCSV"
            >
              <i-bi-download class="me-1" /> Экспорт CSV
            </BButton>
          </div>
        </div>
        <div
          v-if="!cls.students?.length"
          class="text-center py-5 text-muted px-2"
        >
          <div class="display-1 text-muted opacity-25 mb-3">
            <i-bi-people />
          </div>
          <p>В классе пока никого нет.</p>
          <div class="d-flex flex-wrap justify-content-center gap-2">
            <BButton
              variant="primary"
              size="sm"
              @click="showBulkModal = true"
            >
              <i-bi-list-ul class="me-1" /> Добавить списком
            </BButton>
            <BButton
              variant="outline-primary"
              size="sm"
              @click="addStudent"
            >
              Добавить по одному
            </BButton>
          </div>
        </div>

        <div
          v-else
          class="d-flex flex-column gap-3 students-scroll-list"
        >
          <div
            v-for="(student, index) in cls.students"
            :key="student.id || index"
            class="bg-white rounded-3 shadow-sm border p-3 d-flex flex-column flex-lg-row align-items-stretch align-items-lg-center gap-3 position-relative group-hover-action"
            style="transition: transform 0.2s"
          >
            <div class="d-flex align-items-center gap-2 flex-lg-grow-1 min-w-0">
              <div
                class="text-muted fw-bold opacity-25 small flex-shrink-0"
                style="min-width: 22px"
              >
                {{ index + 1 }}
              </div>

              <div class="flex-grow-1 min-w-0">
                <label class="small text-muted mb-1 d-block">Имя</label>
                <BFormInput
                  v-model="student.name"
                  class="border-0 bg-light fw-bold text-dark px-3 py-2"
                  placeholder="Введите имя..."
                />
              </div>

              <BButton
                variant="outline-secondary"
                size="sm"
                class="border-0 text-muted hover-danger d-lg-none flex-shrink-0 align-self-end mb-1"
                title="Удалить ученика"
                @click="cls.students.splice(index, 1)"
              >
                <i-bi-trash />
              </BButton>
            </div>

            <div class="d-flex flex-column flex-sm-row gap-2 flex-lg-grow-1 min-w-0">
              <div class="bg-primary-subtle rounded p-2 d-flex gap-2 align-items-center flex-fill min-w-0">
                <div class="d-flex flex-column flex-fill min-w-0">
                  <label class="tiny-label text-primary fw-bold mb-1">Парты</label>
                  <BFormInput
                    v-model="student.preferredRows"
                    size="sm"
                    class="border-primary-subtle bg-white text-center"
                    placeholder="Любая"
                  />
                </div>
                <div class="d-flex flex-column flex-fill min-w-0">
                  <label class="tiny-label text-primary fw-bold mb-1">Ряды</label>
                  <BFormInput
                    v-model="student.preferredColumns"
                    size="sm"
                    class="border-primary-subtle bg-white text-center"
                    placeholder="Любой"
                  />
                </div>
                <BButton
                  variant="white"
                  size="sm"
                  class="text-primary border-0 rounded-circle shadow-sm flex-shrink-0"
                  style="width: 34px; height: 34px"
                  title="Выбрать на схеме"
                  @click="openVisualizer(student, 'prefs')"
                >
                  <i-bi-map-fill />
                </BButton>
              </div>

              <div class="bg-danger-subtle rounded p-2 d-flex gap-2 align-items-center flex-fill min-w-0">
                <div class="d-flex flex-column flex-fill min-w-0">
                  <label class="tiny-label text-danger fw-bold mb-1">Мед. парты</label>
                  <BFormInput
                    v-model="student.medicalPreferredRow"
                    size="sm"
                    class="border-danger-subtle bg-white text-center"
                    placeholder="-"
                  />
                </div>
                <div class="d-flex flex-column flex-fill min-w-0">
                  <label class="tiny-label text-danger fw-bold mb-1">Мед. ряды</label>
                  <BFormInput
                    v-model="student.medicalPreferredColumn"
                    size="sm"
                    class="border-danger-subtle bg-white text-center"
                    placeholder="-"
                  />
                </div>
                <BButton
                  variant="white"
                  size="sm"
                  class="text-danger border-0 rounded-circle shadow-sm flex-shrink-0"
                  style="width: 34px; height: 34px"
                  title="Выбрать на схеме"
                  @click="openVisualizer(student, 'medical')"
                >
                  <i-bi-heart-pulse-fill />
                </BButton>
              </div>
            </div>

            <div class="d-none d-lg-block flex-shrink-0">
              <BButton
                variant="outline-secondary"
                size="sm"
                class="border-0 text-muted hover-danger"
                title="Удалить ученика"
                @click="cls.students.splice(index, 1)"
              >
                <i-bi-trash />
              </BButton>
            </div>
          </div>
        </div>

        <div
          v-if="cls.students.length > 0"
          class="d-flex flex-wrap justify-content-center gap-2 mt-4"
        >
          <BButton
            variant="outline-primary"
            class="rounded-pill px-4"
            @click="addStudent"
          >
            <i-bi-person-plus-fill /> Добавить
          </BButton>
          <BButton
            variant="outline-secondary"
            class="rounded-pill px-4"
            @click="showBulkModal = true"
          >
            <i-bi-list-ul class="me-1" /> Списком
          </BButton>
        </div>
      </BTab>

      <BTab
        title="Предпочтения"
        class="p-2 p-sm-3 p-md-4"
      >
        <datalist id="students-list">
          <option
            v-for="s in cls.students"
            :key="s.id"
            :value="s.name"
          />
        </datalist>

        <div class="row g-4 g-md-5">
          <div class="col-md-6">
            <div
              class="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2"
            >
              <h6 class="text-success fw-bold m-0">
                <i class="bi bi-heart-fill me-2" />Вместе
              </h6>
              <BBadge
                variant="success"
                pill
              >
                {{
                  cls.preferences.length
                }}
              </BBadge>
            </div>

            <div class="d-flex flex-column gap-2">
              <div
                v-for="(p, i) in cls.preferences"
                :key="'p' + i"
                class="d-flex align-items-center gap-1 gap-sm-2 bg-light rounded p-2 border-start border-4 border-success position-relative group"
              >
                <BFormInput
                  v-model="p[0]"
                  :state="checkName(p[0], cls)"
                  list="students-list"
                  autocomplete="off"
                  placeholder="Кто"
                  class="border-0 bg-transparent shadow-none min-w-0 flex-fill"
                />

                <span class="text-success fw-bold small flex-shrink-0">+</span>

                <BFormInput
                  v-model="p[1]"
                  :state="checkName(p[1], cls)"
                  list="students-list"
                  autocomplete="off"
                  placeholder="С кем"
                  class="border-0 bg-transparent shadow-none min-w-0 flex-fill"
                />

                <BButton
                  variant="link"
                  class="text-secondary p-0 px-2 flex-shrink-0"
                  title="Удалить"
                  @click="cls.preferences.splice(i, 1)"
                >
                  <i-bi-trash />
                </BButton>
              </div>

              <BButton
                variant="outline-success"
                size="sm"
                class="mt-2 border-dashed opacity-75"
                @click="cls.preferences.push(['', ''])"
              >
                + Добавить пару
              </BButton>
            </div>
          </div>

          <div class="col-md-6">
            <div
              class="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2"
            >
              <h6 class="text-danger fw-bold m-0">
                <i class="bi bi-slash-circle-fill me-2" />Раздельно
              </h6>
              <BBadge
                variant="danger"
                pill
              >
                {{
                  cls.forbidden?.length || 0
                }}
              </BBadge>
            </div>

            <div class="d-flex flex-column gap-2">
              <div
                v-for="(f, i) in cls.forbidden"
                :key="'f' + i"
                class="d-flex align-items-center gap-1 gap-sm-2 bg-light rounded p-2 border-start border-4 border-danger position-relative group"
              >
                <BFormInput
                  v-model="f[0]"
                  :state="checkName(f[0], cls)"
                  list="students-list"
                  autocomplete="off"
                  placeholder="Кто"
                  class="border-0 bg-transparent shadow-none min-w-0 flex-fill"
                />

                <span class="text-danger fw-bold small flex-shrink-0">/</span>

                <BFormInput
                  v-model="f[1]"
                  :state="checkName(f[1], cls)"
                  list="students-list"
                  autocomplete="off"
                  placeholder="С кем"
                  class="border-0 bg-transparent shadow-none min-w-0 flex-fill"
                />

                <BButton
                  variant="link"
                  class="text-secondary p-0 px-2 flex-shrink-0"
                  title="Удалить"
                  @click="cls.forbidden.splice(i, 1)"
                >
                  <i-bi-trash />
                </BButton>
              </div>

              <BButton
                variant="outline-danger"
                size="sm"
                class="mt-2 border-dashed opacity-75"
                @click="(cls.forbidden || (cls.forbidden = [])).push(['', ''])"
              >
                + Добавить запрет
              </BButton>
            </div>
          </div>
        </div>
      </BTab>

      <BTab
        title="Настройки"
        class="p-2 p-sm-3 p-md-4"
      >
        <div class="row justify-content-center">
          <div class="col-md-8 col-lg-6">
            <div class="mb-5">
              <h6 class="text-muted text-uppercase small fw-bold mb-3 ls-1">
                Основная информация
              </h6>
              <div
                class="bg-light p-4 rounded-3 border-start border-4 border-primary shadow-sm"
              >
                <BFormGroup
                  label="Название класса"
                  label-class="fw-bold text-dark small mb-1"
                >
                  <BFormInput
                    v-model="cls.name"
                    size="lg"
                    placeholder="Например: 10 'В'"
                    class="border-0 bg-white shadow-none fw-bold text-primary"
                  />
                </BFormGroup>
              </div>
            </div>
            <div>
              <h6 class="text-muted text-uppercase small fw-bold mb-3 ls-1">
                Геометрия кабинета
              </h6>
              <div class="bg-white p-4 rounded-3 border shadow-sm">
                <div class="row g-4">
                  <div class="col-6">
                    <label class="d-block small text-muted mb-2">Ряды</label>
                    <div class="d-flex align-items-center gap-3">
                      <div
                        class="bg-light rounded-circle p-2 text-primary d-flex align-items-center justify-content-center"
                        style="width: 40px; height: 40px"
                      >
                        <i-bi-grid />
                      </div>
                      <BFormInput
                        v-model.number="cls.classConfig.columns"
                        type="number"
                        min="1"
                        class="form-control-lg border-0 bg-light fw-bold"
                        style="max-width: 80px; text-align: center"
                      />
                    </div>
                  </div>
                  <div class="col-6">
                    <label class="d-block small text-muted mb-2">Парт в ряду</label>
                    <div class="d-flex align-items-center gap-3">
                      <div
                        class="bg-light rounded-circle p-2 text-primary d-flex align-items-center justify-content-center"
                        style="width: 40px; height: 40px"
                      >
                        <i-bi-distribute-vertical />
                      </div>
                      <BFormInput
                        v-model.number="cls.classConfig.rows"
                        type="number"
                        min="1"
                        class="form-control-lg border-0 bg-light fw-bold"
                        style="max-width: 80px; text-align: center"
                      />
                    </div>
                  </div>

                  <div class="col-12">
                    <hr class="text-muted opacity-25 my-2">
                  </div>
                  <div class="col-12">
                    <label class="d-block small text-muted mb-2">Тип рассадки</label>
                    <div class="d-flex flex-column flex-sm-row gap-3">
                      <div
                        class="flex-fill border rounded p-3 cursor-pointer position-relative overflow-hidden"
                        :class="
                          cls.classConfig.deskType === 'double'
                            ? 'border-primary bg-primary-subtle'
                            : 'bg-light border-light'
                        "
                        style="cursor: pointer; transition: all 0.2s"
                        @click="cls.classConfig.deskType = 'double'"
                      >
                        <div class="d-flex align-items-center gap-2 mb-1">
                          <i
                            class="bi bi-people-fill"
                            :class="
                              cls.classConfig.deskType === 'double'
                                ? 'text-primary'
                                : 'text-muted'
                            "
                          />
                          <span
                            class="fw-bold small"
                            :class="
                              cls.classConfig.deskType === 'double'
                                ? 'text-dark'
                                : 'text-muted'
                            "
                          >Двойные</span>
                        </div>
                        <div
                          class="small text-muted"
                          style="font-size: 0.75rem"
                        >
                          По 2 ученика за партой
                        </div>
                      </div>
                      <div
                        class="flex-fill border rounded p-3 cursor-pointer position-relative overflow-hidden"
                        :class="
                          cls.classConfig.deskType === 'single'
                            ? 'border-primary bg-primary-subtle'
                            : 'bg-light border-light'
                        "
                        style="cursor: pointer; transition: all 0.2s"
                        @click="cls.classConfig.deskType = 'single'"
                      >
                        <div class="d-flex align-items-center gap-2 mb-1">
                          <i
                            class="bi bi-person-fill"
                            :class="
                              cls.classConfig.deskType === 'single'
                                ? 'text-primary'
                                : 'text-muted'
                            "
                          />
                          <span
                            class="fw-bold small"
                            :class="
                              cls.classConfig.deskType === 'single'
                                ? 'text-dark'
                                : 'text-muted'
                            "
                          >Одинарные</span>
                        </div>
                        <div
                          class="small text-muted"
                          style="font-size: 0.75rem"
                        >
                          По 1 ученику за партой
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </BTab>
    </BTabs>

    <BModal
      v-model="showVisualizer"
      title="Выбор мест"
      size="lg"
      centered
      ok-title="Сохранить"
      cancel-title="Отмена"
      @ok="saveVisualSelection"
    >
      <div class="d-flex flex-column align-items-center">
        <div class="w-100 d-flex justify-content-center mb-4">
          <div
            class="bg-dark text-white rounded px-5 py-2 small fw-bold shadow-sm text-center"
            style="min-width: 140px"
          >
            ДОСКА
          </div>
        </div>

        <div class="d-flex gap-3 mb-4 small text-muted">
          <div class="d-flex align-items-center gap-1">
            <div
              class="border rounded bg-success"
              style="width: 16px; height: 16px"
            />
            Ряд
          </div>
          <div class="d-flex align-items-center gap-1">
            <div
              class="border rounded bg-primary"
              style="width: 16px; height: 16px"
            />
            Парта
          </div>
        </div>

        <div class="w-100 overflow-x-auto pb-2 text-center">
          <div
            class="d-inline-flex justify-content-center gap-4 p-3 p-sm-4 ps-5 bg-light rounded border"
          >
            <div
              v-for="colNum in cls.classConfig.columns"
              :key="colNum"
              class="d-flex flex-column align-items-center gap-3"
            >
              <button
                class="btn btn-sm fw-bold border-0 mb-2 text-nowrap"
                :class="isColSelected(colNum) ? 'text-success' : 'text-muted'"
                @click="toggleCol(colNum)"
              >
                Ряд {{ colNum }}
              </button>

              <div
                v-for="rowNum in cls.classConfig.rows"
                :key="rowNum"
                class="d-flex gap-2 align-items-center position-relative"
              >
                <div
                  v-if="colNum === 1"
                  class="text-muted small position-absolute"
                  style="
                    right: 100%;
                    margin-right: 12px;
                    font-size: 11px;
                    white-space: nowrap;
                  "
                >
                  {{ rowNum }}
                </div>

                <div
                  class="d-flex gap-1 p-1 border rounded bg-white shadow-sm"
                  :class="{
                    'border-success bg-success-subtle': isColSelected(colNum),
                    'border-primary': selection.rows.includes(rowNum),
                  }"
                  style="cursor: pointer"
                  @click="toggleRow(rowNum)"
                >
                  <div
                    v-for="seatIndex in getSeatIndices(colNum)"
                    :key="seatIndex"
                    class="d-flex align-items-center justify-content-center border rounded-1"
                    :class="
                      selection.rows.includes(rowNum) ||
                        selection.cols.includes(seatIndex)
                        ? 'bg-primary border-primary text-white'
                        : 'bg-light border-light-subtle text-muted'
                    "
                    style="width: 30px; height: 30px; font-size: 12px"
                  >
                    <i-bi-check-lg
                      v-if="
                        selection.rows.includes(rowNum) ||
                          selection.cols.includes(seatIndex)
                      "
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </BModal>
    <BModal
      v-model="showBulkModal"
      title="Добавить учеников списком"
      centered
      ok-title="Добавить"
      cancel-title="Отмена"
      @ok="addBulkStudents"
    >
      <label class="form-label small text-muted">
        Вставьте имена и фамилии — по одному ученику на строку
      </label>
      <BFormTextarea
        v-model="bulkStudentsText"
        rows="8"
        placeholder="Иванов Алексей&#10;Петрова Мария&#10;Сидоров Дмитрий"
      />
    </BModal>
    <BModal
      v-model="showErrorsModal"
      title="Ошибки валидации"
      ok-only
      ok-title="Понятно"
    >
      <div
        v-if="validationErrors.length"
        class="alert alert-danger"
      >
        <ul class="mb-0">
          <li
            v-for="(err, index) in validationErrors"
            :key="index"
          >
            {{ err }}
          </li>
        </ul>
      </div>
      <p
        v-else
        class="text-success"
      >
        Ошибок не обнаружено.
      </p>
    </BModal>
  </div>
</template>

<style scoped>
.tiny-label {
  font-size: 0.7rem;
}

.min-w-0 {
  min-width: 0;
}

@media (min-width: 992px) {
  .students-scroll-list {
    max-height: 60vh;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(0, 0, 0, 0.2) transparent;
  }
}
</style>
