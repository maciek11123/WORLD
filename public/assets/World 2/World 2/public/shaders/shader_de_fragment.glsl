uniform float uTime;
uniform sampler2D uVoronoiTecture;
varying vec2 vUv;

#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>

vec4 renderStar(vec3 starColor, vec3 starGlow, vec2 uv, float starCutoff, float time) {
    vec4 voronoi = 1. - texture2D(uVoronoiTecture, uv);
    starCutoff = starCutoff+abs(sin(time))*0.01;
    float alpha = 1.0 - step(voronoi.r, starCutoff);

    float starGlowFade = smoothstep(starCutoff, starCutoff + 0.012, voronoi.r);

    return vec4(starColor, starGlowFade);
}

void main() {
    vec4 finalColor = vec4(0.0);

    
    finalColor += renderStar(vec3(1.0), vec3(1.,0.,1.), vUv * 5.0, 0.983,0.); 
    finalColor += renderStar(vec3(1.0), vec3(1.,0.,0.), vUv * 2.0, 0.984, uTime); 
    finalColor += renderStar(vec3(1.0), vec3(1.,0.,0.), vUv * 3.0, 0.983, 0.5+ uTime * 0.5); 

    vec4 diffuseColor = vec4(finalColor);

    #include <alphamap_fragment>
    #include <alphatest_fragment>

    vec2 distanceFromCenter = vUv - vec2(0.5);
    float distance = length(distanceFromCenter);
    float radius = 0.25;
    float edgeAlpha = mix(0.9, 0.0, smoothstep(radius, radius + 0.1, distance));

    diffuseColor.a = diffuseColor.a * edgeAlpha;

    gl_FragColor = diffuseColor *3.;
}