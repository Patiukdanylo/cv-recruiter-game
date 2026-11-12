# 03 · The 3D room

A daylight meeting room on a high floor of Kestrel Labs, with a glass wall and a city skyline. It sits behind the UI on every screen. The reference implementation is the `buildRoom()` function in `reference/prototype.html` (plain three.js); port it to `@react-three/fiber` components with the same values.

## 1. Rules

- Built from code only: boxes, rounded boxes, cylinders, spheres, planes, canvas textures. No GLB/GLTF files, no HDRI downloads.
- Reflections come from `RoomEnvironment` through `PMREMGenerator` (bundled with three, no network).
- three.js version: pin `three@0.160.x`; matching `@react-three/fiber@8` and `@react-three/drei@9`.
- The room never blocks the UI. If WebGL fails, show the CSS fallback background `linear-gradient(180deg, #A9CDF5 0%, #E6EEF7 60%, #D9D2C7 100%)` and carry on.
- Units are metres. Origin on the floor in the room's centre line. −z points to the window.

## 2. Renderer

| Setting | Value |
|---|---|
| Antialias | on |
| Pixel ratio | `min(devicePixelRatio, 1.75)` laptop, `min(dpr, 1.5)` phone, `1` on the low tier |
| Colour space | sRGB output |
| Tone mapping | ACES Filmic, exposure 0.9 |
| Shadows | PCF soft, 2048 map (1024 on phone, off on low tier) |
| Background | vertical gradient canvas texture: `#5E9BE6` (top) → `#B9D5F3` (55 %) → `#EEF3F8` (75 %) → `#E2E6EA` (bottom) |
| Fog | linear, `#DCE6F1`, near 70, far 520 |

**Quality tiers.** Start at "high" on laptops and "medium" on phones. Measure the frame rate for the first 2 seconds: below 40 fps drop one tier; below 20 fps on "low", stop rendering the room and show the CSS fallback. Low tier: no shadows, half the city buildings, no plants.

## 3. Room shell (10 m wide × 10 m deep × 3.2 m high)

| Part | Geometry and position | Material |
|---|---|---|
| Floor | plane 10 × 10, centre (0, 0, −2) | `#CDC6BC`, roughness 0.34 (polished concrete) |
| Ceiling | plane 10 × 10 at y 3.2 | `#F2F1EE`, roughness 0.95 |
| Back wall | plane 10 × 3.2 at z 3 | `#ECEAE5`, roughness 0.9 |
| Left wall | plane at x −5 | `#ECEAE5` |
| Right wall | dark backing plane `#3A2D24` at x 5 + 82 vertical oak slats (0.045 × 3.2 × 0.06), every 0.12 m from z −6.95; alternate `#B5875C` / `#A97C52` (InstancedMesh) | roughness 0.7 |
| Rug | box 5.6 × 0.01 × 3.2 at (0, 0.005, −3) | `#8E9196`, roughness 1 |

## 4. Window wall (z = −7)

- Vertical mullions every 1.25 m from x −5 to 5: box 0.06 × 3.2 × 0.1, `#1B1C1F`, roughness 0.45, metalness 0.4.
- Horizontal frames: bottom (0.06 tall), top (0.08 tall), transom at y 2.55 (0.035 tall).
- Glass: plane 10 × 3.2 at z −7.03, `MeshPhysicalMaterial` colour `#DDEBFA`, opacity 0.1, roughness 0.02, `depthWrite: false`, casts no shadow.

## 5. City outside

- Ground plane 900 × 900 at y −90, `#BBC4CC`. (We are about 90 m up.)
- 260 buildings in one InstancedMesh (unit box, white material roughness 0.45, metalness 0.25, per-instance colour). Seeded random (seed 7) so every device sees the same skyline. For each: z in −30…−310, x spread widening with distance, height 40–120 (near) or 40–190 (far), footprint 10–28 m, small random y rotation. Colours cycle: `#B7C3CF #D3DAE1 #93A4B6 #DDD6CA #7F95AB #C4CCD4 #6E8399`.
- 3 landmark glass towers (rounded boxes, `#6E8399`, roughness 0.12, metalness 0.7): (−38, z −70, h 190, w 18), (24, −95, 230, 22), (70, −60, 150, 16).

## 6. Lighting

