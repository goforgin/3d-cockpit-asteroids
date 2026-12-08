import { useFrame } from '@react-three/fiber'
import { useRef, useMemo } from 'react'
import * as THREE from 'three'
import { useGameStore } from '../../store/gameStore'
import { inputManager } from '../../game/input'
import { getGlowTexture } from './particleTextures'

const MAX_PARTICLES = 80

// Preallocate pools
const positionsArray = new Float32Array(MAX_PARTICLES * 3)
const colorsArray = new Float32Array(MAX_PARTICLES * 3)
const lifeArray = new Float32Array(MAX_PARTICLES)
const maxLifeArray = new Float32Array(MAX_PARTICLES)
const velArray = new Float32Array(MAX_PARTICLES * 3)

// Reusable vectors
const _forward = new THREE.Vector3()
const _rearPos = new THREE.Vector3()
const _spreadVec = new THREE.Vector3()

export const ThrustParticles = () => {
  const particleRef = useRef<THREE.Points>(null!)
  const particleRef2 = useRef<THREE.Points>(null!)
  const activeCountRef = useRef(0)
  
  // Color constants
  const colorStart = useMemo(() => new THREE.Color(1, 0.95, 0.55), [])
  const colorMid = useMemo(() => new THREE.Color(1, 0.45, 0.1), [])
  const colorEnd = useMemo(() => new THREE.Color(0.6, 0.08, 0.02), [])
  
  useFrame((_, delta) => {
    const ship = useGameStore.getState().state.ship
    
    // Check if thrust (X) is held
    const isThrusting = inputManager.isKeyHeld('x')
    
    if (isThrusting) {
      // Emit 4-6 particles per frame
      const count = 4 + Math.floor(Math.random() * 3)
      
      // Get rear position
      _forward.set(0, 0, -1).applyEuler(new THREE.Euler(ship.rotation.pitch, ship.rotation.yaw, 0, 'YXZ'))
      _rearPos.set(ship.position.x, ship.position.y, ship.position.z).sub(_forward.clone().multiplyScalar(1.5))
      
      for (let i = 0; i < count; i++) {
          if (activeCountRef.current >= MAX_PARTICLES) break
        
          const idx = activeCountRef.current
          const offset = idx * 3
        
          // Small spread around rear of ship
          const spread = 0.25
          _spreadVec.set(
            (Math.random() - 0.5) * spread,
            (Math.random() - 0.5) * spread,
            (Math.random() - 0.5) * spread
          )
        
          // Position
          positionsArray[offset] = _rearPos.x + _spreadVec.x
          positionsArray[offset + 1] = _rearPos.y + _spreadVec.y
          positionsArray[offset + 2] = _rearPos.z + _spreadVec.z
        
          // Velocity: rearward with some spread
          const baseVel = 6
          velArray[offset] = _forward.x * -baseVel + (Math.random() - 0.5) * 3
          velArray[offset + 1] = _forward.y * -baseVel + (Math.random() - 0.5) * 3
          velArray[offset + 2] = _forward.z * -baseVel + (Math.random() - 0.5) * 3
        
          // Life
          lifeArray[idx] = 0
          maxLifeArray[idx] = 0.35 + Math.random() * 0.25
        
          activeCountRef.current++
      }
    }
    
    // Integrate and compact particles
    let writeIdx = 0
    const activeCount = activeCountRef.current
    
    for (let readIdx = 0; readIdx < activeCount; readIdx++) {
      const offset = readIdx * 3
      
      // Update life
      lifeArray[readIdx] += delta
      
      // Kill if expired
      if (lifeArray[readIdx] >= maxLifeArray[readIdx]) {
          continue
      }
      
      // Move to write position if different
      if (writeIdx !== readIdx) {
          const writeOffset = writeIdx * 3
          positionsArray[writeOffset] = positionsArray[offset]
          positionsArray[writeOffset + 1] = positionsArray[offset + 1]
          positionsArray[writeOffset + 2] = positionsArray[offset + 2]
          velArray[writeOffset] = velArray[offset]
          velArray[writeOffset + 1] = velArray[offset + 1]
          velArray[writeOffset + 2] = velArray[offset + 2]
          lifeArray[writeIdx] = lifeArray[readIdx]
          maxLifeArray[writeIdx] = maxLifeArray[readIdx]
      }
      
      // Integrate position
      const writeOffset = writeIdx * 3
      positionsArray[writeOffset] += velArray[writeOffset] * delta
      positionsArray[writeOffset + 1] += velArray[writeOffset + 1] * delta
      positionsArray[writeOffset + 2] += velArray[writeOffset + 2] * delta
      
      writeIdx++
    }
    
    activeCountRef.current = writeIdx
  })
  
  // Update colors every frame based on life
  const activeCount = activeCountRef.current
  for (let i = 0; i < activeCount; i++) {
    const t = lifeArray[i] / maxLifeArray[i]
    const offset = i * 3
    
    // Color life ramp: start -> mid -> end
    let r, g, b
    if (t < 0.5) {
      // Start to mid
      const t2 = t * 2
      r = colorStart.r + (colorMid.r - colorStart.r) * t2
      g = colorStart.g + (colorMid.g - colorStart.g) * t2
      b = colorStart.b + (colorMid.b - colorStart.b) * t2
    } else {
      // Mid to end
      const t2 = (t - 0.5) * 2
      r = colorMid.r + (colorEnd.r - colorMid.r) * t2
      g = colorMid.g + (colorEnd.g - colorMid.g) * t2
      b = colorEnd.b + (colorEnd.b - colorMid.b) * t2
    }
    
    // Alpha fade based on life
    const alpha = 1 - t
    
    colorsArray[offset] = r * alpha
    colorsArray[offset + 1] = g * alpha
    colorsArray[offset + 2] = b * alpha
  }
  
  if (activeCount === 0) {
    return null
  }
  
  // Update buffer attributes
  if (particleRef.current) {
    particleRef.current.geometry.attributes.position.needsUpdate = true
    particleRef.current.geometry.attributes.color.needsUpdate = true
  }
  if (particleRef2.current) {
    particleRef2.current.geometry.attributes.position.needsUpdate = true
    particleRef2.current.geometry.attributes.color.needsUpdate = true
  }
  
  return (
    <>
      {/* Main thrust particles */}
      <points ref={particleRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={activeCount}
              array={positionsArray}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              count={activeCount}
              array={colorsArray}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            map={getGlowTexture()}
            size={0.55}
            sizeAttenuation
            vertexColors
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
        />
      </points>
      
      {/* Optional: second layer for soft bloom core (larger, lower opacity) */}
      <points ref={particleRef2}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={activeCount}
              array={positionsArray}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              count={activeCount}
              array={colorsArray}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            map={getGlowTexture()}
            size={0.85}
            sizeAttenuation
            vertexColors
            transparent
            opacity={0.45}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
        />
      </points>
    </>
  )
}
