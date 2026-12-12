import type { SceneObject } from '../types';

export function blankForTest(partial: Partial<SceneObject> & Pick<SceneObject, 'id' | 'name' | 'type'>): SceneObject {
  return {
    parentId: null,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    width: 0,
    height: 0,
    depth: 0,
    radius: 0,
    tube: 0,
    color: '#C4622D',
    material: 'opaco',
    ...partial,
  };
}
