<script setup lang="ts">
// The wave that hides the screen while the page changes (Spec 02): the sea of the travels (TripLayer), as tall as the
// window. On the home page the first HTML comes with it already up, with the boat and the name: the splash screen
// (Spec 24), until the scene has drawn. Decorative: hidden from assistive technology, no pointer.
const { phase } = usePageWave()
const { t } = useI18n()
if (import.meta.server && isHomePage(useRoute().path)) phase.value = 'covering'
/** Whether the sea is up since the page was opened, and not for a change of page. */
const isSplash = ref(phase.value === 'covering')
watch(phase, (next) => {
  if (!next) isSplash.value = false
})

/** Ends a phase with the animation of the front swell, the last to stop. */
function endPhase() {
  if (phase.value === 'rising') phase.value = 'covering'
  else if (phase.value === 'falling') phase.value = null
}
</script>

<template>
  <div
    v-if="phase"
    class="page-wave"
    :class="[`is-${phase}`, { 'page-wave--splash': isSplash }]"
    aria-hidden="true"
  >
    <div class="page-wave__swell page-wave__swell--back">
      <SvgoTripSeaBack class="page-wave__crest" />
    </div>
    <div
      class="page-wave__swell page-wave__swell--front"
      @animationend.self="endPhase"
    >
      <template v-if="isSplash">
        <SvgoBoat class="page-wave__boat" />
        <p class="page-wave__name">
          {{ t('scene.splash') }}
        </p>
      </template>
      <SvgoTripSeaFront class="page-wave__crest" />
      <SvgoPageWaveFoam class="page-wave__crest page-wave__crest--foam" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
$crest: 7.5rem;

.page-wave {
  position: fixed;
  z-index: 100;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

// Each swell is a crest above a full window of water; resting, its crest is above the window.
.page-wave__swell {
  position: absolute;
  inset: 0 -4rem;
  background: var(--swell);
}

.page-wave__swell--back { --swell: var(--scene-sea2); }
.page-wave__swell--front { --swell: var(--scene-sea3); }

.page-wave__crest {
  position: absolute;
  bottom: calc(100% - 1px); // no hairline between the crest and its water
  left: 0;
  width: 100%;
  min-width: 60rem; // on a phone the crests keep their shape
  height: $crest;
}

.page-wave__crest--foam { opacity: 0.85; }

// The splash screen: the near swell stops halfway, the boat rides it and the name stands in its water.
.page-wave--splash {
  // The boat is taller than the crest: the sea falls far enough to take it along.
  --fall: 16rem;

  pointer-events: auto;
  // If the script never comes, the page shows without it.
  animation: page-wave-give-up 0.3s 6s forwards;

  &.is-falling { pointer-events: none; }

  // Without JavaScript nothing would lower it.
  @media (scripting: none) { display: none; }

  .page-wave__swell--front { top: 54%; }
}

.page-wave__boat {
  position: absolute;
  bottom: calc(100% + 1.1rem);
  left: 50%;
  width: auto;
  height: clamp(8rem, 24vh, 13rem);
  margin-left: calc(clamp(8rem, 24vh, 13rem) * -0.378);
  transform-origin: 50% 92%;
  animation: page-wave-rock 2.6s ease-in-out infinite alternate;
}

.page-wave__name {
  width: fit-content;
  margin: clamp(0.5rem, 4vh, 2.5rem) auto 0;
  color: var(--scene-hull);
  font-family: var(--font-title);
  font-size: clamp(2.5rem, 9vw, 4.5rem);
  line-height: 1.1;
  letter-spacing: 0.005em;
}

@keyframes page-wave-rock {
  from { transform: translateY(0.3rem) rotate(-3deg); }
  to { transform: translateY(-0.2rem) rotate(3deg); }
}

@keyframes page-wave-give-up {
  to { visibility: hidden; opacity: 0; }
}

.is-rising .page-wave__swell { animation: page-wave-rise 0.5s cubic-bezier(0.3, 0.1, 0.3, 1) both; }
.is-rising .page-wave__swell--front { animation-delay: 0.08s; }
.is-falling .page-wave__swell { animation: page-wave-fall 0.6s cubic-bezier(0.6, 0, 0.7, 0.6) both; }

// The water rolls sideways while it moves, one way going up and back going down.
@keyframes page-wave-rise {
  from { transform: translate(-3rem, calc(100% + #{$crest})); }
  to { transform: none; }
}

@keyframes page-wave-fall {
  from { transform: none; }
  to { transform: translate(3rem, calc(100% + var(--fall, #{$crest}))); }
}
</style>
