#include <common>
#include <fog_pars_vertex>

uniform float uCameraNear;
uniform float uCameraFar;
uniform vec3 uCameraPosition;

uniform float uFreq;
uniform float uAmp;
uniform float uSpeed;
uniform float uTime;

varying vec2 vUv;

void main() {
    
    #include <begin_vertex>
    #include <project_vertex>
    #include <fog_vertex>
    
    vec4 modelPosition = modelMatrix * vec4(position, 1.0);
    vec4 viewPosition = viewMatrix * modelPosition;
    vec4 projectedPosition = projectionMatrix * viewPosition;
    gl_Position = projectedPosition;
    vUv = uv;
}