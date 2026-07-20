import React from 'react';
import { GrassSettings } from '../types';

interface Props {
  settings: GrassSettings;
  onChange: (settings: GrassSettings) => void;
}

export default function Controls({ settings, onChange }: Props) {
  const update = (key: keyof GrassSettings, value: any) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 p-4 overflow-y-auto flex flex-col shadow-lg z-10 relative space-y-6">
      <h2 className="text-xl font-bold text-gray-800 border-b pb-2">Grass Settings</h2>
      
      {/* General Settings */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-700">General</h3>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Count</span>
            <span>{settings.count}</span>
          </label>
          <input type="range" min="1000" max="150000" step="1000" value={settings.count} onChange={(e) => update('count', parseInt(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Radius</span>
            <span>{settings.radius}</span>
          </label>
          <input type="range" min="5" max="50" step="1" value={settings.radius} onChange={(e) => update('radius', parseFloat(e.target.value))} className="w-full" />
        </div>
      </div>

      {/* Geometry */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-700">Geometry</h3>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Width</span>
            <span>{settings.width.toFixed(3)}</span>
          </label>
          <input type="range" min="0.01" max="0.3" step="0.01" value={settings.width} onChange={(e) => update('width', parseFloat(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Height</span>
            <span>{settings.height.toFixed(2)}</span>
          </label>
          <input type="range" min="0.1" max="2" step="0.05" value={settings.height} onChange={(e) => update('height', parseFloat(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Blade Curve</span>
            <span>{settings.bladeCurve.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="0.5" step="0.01" value={settings.bladeCurve} onChange={(e) => update('bladeCurve', parseFloat(e.target.value))} className="w-full" />
        </div>
      </div>

      {/* Wind */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-700">Wind</h3>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Wind Strength</span>
            <span>{settings.windStrength.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="2" step="0.05" value={settings.windStrength} onChange={(e) => update('windStrength', parseFloat(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Wind Speed</span>
            <span>{settings.windSpeed.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="5" step="0.1" value={settings.windSpeed} onChange={(e) => update('windSpeed', parseFloat(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Wind Turbulence</span>
            <span>{settings.windTurbulence.toFixed(2)}</span>
          </label>
          <input type="range" min="0" max="1" step="0.05" value={settings.windTurbulence} onChange={(e) => update('windTurbulence', parseFloat(e.target.value))} className="w-full" />
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-700">Colors</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Base Color</label>
            <input type="color" value={settings.baseColor} onChange={(e) => update('baseColor', e.target.value)} className="w-full h-8 cursor-pointer" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Tip Color</label>
            <input type="color" value={settings.tipColor} onChange={(e) => update('tipColor', e.target.value)} className="w-full h-8 cursor-pointer" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Base Patch</label>
            <input type="color" value={settings.baseColorPatch} onChange={(e) => update('baseColorPatch', e.target.value)} className="w-full h-8 cursor-pointer" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Tip Patch</label>
            <input type="color" value={settings.tipColorPatch} onChange={(e) => update('tipColorPatch', e.target.value)} className="w-full h-8 cursor-pointer" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Color Noise Scale</span>
            <span>{settings.colorNoiseScale.toFixed(2)}</span>
          </label>
          <input type="range" min="0.01" max="1" step="0.01" value={settings.colorNoiseScale} onChange={(e) => update('colorNoiseScale', parseFloat(e.target.value))} className="w-full" />
        </div>
      </div>

      {/* Generation Noise */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-700">Placement Noise</h3>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Noise Scale</span>
            <span>{settings.noiseScale.toFixed(2)}</span>
          </label>
          <input type="range" min="0.01" max="1" step="0.01" value={settings.noiseScale} onChange={(e) => update('noiseScale', parseFloat(e.target.value))} className="w-full" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600 flex justify-between">
            <span>Noise Threshold</span>
            <span>{settings.noiseThreshold.toFixed(2)}</span>
          </label>
          <input type="range" min="-1" max="1" step="0.05" value={settings.noiseThreshold} onChange={(e) => update('noiseThreshold', parseFloat(e.target.value))} className="w-full" />
        </div>
      </div>

      {/* Filler Grass */}
      <div className="space-y-4 border-t pt-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={settings.fillEmptySpaces} onChange={(e) => update('fillEmptySpaces', e.target.checked)} className="rounded text-blue-600" />
          <span className="font-semibold text-gray-700">Fill Empty Spaces</span>
        </label>
        
        {settings.fillEmptySpaces && (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-600 flex justify-between">
                <span>Filler Count</span>
                <span>{settings.fillerCount}</span>
              </label>
              <input type="range" min="1000" max="200000" step="1000" value={settings.fillerCount} onChange={(e) => update('fillerCount', parseInt(e.target.value))} className="w-full" />
            </div>
            
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-600 flex justify-between">
                <span>Filler Spread</span>
                <span>{settings.fillerSpread.toFixed(2)}</span>
              </label>
              <input type="range" min="0" max="1" step="0.01" value={settings.fillerSpread} onChange={(e) => update('fillerSpread', parseFloat(e.target.value))} className="w-full" />
            </div>
            
            <label className="flex items-center gap-2 cursor-pointer pt-2">
              <input type="checkbox" checked={settings.fillerAnimated} onChange={(e) => update('fillerAnimated', e.target.checked)} className="rounded text-blue-600" />
              <span className="text-sm font-medium text-gray-700">Animate Filler</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.propertiesLocked} onChange={(e) => update('propertiesLocked', e.target.checked)} className="rounded text-blue-600" />
              <span className="text-sm font-medium text-gray-700">Lock Filler Properties to Main</span>
            </label>

            {!settings.propertiesLocked && (
              <div className="space-y-3 bg-gray-50 p-3 rounded border">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-gray-600 flex justify-between">
                    <span>Width</span>
                    <span>{settings.fillerWidth.toFixed(3)}</span>
                  </label>
                  <input type="range" min="0.01" max="0.3" step="0.01" value={settings.fillerWidth} onChange={(e) => update('fillerWidth', parseFloat(e.target.value))} className="w-full" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-gray-600 flex justify-between">
                    <span>Height</span>
                    <span>{settings.fillerHeight.toFixed(2)}</span>
                  </label>
                  <input type="range" min="0.1" max="2" step="0.05" value={settings.fillerHeight} onChange={(e) => update('fillerHeight', parseFloat(e.target.value))} className="w-full" />
                </div>
                
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-gray-600">Base Color</label>
                    <input type="color" value={settings.fillerBaseColor} onChange={(e) => update('fillerBaseColor', e.target.value)} className="w-full h-8" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-gray-600">Tip Color</label>
                    <input type="color" value={settings.fillerTipColor} onChange={(e) => update('fillerTipColor', e.target.value)} className="w-full h-8" />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      
    </div>
  );
}
