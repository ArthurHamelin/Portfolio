<script setup lang="ts">
import { SPLASH_NAME } from './splashName'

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
          v-for="(letter, index) in SPLASH_NAME"
          :key="index"
          class="splash__letter"
          :style="{ '--index': index, '--width': letter.width }"
        ><svg
          class="splash__glyph"
          :viewBox="`0 -788 ${letter.width} 900`"
        ><path :d="letter.outline" /></svg></span>
        <span class="splash__course"><SvgoBoat class="splash__boat" /></span>
      </p>
      <SvgoTripSeaFront class="splash__crest" />
      <SvgoPageWaveFoam class="splash__crest" />
    </div>
    <i class="splash__swell splash__swell--front"><SvgoTripSeaFront class="splash__crest" /></i>
  </div>
</template>

<style lang="scss" scoped src="./SplashScreen.scss"></style>
