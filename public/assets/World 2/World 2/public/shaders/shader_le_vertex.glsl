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
varying vec4 vClipSpace;
varying float vDistanceFromCamera;
varying float vFalloffDistance;
varying float vVertexDistance;

void main() {
    
    #include <begin_vertex>
    #include <project_vertex>
    #include <fog_vertex>
    

    vec4 modelPosition = modelMatrix * vec4(position, 1.0);
    vFalloffDistance = smoothstep(0.,3500.,length(modelPosition.xyz));
    
    float freq =uFreq/1000.;
    
        
        float elevation = sin(modelPosition.x * freq + uTime * uSpeed) 
                            * sin(modelPosition.z * freq + uTime * uSpeed)
                            * uAmp*(1.-vFalloffDistance);

        modelPosition.y += elevation;

        vec4 viewPosition = viewMatrix * modelPosition;
        vec4 projectedPosition = projectionMatrix * viewPosition;
        gl_Position = projectedPosition;

    
    vDistanceFromCamera = length( cameraPosition - modelPosition.xyz );

    vClipSpace = gl_Position;
    vUv = uv;
    vVertexDistance = length(modelPosition.xyz);
}