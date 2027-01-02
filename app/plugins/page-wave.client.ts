import { NavigationFailureType, isNavigationFailure } from 'vue-router'

/**
 * Lowers the wave of a page change (Spec 02) once the new page is on the screen, or once it is known that none will
 * come. On the home page it waits for the boat scene, and the first time it is the splash screen (Spec 24). app/middleware/page-wave.global.ts raises it.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const { phase, lower, sceneReady } = usePageWave()
  const swipedBack = useSwipedBack()
  const router = useRouter()

  /** Lowers the wave after the new page has been painted, so the work of mounting it stays hidden and does not cut the fall. */
  function reveal() {
    requestAnimationFrame(() => requestAnimationFrame(lower))
  }

  let wavesRaised = 0
  watch(phase, () => {
    if (phase.value === 'rising') wavesRaised++
  }, { flush: 'sync' })

  let isSplash = true
  nuxtApp.hook('page:finish', async () => {
    const wasSplash = isSplash
    isSplash = false
    const wave = wavesRaised
    if (isHomePage(router.currentRoute.value.path)) await sceneReady(wasSplash)
    // Another change of page began during the wait: its wave is not this one's to lower.
    if (wave === wavesRaised) reveal()
  })
  nuxtApp.hook('app:error', reveal)
  router.onError(lower)
  router.afterEach((_to, _from, failure) => {
    swipedBack.value = false
    // Cancelled means that another navigation took over: the wave is now its own.
    if (failure && !isNavigationFailure(failure, NavigationFailureType.cancelled)) lower()
  })
  // Capture phase: before the router reads the same event.
  addEventListener('popstate', (event: PopStateEvent) => {
    swipedBack.value = event.hasUAVisualTransition ?? false
  }, { capture: true })
})
