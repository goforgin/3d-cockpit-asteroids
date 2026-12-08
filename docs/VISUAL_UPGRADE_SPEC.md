# Visual Upgrade Spec — 3D Cockpit Asteroids

Paste this whole document (or one PHASE at a time) into GitHub Copilot Chat / agent mode.
Target model: local non-reasoning coder (qwen3-coder-next).
Goal: make the game look richer while staying **100% code/procedural** (no GLB, no external texture downloads).

---

## ROLE

You are implementing visual upgrades in an existing React Three Fiber + Three.js game.
Edit only the files listed in each phase.
Do not invent new gameplay systems.
Do not refactor unrelated code.
Do not change collision, scoring, input bindings, wave logic, or store shape unless a phase explicitly says so.
Keep TypeScript compiling (`npm run build` must pass).

---

## GLOBAL HARD CONSTRAINTS (READ FIRST — NEVER VIOLATE)

1. **NO white-screen / stuck bloom bug**
   - Keep `EffectComposer` at `multisampling={0}` and `frameBufferType={UnsignedByteType}` in `src/components/canvas/Effects.tsx`.
   - Do **not** switch to HalfFloat / Float frame buffers.
   - Do **not** raise Bloom `intensity` above `0.7`.
   - Do **not** lower Bloom `luminanceThreshold` below `0.75`.
   - Prefer `toneMapped={false}` only on small emissive VFX (lasers, engine rings, explosion sparks), not on huge meshes.

2. **NO shadows**
   - Do not enable `castShadow` / `receiveShadow` / shadow maps. Too expensive with aux monitor cameras.

3. **Cockpit near-clip safety**
   - Camera `near = 0.12`. Any new cockpit mesh must stay at roughly `z >= 0.25` in the inner yawed group (see comments in `Ship.tsx`). Never place large flat geometry near the camera that covers the lower FOV.

4. **MonitorFeeds blend safety**
   - `MonitorFeeds.tsx` already resets GL blend state after rendering aux cameras. Do not remove those resets. If you add new additive materials, they must still work after `gl.resetState()` / blend restore.

5. **Toroidal wrap drawing**
   - Asteroids/enemies/lasers/explosions are drawn with `wrapDelta(..., PLAY_SPACE_SIZE)`. Do not break that pattern when editing visuals.

6. **No new npm dependencies** unless a phase explicitly allows one. Prefer Three.js + existing `@react-three/postprocessing` effects (`Bloom`, `Vignette`, `ChromaticAberration`, `Noise`).

7. **Keep Orbitron + cyan/green sci-fi HUD language** (`#00ffcc`, `#00ff88`, cyan accents). Do not switch to purple UI themes.

8. Work **one PHASE at a time**. Finish a phase, ensure the game still runs, then do the next.

---

## CURRENT BASELINE (what exists today)

Stack: Vite + React 18 + Three r0.167 + R3F + drei + `@react-three/postprocessing` + Zustand + Tailwind + Orbitron.

Key visual files:
- `src/components/canvas/Scene.tsx` — Stars, ambient + 2 directionals, scene graph
- `src/components/canvas/Effects.tsx` — Bloom (0.35 / thresh 0.92) + Vignette
- `src/components/canvas/Ship.tsx` — gray box cockpit pillars only
- `src/components/canvas/CockpitConsole.tsx` — currently returns `null`
- `src/components/canvas/Asteroid.tsx` + `src/game/procedural.ts` — flat-shaded brown icospheres; seed broken (`Math.random` inside displace)
- `src/components/canvas/Planets.tsx` — solid-color spheres + atmosphere shells + rings
- `src/components/canvas/LaserBolt.tsx` — cyan cylinder + additive glow
- `src/components/canvas/ThrustParticles.tsx` — React-state square Points (buggy `getDelta()` calls)
- `src/components/canvas/ShieldBubble.tsx` — BackSide Fresnel cyan rim
- `src/components/canvas/ExplosionField.tsx` + `particleTextures.ts` — good billboard instanced sparks/smoke (reuse this pattern)
- `src/components/hud/*` + `src/index.css` — Orbitron HUD, CRT radar, metallic dash
- Hyperspace gameplay exists in `src/game/hyperspaceSystem.ts` but **has no visual FX**

---

# PHASE 1 — Fix asteroid procedural look (highest impact)

### Files
- `src/game/procedural.ts`
- `src/components/canvas/Asteroid.tsx`

### Tasks

