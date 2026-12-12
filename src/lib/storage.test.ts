import { describe, expect, it } from 'vitest';
import { createProject } from './model';
import { createRepository, memoryStorage } from './storage';

describe('storage', () => {
  it('saves, lists, and deletes a project', () => {
    const repo = createRepository(memoryStorage());
    const project = createProject('Casa');
    expect(repo.save(project)).toBe(true);
    expect(repo.load(project.id)?.name).toBe('Casa');
    expect(repo.list()[0]?.name).toBe('Casa');
    expect(repo.activeId()).toBe(project.id);
    repo.remove(project.id);
    expect(repo.load(project.id)).toBeNull();
    expect(repo.list()).toHaveLength(0);
  });
});
