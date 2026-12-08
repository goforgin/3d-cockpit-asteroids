import { Stars } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { Ship } from './Ship'
import { AsteroidField } from './AsteroidField'
import { LaserField } from './LaserField'
import { Effects } from './Effects'
import { ShieldBubble } from './ShieldBubble'
import { ExplosionField } from './ExplosionField'
import { ThrustParticles } from './ThrustParticles'
import { LockReticle } from './LockReticle'
import { Planets } from './Planets'
import { EnemyField } from './EnemyField'
import { EnemyBulletField } from './EnemyBulletField'
import { MonitorFeeds } from './MonitorFeeds'
import { Nebula } from './Nebula'

export const Scene = () => {
  const starRef = useRef<THREE.Points>(null!)
  
  useFrame((state) => {
    if (starRef.current) {
      starRef.current.name = 'starfield'
      starRef.current.rotation.y = state.clock.elapsedTime * 0.05
    }
  })
  
  return (
    <>
      <color attach="background" args={['#000000']} />
      {/* Enhanced starfield with color saturation */}
      <Stars
        ref={starRef}
        radius={450}
        depth={70}
        count={9000}
        factor={5}
        saturation={0.35}
        fade
        speed={0.4}
      />
      {/* Soft nebula backdrop */}
      <Nebula />
      {/* Space lighting. Directional lights are position-independent, so
          asteroids stay lit no matter how far the ship travels from origin. */}
      <ambientLight intensity={0.28} color="#a8b4c8" />
      {/* Primary "sun" */}
      <directionalLight position={[100, 120, 60]} intensity={1.55} color="#fff2e0" />
      {/* Cool rim fill from the opposite side */}
      <directionalLight position={[-120, -60, -100]} intensity={0.55} color="#6a8cff" />
      {/* Subtle fill from below */}
      <directionalLight position={[40, -180, 20]} intensity={0.22} color="#445566" />
      <Planets />
      <Ship />
      <AsteroidField />
      <EnemyField />
      <EnemyBulletField />
      <LaserField />
      <ShieldBubble />
      <ExplosionField />
      <ThrustParticles />
      <LockReticle />
      <Effects />
      {/* Live camera feeds for dashboard monitors */}
      <MonitorFeeds />
    </>
  )
}
