#define USE_FOG 

    uniform sampler2D uNoiseTecture;
    uniform float uTime;
    uniform float uProgress;
    varying vec2 vUv;
    uniform float cloudDensity; 
    uniform float cloudDensity2; 
    uniform float cloudMovementSpeed; 
    uniform float cloudWarpSpeed; 
    uniform float cloudSoftness;
    uniform float cloudCutoff; 

    
    #include <fog_pars_fragment>
    

    #include <alphamap_pars_fragment>
    #include <alphatest_pars_fragment>
    void main() {

        float warpTime = uTime * 0.05 * cloudMovementSpeed;
        float moveTime = uTime * 0.05 * cloudWarpSpeed;
       
        vec2 noiseUV = 0.21+ vUv * cloudDensity + moveTime;
        float noiseValue = texture2D(uNoiseTecture, noiseUV).r ;
        float noiseValue2 = texture2D(uNoiseTecture, 0.21+ vUv * cloudDensity2 + warpTime).r * noiseValue ;
        
        float cloudShape = step(noiseValue2 , cloudCutoff);

        vec4 diffuseColor =vec4(vec3(1.),cloudShape);
        
        #include <alphamap_fragment>
        #include <alphatest_fragment>

        

        

        
        #include <fog_fragment>
        

        vec2 distanceFromCenter = vUv - vec2(0.5);
        float distance = length(distanceFromCenter);
        float radius = 0.3;

        float edgeAlpha = mix(1.,0.0,smoothstep( radius, radius + 0.1, distance));

        gl_FragColor = vec4(gl_FragColor.rgb, edgeAlpha );
    }