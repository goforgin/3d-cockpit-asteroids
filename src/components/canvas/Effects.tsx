import { EffectComposer } from '@react-three/postprocessing'
import { Bloom } from '@react-three/postprocessing'
import { Vignette } from '@react-three/postprocessing'
import { ChromaticAberration } from '@react-three/postprocessing'
import { Component, ReactNode } from 'react'
import { UnsignedByteType, Vector2 } from 'three'
import { useGameStore } from '../../store/gameStore'

const Composer = () => {
  const hyperspaceFlashUntil = useGameStore((state) => state.hyperspaceFlashUntil)
  const now = Date.now()
  const isHyperspaceFlash = now < hyperspaceFlashUntil
  
  // Calculate bloom intensity: base 0.5 + boost up to 0.15 during flash
  const bloomIntensity = isHyperspaceFlash
    ? 0.5 + (1 - (hyperspaceFlashUntil - now) / 400) * 0.15
    : 0.5
  
  // Chromatic aberration offset: animate from 0.008 to 0 during flash
  const abberationOffset = isHyperspaceFlash
    ? new Vector2(0.008 * (1 - (hyperspaceFlashUntil - now) / 400), 0.008 * (1 - (hyperspaceFlashUntil - now) / 400))
    : new Vector2(0, 0)

  // Unsigned byte + no MSAA: HDR half-float + additive bursts stored Inf
  // in the composer buffer and bloomed the whole view into a stuck white
  // screen. 8x MSAA on top of four aux cameras was also enough to hang the GPU.
  return (
    <EffectComposer multisampling={0} frameBufferType={UnsignedByteType}>
      <Bloom
        intensity={bloomIntensity}
        radius={0.35}
        luminanceThreshold={0.85}
        luminanceSmoothing={0.85}
      />
      <Vignette
        offset={0.35}
        darkness={0.55}
      />
      {isHyperspaceFlash ? (
        <ChromaticAberration
          offset={abberationOffset}
          radialModulation={false}
          modulationOffset={0.15}
        />
      ) : (
        <></>
      )}
    </EffectComposer>
  )
}

class EffectsGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) return null
    return this.props.children
  }
}

export const Effects = () => (
  <EffectsGuard>
    <Composer />
  </EffectsGuard>
)
