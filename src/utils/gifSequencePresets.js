/**
 * Preset Demo Sequences & Colors for Studio Animated GIF Maker
 */

import studioPortrait from '../assets/studio_portrait.jpg';

import brand01 from '../assets/campaigns/campaign_01.webp';
import brand02 from '../assets/campaigns/campaign_02.webp';
import brand05 from '../assets/campaigns/campaign_05.webp';
import brand06 from '../assets/campaigns/campaign_06.webp';

import pulseBolt01 from '../assets/pulse_bolt_frame1.svg';
import pulseBolt02 from '../assets/pulse_bolt_frame2.svg';
import pulseBolt03 from '../assets/pulse_bolt_frame3.svg';
import pulseBolt04 from '../assets/pulse_bolt_frame4.svg';

export const BG_COLOR_MAP = {
  transparent: 'transparent',
  black: '#000000',
  white: '#ffffff',
  orange: '#ff6a00'
};

export const DEMO_SEQUENCES = [
  {
    id: 'studio_portrait',
    title: 'Studio portrait (6 frames)',
    desc: 'The studio sample portrait with a slow zoom in and out.',
    delayMs: 220,
    frames: [
      { name: 'studio_portrait_01.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1)' },
      { name: 'studio_portrait_02.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1.05)' },
      { name: 'studio_portrait_03.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1.1) rotate(-1deg)' },
      { name: 'studio_portrait_04.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1.15) rotate(-2deg)' },
      { name: 'studio_portrait_05.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1.1) rotate(-1deg)' },
      { name: 'studio_portrait_06.jpg', url: studioPortrait, delayMs: 220, transform: 'scale(1.05)' }
    ]
  },
  {
    id: 'studio_brand',
    title: 'Studio brand (4 frames)',
    desc: 'Two studio posters, a billboard and a van wrap, cycling at a steady beat.',
    delayMs: 350,
    frames: [
      { name: 'studio_brand_01.webp', url: brand01, delayMs: 350 },
      { name: 'studio_brand_02.webp', url: brand02, delayMs: 350 },
      { name: 'studio_brand_03.webp', url: brand05, delayMs: 350 },
      { name: 'studio_brand_04.webp', url: brand06, delayMs: 350 }
    ]
  },
  {
    id: 'rotating_bolt',
    title: 'Pulse bolt (4 frames)',
    desc: 'The studio bolt pulsing and tilting.',
    delayMs: 140,
    // The bolt SVGs have no fixed pixel size, so "Fit source" gave a tiny 122×150 GIF.
    // The pulse is drawn into the SVGs themselves (bolt at 0.91 / 1.10 / 1.24 / 1.02), so the
    // frames share one scale here; 0.95 keeps every frame inside the 600×600 canvas.
    canvasSizeMode: 'square',
    frames: [
      { name: 'pulse_bolt_01_norm.svg', url: pulseBolt01, delayMs: 140, transform: 'scale(0.95)' },
      { name: 'pulse_bolt_02_surge.svg', url: pulseBolt02, delayMs: 140, transform: 'rotate(-4deg) scale(0.95)' },
      { name: 'pulse_bolt_03_overdrive.svg', url: pulseBolt03, delayMs: 140, transform: 'rotate(4deg) scale(0.95)' },
      { name: 'pulse_bolt_04_afterglow.svg', url: pulseBolt04, delayMs: 140, transform: 'rotate(-1deg) scale(0.95)' }
    ]
  }
];

export const getDefaultFrames = () => {
  const defaultDemo = DEMO_SEQUENCES[0];
  return defaultDemo.frames.map((item, index) => ({
    id: `frame_${index}_${item.name}`,
    name: item.name,
    url: item.url,
    delayMs: item.delayMs || defaultDemo.delayMs,
    transform: item.transform || 'none',
    width: 600,
    height: 600
  }));
};
