<script setup lang="ts">
import { useTourStore } from '@/stores/tour'

// Aviso arriba del mapa durante el recorrido en cámara de un recuerdo: el sitio que se está viendo, cuántos van y el botón para saltarlo.
// Va arriba porque abajo está la hoja del recuerdo con el texto.

const tour = useTourStore()
</script>

<template>
  <Transition name="banner">
    <section v-if="tour.current" class="banner" role="status" aria-live="polite" data-testid="tour-banner">
      <div class="info">
        <small>Recorrido · {{ tour.index + 1 }} de {{ tour.total }}</small>
        <Transition name="swap" mode="out-in">
          <strong :key="tour.index">{{ tour.current.name }}</strong>
        </Transition>
        <div class="dots" aria-hidden="true">
          <span v-for="(_, i) in tour.stops" :key="i" :class="{ on: i <= tour.index }" />
        </div>
      </div>
      <button type="button" class="skip" @click="tour.skip()">Saltar</button>
    </section>
  </Transition>
</template>

<style scoped>
.banner {
  position: absolute;
  top: calc(env(safe-area-inset-top) + 0.8rem);
  left: 50%;
  z-index: 4; /* por encima de la hoja del recuerdo (3), por si se amplía */
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 0.9rem;
  width: min(22rem, calc(100% - 2rem));
  padding: 0.75rem 0.9rem 0.75rem 1rem;
  border-radius: 16px;
  background: rgb(11 16 32 / 0.9);
  box-shadow: 0 6px 28px rgb(0 0 0 / 0.45);
  transform: translateX(-50%);
}

.info {
  min-width: 0;
}

small {
  display: block;
  opacity: 0.65;
  font-size: 0.72rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

strong {
  display: block;
  margin-top: 0.1rem;
  font-size: 1.15rem;
  font-weight: 650;
  line-height: 1.2;
}

.dots {
  display: flex;
  gap: 0.3rem;
  margin-top: 0.5rem;
}

/* Las rayitas se reparten el ancho que haya (con muchas paradas se estrechan) para que nunca empujen el botón fuera de la tarjeta */
.dots span {
  flex: 1 1 0;
  min-width: 0;
  max-width: 1.4rem;
  height: 4px;
  border-radius: 2px;
  background: rgb(255 255 255 / 0.18);
  transition: background 0.4s ease;
}

.dots span.on {
  background: #ffd36b;
}

.skip {
  padding: 0.45rem 0.9rem;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}

/* Entra y sale deslizándose; el nombre de cada sitio se cambia con un fundido */
.banner-enter-active,
.banner-leave-active {
  transition:
    opacity 0.4s ease,
    transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.banner-enter-from,
.banner-leave-to {
  opacity: 0;
  transform: translate(-50%, -0.8rem);
}

.swap-enter-active,
.swap-leave-active {
  transition: opacity 0.3s ease;
}

.swap-enter-from,
.swap-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .banner-enter-active,
  .banner-leave-active,
  .swap-enter-active,
  .swap-leave-active,
  .dots span {
    transition: none;
  }
}
</style>
