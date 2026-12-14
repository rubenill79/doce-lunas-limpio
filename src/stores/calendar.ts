import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { MONTHS } from '@/data/months'
import { PREVIEW_PARAM, todayISO } from '@/config'

export const useCalendarStore = defineStore('calendar', () => {
  /** Hoy (ISO, hora local). Se refresca con `refreshToday` para que una pestaña abierta de un día a otro desbloquee sola. */
  const today = ref(todayISO())

  /** Modo preview: `?recuerdo` en la URL desbloquea los 12 meses. No hay ningún botón que lo enseñe. */
  const isPreview = ref(new URLSearchParams(window.location.search).has(PREVIEW_PARAM))

  /** Mes seleccionado (puede estar bloqueado: la UI decide si abre el recuerdo o el aviso de bloqueo). */
  const activeId = ref<number | null>(null)

  // Los días pasados y el actual se abren; los futuros no. Comparar ISO como texto es correcto.
  const unlockedIds = computed(
    () => new Set(MONTHS.filter((m) => isPreview.value || m.date <= today.value).map((m) => m.id)),
  )

  const activeMonth = computed(() => MONTHS.find((m) => m.id === activeId.value) ?? null)

  function isUnlocked(id: number): boolean {
    return unlockedIds.value.has(id)
  }

  function select(id: number): void {
    activeId.value = id
  }

  function clearSelection(): void {
    activeId.value = null
  }

  function refreshToday(): void {
    today.value = todayISO()
  }

  return { today, isPreview, activeId, activeMonth, unlockedIds, isUnlocked, select, clearSelection, refreshToday }
})