#### 1A. Fix deterministic seeding in `displaceGeometry`
Current bug: `const random = () => seededRandom(seed + Math.random())` is NOT deterministic.

Replace with a proper seeded RNG closure:

```ts
function makeRng(seed: string) {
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
```

Use `const random = makeRng(seed)` inside `displaceGeometry`. Remove the `seededRandom(seed + Math.random())` line.

#### 1B. Richer multi-octave displacement
In `displaceGeometry`, instead of one random push per vertex, apply 2–3 octaves of radial noise:

For each vertex normal `n`:
- `d1 = (random() - 0.5) * 2 * amount`
- `d2 = (random() - 0.5) * 2 * amount * 0.45`
- `d3 = (random() - 0.5) * 2 * amount * 0.2`
- `displacement = d1 + d2 + d3`

Still call `geometry.computeVertexNormals()` at the end.

#### 1C. Per-asteroid color variation
Change `getAsteroidColor(type, seed?: string)` (or add `getAsteroidColorVariant(type, id)`):

Base colors stay roughly:
- large `#5a4a3a`
- medium `#6b5a4a`
- small `#7a6a5a`

Then nudge HSL lightly from seed (±0.03 hue, ±0.05 lightness) using Three.js `Color` so rocks are not identical.

In `Asteroid.tsx`, pass `id` into the color helper.

#### 1D. Material upgrade in `Asteroid.tsx`
Keep `flatShading={true}` (chunky rock look is good).

Update material props:
- `roughness={0.95}`
- `metalness={0.08}`
- Add subtle emissive for depth: `emissive={color}` with `emissiveIntensity={0.04}` (very low — must not bloom)

Optional (recommended): raise detail one step:
- large detail `3` (was 2)
- medium detail `2` (was 1)
- small detail `1` (was 0)

Keep displacement amount ≈ `radius * 0.18` (slightly more rugged than 0.15).

### Acceptance
- Same asteroid `id` always produces the same shape/color across reloads.
- Rocks look chunkier and more varied; still brown/gray rock, not neon.
- No gameplay changes.

---

# PHASE 2 — Lighting + space atmosphere

### Files
- `src/components/canvas/Scene.tsx`
- Optionally new helper component in same folder: `Nebula.tsx` (only if needed)

### Tasks

#### 2A. Retune lights in `Scene.tsx`
Replace current light intensities with:

```tsx
<ambientLight intensity={0.28} color="#a8b4c8" />
<directionalLight position={[100, 120, 60]} intensity={1.55} color="#fff2e0" />
<directionalLight position={[-120, -60, -100]} intensity={0.55} color="#6a8cff" />
{/* subtle fill from “below” so rocks aren’t black underneath */}
<directionalLight position={[40, -180, 20]} intensity={0.22} color="#445566" />
```

Do not add many point lights at scene root (expensive + bloom risk).

#### 2B. Richer starfield
Update `<Stars />` props:
- `radius={450}`
- `depth={70}`
- `count={9000}`
- `factor={5}`
- `saturation={0.35}`
- keep `fade` and `speed={0.4}`
- keep slow rotation on `starRef` (existing `elapsedTime * 0.05` is fine; or `0.03`)

#### 2C. Soft nebula backdrop (procedural, no textures)
Add a simple nebula: 2–3 large, very transparent, additive back-facing spheres or planes far from camera, parented so they stay roughly camera-centered (same idea as Planets: pin group to camera position each frame).

Suggested approach — create `src/components/canvas/Nebula.tsx`:
- Group pinned to `camera.position` each frame
- Three `<mesh>` spheres at offsets like `[-800,200,-1200]`, `[900,-300,-1000]`, `[200,600,-1400]`
- Radii `500–900`
- Materials: `meshBasicMaterial` with colors `#1a3355`, `#3a1540`, `#0d3a3a`, `transparent`, `opacity={0.045}`, `blending={THREE.AdditiveBlending}`, `depthWrite={false}`, `side={THREE.BackSide}`
- VERY low opacity is required so monitors / bloom don’t wash out

Mount `<Nebula />` in `Scene.tsx` **after** `<color>` / Stars and **before** gameplay objects.

### Acceptance
- Darker, moodier space with soft color washes behind stars
- Asteroids still readable
- No full-screen haze / milky fog

---

# PHASE 3 — Post-processing polish (careful)

### Files
- `src/components/canvas/Effects.tsx`

### Tasks

Keep `EffectsGuard`, `UnsignedByteType`, `multisampling={0}`.

