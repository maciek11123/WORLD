# Elysium 3D World Full Assets

This folder contains a complete copy of all the 3D models, textures, and custom shaders used in the 3D web experience [Elysium](https://elysium.thebenezer.com/).

## Directory Structure

### 📁 `models/`
- **`trees_and_rocks.glb`**: Contains Birch and Pine trees, flowers, and rock boulder geometries.
  - Birch: `IL3DN_Tree_Birch_01` to `_03` (LODs 1–3)
  - Pine: `IL3DN_Tree_Pine_01` to `_03` (LODs 0–2)
  - Flowers: `IL3DN_Plant_Flower_01` to `_03`
  - Boulders: `IL3DN_Rock_Boulder_01.001` to `_03.001`
- **`terrain.glb`**: The full mesh geometry of the low-resolution stylized terrain.
- **`water.glb`**: Meshes for the river, lake, and other water bodies in the scene.
- **`grass.glb`**: High-detail grass blades mesh geometry used for instantiation.
- **`halloween_pumpkin.glb`**: Meshes and textures for the big Jack-O-Lantern pumpkin.

---

### 📁 `textures/`
- **`birch_trunk.webp`**: Bark texture mapping for the Birch trees.
- **`birch_leaves_alpha.webp`**: Alpha cutout mask for Birch leaves.
- **`pine_trunk.webp`**: Bark texture mapping for the Pine trees.
- **`pine_leaves_alpha.webp`**: Alpha cutout mask for Pine leaves.
- **`rock_detail.webp`**: Surface texture mapping applied to the rock boulders.
- **`terrain_mask.webp`**: Texture blending mask for the terrain colors.
- **`terrain_detail.png`**: Detail texture for the terrain ground surfaces.
- **`water_foam_noise.webp`**: Noise map used to generate the moving foam on water surfaces.
- **`cloud_noise.webp`**: Perlin noise texture used in the dynamic clouds shader.
- **`star_voronoi.png`**: Voronoi texture used for the sparkling star field at night.
- **`sky_noise.webp`**: Background noise texture for sky gradient.
- **`grass_alpha.webp`**: Alpha cutout mask for the instanced grass blades.
- **`sphere_texture_color.png` & `sphere_texture_alpha.png`**: Base64 decoded textures used for player/mannequin spheres.
- **`logo.webp`**: Elysium game title logo.

---

### 📁 `shaders/`
Custom WebGL/GLSL shader codes extracted from the game:
- **`shader_de_vertex.glsl` & `shader_de_fragment.glsl`**: Shaders for the **stylized sky dome** (coordinates gradient, sun/moon positions, day/night interpolation).
- **`shader_ce_vertex.glsl` & `shader_ce_fragment.glsl`**: Shaders for the **dynamic clouds and stars system** (Perlin noise blending and Voronoi star sparkles).
- **`shader_le_vertex.glsl` & `shader_le_fragment.glsl`**: Shaders for the **water surface and fog rendering** (wave displacement, depth softness, and fog fade).

---

## Technical Notes for Importing into Blender / Unity / Three.js
1. **Vertex Colors**: Almost all models (`trees_and_rocks.glb`, `terrain.glb`, `grass.glb`) rely on baked **Vertex Colors** for their primary look. Ensure your material settings or shaders display Vertex Colors (in Blender, set Shading to *Attribute* or *Vertex*).
2. **Transparency**: Set materials for leaves and grass to use their corresponding `_alpha` textures as transparency maps with alpha-clipping (Alpha Cutoff = 0.5 - 0.7).
