/** Where the wave of a page change stands: rising over the page, hiding it, or falling back from the new one. */
export type PageWavePhase = 'rising' | 'covering' | 'falling'

/** Past this time in ms a phase ends by itself: a tab in the background plays no animation, so none would end it. */
const PHASE_LIMIT = 1200
/** Time in ms the splash screen stays at least, counted from the first paint: that of its opening (SplashScreen.scss). */
const SPLASH_MINIMUM = 1600
/** Past this time in ms the page shows even if its scene has not drawn: an engine that fails must not hide the site. */
const SCENE_LIMIT = 3000
/** Past this time in ms the wave falls even if the new page has not come: a slow network must not hide the site. */
const COVER_LIMIT = 5000

/**
 * Whether the boat scene of the page has drawn its first frame (Spec 24), written by useSceneEngine: the sea that hides
 * the home page falls on a scene already there.
 * @returns The state, false on a page without a scene.
 */
export const useSceneDrawn = () => useState('scene-drawn', () => false)

/**
 * Whether an address is that of the home page, the only one with the scene and the splash screen.
 * @param path The path of the route.
 * @returns True for the home page, in both languages.
 */
export const isHomePage = (path: string): boolean => /^\/(?:en\/?)?$/.test(path)

/**
 * The wave that hides the screen while the page changes (Spec 02), shared by the route middleware, which raises it, the
 * plugin, which lowers it, and PageWave, which draws it and ends each phase with its animation.
 * On the home page it is also the splash screen (Spec 24): the first HTML comes with the sea already up.
 * @returns The phase, null when no page is changing, with `raise`, `lower` and `sceneReady`.
 */
export function usePageWave() {
  const phase = useState<PageWavePhase | null>('page-wave', () => null)
  const sceneDrawn = useSceneDrawn()

  /**
   * Moves to the next phase after a while, unless something else did it before.
   * @param from The phase to leave.
   * @param next Leaves it.
   * @param delay The time to wait in ms.
   */
  function limit(from: PageWavePhase, next: () => void, delay: number) {
    const timer = setTimeout(next, delay)
    const stop = watch(phase, () => {
      if (phase.value === from) return
      clearTimeout(timer)
      stop()
    }, { flush: 'sync' })
  }

  /**
   * Raises the wave.
   * @returns A promise kept once the page is hidden.
   */
  function raise(): Promise<void> {
    if (phase.value === 'covering') return Promise.resolve()
    if (phase.value !== 'rising') {
      phase.value = 'rising'
      limit('rising', () => (phase.value = 'covering'), PHASE_LIMIT)
    }
    return new Promise((resolve) => {
      const stop = watch(phase, () => {
        stop()
        limit('covering', lower, COVER_LIMIT)
        resolve()
      }, { flush: 'sync' })
    })
  }

  /** Lowers the wave, if there is one. */
  function lower() {
    if (!phase.value || phase.value === 'falling') return
    // Only the splash screen is up under reduced motion: it leaves at once.
    if (motionReduced()) {
      phase.value = null
      return
    }
    phase.value = 'falling'
    limit('falling', () => (phase.value = null), PHASE_LIMIT)
  }

  /**
   * Waits for the boat scene of the home page and the fonts of its titles, never past their limit.
   * @param isSplash Whether the splash screen is up: it also plays its opening to the end.
   * @returns A promise kept once the page can be shown.
   */
  async function sceneReady(isSplash: boolean) {
    const fontsLoaded = ref(false)
    void document.fonts.ready.then(() => (fontsLoaded.value = true))
    await until(computed(() => sceneDrawn.value && fontsLoaded.value), SCENE_LIMIT)
    if (!isSplash) return
    const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
    await new Promise(resolve => setTimeout(resolve, painted + SPLASH_MINIMUM - performance.now()))
  }

  return { phase, raise, lower, sceneReady }
}

/**
 * Waits for a state to be true.
 * @param state The state.
 * @param limit The longest wait in ms.
 * @returns A promise kept once it is true, or once the limit has passed.
 */
function until(state: Readonly<Ref<boolean>>, limit: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, limit)
    const stop = watch(state, isTrue => isTrue && done(), { flush: 'sync' })
    if (state.value) done()

    /** Stops waiting. */
    function done() {
      clearTimeout(timer)
      stop()
      resolve()
    }
  })
}
