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

/** Plural suffixes understood by i18next. */
const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

function isPluralGroup(value: Dictionary): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => PLURAL_FORMS.has(key));
}

/**
 * Leaf keys of a dictionary. A group of plural forms counts as one key, because
 * English and Arabic use different sets of forms for the same key.
 */
function flatten(dictionary: Dictionary, prefix = ''): string[] {
  return Object.entries(dictionary).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !isPluralGroup(value as Dictionary)
    ) {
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

/** A key is defined when it is a string or a group of plural forms. */
function isDefined(value: unknown): boolean {
  if (typeof value === 'string') return true;
  if (value !== null && typeof value === 'object') {
    const forms = Object.values(value as Dictionary);
    return forms.length > 0 && forms.every((form) => typeof form === 'string');
  }
  return false;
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
        if (typeof value === 'string') return value.trim().length === 0;
        if (value !== null && typeof value === 'object') {
          return Object.values(value as Dictionary).some(
            (form) => typeof form === 'string' && form.trim().length === 0,
          );
        }
        return false;
      }),
    );
    expect(empty).toEqual([]);
  });

  it('defines the plural forms required by each language', () => {
    expect(isPluralGroup(en.common.totalCount)).toBe(true);
    expect(Object.keys(en.common.totalCount).sort()).toEqual(['one', 'other']);
    // Arabic uses six forms.
    expect(Object.keys(ar.common.totalCount).sort()).toEqual([
      'few',
      'many',
      'one',
      'other',
      'two',
      'zero',
    ]);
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
        if (!isDefined(resolve(en, key))) {
          missing.push(`${path.relative(srcRoot, file)}: ${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('defines labels for every permission, role, audit action and audit entity', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(isDefined(resolve(en, `permissions.${permission.replace(':', '_')}`))).toBe(true);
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
