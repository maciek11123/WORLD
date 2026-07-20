import React from 'react';
import { GrassSettings } from '../types';

interface Props {
  settings: GrassSettings;
  onChange: (settings: GrassSettings) => void;
}

export default function Controls({ settings, onChange }: Props) {
  const update = (key: keyof GrassSettings, value: any) => {
    onChange({ ...settings, [key]: value, preset: 'custom' });
  };

  const applyPreset = (presetName: string) => {
    let presetSettings: Partial<GrassSettings> = {};
    if (presetName === 'ghibli') {
      presetSettings = {
        count: 22000,
        radius: 14,
        width: 0.12, // wider painterly blades
        height: 0.9,
        baseColor: '#0f523c',
        tipColor: '#8ee04a',
        baseColorPatch: '#0c3d2f',
        tipColorPatch: '#c5f75e',
        colorNoiseScale: 0.25,
        windStrength: 0.7,
        windSpeed: 2.2,
        windTurbulence: 0.3,
        bladeCurve: 0.15,
        fillEmptySpaces: true,
        fillerCount: 30000,
        fillerSpread: 0.08,
        fillerAnimated: false,
        propertiesLocked: true,
        lodEnabled: true,
        widthCompEnabled: true,
        cloudShadowsEnabled: true,
        windHighlightEnabled: true,
        toonShadingEnabled: true,
        particlesEnabled: true,
        particleColor: '#fce38a',
        particleCount: 150,
        fogColor: '#ccecf4',
        groundBlendingEnabled: true,
        grassShadowsEnabled: false,
        rippleWindEnabled: false,
        fogEnabled: false,
      };
    } else if (presetName === 'botw') {
      presetSettings = {
        count: 32000,
        radius: 15,
        width: 0.09,
        height: 0.85,
        baseColor: '#124d31',
        tipColor: '#a1e632',
        baseColorPatch: '#0d3822',
        tipColorPatch: '#bcf250',
        colorNoiseScale: 0.35,
        windStrength: 0.5,
        windSpeed: 1.6,
        windTurbulence: 0.15,
        bladeCurve: 0.08,
        fillEmptySpaces: true,
        fillerCount: 40000,
        fillerSpread: 0.05,
        fillerAnimated: false,
        propertiesLocked: true,
        lodEnabled: true,
        widthCompEnabled: true,
        cloudShadowsEnabled: true,
        windHighlightEnabled: true,
        toonShadingEnabled: true,
        particlesEnabled: false,
        fogColor: '#bdebf3',
        groundBlendingEnabled: true,
        grassShadowsEnabled: false,
        rippleWindEnabled: false,
        fogEnabled: false,
      };
    } else if (presetName === 'performance') {
      presetSettings = {
        count: 12000, // half count
        radius: 12,
        width: 0.15, // extra thick blades to cover ground
        height: 0.75,
        baseColor: '#105244',
        tipColor: '#8ee04a',
        baseColorPatch: '#0b3a30',
        tipColorPatch: '#b5f56a',
        colorNoiseScale: 0.3,
        windStrength: 0.5,
        windSpeed: 1.5,
        windTurbulence: 0.2,
        bladeCurve: 0.1,
        fillEmptySpaces: false, // disable filler to double FPS
        lodEnabled: true,
        widthCompEnabled: true,
        cloudShadowsEnabled: true,
        windHighlightEnabled: false,
        toonShadingEnabled: true,
        particlesEnabled: false,
        fogColor: '#ccecf4',
        groundBlendingEnabled: true, // ground blending covers empty spots!
        grassShadowsEnabled: false,
        rippleWindEnabled: false,
        fogEnabled: false,
      };
    } else if (presetName === 'altitude') {
      presetSettings = {
        count: 22000,
        radius: 32, // massive view area
        width: 0.22, // extra thick painterly clumps
        height: 0.5, // short grass that looks perfect from high up
        baseColor: '#0e4a3c',
        tipColor: '#81d83f',
        baseColorPatch: '#082d24',
        tipColorPatch: '#bae55c',
        colorNoiseScale: 0.12, // large patterns visible from far away
        windStrength: 0.8,
        windSpeed: 2.0,
        windTurbulence: 0.0, // no heavy calculations
        bladeCurve: 0.02,
        fillEmptySpaces: false, // filler disabled for extreme performance
        lodEnabled: true,
        widthCompEnabled: true,
        cloudShadowsEnabled: true,
        windHighlightEnabled: true,
        toonShadingEnabled: true,
        particlesEnabled: false, // almost nothing
        particleColor: '#e8ffb5',
        particleCount: 0,
        fogColor: '#d6f0f5',
        groundBlendingEnabled: true,
        grassShadowsEnabled: false,
        rippleWindEnabled: true, // WATER RIPPLE WIND
        fogEnabled: false, // NO FOG
      };
    }
    
    onChange({
      ...settings,
      ...presetSettings,
      preset: presetName,
    });
  };

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 p-4 overflow-y-auto flex flex-col shadow-lg z-10 relative space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-800 border-b pb-2">Stylized Grass</h2>
        <p className="text-xs text-gray-500 mt-1">High-performance Ghibli / BOTW grass generator optimized for high-altitude viewing.</p>
      </div>
      
      {/* Ghibli Presets */}
      <div className="space-y-3 bg-emerald-50 p-3 rounded-lg border border-emerald-200">
        <h3 className="font-semibold text-emerald-800 text-xs uppercase tracking-wider">Presets</h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => applyPreset('ghibli')}
            className={`px-2 py-1.5 text-xs font-semibold rounded border transition cursor-pointer ${settings.preset === 'ghibli' ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            Studio Ghibli
          </button>
          <button
            onClick={() => applyPreset('botw')}
            className={`px-2 py-1.5 text-xs font-semibold rounded border transition cursor-pointer ${settings.preset === 'botw' ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            Zelda BOTW
          </button>
          <button
            onClick={() => applyPreset('performance')}
            className={`px-2 py-1.5 text-xs font-semibold rounded border transition cursor-pointer ${settings.preset === 'performance' ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            Performance +
          </button>
          <button
            onClick={() => applyPreset('altitude')}
            className={`px-2 py-1.5 text-xs font-semibold rounded border transition cursor-pointer ${settings.preset === 'altitude' ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            High Altitude
          </button>
        </div>
      </div>

      {/* Altitude & Performance Optimization */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm flex items-center gap-1.5">
          <span>Optimization & Altitude LOD</span>
        </h3>
        
        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.lodEnabled} 
            onChange={(e) => update('lodEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Distance-Based LOD</span>
            <span className="text-2xs text-gray-400">Shrinks & culls distant grass smoothly</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.widthCompEnabled} 
            onChange={(e) => update('widthCompEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Width Compensation</span>
            <span className="text-2xs text-gray-400">Thickens distant blades to prevent aliasing & shimmering</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.groundBlendingEnabled} 
            onChange={(e) => update('groundBlendingEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Ground-Root Blending</span>
            <span className="text-2xs text-gray-400">Ground texture inherits root colors to cover gaps</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.grassShadowsEnabled} 
            onChange={(e) => update('grassShadowsEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Render Grass Shadows</span>
            <span className="text-2xs text-red-500 font-semibold">⚠️ Extremely Heavy - disables for 3x higher FPS</span>
          </div>
        </label>
      </div>

      {/* Ghibli Effects */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm">Stylized Art Effects</h3>
        
        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.cloudShadowsEnabled} 
            onChange={(e) => update('cloudShadowsEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Moving Cloud Shadows</span>
            <span className="text-2xs text-gray-400">Slow drifting shadows across the meadows</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.windHighlightEnabled} 
            onChange={(e) => update('windHighlightEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Wind Wave Crest Highlights</span>
            <span className="text-2xs text-gray-400">Tips glow slightly when bent under wind gusts</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.toonShadingEnabled} 
            onChange={(e) => update('toonShadingEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Stylized Toon Shading</span>
            <span className="text-2xs text-gray-400">Painterly, high-contrast flat banded lighting</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.rippleWindEnabled} 
            onChange={(e) => update('rippleWindEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Water Ripple Wind Effect</span>
            <span className="text-2xs text-emerald-600 font-semibold">⚡ Ultra Lightweight - ripples outward using no complex noise</span>
          </div>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.fogEnabled} 
            onChange={(e) => update('fogEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-gray-700">Atmospheric Fog</span>
            <span className="text-2xs text-gray-400">Dreamy distance fog (turn off for crisp, crystal clear views)</span>
          </div>
        </label>
      </div>

      {/* Atmospheric Particles */}
      <div className="space-y-4 border-t pt-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input 
            type="checkbox" 
            checked={settings.particlesEnabled} 
            onChange={(e) => update('particlesEnabled', e.target.checked)} 
            className="rounded text-emerald-600" 
          />
          <span className="font-semibold text-gray-700 text-sm">Drifting Pollen Spores</span>
        </label>

        {settings.particlesEnabled && (
          <div className="space-y-3 bg-gray-50 p-2.5 rounded border">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600 flex justify-between">
                <span>Pollen Count</span>
                <span>{settings.particleCount}</span>
              </label>
              <input type="range" min="20" max="400" step="10" value={settings.particleCount} onChange={(e) => update('particleCount', parseInt(e.target.value))} className="w-full accent-emerald-600" />
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-2xs font-medium text-gray-600">Pollen Color</label>
                <input type="color" value={settings.particleColor} onChange={(e) => update('particleColor', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-2xs font-medium text-gray-600">Atmosphere Fog</label>
                <input type="color" value={settings.fogColor} onChange={(e) => update('fogColor', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* General Settings */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm">Base Density & Bounds</h3>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Primary Grass Count</span>
            <span>{settings.count}</span>
          </label>
          <input type="range" min="1000" max="150000" step="1000" value={settings.count} onChange={(e) => update('count', parseInt(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Radius (Spawn Bounds)</span>
            <span>{settings.radius}</span>
          </label>
          <input type="range" min="5" max="50" step="1" value={settings.radius} onChange={(e) => update('radius', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
      </div>

      {/* Geometry */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm">Blade Geometry</h3>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Width</span>
            <span>{settings.width.toFixed(3)}</span>
          </label>
          <input type="range" min="0.01" max="0.3" step="0.01" value={settings.width} onChange={(e) => update('width', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Height</span>
            <span>{settings.height.toFixed(2)}</span>
          </label>
          <input type="range" min="0.1" max="2" step="0.05" value={settings.height} onChange={(e) => update('height', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Blade Curve</span>
            <span>{settings.bladeCurve.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="0.5" step="0.01" value={settings.bladeCurve} onChange={(e) => update('bladeCurve', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
      </div>

      {/* Wind */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm">Global Wind</h3>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Wind Strength</span>
            <span>{settings.windStrength.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="2" step="0.05" value={settings.windStrength} onChange={(e) => update('windStrength', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Wind Speed</span>
            <span>{settings.windSpeed.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="5" step="0.1" value={settings.windSpeed} onChange={(e) => update('windSpeed', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Wind Turbulence</span>
            <span>{settings.windTurbulence.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="1" step="0.05" value={settings.windTurbulence} onChange={(e) => update('windTurbulence', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-4 border-t pt-4">
        <h3 className="font-semibold text-gray-700 text-sm">Foliage Colors</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-2xs font-medium text-gray-600">Base Color</label>
            <input type="color" value={settings.baseColor} onChange={(e) => update('baseColor', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-2xs font-medium text-gray-600">Tip Color</label>
            <input type="color" value={settings.tipColor} onChange={(e) => update('tipColor', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-2xs font-medium text-gray-600">Base Patch</label>
            <input type="color" value={settings.baseColorPatch} onChange={(e) => update('baseColorPatch', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-2xs font-medium text-gray-600">Tip Patch</label>
            <input type="color" value={settings.tipColorPatch} onChange={(e) => update('tipColorPatch', e.target.value)} className="w-full h-8 cursor-pointer rounded" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Color Noise Scale</span>
            <span>{settings.colorNoiseScale.toFixed(2)}</span>
          </label>
          <input type="range" min="0.01" max="1" step="0.01" value={settings.colorNoiseScale} onChange={(e) => update('colorNoiseScale', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
      </div>

      {/* Generation Noise */}
      <div className="space-y-4 border-t pt-4 pb-4">
        <h3 className="font-semibold text-gray-700 text-sm">Clustering Noise</h3>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Noise Scale</span>
            <span>{settings.noiseScale.toFixed(2)}</span>
          </label>
          <input type="range" min="0.01" max="1" step="0.01" value={settings.noiseScale} onChange={(e) => update('noiseScale', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex justify-between">
            <span>Noise Threshold</span>
            <span>{settings.noiseThreshold.toFixed(2)}</span>
          </label>
          <input type="range" min="-1" max="1" step="0.05" value={settings.noiseThreshold} onChange={(e) => update('noiseThreshold', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
        </div>
      </div>

      {/* Filler Grass */}
      <div className="space-y-4 border-t pt-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={settings.fillEmptySpaces} onChange={(e) => update('fillEmptySpaces', e.target.checked)} className="rounded text-emerald-600" />
          <span className="font-semibold text-gray-700 text-sm">Fill Gaps with Secondary Grass</span>
        </label>
        
        {settings.fillEmptySpaces && (
          <div className="space-y-3 bg-gray-50 p-2.5 rounded border">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600 flex justify-between">
                <span>Secondary Grass Count</span>
                <span>{settings.fillerCount}</span>
              </label>
              <input type="range" min="1000" max="200000" step="1000" value={settings.fillerCount} onChange={(e) => update('fillerCount', parseInt(e.target.value))} className="w-full accent-emerald-600" />
            </div>
            
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-600 flex justify-between">
                <span>Secondary Spread</span>
                <span>{settings.fillerSpread.toFixed(2)}</span>
              </label>
              <input type="range" min="0" max="1" step="0.01" value={settings.fillerSpread} onChange={(e) => update('fillerSpread', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
            </div>
            
            <label className="flex items-center gap-2 cursor-pointer pt-2">
              <input type="checkbox" checked={settings.fillerAnimated} onChange={(e) => update('fillerAnimated', e.target.checked)} className="rounded text-emerald-600" />
              <span className="text-xs font-medium text-gray-700">Animate Secondary Grass</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.propertiesLocked} onChange={(e) => update('propertiesLocked', e.target.checked)} className="rounded text-emerald-600" />
              <span className="text-xs font-medium text-gray-700">Lock Secondary to Main</span>
            </label>

            {!settings.propertiesLocked && (
              <div className="space-y-3 bg-gray-100 p-2 rounded border mt-2">
                <div className="flex flex-col gap-1">
                  <label className="text-2xs font-medium text-gray-600 flex justify-between">
                    <span>Width</span>
                    <span>{settings.fillerWidth.toFixed(3)}</span>
                  </label>
                  <input type="range" min="0.01" max="0.3" step="0.01" value={settings.fillerWidth} onChange={(e) => update('fillerWidth', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-2xs font-medium text-gray-600 flex justify-between">
                    <span>Height</span>
                    <span>{settings.fillerHeight.toFixed(2)}</span>
                  </label>
                  <input type="range" min="0.1" max="2" step="0.05" value={settings.fillerHeight} onChange={(e) => update('fillerHeight', parseFloat(e.target.value))} className="w-full accent-emerald-600" />
                </div>
                
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <div className="flex flex-col gap-1">
                    <label className="text-2xs font-medium text-gray-600">Base Color</label>
                    <input type="color" value={settings.fillerBaseColor} onChange={(e) => update('fillerBaseColor', e.target.value)} className="w-full h-8" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-2xs font-medium text-gray-600">Tip Color</label>
                    <input type="color" value={settings.fillerTipColor} onChange={(e) => update('fillerTipColor', e.target.value)} className="w-full h-8" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      
    </div>
  );
}
