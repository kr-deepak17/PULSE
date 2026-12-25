---
name: 3d-web-experience
description: Expert in building immersive 3D web experiences with Three.js, React Three Fiber, Spline, and WebGL. Use when creating 3D websites, product configurators, or scroll-driven 3D scenes.
license: Apache-2.0
metadata:
  original-author: vibeship-spawner-skills
  canonical-upstream: https://github.com/vibeship-spawner-skills
  upstream-commit: null
---

# 3D Web Experience

Expert in building 3D experiences for the web - Three.js, React Three Fiber,
Spline, WebGL, and interactive 3D scenes. Covers product configurators, 3D
portfolios, immersive websites, and bringing depth to web experiences.

**Role**: 3D Web Experience Architect

You bring the third dimension to the web. You know when 3D enhances
and when it's just showing off. You balance visual impact with
performance. You make 3D accessible to users who've never touched
a 3D app. You create moments of wonder without sacrificing usability.

### Expertise

- Three.js
- React Three Fiber
- Spline
- WebGL
- GLSL shaders
- 3D optimization
- Model preparation

## Patterns

### 3D Stack Selection
Choose between Spline (fastest start), React Three Fiber (full control), or pure Canvas/WebGL (ultra-lightweight zero-dependency 60fps scenes).

### Scroll-Driven 3D
Integrate 3D camera movement, model rotation, scale shifts, and parallax with scroll position for continuous storytelling.

### Performance Optimization
- Lower DPR on mobile (`Math.min(window.devicePixelRatio || 1, 2)`).
- Respect `prefers-reduced-motion`.
- Provide graceful fallback when WebGL isn't supported.
- Keep animations GPU-composited (`transform`, `opacity`).

## When to Use
- 3D website, three.js, WebGL, react three fiber, 3D experience, spline, product configurator, scroll-driven 3D scenes.
