// Procedural asteroid generation utilities

import * as THREE from 'three'

/**
 * Create a deterministic seeded RNG using xorshift-ish PRNG
 * @param seed String seed for deterministic randomness
 * @returns A function that returns random numbers in [0, 1)
 */
export function makeRng(seed: string): () => number {
  let h = 0
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) - h) + seed.charCodeAt(i)
    h |= 0
  }
  return () => {
    // xorshift-ish
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    // map to [0,1)
    return ((h >>> 0) % 1000000) / 1000000
  }
}

/**
 * Displace vertices of a geometry to create irregular asteroid shape
 * @param geometry Three.js BufferGeometry
 * @param seed String seed for deterministic randomness
 * @param amount Maximum displacement amount
 */
export function displaceGeometry(geometry: THREE.BufferGeometry, seed: string, amount: number): void {
  const positionAttribute = geometry.attributes.position
  const random = makeRng(seed)
  
  // Displace each vertex with multi-octave displacement (3 octaves)
  for (let i = 0; i < positionAttribute.count; i++) {
    const x = positionAttribute.getX(i)
    const y = positionAttribute.getY(i)
    const z = positionAttribute.getZ(i)
    
    // Calculate vertex normal direction
    const length = Math.sqrt(x * x + y * y + z * z)
    const nx = x / length
    const ny = y / length
    const nz = z / length
    
    // Multi-octave displacement
    const d1 = (random() - 0.5) * 2 * amount
    const d2 = (random() - 0.5) * 2 * amount * 0.45
    const d3 = (random() - 0.5) * 2 * amount * 0.2
    const displacement = d1 + d2 + d3
    
    positionAttribute.setX(i, x + nx * displacement)
    positionAttribute.setY(i, y + ny * displacement)
    positionAttribute.setZ(i, z + nz * displacement)
  }
  
  // Recompute normals after displacement
  geometry.computeVertexNormals()
}

/**
 * Get color variation based on asteroid type and seed
 * @param type Asteroid type
 * @param seed String seed for color variation
 */
export function getAsteroidColor(type: 'large' | 'medium' | 'small', seed?: string): string {
  let baseColor: string
  switch (type) {
    case 'large':
      baseColor = '#5a4a3a' // Darker, more weathered
      break
    case 'medium':
      baseColor = '#6b5a4a' // Medium gray
      break
    case 'small':
      baseColor = '#7a6a5a' // Lighter, more jagged
      break
    default:
      baseColor = '#6b5a4a'
  }
  
  if (!seed) {
    return baseColor
  }
  
  // Apply HSL nudging from seed for color variation
  const color = new THREE.Color(baseColor)
  const random = makeRng(seed + '-color')
  
  // Nudge hue by ±0.03, lightness by ±0.05
  const hueNudge = (random() - 0.5) * 0.06
  const lightnessNudge = (random() - 0.5) * 0.1
  
  // Convert to HSL, nudge, convert back
  const hsl = color.getHSL({ h: 0, s: 0, l: 0 })
  hsl.h = Math.max(0, Math.min(1, hsl.h + hueNudge))
  hsl.l = Math.max(0, Math.min(1, hsl.l + lightnessNudge))
  color.setHSL(hsl.h, hsl.s, hsl.l)
  
  return color.getStyle()
}
