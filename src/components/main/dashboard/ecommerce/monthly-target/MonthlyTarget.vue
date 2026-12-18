
<script setup lang="ts">
import { computed } from 'vue'
import type { ApexOptions } from 'apexcharts'
import VueApexCharts from 'vue3-apexcharts'
import { useTheme } from '@/composables/useTheme'
import CardHeader from './CardHeader.vue'
import MonthlyStats from './MonthlyStats.vue'

const { isDarkMode } = useTheme()

const series = [75.55]

const options = computed<ApexOptions>(() => ({
  colors: ['#9CB9FF'],
  chart: {
    fontFamily: 'Outfit, sans-serif',
    type: 'radialBar',
    height: 330,
    sparkline: {
      enabled: true,
    },
  },
  plotOptions: {
    radialBar: {
      startAngle: -90,
      endAngle: 90,
      hollow: {
        size: '80%',
      },
      track: {
        background: isDarkMode.value ? '#1E2640' : '#E4E7EC',
        strokeWidth: '100%',
        margin: 5,
      },
      dataLabels: {
        name: {
          show: false,
        },
        value: {
          fontSize: '36px',
          fontWeight: '600',
          offsetY: -35,
          color: isDarkMode.value ? '#FFFFFF' : '#1D2939',
          formatter: function (val: number) {
            return val.toFixed(2).replace('.', ',') + '%'
          },
        },
      },
    },
  },
  fill: {
    type: 'gradient',
    gradient: {
      shade: 'light',
      type: 'horizontal',
      shadeIntensity: 0.5,
      gradientToColors: ['#465FFF'],
      inverseColors: false,
      opacityFrom: 1,
      opacityTo: 1,
      stops: [0, 100],
      colorStops: [
        {
          offset: 0,
          color: '#9CB9FF',
          opacity: 1,
        },
        {
          offset: 100,
          color: '#465FFF',
          opacity: 1,
        },
      ],
    },
  },
  stroke: {
    lineCap: 'round',
  },
  labels: ['Progresso'],
}))

</script>

<template>
  <div
    class="flex h-full flex-col justify-between rounded-2xl border border-gray-200 bg-gray-100 dark:border-gray-800 dark:bg-white/3"
  >
    <div
      class="shadow-default flex flex-1 flex-col justify-between rounded-2xl bg-white px-5 pt-5 pb-5 sm:px-6 sm:pt-6 sm:pb-11"
    >
      <CardHeader />

      <div>
        <div class="relative flex flex-col justify-center items-center">
          <div id="chartDarkStyle" class="max-h-45 flex overflow-hidden">
            <VueApexCharts
              type="radialBar"
              :height="330"
              :options="options"
              :series="series"
            />
          </div>
            <h1>Porcentagem para Bater a Meta</h1>
        </div>
      </div>
    </div>

    <MonthlyStats />
  </div>
</template>
