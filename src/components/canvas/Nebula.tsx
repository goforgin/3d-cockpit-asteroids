import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

export const Nebula = () => {
  const nebulaRef = useRef<THREE.Group>(null!)

  useFrame((state) => {
    if (nebulaRef.current) {
      nebulaRef.current.position.copy(state.camera.position)
    }
  })

  return (
    <group ref={nebulaRef}>
      <mesh position={[-800, 200, -1200]}>
        <sphereGeometry args={[900, 32, 32]} />
        <meshBasicMaterial
          color="#1a3355"
          transparent
          opacity={0.045}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.BackSide}
        />
      </mesh>
      <mesh position={[900, -300, -1000]}>
        <sphereGeometry args={[700, 32, 32]} />
        <meshBasicMaterial
          color="#3a1540"
          transparent
          opacity={0.045}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.BackSide}
        />
      </mesh>
      <mesh position={[200, 600, -1400]}>
        <sphereGeometry args={[500, 32, 32]} />
        <meshBasicMaterial
          color="#0d3a3a"
          transparent
          opacity={0.045}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.BackSide}
        />
      </mesh>
    </group>
  )
}
