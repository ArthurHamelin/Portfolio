import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IslandKind, SceneStop } from '../../app/scene/core/types/stops'
import { shape } from '../../app/scene/draw/shared/shapes'
import { SCENES } from '../../shared/content/path'
import { COMPUTER, PHONE, Stage, VOYAGE } from './sceneStage'

// The boat scene, engine and drawings together (Spec 04), on a canvas that notes what it is asked to draw. How it looks
// is for the eye; these tests hold what must be true of every picture and how the scene answers the visitor.

const last = VOYAGE.length - 1

beforeEach(() => {
  // The fauna and the spray come by chance: the same chance in every run.
  let seed = 7
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('every picture', () => {
  describe.each([['a computer', COMPUTER], ['a phone', PHONE]] as const)('on %s', (name, size) => {
    it.each([[false, false], [true, false], [false, true], [true, true]])('is whole at each stop, night %s, reduced motion %s', (night, reduced) => {
      for (let position = 0; position <= last; position++) {
        const stage = new Stage({ position, night, reduced, size, coarse: size === PHONE })
        stage.run(1, undefined, 10)
        expect(stage.calls.length, `stop ${position}`).toBeGreaterThan(100)
        expect(stage.mistakes(), `stop ${position}`).toEqual([])
        stage.engine.destroy()
      }
    })

    it('is whole all along the voyage, there and back', () => {
      const stage = new Stage({ size })
      const mistakes = new Set<string>()
      /**
       * Notes the mistakes of a picture.
       * @returns Whether the boat has arrived.
       */
      const watch = () => {
        for (const mistake of stage.mistakes()) mistakes.add(mistake)
        return !stage.status.busy
      }
      stage.engine.goTo(last)
      expect(stage.run(12, watch, 20)).toBe(true)
      stage.engine.goTo(0)
      expect(stage.run(12, watch, 20)).toBe(true)
      expect([...mistakes]).toEqual([])
    })
  })

  it.each([...SCENES, 'call'] as IslandKind[])('shows the island %s in front, then in the wake while its period runs', (island) => {
    const job: SceneStop = { kind: 'job', it: true, abroad: false, months: [24000, Infinity], point: false, label: 'Job', endLabel: 'today', island, voices: 0 }
    const start: SceneStop = { ...job, kind: 'start', months: null, point: true, island: null }
    const stops = [start, job, { ...job, months: [24010, 24012] as [number, number], island: null }, { ...start, kind: 'call' as const }]
    /**
     * Counts what a still picture draws.
     * @param shown The stops of the voyage.
     * @param position Where the boat is.
     * @returns The number of calls.
     */
    const count = (shown: SceneStop[], position: number) => {
      const stage = new Stage({ stops: shown, position, reduced: true })
      expect(stage.mistakes()).toEqual([])
      return stage.calls.length
    }
    const bare = stops.map(stop => ({ ...stop, island: null }))
    expect(count(stops, 1)).toBeGreaterThan(count(bare, 1))
    expect(count(stops, 2)).toBeGreaterThan(count(bare, 2))
  })
})

describe('the voyage', () => {
  it('passes every stop on the way, then rests', () => {
    const stage = new Stage()
    stage.engine.goTo(last)
    expect(stage.status).toMatchObject({ busy: true, target: last })
    expect(stage.run(12, () => !stage.status.busy)).toBe(true)
    expect(stage.positions).toEqual(VOYAGE.map((stop, index) => index))
    expect(stage.motion).toMatchObject({ portPresence: 0 })
    expect(stage.status.portGone).toBe(true)
    stage.run(3)
    expect(stage.motion!.progress).toBeCloseTo(1, 2)
  })

  it('takes one gust at a time, and goes no further than its ends', () => {
    const stage = new Stage()
    stage.engine.wind(-1)
    stage.run(1)
    expect(stage.status).toMatchObject({ position: 0, busy: false, used: true })
    stage.engine.wind(1)
    stage.engine.wind(1)
    expect(stage.run(4, () => !stage.status.busy)).toBe(true)
    expect(stage.status.position).toBe(1)
  })

  it('goes on when the box changes size on the way', () => {
    const stage = new Stage()
    stage.engine.wind(1)
    stage.run(0.8)
    stage.engine.resize({ ...COMPUTER, height: 700 })
    expect(stage.status.busy).toBe(true)
    expect(stage.run(4, () => !stage.status.busy)).toBe(true)
    // A new width moves the whole world: the boat is put at its goal.
    stage.engine.wind(1)
    stage.run(0.8)
    stage.engine.resize({ ...COMPUTER, width: 1000 })
    stage.run(0.1)
    expect(stage.status.busy).toBe(false)
  })

  it('is a still picture that changes at once with reduced motion', () => {
    const stage = new Stage({ reduced: true })
    expect(stage.running).toBe(false)
    stage.engine.goTo(3)
    expect(stage.status).toMatchObject({ position: 3, target: 3, busy: false })
    stage.engine.wind(1)
    expect(stage.status.position).toBe(4)
    expect(stage.running).toBe(false)
  })

  it('arrives at once when motion is reduced on the way', () => {
    const stage = new Stage()
    stage.engine.goTo(4)
    stage.run(0.5)
    stage.engine.setReduced(true)
    expect(stage.status).toMatchObject({ position: 4, busy: false })
  })
})

describe('a click in the scene', () => {
  it('behind the boat pushes it, ahead of it sends it back', () => {
    const stage = new Stage({ position: 3 })
    stage.engine.windAt(COMPUTER.width / 2 - 60, 60)
    expect(stage.status.target).toBe(4)
    stage.run(4, () => !stage.status.busy)
    stage.engine.windAt(COMPUTER.width / 2 + 60, 60)
    expect(stage.status.target).toBe(3)
  })

  it('on the marker of another stop sails there', () => {
    const stage = new Stage({ position: 2 })
    stage.run(1)
    // The next marker stands somewhere to the right, at the height of the sea.
    const targets = new Set<number>()
    for (let x = COMPUTER.width / 2 + 100; x < COMPUTER.width; x += 12) {
      const other = new Stage({ position: 2 })
      other.engine.windAt(x, COMPUTER.height * 0.8)
      targets.add(other.status.target)
    }
    // Elsewhere the headwind sends the boat back to stop 1.
    expect([...targets].sort()).toEqual([1, 3])
  })

  it('in the water throws a pebble, whose rings fade', () => {
    const quiet = new Stage({ position: 3 })
    const stage = new Stage({ position: 3 })
    for (let throwing = 0; throwing < 8; throwing++) stage.engine.windAt(200, 700)
    stage.run(0.3)
    quiet.engine.wind(1)
    quiet.run(0.3)
    expect(stage.mistakes()).toEqual([])
    expect(stage.calls.length).toBeGreaterThan(quiet.calls.length)
  })
})

describe('what happens at rest', () => {
  it('a pointer shows what a click does, until the visitor clicks', () => {
    const stage = new Stage()
    expect(stage.run(6, () => stage.status.demo)).toBe(true)
    stage.run(0.5)
    expect(stage.shows(shape('cursor'))).toBe(true)
    // It ends, then comes back.
    expect(stage.run(4, () => !stage.status.demo)).toBe(true)
    expect(stage.run(4, () => stage.status.demo)).toBe(true)
    stage.engine.wind(1)
    stage.run(0.1)
    expect(stage.status.demo).toBe(false)
    expect(stage.run(10, () => stage.status.demo)).toBe(false)
  })

  it.each([['a computer', COMPUTER], ['a phone', PHONE]] as const)('a whale comes and dives on %s', (name, size) => {
    const stage = new Stage({ position: 2, size })
    const mistakes = new Set<string>()
    /**
     * Notes the mistakes of a picture.
     * @returns Whether her tail is in it.
     */
    const tail = () => {
      for (const mistake of stage.mistakes()) mistakes.add(mistake)
      return stage.shows(shape('fluke'))
    }
    expect(stage.run(60, tail, 15)).toBe(true)
    expect(stage.run(5, () => !tail(), 15)).toBe(true)
    expect([...mistakes]).toEqual([])
  })

  it('the people of a stop speak from inside the picture', () => {
    const position = VOYAGE.findIndex(stop => stop.kind === 'job')
    for (const kind of ['job', 'education', 'student-job', 'internship', 'business'] as const) {
      const stops = VOYAGE.map((stop, index) => index === position ? { ...stop, kind, voices: 2 } : stop)
      const stage = new Stage({ stops, position })
      stage.run(1)
      const heads = stage.status.speakers.split(';').map(head => head.split(',').map(Number))
      // A pier holds the colleagues, a buoy one character.
      expect(heads, kind).toHaveLength(kind === 'job' ? 2 : 1)
      for (const [x, y] of heads) {
        expect(x).toBeGreaterThan(0)
        expect(x).toBeLessThan(COMPUTER.width)
        expect(y).toBeGreaterThan(0)
        expect(y).toBeLessThan(COMPUTER.height)
      }
      stage.engine.wind(1)
      expect(stage.mistakes()).toEqual([])
      stage.run(0.2)
      expect(stage.status.speakers).toBe('')
    }
  })
})

describe('the loop', () => {
  it('stops behind a modal, out of view and for good once destroyed', () => {
    const stage = new Stage()
    expect(stage.running).toBe(true)
    stage.engine.setPaused(true)
    stage.run(0.1)
    expect(stage.running).toBe(false)
    stage.engine.setPaused(false)
    expect(stage.running).toBe(true)
    stage.engine.setVisible(false)
    stage.run(0.1)
    expect(stage.running).toBe(false)
    // Out of view, a step changes at once.
    stage.engine.goTo(2)
    expect(stage.status).toMatchObject({ position: 2, busy: false })
    stage.engine.setVisible(true)
    stage.engine.destroy()
    stage.engine.setPaused(false)
    expect(stage.running).toBe(false)
  })

  it('goes from day to night with the theme', () => {
    const stage = new Stage()
    /**
     * Reads the first colour of the sky.
     * @returns The colour.
     */
    const sky = () => stage.calls.find(([name]) => name === 'addColorStop')?.[2]
    const day = sky()
    stage.engine.setNight(true)
    stage.run(6)
    expect(sky()).not.toBe(day)
    expect(stage.mistakes()).toEqual([])
    const night = new Stage({ night: true })
    expect(sky()).toBe(night.calls.find(([name]) => name === 'addColorStop')?.[2])
  })

  it('lowers the resolution on a machine that cannot follow', () => {
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 60))
    const stage = new Stage({ size: { ...COMPUTER, pixelRatio: 2 } })
    expect(stage.canvas.width).toBe(COMPUTER.width * 2)
    stage.engine.goTo(last)
    stage.run(8)
    expect(stage.canvas.width).toBeLessThan(COMPUTER.width * 2)
  })
})
