<script setup lang="ts">
// The splash screen of the home page (Spec 24), in its first HTML until the scene has drawn: the boat sails in, the
// letters of the name come out of the water in its wake, then it sails on while the sea falls. All of it is played by the
// style sheet, so it starts with the first paint, before any script. Decorative: the page under it says the same.
defineProps<{
  /** Whether the sea falls, to show the page. */
  isLeaving: boolean
}>()
const emit = defineEmits<{
  /** The sea has left the screen. */
  gone: []
}>()

const { t } = useI18n()
const letters = [...t('scene.splash')]
</script>

<template>
  <div
    class="splash"
    :class="{ 'splash--leaving': isLeaving }"
    aria-hidden="true"
  >
    <i class="splash__sky" />
    <i class="splash__swell splash__swell--far"><SvgoTripSeaFront class="splash__crest" /></i>
    <i class="splash__swell splash__swell--middle"><SvgoTripSeaFront class="splash__crest" /></i>
    <div
      class="splash__swell splash__swell--near"
      @animationend.self="emit('gone')"
    >
      <p class="splash__name">
        <span
          v-for="(letter, index) in letters"
          :key="index"
          class="splash__letter"
          :style="{ '--index': index }"
        >{{ letter }}</span>
        <span class="splash__course"><SvgoBoat class="splash__boat" /></span>
      </p>
      <SvgoTripSeaFront class="splash__crest" />
      <SvgoPageWaveFoam class="splash__crest" />
    </div>
    <i class="splash__swell splash__swell--front"><SvgoTripSeaFront class="splash__crest" /></i>
  </div>
</template>

<style lang="scss" scoped src="./SplashScreen.scss"></style>
