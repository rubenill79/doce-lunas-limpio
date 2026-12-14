<script setup lang="ts">
import { useJourneyStore } from '@/stores/journey'
import type { JourneyOption } from '@/stores/journey'

const journey = useJourneyStore()

const label = (option: JourneyOption): string =>
  option.isOutbound ? `Viajar a ${option.to.name} en tren` : `Volver a ${option.to.name} en tren`
</script>

<template>
  <!-- Durante el viaje: progreso y botón para saltarlo -->
  <section v-if="journey.status === 'travelling'" class="bar" role="status" aria-live="polite" data-testid="journey-bar">
    <div class="progress" aria-hidden="true"><span :style="{ width: `${journey.progress * 100}%` }" /></div>
    <button type="button" class="skip" @click="journey.skip()">Saltar viaje</button>
  </section>

  <!-- Al tocar el edificio de una estación -->
  <section v-else-if="journey.activeStation" class="card" data-testid="station-prompt">
    <header>
      <div>
        <small>Estación</small>
        <h2>{{ journey.activeStation.name }}</h2>
      </div>
      <button type="button" class="close" aria-label="Cerrar" @click="journey.closeStation()">×</button>
    </header>

    <button
      v-for="option in journey.options"
      :key="option.journey.id + option.to.id"
      type="button"
      class="travel"
      @click="journey.start(option)"
    >
      {{ label(option) }}
    </button>
    <p v-if="!journey.options.length" class="hint">Todavía no hay viajes desde aquí.</p>
  </section>
</template>

<style scoped>
/* La posición la da el contenedor común de la parte inferior (App.vue) */
.card,
.bar {
  width: min(22rem, 100%);
  padding: 0.9rem 1rem;
  border-radius: 16px;
  background: rgb(11 16 32 / 0.94);
  box-shadow: 0 6px 28px rgb(0 0 0 / 0.45);
}

header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.7rem;
}

small {
  opacity: 0.65;
  font-size: 0.75rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

h2 {
  margin: 0.1rem 0 0;
  font-size: 1.1rem;
}

button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.close {
  width: 2rem;
  height: 2rem;
  flex: none;
  border: 0;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.1);
  font-size: 1.3rem;
  line-height: 1;
}

.travel {
  display: block;
  width: 100%;
  padding: 0.8rem 1rem;
  border: 0;
  border-radius: 12px;
  background: #ffd36b;
  color: #1a1405;
  font-weight: 600;
}

.travel + .travel {
  margin-top: 0.5rem;
}

.hint {
  margin: 0;
  opacity: 0.7;
}

.bar {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 0.9rem;
}

.progress {
  height: 6px;
  border-radius: 3px;
  background: rgb(255 255 255 / 0.18);
  overflow: hidden;
}

.progress span {
  display: block;
  height: 100%;
  background: #ffd36b;
}

.skip {
  padding: 0.45rem 0.9rem;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: 999px;
  background: transparent;
  font-size: 0.85rem;
}
</style>
