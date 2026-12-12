import { MOUSE, TOUCH } from 'three';

/**
 * Perspective navigation for a phone and a mouse:
 * one finger orbits, pinch zooms, two fingers pan.
 * Orthographic drawings (plan, front, side) pan with one finger instead.
 */
export const PERSPECTIVE_TOUCH = {
  ONE: TOUCH.ROTATE,
  TWO: TOUCH.DOLLY_PAN,
} as const;

export const ORTHO_TOUCH = {
  ONE: TOUCH.PAN,
  TWO: TOUCH.DOLLY_PAN,
} as const;

export const PERSPECTIVE_MOUSE = {
  LEFT: MOUSE.ROTATE,
  MIDDLE: MOUSE.PAN,
  RIGHT: MOUSE.PAN,
} as const;

export const ORTHO_MOUSE = {
  LEFT: MOUSE.PAN,
  MIDDLE: MOUSE.PAN,
  RIGHT: MOUSE.PAN,
} as const;
