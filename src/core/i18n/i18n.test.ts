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

/** Plural suffixes understood by i18next (JSON format v4: `key_one`, `key_other`, …). */
const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

/** The base key of a plural form, e.g. `common.totalCount_one` → `common.totalCount`. */
function baseKey(key: string): string {
  const index = key.lastIndexOf('_');
  if (index < 0) return key;
  return PLURAL_FORMS.has(key.slice(index + 1)) ? key.slice(0, index) : key;
}

/**
 * Base keys of a dictionary. The plural forms of one key count as one key, because
 * English and Arabic use different sets of forms for the same key.
 */
function flatten(dictionary: Dictionary, prefix = ''): string[] {
  const keys = Object.entries(dictionary).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      return flatten(value as Dictionary, fullKey);
    }
    return [baseKey(fullKey)];
  });
  return [...new Set(keys)];
}

function resolve(dictionary: Dictionary, key: string): unknown {
  return key.split('.').reduce<unknown>((current, part) => {
    if (current !== null && typeof current === 'object' && part in (current as Dictionary)) {
      return (current as Dictionary)[part];
    }
    return undefined;
  }, dictionary);
}

/** Every value stored for a key: the plain key and each of its plural forms. */
function valuesOf(dictionary: Dictionary, key: string): unknown[] {
  const values = [resolve(dictionary, key)];
  for (const suffix of PLURAL_FORMS) {
    values.push(resolve(dictionary, `${key}_${suffix}`));
  }
  return values.filter((value) => value !== undefined);
}

/** A key is defined when it is a string or has at least one plural form. */
function isDefined(dictionary: Dictionary, key: string): boolean {
  return valuesOf(dictionary, key).some((value) => typeof value === 'string');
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
      flatten(dictionary).filter((key) =>
        valuesOf(dictionary, key).some(
          (value) => typeof value !== 'string' || value.trim().length === 0,
        ),
      ),
    );
    expect(empty).toEqual([]);
  });

  it('defines the plural forms required by each language', () => {
    const forms = (dictionary: Dictionary, key: string) => {
      const parts = key.split('.');
      const leaf = parts.pop() as string;
      const parent = resolve(dictionary, parts.join('.')) as Dictionary;
      return Object.keys(parent)
        .filter((form) => form.startsWith(`${leaf}_`))
        .map((form) => form.slice(leaf.length + 1))
        .sort();
    };

    expect(forms(en, 'common.totalCount')).toEqual(['one', 'other']);
    // Arabic uses six forms.
    expect(forms(ar, 'common.totalCount')).toEqual(['few', 'many', 'one', 'other', 'two', 'zero']);
    expect(forms(en, 'settings.users.count')).toEqual(['one', 'other']);
    expect(forms(ar, 'settings.users.count')).toEqual([
      'few',
      'many',
      'one',
      'other',
      'two',
      'zero',
    ]);
  });

  it('resolves counts through the plural forms at runtime', async () => {
    const i18n = (await import('@/core/i18n')).default;

    await i18n.changeLanguage('en');
    expect(i18n.t('common.totalCount', { total: 1, count: 1 })).toBe('1 record');
    expect(i18n.t('common.totalCount', { total: 3, count: 3 })).toBe('3 records');
    expect(i18n.t('settings.users.count', { total: 3, count: 3 })).toBe('3 profiles');

    await i18n.changeLanguage('ar');
    expect(i18n.t('common.totalCount', { total: 3, count: 3 })).toBe('3 سجلات');
    expect(i18n.t('common.totalCount', { total: 11, count: 11 })).toBe('11 سجلاً');
    expect(i18n.t('settings.users.count', { total: 2, count: 2 })).toBe('ملفان شخصيان');

    await i18n.changeLanguage('en');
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
        if (!isDefined(en, key)) {
          missing.push(`${path.relative(srcRoot, file)}: ${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('defines labels for every permission, role, audit action and audit entity', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(isDefined(en, `permissions.${permission.replace(':', '_')}`)).toBe(true);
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
