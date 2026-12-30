import { useCallback, useEffect, useRef, useState } from 'react'

// One user-initiated burst at a time. Closing its context also cancels scheduled echoes.
export function useDelayEcho() {
  const active = useRef<AudioContext | null>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const stop = useCallback(() => {
    const ctx = active.current
    active.current = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
    setPlaying(false)
    setError('')
  }, [])

  useEffect(() => {
    const hide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [stop])

  async function play(ms: number) {
    stop()
    if (ms < 25 || ms > 2400) {
      setError('Echo preview supports 25–2,400 ms. Copy is still available.')
      return
    }
    let ctx: AudioContext | undefined
    try {
      ctx = new AudioContext()
      active.current = ctx
      if (ctx.state === 'suspended') await ctx.resume()
      if (active.current !== ctx) return
      const now = ctx.currentTime
      const pans = [0, -0.45, 0.45, -0.35, 0.35]
      for (let k = 0; k < pans.length; k++) {
        const t = now + 0.01 + k * ms / 1000
        const filter = ctx.createBiquadFilter(), envelope = ctx.createGain()
        filter.type = 'lowpass'
        filter.frequency.value = 2800 * 0.72 ** k
        filter.connect(envelope)
        envelope.gain.setValueAtTime(0, t)
        envelope.gain.linearRampToValueAtTime(0.2 * 0.6 ** k, t + 0.003)
        envelope.gain.exponentialRampToValueAtTime(0.00001, t + 0.22)
        if (ctx.createStereoPanner) {
          const pan = ctx.createStereoPanner()
          pan.pan.value = pans[k]
          envelope.connect(pan).connect(ctx.destination)
        } else envelope.connect(ctx.destination)
        const osc = ctx.createOscillator()
        osc.type = 'triangle'
        osc.frequency.value = 440
        osc.connect(filter)
        if (k === 4) osc.onended = () => { if (active.current === ctx) stop() }
        osc.start(t)
        osc.stop(t + 0.23)
      }
      setPlaying(true)
    } catch {
      if (ctx && active.current !== ctx) return
      stop()
      setError('Audio preview unavailable. You can still copy the values.')
    }
  }
  return { play, stop, error, playing }
}
