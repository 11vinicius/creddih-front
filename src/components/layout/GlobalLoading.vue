<template>
  <Transition
    enter-active-class="transition-opacity duration-200 ease-out"
    leave-active-class="transition-opacity duration-200 ease-in"
    enter-from-class="opacity-0"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isLoading"
      class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
      aria-label="Carregando"
    >
      <div
        class="relative flex min-w-[260px] flex-col items-center justify-center gap-4 rounded-3xl"
      >
        <div class="relative flex h-44 w-44 items-center justify-center">
          <span
            class="absolute h-36 w-36 animate-ping"
            style="animation-duration: 2s;"
          />
          <span
            class="absolute h-28 w-28 rounded-full bg-blue-500/15 p-24 pulse-ring"
          />
          <img
            src="/images/logo/logo-icon.webp"
            alt="Logo"
            class="relative z-10 h-44 w-44 rounded-2xl object-contain logo-pulse"
          />
        </div>

        <p class="flex items-center gap-1 text-2xl font-bold tracking-wide">
          <span
            class="bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-700 bg-clip-text text-transparent"
          >
            Carregando
          </span>
          <span class="inline-flex text-blue-600">
            <span class="loading-dot">.</span>
            <span class="loading-dot" style="animation-delay: 0.2s;">.</span>
            <span class="loading-dot" style="animation-delay: 0.4s;">.</span>
          </span>
        </p>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { AUTH_LOADING_EVENT } from '@/services/api' // ajuste o caminho se necessário

const isLoading = ref(false)

function handleLoadingEvent(event: Event) {
  const customEvent = event as CustomEvent<{ active: boolean }>
  isLoading.value = Boolean(customEvent.detail?.active)
}

onMounted(() => {
  window.addEventListener(AUTH_LOADING_EVENT, handleLoadingEvent)
})

onUnmounted(() => {
  window.removeEventListener(AUTH_LOADING_EVENT, handleLoadingEvent)
})
</script>

<style scoped>
@keyframes logoPulse {
  0%, 100% {
    transform: scale(0.94);
    opacity: 0.88;
  }
  50% {
    transform: scale(1.06);
    opacity: 1;
  }
}

@keyframes ringPulse {
  0%, 100% {
    transform: scale(0.9);
    opacity: 0.35;
  }
  50% {
    transform: scale(1.12);
    opacity: 0.75;
  }
}

@keyframes dotBounce {
  0%, 80%, 100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  40% {
    transform: translateY(-4px);
    opacity: 1;
  }
}

.logo-pulse {
  animation: logoPulse 1.4s ease-in-out infinite;
}

.pulse-ring {
  animation: ringPulse 1.4s ease-in-out infinite;
}

.loading-dot {
  animation: dotBounce 1.2s ease-in-out infinite;
}
</style>