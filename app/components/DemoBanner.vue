<script setup lang="ts">
import { demoStorageKey } from '~~/shared/demo'

const error = ref('')
function reset() {
  if (!window.confirm('Hapus semua perubahan demo di browser ini dan pulihkan data contoh?')) return
  try {
    localStorage.removeItem(demoStorageKey)
    window.location.reload()
  } catch {
    error.value = 'Penyimpanan browser diblokir. Izinkan penyimpanan situs lalu coba kembali.'
  }
}
</script>

<template>
  <aside
    class="border-b border-line bg-surface px-5 py-3 text-sm text-ink"
    aria-label="Mode demo"
  >
    <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
      <strong class="text-accent">Mode demo</strong>
      <span>Data contoh · Perubahan hanya tersimpan di browser ini. Jangan masukkan data pribadi.</span>
      <NuxtLink
        to="/admin"
        class="text-accent underline"
      >Coba dashboard</NuxtLink>
      <button
        type="button"
        class="text-accent underline"
        @click="reset"
      >
        Reset demo
      </button>
      <p
        v-if="error"
        role="alert"
      >
        {{ error }}
      </p>
    </div>
  </aside>
</template>
