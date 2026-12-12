import type { Theme } from '../types';

export function sceneColors(theme: Theme) {
  if (theme === 'dark') {
    return {
      bg: '#141413',
      gridMinor: '#2e2d2a',
      gridMajor: '#4a4842',
      axisX: '#e07a6a',
      axisY: '#7dcea0',
      axisZ: '#8eb0ff',
      edge: '#f3f1eb',
      accent: '#8eb0ff',
      hemiSky: '#2a3144',
      hemiGround: '#1a1916',
      shadow: 0.5,
    };
  }
  return {
    bg: '#f3f2ee',
    gridMinor: '#ddd8ce',
    gridMajor: '#c4beb2',
    axisX: '#d4654e',
    axisY: '#3f8f62',
    axisZ: '#1f4fd8',
    edge: '#2a2826',
    accent: '#1f4fd8',
    hemiSky: '#f7f4ee',
    hemiGround: '#d9d3c5',
    shadow: 0.18,
  };
}