Update Bloom to a slightly punchier but still safe set:

```tsx
<Bloom
  intensity={0.5}
  radius={0.35}
  luminanceThreshold={0.85}
  luminanceSmoothing={0.85}
/>
```

Keep Vignette roughly:
```tsx
<Vignette offset={0.35} darkness={0.55} />
```

Add film grain via existing postprocessing export if available:

```tsx
import { Noise } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'

<Noise
  opacity={0.12}
  premultiply
  blendFunction={BlendFunction.SOFT_LIGHT}
/>
```

If `Noise` / `BlendFunction` import fails TypeScript, skip Noise and keep Bloom+Vignette only — do not add packages.

Do **not** add DepthOfField or SSAO.

### Acceptance
- Lasers / saucer engines bloom a bit more
- Screen is never stuck white after explosions
- Grain is subtle, not muddy

---

# PHASE 4 — Thrust particles overhaul

### Files
- `src/components/canvas/ThrustParticles.tsx`
- Reuse `getGlowTexture` from `src/components/canvas/particleTextures.ts`

### Problem to fix
Current system:
- calls `state.clock.getDelta()` multiple times per frame (destructive)
- uses React `setState` every frame
- square untextured points look cheap

### Rewrite requirements
Rewrite `ThrustParticles` as a **ref-driven** particle pool (no React state for particle arrays).

Pattern:
1. Preallocate pools: `positions: Float32Array(MAX*3)`, `colors: Float32Array(MAX*3)`, `life: Float32Array(MAX)`, `maxLife`, `vel`.
2. `MAX_PARTICLES = 80`.
3. In `useFrame((_, delta)`:
   - Read ship from store
   - If thrusting (`inputManager.isKeyHeld('x')`), spawn 4–6 particles at rear (`forward * -1.5`) with small spread and rearward velocity
   - Integrate positions with **the single `delta` argument** (never `getDelta()`)
   - Kill when life >= maxLife; compact or mark inactive
4. Update `bufferAttribute.needsUpdate = true` on position/color attrs.
5. Material:

```tsx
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
```

Color life ramp:
- start: bright white-yellow `(1, 0.95, 0.55)`
- mid: orange `(1, 0.45, 0.1)`
- end: deep red `(0.6, 0.08, 0.02)` with alpha/life fade via color darkening

Optional: second `points` layer with larger size / lower opacity for a soft bloom core (keep total particles modest).

### Acceptance
- Holding X shows a smooth flame trail behind the ship
- No square pixels
- No frame hitch from React state thrashing
- Gameplay thrust unchanged

---

# PHASE 5 — Laser + enemy bolt punch

### Files
- `src/components/canvas/LaserBolt.tsx`
- `src/components/canvas/EnemyBulletField.tsx`

### LaserBolt changes
1. Core material: switch to `meshBasicMaterial` (or keep Standard but set `toneMapped={false}`) with:
   - `color="#eaffff"`
   - `emissive` only if Standard: `#00ffff`, `emissiveIntensity={6}`
2. Glow cylinder opacity `0.32` (was 0.22), color `#66ffff`
3. Tip light: `intensity={1.2}`, `distance={18}`
4. Add a small tip sprite or sphere (`sphereGeometry args={[0.22, 8, 8]}`) with additive cyan `meshBasicMaterial` opacity `0.7`, `toneMapped={false}`

### Enemy bolts
Slightly increase halo opacity to `0.35` and ensure materials use `toneMapped={false}` on emissive cores so Bloom phase 3 picks them up.

Do not change bullet speeds / damage / spawn logic.

---

# PHASE 6 — Shield visual upgrade

### Files
- `src/components/canvas/ShieldBubble.tsx`

### Tasks
Keep BackSide + AdditiveBlending + transparent + depthWrite false + sphere radius 4.

Enhance fragment shader:
1. Keep Fresnel rim `pow(rim, 2.2)`.
2. Add a soft hexagonal-ish screen pattern using view-space UVs approximated from `vNormal` (or `gl_FragCoord`):

```glsl
float hex = abs(fract(vNormal.x * 8.0) - 0.5) * abs(fract(vNormal.y * 8.0) - 0.5);
float pattern = smoothstep(0.08, 0.02, hex);
float glow = pow(rim, 2.2) * uIntensity;
glow += pattern * pow(rim, 1.4) * 0.25 * uIntensity;
gl_FragColor = vec4(uColor, glow);
```

