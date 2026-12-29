import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { vi } from 'vitest'
import type { SceneStop } from '../../app/scene/core/types/stops'
import type { SceneMotion, SceneStatus } from '../../app/scene/core/types/view'
import { SceneEngine, type SceneSize } from '../../app/scene/engine/engine'
import { toSceneStops } from '../../app/scene/model/stops'
import type { Step } from '../../shared/content/path'

/** One thing asked of the canvas: a method and its arguments, or a property and its value (`fillStyle=`). */
type CanvasCall = [name: string, ...values: unknown[]]

/** The stand-in of Path2D: it only keeps its drawing, so a test can tell which shape was filled. */
class RecordedPath {
  /**
   * Keeps a drawing.
   * @param drawing The path, as in SVG.
   */
  constructor(readonly drawing = '') {}
}

/** A computer and a phone, as the page measures them. */
export const COMPUTER: SceneSize = { width: 1280, height: 735, pixelRatio: 1, textZone: 0, minimapBottom: 0 }
export const PHONE: SceneSize = { width: 390, height: 780, pixelRatio: 2, textZone: 300, minimapBottom: 0 }

/** The colour tokens of the scene, read from the style sheet as the page does. */
export const TOKENS = Object.fromEntries([...readFileSync('app/assets/css/main.css', 'utf8').matchAll(/(--scene-(?:day|night)-[a-z0-9-]+):\s*([^;]+);/g)].map(match => [match[1]!, match[2]!]))

/** The voyage as the site shows it, from Arthur's path. */
export const VOYAGE = toSceneStops((parse(readFileSync('content/path.yaml', 'utf8')) as { path: Step[] }).path, { locale: 'fr', today: 'aujourd’hui' })

/**
 * A canvas that draws nothing and notes what it was asked.
 * @returns The canvas and its notes, those of the last picture only.
 */
function recordingCanvas() {
  const calls: CanvasCall[] = []
  const canvas = { width: 0, height: 0 }
  const context = new Proxy({ canvas } as Record<string, unknown>, {
    get: (target, name: string) => target[name] ?? ((...values: unknown[]) => {
      // Each picture starts by setting the scale of the screen.
      if (name === 'setTransform') calls.length = 0
      calls.push([name, ...values])
      if (name === 'measureText') return { width: String(values[0]).length * 6 }
      if (name.startsWith('create')) return { addColorStop: (...stop: unknown[]) => calls.push(['addColorStop', ...stop]) }
    }),
    set: (target, name: string, value) => {
      target[name] = value
      calls.push([`${name}=`, value])
      return true
    },
  })
  return { canvas: Object.assign(canvas, { getContext: () => context }) as unknown as OffscreenCanvas, calls }
}

/** What a test may choose of a scene. */
interface StageOptions {
  stops?: SceneStop[]
  position?: number
  night?: boolean
  reduced?: boolean
  coarse?: boolean
  size?: SceneSize
}

/** The boat scene on a canvas that notes what is drawn, with a clock the test moves. */
export class Stage {
  /** The engine under test. */
  readonly engine: SceneEngine
  /** The last status the engine gave the page. */
  status!: SceneStatus
  /** The last motion the engine gave the page. */
  motion: SceneMotion | undefined
  /** Every position given to the page, in order, without repeats. */
  readonly positions: number[] = []
  /** What the last picture asked of the canvas. */
  readonly calls: CanvasCall[]
  /** The canvas. */
  readonly canvas: OffscreenCanvas
  private pending: FrameRequestCallback | null = null
  private time = 1000

  /**
   * Mounts the scene.
   * @param options What differs from the voyage of the site, by day, on a computer.
   */
  constructor(options: StageOptions = {}) {
    const { stops = VOYAGE, position = 0, night = false, reduced = false, coarse = false, size = COMPUTER } = options
    vi.stubGlobal('Path2D', RecordedPath)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      this.pending = callback
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', () => {
      this.pending = null
    })
    const { canvas, calls } = recordingCanvas()
    this.calls = calls
    this.canvas = canvas
    this.engine = new SceneEngine(canvas, {
      stops, position, night, reduced, coarse, tokens: TOKENS,
      onStatus: (status) => {
        this.status = status
        if (this.positions.at(-1) !== status.position) this.positions.push(status.position)
      },
      onMotion: motion => (this.motion = motion),
    })
    this.engine.resize(size)
  }

  /**
   * Whether the scene runs.
   * @returns True once it has asked for another frame.
   */
  get running(): boolean {
    return this.pending !== null
  }

  /**
   * Lets the scene run.
   * @param seconds For how long.
   * @param watch Called after each frame; the scene stops there when it returns true.
   * @param rate Frames per second: few of them where only the time that passes matters.
   * @returns Whether `watch` stopped it.
   */
  run(seconds: number, watch?: () => boolean, rate = 60): boolean {
    for (let frame = 0; frame < seconds * rate; frame++) {
      const callback = this.pending
      this.pending = null
      this.time += 1000 / rate
      callback?.(this.time)
      if (watch?.()) return true
    }
    return false
  }

  /**
   * Whether the last picture filled a shape.
   * @param path The shape, from `shape()`.
   * @returns True when it is in the picture.
   */
  shows(path: Path2D): boolean {
    return this.calls.some(([name, value]) => (name === 'fill' || name === 'stroke') && value === path)
  }

  /**
   * What is wrong in the last picture: a place that is not a number, a colour that does not exist, a state of the canvas
   * saved and never given back.
   * @returns One line per mistake.
   */
  mistakes(): string[] {
    const mistakes: string[] = []
    let saved = 0
    for (const [name, ...values] of this.calls) {
      if (name === 'save') saved++
      if (name === 'restore') saved--
      if (saved < 0) mistakes.push('restore without save')
      const isWrong = values.flat().some(value => value === undefined || (typeof value === 'number' && !Number.isFinite(value)) || (typeof value === 'string' && /NaN|undefined/.test(value)))
      if (isWrong) mistakes.push(`${name} ${JSON.stringify(values)}`)
    }
    if (saved > 0) mistakes.push(`${saved} save without restore`)
    return [...new Set(mistakes)]
  }
}
