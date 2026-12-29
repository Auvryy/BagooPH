/**
 * Procedural WebGL2 seamless liquid-glass fragment shader.
 *
 * Preserves the exact high-contrast sculptural wave refraction, sharp
 * chromatic rim dispersion, hyperbolic-tangent caustic folds, and velvet
 * off-black (#0A0C12) depth of the reference shader — while replacing the
 * stripped column texture with a smooth continuous 2D color field so the
 * entire surface flows as one unbroken glass body.
 *
 * uMaskMode:
 *   0.0 -> Full-bleed surface (loader curtain).
 *   1.0 -> Right-side hero wave carved along the actual curved glass rim and
 *          softly dissolved at the bottom so no horizontal cut ever appears.
 *   2.0 -> ONE unified bottom-peek + full-bleed water-glass footer surface.
 *          Its top edge rises seamlessly out of #FFFFFF along an organic crest
 *          with zero horizontal join between peek and footer.
 */
export const LIQUID_GLASS_VERTEX_SOURCE = `#version 300 es
void main() {
  vec2 position = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(position, 0., 1.);
}`;

export const LIQUID_GLASS_FRAGMENT_SOURCE = `#version 300 es
precision highp float;

uniform vec2 resolution;
uniform float time;
uniform float uScroll;
uniform float uMaskMode;
out vec4 fragColor;

float glow(float distance) {
  return exp(-distance * distance);
}

// Smooth continuous analytical color field matching the reference palette:
// off-black deep indigo margins, electric violet-lilac left curve, vivid royal
// cobalt center, luminous ice-white bloom, and warm golden champagne-peach right.
vec3 reflectedLight(vec2 point, float night) {
  vec2 q = point;
  float driftX = sin(q.y * 2.3 + time * 0.18) * 0.05;
  float driftY = cos(q.x * 2.1 - time * 0.15) * 0.04;

  // Velvety off-black indigo ground (#0A0C12, never pure #000000).
  vec3 ground = vec3(0.036, 0.044, 0.072);

  // Broad electric royal blue core spanning upper-center down through middle.
  vec3 cobalt = vec3(0.09, 0.28, 0.88);
  vec3 azure = vec3(0.18, 0.56, 0.99);
  vec3 icePearl = vec3(0.84, 0.91, 1.0);

  // Saturated violet -> bright magenta-lilac sweeping cleanly along the left fold.
  vec3 violet = vec3(0.46, 0.18, 0.86);
  vec3 lilac = vec3(0.82, 0.56, 0.99);

  // Warm golden amber-peach glow anchoring the right side.
  vec3 peach = vec3(0.98, 0.74, 0.52);
  vec3 warmCream = vec3(0.99, 0.89, 0.76);
  vec3 duskRose = vec3(0.76, 0.45, 0.58);

  vec3 col = ground;

  // Deep royal cobalt spine (vertical-diagonal ribbon, no hard seams).
  float cobaltBand = glow((q.x - 0.44 + driftX * 0.9) / 0.24)
                   * glow((q.y - 0.46 - driftY) / 0.56);
  col = mix(col, cobalt, clamp(cobaltBand * 1.1, 0.0, 1.0));

  // Vivid azure sheen drifting across center-upper fold.
  float azureGlow = glow((q.x - 0.48 - 0.07 * sin(time * 0.24)) / 0.18)
                  * glow((q.y - 0.34 - 0.06 * cos(time * 0.21)) / 0.34);
  col = mix(col, azure, clamp(azureGlow * 0.92, 0.0, 1.0));

  // Amethyst-violet sweep along the left inner glass wall.
  float violetBand = glow((q.x - 0.27 - 0.05 * sin(time * 0.27)) / 0.16)
                   * glow((q.y - 0.62 + 0.07 * sin(q.x * 3.8 + time * 0.19)) / 0.38);
  col = mix(col, violet, clamp(violetBand * 1.05, 0.0, 1.0));

  // Luminous lilac rim glow kissing the left wave fold.
  float lilacBloom = glow((q.x - 0.25 + driftX * 0.6) / 0.12)
                   * glow((q.y - 0.56 - 0.06 * sin(time * 0.29)) / 0.24);
  col += lilac * lilacBloom * 0.52;

  // Pearlescent cyan-white specular core at the central lower swell.
  float pearlCore = glow((q.x - 0.44 + 0.06 * cos(time * 0.23)) / 0.15)
                  * glow((q.y - 0.68 - 0.05 * sin(time * 0.25)) / 0.20);
  col = mix(col, icePearl, clamp(pearlCore * 0.72, 0.0, 1.0));

  // Warm golden champagne-peach sunlight lobe rising on the right interior.
  float warmBand = glow((q.x - 0.70 - 0.05 * sin(time * 0.21 + 0.7)) / 0.18)
                 * glow((q.y - 0.58 - 0.07 * cos(time * 0.24)) / 0.42);
  col = mix(col, peach, clamp(warmBand * 0.96, 0.0, 1.0));

  // Bright warm cream specular center inside the right lobe.
  float warmCore = glow((q.x - 0.69 + 0.04 * cos(time * 0.22)) / 0.10)
                 * glow((q.y - 0.62 - 0.05 * sin(time * 0.26)) / 0.22);
  col += warmCream * warmCore * 0.42;

  // Soft dusky rose bridge in deep mid-right curve.
  float roseBridge = glow((q.x - 0.60) / 0.16)
                   * glow((q.y - 0.74 - 0.05 * driftY) / 0.20);
  col = mix(col, duskRose, clamp(roseBridge * 0.35, 0.0, 1.0));

  // Subtle twilight shift as the glass rotates.
  vec3 twilightTint = vec3(0.76, 0.80, 0.96);
  col = mix(col, col * twilightTint, night * 0.28);

  return clamp(col, 0.0, 1.0);
}

float glassEdgeField(vec2 uv, float turn, float portrait, out float xOut, out float crestOut) {
  float x = uv.x + 0.075 * turn + 0.008
          + 0.032 * sin(5. * uv.y - 0.66 * time - 1.6)
          + 0.011 * sin(8. * uv.y + 1.2 + 0.54 * time);
  float phase = 14.0 * x - 0.78 * time + 3.1;
  float swell = 9.0 * x + 0.72 * time;
  float crest = (0.044 - 0.016 * smoothstep(0.48, 0.92, uv.y)) * (1. - 0.32 * portrait);
  float edge = x - 0.16 + 0.14 * (uv.y - 0.48) + crest * sin(phase) - 0.022 * sin(swell);
  float slope = 1. + 14.0 * crest * cos(phase) - 0.198 * cos(swell);
  edge *= inversesqrt(0.32 + 0.24 * slope * slope);
  xOut = x;
  crestOut = crest;
  return edge;
}

vec3 applyGlassEdge(vec3 color, vec2 uv, float turn, float portrait, out float edgeAlpha) {
  float x = 0.0;
  float crest = 0.0;
  float edge = glassEdgeField(uv, turn, portrait, x, crest);

  // Separate wavelengths strictly at the curved rim for sharp glass refraction.
  float shine = 0.24 + 0.76 * glow((uv.y - 0.36 - 0.22 * sin(time * 0.42)) / 0.28);
  float bend = cos(14. * x + uv.y * 2. - time * 0.74 - 0.14);
  vec3 dist = edge + vec3(-0.0045, -0.0005, 0.005) * bend;
  vec3 rim = dist / (0.0045 + 0.0022 * shine);

  edgeAlpha = smoothstep(-0.008, 0.014, edge);
  vec3 baseOffBlack = vec3(0.036, 0.044, 0.072);
  color = mix(baseOffBlack, color, smoothstep(vec3(-0.009), vec3(0.012), dist));
  color += (1. - color) * exp(-rim * rim) * (shine * 0.78 + 0.09);
  color += vec3(0.14, 0.19, 0.50) * glow((edge + 0.002) / 0.024) * shine;
  color += vec3(0.24, 0.09, 0.36) * glow((edge - 0.022) / 0.038) * (0.48 - 0.34 * bend);
  return color;
}

void main() {
  vec2 rawUv = gl_FragCoord.xy / resolution;
  vec2 uv = rawUv;
  float aspect = resolution.x / max(resolution.y, 1.0);
  float portrait = 1. - smoothstep(0.5, 1.45, aspect);
  uv.y = 0.5 + (0.5 - uv.y) * (1. + 0.28 * portrait);
  uv.x += 0.065 * portrait * sin(6.0 * uv.y + 0.68 * time + 0.6);

  float t = time + uScroll * 1.1;
  float turn = 0.5 - 0.5 * cos(t * 0.30);
  float waves = 0.78 + 0.22 * smoothstep(0.5, 2.5, aspect);

  vec2 p = uv;
  p.x += 0.018 * sin(5. * p.y + 6.8 * p.x + 0.78 * t)
       + 0.028 * sin(5.8 * p.x - 2.8 * p.y - 0.58 * t);
  p.y += waves * (0.042 * sin(6.8 * p.x + 2.1 * p.y - 0.66 * t + 0.2)
                + 0.024 * sin(12.2 * p.x + 0.86 * t - 2.0 * p.y));
  p.x += 0.021 * sin(6.8 * p.y - 2.9 * p.x - 0.60 * t);
  p += vec2(0.08, -0.14) * turn;

  vec2 flow = p;
  flow.y += waves * (0.068 * sin(10.2 * p.x - 0.65 * t + 2.0)
                   - 0.064 * cos(5.8 * p.x + 0.45 * t)
                   + 0.022 * sin(16.0 * p.x - 2.8 - 0.70 * t + 3.2 * p.y));
  flow.x += 0.052 * sin(4.0 * p.y - 3.4 * p.x + 0.50 * t)
                 * sin(3.0 * p.y + 4.8 * p.x - 0.31 * t);
  flow.y += 0.017 * sin(20.0 * flow.x + 0.52 * t + 3.0 * flow.y) - 0.008;
  flow.x += 0.009 * sin(18.0 * flow.x - 3.8 * p.y + 0.80 * t);

  // Sharp hyperbolic-tangent caustic folds from the reference glass shader.
  float lower = flow.y - 0.80 + 0.042 * sin(11.0 * flow.x - 0.66 * t + 3.0);
  float upper = flow.y - 0.36 - 0.115 * sin(7.6 * flow.x - 1.0 - 0.55 * t)
                            - 0.070 * sin(13.0 * flow.x - 0.40 * t);
  float sweep = glow((flow.x - 0.36 - 0.10 * sin(t * 0.72)) / 0.24);

  vec2 lens = flow;
  lens.y += 0.040 * tanh(lower * 32.0) + 0.055 * tanh(upper * 24.0) * sweep;
  lens.y += 0.023 * glow((p.x - 0.72) / 0.14) * tanh(15.0 * (flow.y - 0.27));
  lens.x += 0.034 * glow(lower * 7.5) * sin(14.0 * flow.x - 0.58 * t)
          + 0.022 * sin(3.6 * flow.y + flow.x * 11.0 + t * 0.50)
          - 0.021 * glow(upper * 8.5) * sweep;

  vec3 color = reflectedLight(lens, turn * turn);
  // Crisp S-curve micro-contrast for authentic glossy liquid depth.
  color += color * (color - 0.40) * (1. - color) * 0.38;

  // Sculpted internal caustic glints matching the glowing white/cyan/amber folds.
  color += vec3(0.02, 0.04, 0.16) * glow((lower + 0.052) * 16.) * glow((p.x - 0.32) / 0.20);
  color += vec3(0.22, 0.34, 0.66) * glow(upper * 48.) * sweep
         * (0.65 + 0.35 * sin(12.0 * flow.x + t * 0.54 - 1.4));
  color += vec3(0.88, 0.94, 1.0) * glow(lower * 62.) * 0.58
         * glow((p.x - 0.34 - 0.12 * sin(0.60 * t)) / 0.15);
  color += vec3(0.99, 0.89, 0.72) * glow(lower * 36.) * 0.28
         * glow((p.x - 0.74 - 0.12 * sin(t * 0.52)) / 0.15);
  color += vec3(0.16, 0.02, 0.07) * glow((lens.y - 0.56) * 9.) * glow((p.x - 0.72) / 0.19);

  float edgeAlpha = 1.0;
  color = applyGlassEdge(color, uv, turn, portrait, edgeAlpha);

  // Far-right sculpted rim taper into velvety off-black.
  float farEdge = 0.985 - p.x + 0.24 * (0.58 - p.y)
                + 0.042 * cos(6.8 * p.y + 1.0 - t * 0.54)
                + 0.035 * sin(3.0 * p.y + t * 0.50);
  vec3 outerTint = vec3(0.036, 0.044, 0.072);
  color = mix(outerTint, color, smoothstep(-0.012, 0.028, farEdge));
  color += vec3(0.22, 0.28, 0.44) * glow(farEdge / 0.012) * (0.62 - 0.38 * cos(7. * p.y + t * 0.50));

  // Fine stationary dither prevents gradient banding.
  float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  color = clamp(color + (noise - 0.5) * 0.010, 0.0, 1.0);

  // Alpha shaping for seamless blending onto #FFFFFF.
  float alpha = 1.0;
  if (uMaskMode > 0.5 && uMaskMode < 1.5) {
    // Hero right-side sculpted ribbon: cut cleanly along its left curved glass edge
    // so the center nav links sit on pure #FFFFFF, with a smooth bottom fade so no
    // horizontal edge sits behind the peeking dashboard frame.
    float waveCut = 0.22 + 0.055 * sin(rawUv.y * 4.6 - time * 0.50)
                         + 0.028 * cos(rawUv.y * 8.0 + time * 0.38)
                         + (1.0 - rawUv.y) * 0.16;
    float leftFade = smoothstep(waveCut - 0.012, waveCut + 0.045, rawUv.x);
    float rimGlow = glow((rawUv.x - waveCut - 0.015) / 0.022) * smoothstep(0.08, 0.36, rawUv.y);
    color = mix(color, vec3(0.92, 0.94, 1.0), clamp(rimGlow * 0.42, 0.0, 0.5));
    float bottomFade = smoothstep(0.08, 0.42, rawUv.y);
    alpha = leftFade * bottomFade;
  } else if (uMaskMode > 1.5) {
    // Unified footer canvas: organic crest rises out of white right inside the
    // SAME WebGL surface that becomes the full-bleed water-glass footer below.
    float crestY = 0.875 + 0.026 * sin(rawUv.x * 4.8 + time * 0.46)
                         + 0.013 * cos(rawUv.x * 8.6 - time * 0.34);
    float crestFade = 1.0 - smoothstep(crestY - 0.055, crestY + 0.022, rawUv.y);
    float crestRim = glow((rawUv.y - (crestY - 0.008)) / 0.018);
    color += vec3(0.28, 0.34, 0.56) * crestRim * 0.28;
    alpha = crestFade;
  }

  fragColor = vec4(color * alpha, alpha);
}`;