3. Color: change uniform default to `#4de2ff` (slightly brighter cyan).
4. Pulse: keep similar, maybe `0.9 + 0.5 * sin(time * 7)`.
5. Optional: when shield first activates, briefly boost `uIntensity` to `2.0` then ease to pulse (requires reading shield activation time if available; if awkward, skip).

Do not change shield gameplay (`shieldSystem.ts`).

---

# PHASE 7 — Hyperspace visual FX (missing today)

### Goal
When Shift hyperspace succeeds, play a short camera/post FX burst (~0.35–0.5s).

### Files (minimal invasive approach)
- `src/store/gameStore.ts` OR ship type — only if needed for a timestamp
- Prefer **local visual state** to avoid store churn:

Recommended approach:
1. In `src/hooks/useGameSimulation.ts` where hyperspace success is detected (`hyperspaceResult.ship !== shieldedShip`), also set a module-level or store field `hyperspaceFlashUntil = now + 400`.
2. Simplest store addition (allowed for this phase only):
   - Add `hyperspaceFlashUntil: number` to game state (default `0`)
   - On successful hyperspace, set it to `Date.now() + 400`
   - Reset to `0` on `startGame`

3. In `Effects.tsx`, read `hyperspaceFlashUntil` from the store (via a small inner component that can use hooks):

While `Date.now() < hyperspaceFlashUntil`:
- Temporarily raise Bloom intensity toward `0.65`
- Enable `<ChromaticAberration offset={[0.004, 0.004]} />` (or animate offset from 0.008 → 0)

Import:
```ts
import { ChromaticAberration } from '@react-three/postprocessing'
```

4. Optional HUD flash: in a small overlay or `ShipHitOverlay`-style div, brief full-screen radial white/cyan flash opacity 0.25 fading out — CSS only, 400ms.

### Acceptance
- Successful Shift jump shows a noticeable warp flash
- Effect ends cleanly; no permanent chromatic aberration
- Failed/death hyperspace path unchanged
- Still respects bloom safety caps

---

# PHASE 8 — Procedural cockpit frame richness

### Files
- `src/components/canvas/Ship.tsx`
- Optionally revive geometry inside `src/components/canvas/CockpitConsole.tsx` (HUD stays CSS; this is 3D garnish only)

### Constraints reminder
Inner group is yawed `Math.PI` so +Z is forward. Keep meshes at `z > ~0.25`. Do not cover the center of the view.

### Tasks
Upgrade the gray box frame into a denser canopy without blocking aim:

1. Keep left/right pillars + top bar.
2. Add a thin bottom sill under the windshield: box at `[0, -0.34, 0.42]` size `[1.5, 0.06, 0.1]` — **only if it does not recreate the historic black slab**. If it clips, move to `z=0.5` or omit.
3. Add rivet/detail boxes: tiny emissive cyan strips on pillars (`color="#0a0c10"`, `emissive="#00ffcc"`, `emissiveIntensity={0.8}`, `toneMapped={false}`) size ~`[0.02, 0.08, 0.02]` — 2–3 per pillar.
4. Add a translucent canopy glass: thin box or plane at `[0, 0.05, 0.55]` with:

```tsx
<meshPhysicalMaterial
  color="#7ec8ff"
  transparent
  opacity={0.06}
  roughness={0.05}
  metalness={0}
  transmission={0}  // avoid expensive transmission if issues; opacity alone is fine
  side={THREE.DoubleSide}
  depthWrite={false}
/>
```

Glass must be subtle — player must still see space clearly.

5. Dim the cockpit `pointLight` if glass causes bloom: keep `intensity <= 0.35`.

Do **not** rebuild the full CSS dash in 3D. `CockpitDash.tsx` remains the instrument panel.

### Acceptance
- Cockpit feels more built / metallic
- Center aim view stays clear
- No near-plane black slab regression

---

# PHASE 9 — Planets richer materials

### Files
- `src/components/canvas/Planets.tsx`

### Tasks (keep pinned-to-camera landmark behavior)

1. Raise body segment count only if cheap: keep 64 or use 48 — do not go to 128.
2. On planet body material:
   - `emissiveIntensity={0.55}`
   - Add slight `flatShading={false}`
3. Atmosphere shell: bump opacity from `0.14` → `0.18`, keep BackSide additive/basic.
4. Cloud layer opacity `0.22` → `0.28` where clouds exist.
5. Ring materials: slightly brighter opacities (`0.5 / 0.35 / 0.22`).
6. Optional cheap banding: create a small procedural `CanvasTexture` (256x128) with horizontal noise stripes per planet color and set as `map` on the body material. Cache textures in `useMemo` keyed by color. If this is too complex for the model, skip maps and only tune opacities/emissive.

