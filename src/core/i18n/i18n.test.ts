import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '@/domain/audit/types';
import { ALL_PERMISSIONS } from '@/domain/shared/permissions';
import { ROLE_CODES } from '@/domain/identity/types';
import ar from '@/locales/ar/translation.json';
import en from '@/locales/en/translation.json';

type Dictionary = Record<string, unknown>;

function flatten(dictionary: Dictionary, prefix = ''): string[] {
  return Object.entries(dictionary).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      return flatten(value as Dictionary, fullKey);
    }
    return [fullKey];
  });
}

function resolve(dictionary: Dictionary, key: string): unknown {
  return key.split('.').reduce<unknown>((current, part) => {
    if (current !== null && typeof current === 'object' && part in (current as Dictionary)) {
      return (current as Dictionary)[part];
    }
    return undefined;
  }, dictionary);
}

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'test' || entry.name === 'locales' ? [] : sourceFiles(fullPath);
    }
    return /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)
      ? [fullPath]
      : [];
  });
}

describe('translation dictionaries', () => {
  it('defines the same keys in English and Arabic', () => {
    expect(flatten(ar).sort()).toEqual(flatten(en).sort());
  });

  it('has no empty strings', () => {
    const empty = [en, ar].flatMap((dictionary) =>
      flatten(dictionary).filter((key) => {
        const value = resolve(dictionary, key);
        return typeof value === 'string' && value.trim().length === 0;
      }),
    );
    expect(empty).toEqual([]);
  });

  it('defines every literal translation key used in the source', () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const pattern = /\bt\(\s*(['"])([^'"]+)\1/g;
    const missing: string[] = [];

    for (const file of sourceFiles(srcRoot)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(pattern)) {
        const key = match[2];
        if (key === undefined || key.includes('${')) continue;
        if (typeof resolve(en, key) !== 'string') {
          missing.push(`${path.relative(srcRoot, file)}: ${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('defines labels for every permission, role, audit action and audit entity', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(typeof resolve(en, `permissions.${permission.replace(':', '_')}`)).toBe('string');
    }
    for (const role of ROLE_CODES) {
      expect(typeof resolve(en, `roles.${role}`)).toBe('string');
      expect(typeof resolve(ar, `roles.${role}`)).toBe('string');
      expect(typeof resolve(en, `roleDescriptions.${role}`)).toBe('string');
    }
    for (const action of AUDIT_ACTIONS) {
      expect(typeof resolve(en, `audit.actions.${action}`)).toBe('string');
      expect(typeof resolve(ar, `audit.actions.${action}`)).toBe('string');
    }
    for (const entity of AUDIT_ENTITIES) {
      expect(typeof resolve(en, `audit.entities.${entity}`)).toBe('string');
      expect(typeof resolve(ar, `audit.entities.${entity}`)).toBe('string');
    }
  });
});
