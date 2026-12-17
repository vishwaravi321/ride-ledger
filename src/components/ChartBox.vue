<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Chart, LineController, BarController, LineElement, BarElement, PointElement,
  CategoryScale, LinearScale, Tooltip, Filler,
} from 'chart.js'

Chart.register(LineController, BarController, LineElement, BarElement, PointElement, CategoryScale, LinearScale, Tooltip, Filler)

const props = defineProps({
  type: { type: String, default: 'line' },
  labels: { type: Array, required: true },
  values: { type: Array, required: true },
  unit: { type: String, default: '' },
  average: { type: Number, default: null },
})

const canvas = ref(null)
let chart = null

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

function draw() {
  chart?.destroy()
  const accent = css('--accent')
  const muted = css('--muted')
  const grid = css('--line')
  const datasets = [
    {
      data: props.values,
      borderColor: accent,
      backgroundColor: props.type === 'bar' ? accent : accent + '22',
      fill: props.type === 'line',
      tension: 0.3,
      pointRadius: 3,
      borderRadius: 4,
    },
  ]
  if (props.average !== null) {
    datasets.push({
      type: 'line',
      data: props.values.map(() => props.average),
      borderColor: muted,
      borderDash: [5, 4],
      borderWidth: 1,
      pointRadius: 0,
      fill: false,
    })
  }
  chart = new Chart(canvas.value, {
    type: props.type,
    data: { labels: props.labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: (item) => item.datasetIndex === 0,
          callbacks: { label: (c) => `${c.formattedValue} ${props.unit}` },
        },
      },
      scales: {
        x: { ticks: { color: muted, maxRotation: 0, autoSkipPadding: 12 }, grid: { display: false } },
        y: { ticks: { color: muted }, grid: { color: grid }, beginAtZero: props.type === 'bar' },
      },
    },
  })
}

onMounted(draw)
watch(() => [props.labels, props.values, props.average], draw, { deep: true })
onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div class="chart"><canvas ref="canvas" /></div>
</template>