Do not change planet offsets/radii enough to break landmark feel.

---

# PHASE 10 — Menu / HUD visual polish

### Files
- `src/components/hud/GameOverlay.tsx`
- `src/index.css`
- `src/components/hud/ScoreBoard.tsx` (light touch)
- `tailwind.config.js` (optional tokens)

### Tasks

#### 10A. `index.css`
Add:

```css
.hud-panel {
  background: linear-gradient(180deg, rgba(0, 20, 24, 0.72), rgba(0, 0, 0, 0.82));
  border: 1px solid rgba(0, 255, 204, 0.28);
  box-shadow: 0 0 24px rgba(0, 255, 136, 0.08), inset 0 0 24px rgba(0, 255, 204, 0.05);
  backdrop-filter: blur(2px);
}

.hud-title {
  letter-spacing: 0.18em;
  text-shadow:
    0 0 6px rgba(0, 255, 204, 0.55),
    0 0 18px rgba(0, 255, 136, 0.35),
    0 0 42px rgba(0, 180, 255, 0.2);
}

@keyframes hud-pulse-border {
  0%, 100% { border-color: rgba(0, 255, 204, 0.35); }
  50% { border-color: rgba(0, 255, 204, 0.7); }
}
.hud-cta {
  animation: hud-pulse-border 2.4s ease-in-out infinite;
}
```

#### 10B. `GameOverlay.tsx`
- Wrap the centered content in a `hud-panel` div with padding (`px-10 py-8`) and max width.
- Apply `hud-title` to main titles.
- Apply `hud-cta` to the primary start/resume button.
- Soften backdrop: `bg-black/70` → `bg-black/75` plus a radial vignette via inline style optional:

```tsx
style={{
  background:
    'radial-gradient(ellipse at center, rgba(0,30,40,0.55) 0%, rgba(0,0,0,0.85) 70%)',
}}
```

Keep existing Enter / Esc key handlers exactly.

#### 10C. ScoreBoard
- Slightly increase glow readability; no layout reflow of the dash.
- Keep lives triangles.

### Acceptance
- Menu looks like a sci-fi title card, not plain centered text
- Playing HUD still readable over starfield
- No layout break of CockpitDash monitors/radar

---

# IMPLEMENTATION ORDER FOR THE LOCAL MODEL

Copy **one phase per Copilot request**, in this order:

1. Phase 1 — Asteroids
2. Phase 4 — Thrust (big visible win, isolated file)
3. Phase 2 — Lighting / nebula
4. Phase 5 — Lasers
5. Phase 6 — Shield
6. Phase 3 — Post FX
7. Phase 7 — Hyperspace FX
8. Phase 8 — Cockpit frame
9. Phase 9 — Planets
10. Phase 10 — HUD/menu

After each phase, run:
```bash
npm run build
```
Fix type errors before continuing.

Manual play smoke check after each phase:
- Start game (Enter)
- Thrust (X), fire (Space), shield (Z), hyperspace (Shift)
- Confirm no white screen, no black slab over view, monitors still draw

---

# OUT OF SCOPE (do not implement unless asked)

- Loading `cockpit.glb` / external HDRIs / downloaded textures
- Realtime shadows / SSAO / SSR
- Rewriting MonitorFeeds architecture
- Changing gameplay constants (speeds, radii, wave counts)
- Replacing ExplosionField (already good)
- Purple “AI slop” UI themes, glassmorphism card grids, Inter/Roboto fonts

---

# ONE-SHOT SUPERPROMPT (optional)

If you want a single paste instead of phases, use this:

```
Implement visual upgrades for this React Three Fiber Asteroids cockpit game.
Follow docs/VISUAL_UPGRADE_SPEC.md phases 1,4,2,5,6,3,7,8,9,10 in order.
Obey every GLOBAL HARD CONSTRAINT especially EffectComposer UnsignedByteType, bloom caps, no shadows, cockpit near-clip safety.
Do not add npm packages. Do not change gameplay systems.
After edits, ensure TypeScript still typechecks.
Work file-by-file; prefer ref-based particles for thrust; fix procedural.ts seeding bug; add subtle Nebula; add hyperspace chromatic flash; polish GameOverlay with hud-panel classes.
```
