<script setup>
defineProps({
  mensajes: { type: Array, required: true },
  formato: { type: Function, required: true },
});
</script>

<template>
  <div id="messages">
    <div v-for="(mensaje, i) in mensajes" :key="i" class="message" :class="mensaje.role">
      <img
        v-if="mensaje.imageData"
        :src="mensaje.imageData"
        class="message-image"
        alt="Imagen adjunta"
      />
      <span v-else-if="mensaje.archivo" class="file-message">{{ mensaje.archivo }}</span>
      <span
        v-if="mensaje.role === 'bot' && !mensaje.generando"
        class="text"
        v-html="formato(mensaje.content)"
      ></span>
      <span v-else class="text">{{ mensaje.content }}</span>
    </div>
  </div>
</template>
