import type { Project, ProjectMeta } from '../types';
import { sanitizeProject } from './model';

const INDEX_KEY = 'forma.projects.v1';
const ACTIVE_KEY = 'forma.active.v1';
export const THEME_KEY = 'forma.theme.v1';

function projectKey(id: string): string {
  return `forma.project.v1.${id}`;
}

export function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key) ?? null : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

export interface ProjectRepository {
  save(project: Project): boolean;
  load(id: string): Project | null;
  list(): ProjectMeta[];
  remove(id: string): void;
  activeId(): string | null;
  setActive(id: string): void;
}

function metaOf(project: Project): ProjectMeta {
  return {
    id: project.id,
    name: project.name,
    updatedAt: project.updatedAt,
    objectCount: project.objects.filter((object) => object.type !== 'group').length,
  };
}

export function createRepository(storage: Storage): ProjectRepository {
  function list(): ProjectMeta[] {
    try {
      const raw = storage.getItem(INDEX_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ProjectMeta[];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.id === 'string')
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }

  function writeIndex(items: ProjectMeta[]) {
    storage.setItem(INDEX_KEY, JSON.stringify(items));
  }

  return {
    list,
    activeId() {
      return storage.getItem(ACTIVE_KEY);
    },
    setActive(id: string) {
      storage.setItem(ACTIVE_KEY, id);
    },
    load(id: string) {
      const raw = storage.getItem(projectKey(id));
      if (!raw) return null;
      try {
        return sanitizeProject(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    save(project: Project) {
      try {
        storage.setItem(projectKey(project.id), JSON.stringify(project));
        const items = list().filter((item) => item.id !== project.id);
        items.unshift(metaOf(project));
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        writeIndex(items);
        storage.setItem(ACTIVE_KEY, project.id);
        return true;
      } catch {
        return false;
      }
    },
    remove(id: string) {
      storage.removeItem(projectKey(id));
      writeIndex(list().filter((item) => item.id !== id));
      if (storage.getItem(ACTIVE_KEY) === id) storage.removeItem(ACTIVE_KEY);
    },
  };
}

export function browserStorage(): Storage {
  try {
    const probe = '__forma_probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return memoryStorage();
  }
}
