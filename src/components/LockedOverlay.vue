<script setup lang="ts">
import { computed } from 'vue'
import { LOCKED_TEXT } from '@/data/months'
import { daysUntil, formatDay } from '@/format'
import { useCalendarStore } from '@/stores/calendar'
import { useNavigationStore } from '@/stores/navigation'

const calendar = useCalendarStore()
const navigation = useNavigationStore()

/** Mes seleccionado que todavía no se puede abrir. No se enseña su título: sería un spoiler. */
const locked = computed(() => {
  const month = calendar.activeMonth
  return month && !calendar.isUnlocked(month.id) ? month : null
})

/** Días que faltan para que se abra (el texto del aviso distingue «mañana» del resto). */
const days = computed(() => (locked.value ? daysUntil(locked.value.date, calendar.today) : 0))
const tomorrow = computed(() => days.value <= 1)

const title = computed(() => (tomorrow.value ? LOCKED_TEXT.titleTomorrow : LOCKED_TEXT.title))
const opens = computed(() => (locked.value ? LOCKED_TEXT.opens.replace('{date}', formatDay(locked.value.date)) : ''))
const remaining = computed(() =>
  tomorrow.value ? LOCKED_TEXT.remainingTomorrow : LOCKED_TEXT.remaining.replace('{n}', String(days.value)),
)
</script>

<template>
  <section v-if="locked" class="locked" role="status" data-testid="locked-overlay">
    <span class="recuerdo" aria-hidden="true">{{ locked.id }}</span>
    <div class="text">
      <strong>{{ title }}</strong>
      <small>{{ opens }}</small>
      <small>{{ remaining }}</small>
    </div>
    <button type="button" class="close" aria-label="Cerrar" @click="navigation.closeMonth()">×</button>
  </section>
</template>

<style scoped>
.locked {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: min(22rem, 100%);
  padding: 0.75rem 0.9rem;
  border-radius: 16px;
  background: rgb(11 16 32 / 0.94);
  box-shadow: 0 6px 28px rgb(0 0 0 / 0.45);
}

.recuerdo {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.4rem;
  height: 2.4rem;
  border: 1px solid rgb(244 241 234 / 0.4);
  border-radius: 50%;
  color: rgb(244 241 234 / 0.7);
  font-weight: 700;
}

.text {
  display: grid;
  flex: 1;
  gap: 0.15rem;
}

small {
  opacity: 0.7;
}

.close {
  flex: none;
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.1);
  color: inherit;
  font: inherit;
  font-size: 1.3rem;
  line-height: 1;
  cursor: pointer;
}
</style>
