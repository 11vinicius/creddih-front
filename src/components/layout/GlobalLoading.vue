<template>
  <Transition
    enter-active-class="transition-opacity duration-200 ease-out"
    leave-active-class="transition-opacity duration-200 ease-in"
    enter-from-class="opacity-0"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isLoading"
      :data-theme="theme"
      :data-dark="isDarkMode ? 'true' : 'false'"
      class="fixed inset-0 z-[9999] flex items-center justify-center backdrop-blur-[2px]"
      :class="isDarkMode ? 'bg-slate-950/65' : 'bg-black/40'"
      role="status"
      aria-live="polite"
      aria-label="Carregando"
    >
      <div class="relative flex h-64 w-64 items-center justify-center">
        <!-- Halo suave ao redor -->
        <span
          class="pulse-ring absolute h-56 w-56 rounded-full"
          :class="isDarkMode ? 'bg-cyan-400/15' : 'bg-blue-500/15'"
        />

        <!-- Circular indicator com borda circular (rounded-full + SVG) -->
        <div
          class="relative flex h-60 w-60 items-center justify-center rounded-full border p-1.5"
          :class="
            isDarkMode
              ? 'border-cyan-400/30 shadow-[0_0_0_1px_rgba(34,184,207,0.18)]'
              : 'border-blue-400/25 shadow-[0_0_0_1px_rgba(59,130,246,0.12)]'
          "
        >
          <svg
            class="circular-spinner h-full w-full rounded-full"
            :class="isDarkMode ? 'text-cyan-400' : 'text-blue-500'"
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              stroke="currentColor"
              :stroke-opacity="isDarkMode ? '0.25' : '0.2'"
              stroke-width="6"
            />
            <circle
              cx="60"
              cy="60"
              r="52"
              stroke="url(#loadingGradient)"
              stroke-width="6"
              stroke-linecap="round"
              stroke-dasharray="190 327"
            />
            <defs>
              <linearGradient id="loadingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#2563eb" />
                <stop offset="50%" stop-color="#22b8cf" />
                <stop offset="100%" stop-color="#3b82f6" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <!-- Logo centralizada dentro do anel -->
        <div
          class="logo-pulse absolute z-10 flex h-40 w-40 items-center justify-center rounded-full p-3.5 shadow-md"
          :class="
            isDarkMode
              ? 'bg-slate-900/85 ring-1 ring-white/10'
              : 'bg-white/70 ring-1 ring-slate-900/5'
          "
        >
          <img
            src="/images/logo/logo-icon.webp"
            alt="Logo"
            class="h-full w-full rounded-full object-contain"
          />
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useTheme } from '@/composables/useTheme' // ajusta o caminho para o teu composable
import { AUTH_LOADING_EVENT } from '@/services/api' // ajusta o caminho se necessário

const { theme, isDarkMode } = useTheme()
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
@keyframes circularSpin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

@keyframes logoPulse {
  0%, 100% {
    transform: scale(0.96);
  }
  50% {
    transform: scale(1.04);
  }
}

@keyframes ringPulse {
  0%, 100% {
    transform: scale(0.92);
    opacity: 0.35;
  }
  50% {
    transform: scale(1.08);
    opacity: 0.7;
  }
}

.circular-spinner {
  animation: circularSpin 1.1s linear infinite;
}

.logo-pulse {
  animation: logoPulse 1.6s ease-in-out infinite;
}

.pulse-ring {
  animation: ringPulse 1.6s ease-in-out infinite;
}
</style>