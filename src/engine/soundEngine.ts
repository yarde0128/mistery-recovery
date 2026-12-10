import type { BusStatus } from '../types/game'

interface SoundScene {
  playing: boolean
  status: BusStatus
  stopIndex: number
  heartbeat: boolean
}

export class SoundEngine {
  private context?: AudioContext
  private output?: GainNode
  private engine?: { oscillator: OscillatorNode; gain: GainNode }
  private heartbeatTimer?: number
  private enabled = false
  private lastTick = -1
  private scene: SoundScene = { playing: false, status: 'STOPPING', stopIndex: 1, heartbeat: false }

  async enable(): Promise<boolean> {
    this.enabled = true
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.output = this.context.createGain()
        this.output.gain.value = 0
        this.output.connect(this.context.destination)
      }
      const context = this.context
      await context.resume()
      if (!this.enabled || context !== this.context || !this.output) return false
      this.output.gain.setTargetAtTime(0.42, context.currentTime, 0.045)
      this.syncLoops()
      return true
    } catch {
      this.disable()
      return false
    }
  }

  disable() {
    this.enabled = false
    if (this.context && this.output) this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.045)
    this.syncLoops()
  }

  dispose() {
    this.disable()
    if (this.context) void this.context.close().catch(() => undefined)
    this.context = undefined
    this.output = undefined
    this.lastTick = -1
  }

  setScene(scene: SoundScene) {
    const previous = this.scene
    this.scene = scene
    this.syncLoops()
    if (!this.enabled || !scene.playing || (scene.status === previous.status && scene.stopIndex === previous.stopIndex)) return

    if (scene.status === 'STALLED') this.noise(260, 0.25, 0.13)
    else if (scene.status === 'STOPPING' || scene.status === 'OVERLOADED') this.noise(720, 0.53, 0.17)
  }

  tick() {
    const now = this.context?.currentTime ?? 0
    if (!this.enabled || now - this.lastTick < 0.085) return
    this.lastTick = now
    this.tone(510, 360, 0.028, 0.025, 0, 'triangle')
  }

  private syncLoops() {
    const context = this.context
    const running = this.enabled && this.scene.playing && context?.state === 'running'
    this.syncEngine(Boolean(running && this.scene.status !== 'STALLED'))

    if (running && this.scene.heartbeat) {
      if (this.heartbeatTimer === undefined) {
        this.heartbeat()
        this.heartbeatTimer = window.setInterval(() => this.heartbeat(), 930)
      }
    } else if (this.heartbeatTimer !== undefined) {
      window.clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = undefined
    }
  }

  private syncEngine(playing: boolean) {
    const context = this.context
    if (!context || !this.output) return
    const now = context.currentTime
    if (!playing) {
      if (this.engine) {
        this.engine.gain.gain.setTargetAtTime(0, now, 0.07)
        this.engine.oscillator.stop(now + 0.26)
        this.engine = undefined
      }
      return
    }

    const frequency = this.scene.status === 'DRIVING' ? 49 : 35
    if (!this.engine) {
      const oscillator = context.createOscillator()
      oscillator.type = 'triangle'
      oscillator.frequency.value = frequency
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 125
      const gain = context.createGain()
      gain.gain.value = 0
      oscillator.connect(filter).connect(gain).connect(this.output)
      oscillator.start()
      this.engine = { oscillator, gain }
    }
    this.engine.oscillator.frequency.setTargetAtTime(frequency, now, 0.17)
    this.engine.gain.gain.setTargetAtTime(0.19, now, 0.17)
  }

  private heartbeat() {
    this.tone(69, 40, 0.19, 0.37, 0)
    this.tone(59, 36, 0.15, 0.24, 0.22)
  }

  private tone(frequency: number, endFrequency: number, duration: number, level: number, delay: number, type: OscillatorType = 'sine') {
    const context = this.context
    if (!this.enabled || !context || !this.output || context.state !== 'running') return
    const start = context.currentTime + delay
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, start)
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration)
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(level, start + duration * 0.21)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    oscillator.connect(envelope).connect(this.output)
    oscillator.start(start)
    oscillator.stop(start + duration)
  }

  private noise(center: number, duration: number, level: number) {
    const context = this.context
    if (!context || !this.output || context.state !== 'running') return
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    const source = context.createBufferSource()
    source.buffer = buffer
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = center
    filter.Q.value = 0.9

    const now = context.currentTime
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0.0001, now)
    envelope.gain.exponentialRampToValueAtTime(level, now + 0.036)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(filter).connect(envelope).connect(this.output)
    source.start()
  }
}
