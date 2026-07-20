#include <fog_pars_fragment>

uniform sampler2D tDepth;
uniform sampler2D tScreen;
uniform sampler2D tFoamNoise;

uniform float uTime;
uniform float uCameraNear;
uniform float uCameraFar;
uniform vec3 uCameraPosition;

uniform float uFogRadius;
uniform float uDepthSoftness;
uniform vec3 uWaterShallowColor;
uniform vec3 uWaterDeepColor;
uniform float uFoamSpeed;
uniform float uFoamScale;
uniform float uFoamSoftness;

varying vec2 vUv;
varying vec4 vClipSpace;
varying float vDistanceFromCamera;
varying float vVertexDistance;
varying float vFalloffDistance;

vec2 clipSpaceToTexCoords(vec4 clipSpace){
    vec2 ndc = (clipSpace.xy/clipSpace.w);
    vec2 textCoords = ndc/2.0+0.50;
    return textCoords;
}
float toLinearDepth (float zDepth) {
    float near = uCameraNear;
    float far = uCameraFar;
    return (2.0 * near * far / (far + near - (2.0 * zDepth - 1.0) * (far - near)));
}
float calculateWaterDepth (vec2 texCoords) {
    float depth = texture2D (tDepth, texCoords).r;
    float floorDistance = toLinearDepth (depth);
    depth = gl_FragCoord.z;
    float waterDistance = toLinearDepth (depth);
    return floorDistance - waterDistance;
}

void main() {

    float foamAlpha = 0.5;
    float shallowAlpha = 0.3;
    float deepAlpha = 0.95;
    vec2 realCoords = clipSpaceToTexCoords(vClipSpace);

    float waterDepth = calculateWaterDepth(realCoords);

    

    vec4 foamNoise = texture2D(tFoamNoise, vUv*uFoamScale+uFoamSpeed*uTime);
    float sum = foamNoise.r + waterDepth;

    float foamDiv = clamp( sum/uFoamSoftness, 0.0, 1.0);
    vec4 foamStep = step(vec4(foamDiv),vec4(foamNoise.r));

    float colorDiv = clamp( waterDepth/uDepthSoftness, 0.0, 1.0);
    vec4 shallowDeepLerp = vec4(mix(vec4(uWaterShallowColor,shallowAlpha),vec4(uWaterDeepColor,deepAlpha),colorDiv));

    vec4 foamLerp = mix(shallowDeepLerp, vec4(foamStep.rgb,foamAlpha), foamStep.r);
    gl_FragColor = vec4(foamLerp);

    
    
    
    #include <fog_fragment>
    
    float fogEnabled = step(0.000001, fogDensity);

    
    float fogFactorRadius = clamp((vVertexDistance) / (uFogRadius), 0.0, 1.0);
    fogFactor = max(fogFactor, 0.1);

    
    gl_FragColor = mix(gl_FragColor, vec4(fogcolor, 1.0), fogFactor);

}