| Light | Settings |
|---|---|
| Hemisphere | sky `#EAF3FF`, ground `#B9A88F`, intensity 0.6 |
| Sun (directional) | `#FFF0DC`, intensity 3.4, position (7, 5.2, −22), target (−0.5, 0, −1.5). Low angle so it enters through the glass and throws mullion shadows across the floor and table. Shadow camera ±9, near 1, far 60, bias −0.0004, normalBias 0.02 |
| Fill (point) | `#FFF6EA`, intensity 6, distance 9, decay 2, at (0, 2.6, −2) |
| Ceiling light lines | 4 emissive boxes 2.4 × 0.02 × 0.08 at y 3.19, z −5.5, −3, −0.5, 2 |
| Pendant over table | black rounded bar 3 × 0.05 × 0.14 at (0, 2.3, −3), emissive strip underneath, two thin suspension wires |

## 7. Furniture and props

| Object | Spec |
|---|---|
| Meeting table | rounded top 4.4 × 0.06 × 1.5 at (0, 0.75, −3), `#F4F3F0`, roughness 0.22; two slab legs 0.1 × 0.72 × 1.1 at x ±1.6, `#2A2B2E`, metalness 0.5 |
| 8 chairs | 4 each side at x −1.5, −0.5, 0.5, 1.5; z −1.9 (facing the window) and −4.1 (rotated 180°), slight random offset and turn. Seat rounded 0.5 × 0.08 × 0.48 at y 0.47; back 0.48 × 0.5 × 0.07 tilted −0.12 rad; fabric `#3B414A` roughness 0.92; post and 5-star base `#9EA3A9` metalness 0.85 |
| Laptop | open, at (0.7, 0.78, −2.55), turned 0.25 rad; aluminium `#C9CBCF` metalness 0.75; screen emissive `#2D5BFF` at 0.35 |
| Printed CVs | 3 A4 sheets (0.21 × 0.297) lying on the table with canvas textures: candidate name, a short accent bar, grey text lines. Names: Mei Tanaka, Omar Siddiqui, Sofia Marín |
| Cups | 3 ceramic cylinders `#FAFAF8` |
| Carafe | transparent cylinder `#E8F3FF`, opacity 0.35 |
| Plants | 2: charcoal pot `#2E3033`, thin trunk, crown of 26 spheres in `#56784D` / `#466A40`. At (4.25, −6.3) and (−4.3, 2.3, scale 0.85) |
| Wall screen | left wall, rounded black frame 2.1 × 1.22, screen plane 2.0 × 1.125 at (−4.93, 1.62, −3.2) facing +x. `MeshBasicMaterial` with a canvas texture, not tone-mapped |

## 8. The wall screen is live

The wall screen is drawn on a 1024 × 576 canvas and redrawn when data changes (at most once a second):

- Background `#0F1626`. Header "KESTREL LABS · TALENT TEAM" (700, 26 px, `#8B95A8`), title "Live ranking" (800, 54 px, white), subtitle "Candidates reviewed: 7 of 12" for players or "18 of 28 players finished" for the host.
- Top 5 rows (700, 32 px): rank, name, score right-aligned. The current player's row has an accent `#2D5BFF` rounded background with white text.
- Lobby (host): the screen shows "Join at cvrecruiter.app · code KX7Q" instead of the ranking.

## 9. Camera

- Perspective, fov 46 (laptop) / 62 (phone), near 0.05, far 1200.
- Base position (3.15, 1.62, 1.85), looking at (−0.9, 1.05, −4.3).
- Drift: x += sin(t·0.09)·0.18, y += sin(t·0.13)·0.03. Mouse parallax: x −= mouseX·0.35, y += mouseY·0.12 (mouse in −0.5…0.5, smoothed 4 % per frame). None of this with reduced motion.
- Make room for the UI with `camera.setViewOffset`: on laptop shift the view by 55 % of the panel width; on phone by 75 % of the sheet height (see `size()` in the prototype). When the player taps **View room**, clear the offset.
- Host view: camera at (2.2, 1.55, 0.8) looking at the wall screen (−4.93, 1.62, −3.2) so the live ranking is large on the projector; the final screen slowly orbits ±0.3 m.

## 10. Performance budget

- Under 120 draw calls (use InstancedMesh for slats, buildings, chair parts where possible).
- Under 1.5 MB of JavaScript for the 3D chunk, loaded lazily after the UI is interactive.
- 60 fps on a 2021 MacBook Air; 30 fps or better on an iPhone 11 / mid-range Android on the medium tier.
- Pause the render loop when the tab is hidden.
