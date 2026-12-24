<script setup>
/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import { computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import useClasses from "./composables/useClasses.js";

const route = useRoute();
const router = useRouter();
const { classes, loadClasses, saveClasses, getValidationErrors } = useClasses();

onMounted(() => {
  loadClasses();
});

const activeClass = computed(() => {
  const id = route.params.id;
  if (!id) return null;
  return classes.value.find((c) => String(c.id) === String(id));
});

const activeClassHasErrors = computed(() => {
  if (!activeClass.value) return false;
  return getValidationErrors(activeClass.value).length > 0;
});

const handleSeating = () => {
  saveClasses();
  const id = route.params.id;
  if (!activeClassHasErrors.value && id) {
    router.push(`/generate/${id}`);
  }
};

// collapse mobile navbar menu after route navigation
watch(
  () => route.fullPath,
  () => {
    const navEl = document.getElementById("navbarNav");
    if (navEl?.classList.contains("show")) {
      navEl.classList.remove("show");
    }
  }
);
</script>
<template>
  <div
    id="app"
    class="app-shell d-flex flex-column"
  >
    <nav
      class="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm flex-shrink-0 py-1"
    >
      <div class="container-fluid">
        <div class="d-flex align-items-center min-w-0">
          <router-link
            class="navbar-brand fw-bold me-1 text-truncate"
            to="/"
          >
            Генератор рассадок
          </router-link>

          <div class="border-start border-white border-opacity-25 ps-2 ms-1">
            <a
              href="https://github.com/dvprokofiev/seating-generator"
              target="_blank"
              rel="noopener noreferrer"
              class="text-white-50 text-decoration-none d-flex align-items-center"
              style="font-size: 0.7rem"
              title="Исходный код"
            >
              <i-bi-github class="me-sm-1" />
              <span class="d-none d-sm-inline">Исходный код</span>
            </a>
          </div>
        </div>

        <div class="d-flex align-items-center gap-2 ms-auto order-lg-3">
          <BButton
            v-if="activeClass && !route.path.includes('generate')"
            variant="light"
            size="sm"
            class="rounded-pill px-3 px-lg-4 fw-bold text-primary shadow-sm d-flex align-items-center"
            :disabled="activeClassHasErrors"
            @click="handleSeating"
          >
            <i-bi-magic class="me-1 me-sm-2" />
            <span>Рассадить</span>
          </BButton>

          <button
            class="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#navbarNav"
            aria-controls="navbarNav"
            aria-expanded="false"
            aria-label="Переключить меню"
          >
            <span class="navbar-toggler-icon" />
          </button>
        </div>

        <div
          id="navbarNav"
          class="collapse navbar-collapse order-lg-2"
        >
          <ul class="navbar-nav me-auto ms-lg-4 mt-2 mt-lg-0">
            <li class="nav-item">
              <router-link
                class="nav-link"
                to="/classes-list"
              >
                Мои классы
              </router-link>
            </li>
            <li
              v-if="activeClass"
              class="nav-item d-flex align-items-center text-white-50"
            >
              <span class="mx-2 d-none d-lg-inline">/</span>
              <router-link
                class="nav-link active fw-bold text-white"
                :to="{ name: 'ClassEditor', params: { id: activeClass.id } }"
              >
                {{ activeClass.name }}
              </router-link>
            </li>
          </ul>
        </div>
      </div>
    </nav>

    <main class="app-main flex-grow-1 bg-light">
      <router-view />
    </main>
  </div>
</template>

<style>
html,
body {
  min-height: 100%;
  margin: 0;
}

.app-shell {
  min-height: 100dvh;
}

.app-main {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

@media (min-width: 992px) {
  html,
  body {
    height: 100%;
    overflow: hidden;
  }

  .app-shell {
    height: 100dvh;
    overflow: hidden;
  }

  .app-main {
    overflow: hidden;
    overflow-y: auto;
  }
}
</style>
