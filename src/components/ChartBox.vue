<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Legend, Chart, LineController, BarController, DoughnutController, LineElement, BarElement, PointElement, ArcElement,
  CategoryScale, LinearScale, Tooltip, Filler,
} from 'chart.js'

Chart.register(
  Legend, LineController, BarController, DoughnutController, LineElement, BarElement, PointElement, ArcElement,
  CategoryScale, LinearScale, Tooltip, Filler,
)

const props = defineProps({
  type: { type: String, default: 'line' }, // line | bar | doughnut
  labels: { type: Array, required: true },
  values: { type: Array, required: true },
  unit: { type: String, default: '' },
  average: { type: Number, default: null },
  // Stacked bars or stacked areas: [{ label, values, color }] instead of `values`.
  series: { type: Array, default: null },
  // Doughnut slice colours: CSS variable names, one per label.
  colors: { type: Array, default: null },
  height: { type: Number, default: 200 },
})

const canvas = ref(null)
let chart = null

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const inr = (n) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)
const fmt = (v) => (props.unit === '₹' ? `₹${inr(v)}` : `${v} ${props.unit}`)

function draw() {
  chart?.destroy()
  const accent = css('--accent')
  const muted = css('--muted')
  const grid = css('--line')

  if (props.type === 'doughnut') {
    const total = props.values.reduce((t, v) => t + v, 0)
    chart = new Chart(canvas.value, {
      type: 'doughnut',
      data: {
        labels: props.labels,
        datasets: [{ data: props.values, backgroundColor: props.colors.map(css), borderColor: css('--surface'), borderWidth: 2 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, cutout: '62%',
        plugins: {
          legend: { position: 'right', labels: { color: muted, boxWidth: 12 } },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${fmt(c.raw)} (${Math.round((c.raw / total) * 100)}%)` } },
        },
      },
    })
    return
  }

  const area = props.series && props.type === 'line'
  const datasets = props.series
    ? props.series.map((s, i) => ({
        label: s.label,
        data: s.values,
        backgroundColor: area ? css(s.color) + '55' : css(s.color),
        borderColor: css(s.color),
        borderWidth: area ? 2 : 0,
        borderRadius: 4,
        fill: area ? (i === 0 ? 'origin' : '-1') : undefined,
        pointRadius: 0,
        tension: 0.2,
        stack: 'a',
      }))
    : [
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
      interaction: area ? { mode: 'index', intersect: false } : undefined,
      plugins: {
        legend: { display: !!props.series, labels: { color: muted, boxWidth: 12 } },
        tooltip: {
          filter: (item) => !!props.series || item.datasetIndex === 0,
          callbacks: { label: (c) => `${props.series ? c.dataset.label + ': ' : ''}${fmt(c.raw)}` },
        },
      },
      scales: {
        x: { stacked: !!props.series, ticks: { color: muted, maxRotation: 0, autoSkipPadding: 12 }, grid: { display: false } },
        y: {
          stacked: !!props.series,
          ticks: { color: muted, callback: (v) => (props.unit === '₹' ? '₹' + inr(v) : v) },
          grid: { color: grid },
          beginAtZero: props.type === 'bar' || area,
        },
      },
    },
  })
}

onMounted(draw)
watch(() => [props.labels, props.values, props.average, props.series, props.colors], draw, { deep: true })
onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div class="chart" :style="{ height: height + 'px' }"><canvas ref="canvas" /></div>
</template>
