import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import dayjs from 'dayjs';

import { generateId, updateVersion } from '../api.js';
import { project, readProject, tempDir, UUID_V4 } from './helpers.js';

describe('generateId', () => {
	it('returns as many ids as requested, all different', () => {
		for (const type of [ 'long', 'nano', 'short' ]) {
			const ids = generateId(50, type);
			assert.equal(ids.length, 50, type);
			assert.equal(new Set(ids).size, 50, type);
		}
	});

	it('returns an empty list when none are requested', () => {
		assert.deepEqual(generateId(0, 'long'), []);
	});

	it('generates a UUID v4 for long, and for a missing or unknown type', () => {
		for (const type of [ 'long', undefined, 'unknown' ])
			assert.match(generateId(1, type)[0], UUID_V4, String(type));
	});

	it('generates a short id with no dashes', () => {
		assert.match(generateId(1, 'short')[0], /^[0-9A-Za-z]{22}$/);
	});

	it('generates a 21 character nanoid by default', () => {
		assert.match(generateId(1, 'nano')[0], /^[A-Za-z0-9_-]{21}$/);
	});

	it('uses the length for a nanoid', () => {
		assert.match(generateId(1, 'nano', 16)[0], /^[A-Za-z0-9_-]{16}$/);
	});

	it('uses the alphabet for a nanoid, with and without a length', () => {
		assert.match(generateId(1, 'nano', null, 'ABCD')[0], /^[A-D]{21}$/);
		assert.match(generateId(1, 'nano', 40, 'ABCD')[0], /^[A-D]{40}$/);
	});

	it('ignores the length and alphabet for the other types', () => {
		assert.match(generateId(1, 'long', 5, 'ABCD')[0], UUID_V4);
		assert.equal(generateId(1, 'short', 5, 'ABCD')[0].length, 22);
	});
});

describe('updateVersion', () => {
	it('sets the version, its parts and the date', async (t) => {
		const dir = project(t);
		const result = await updateVersion({ packagePath: dir, major: 4, minor: 5, patch: 6, date: '07/15/2020' });
		assert.deepEqual(result, { success: true, message: `Updated version with '4.5.6', '07/15/2020'.` });
		const json = readProject(dir);
		assert.equal(json.version, '4.5.6');
		assert.equal(json.version_major, 4);
		assert.equal(json.version_minor, 5);
		assert.equal(json.version_patch, 6);
		assert.equal(json.version_date, '07/15/2020');
	});

	it('keeps the parts that are not given', async (t) => {
		const dir = project(t);
		await updateVersion({ packagePath: dir, minor: 9 });
		assert.equal(readProject(dir).version, '1.9.3');
	});

	it('increments the patch as a number, even when it is stored as a string', async (t) => {
		const dir = project(t, { version_patch: '9' });
		await updateVersion({ packagePath: dir, pi: true });
		const json = readProject(dir);
		assert.equal(json.version, '1.2.10');
		assert.equal(json.version_patch, 10);
	});

	it('increments a patch that is given', async (t) => {
		const dir = project(t);
		await updateVersion({ packagePath: dir, patch: 7, pi: true });
		assert.equal(readProject(dir).version, '1.2.8');
	});

	it('treats missing version parts as 0', async (t) => {
		const dir = project(t, { version_major: undefined, version_minor: undefined, version_patch: undefined });
		await updateVersion({ packagePath: dir });
		assert.equal(readProject(dir).version, '0.0.0');
	});

	it('defaults the date to today as MM/DD/YYYY', async (t) => {
		const dir = project(t);
		const before = dayjs().format('MM/DD/YYYY');
		await updateVersion({ packagePath: dir });
		const after = dayjs().format('MM/DD/YYYY');
		// two values, in case the test runs across midnight
		assert.ok([ before, after ].includes(readProject(dir).version_date));
	});

	it('keeps the other properties and their order', async (t) => {
		const dir = project(t);
		const before = readProject(dir);
		await updateVersion({ packagePath: dir, pi: true });
		const after = readProject(dir);
		assert.equal(after.name, 'fixture');
		assert.equal(after.license, 'MIT');
		assert.deepEqual(Object.keys(after), Object.keys(before));
	});

	it('writes with a two space indent', async (t) => {
		const dir = project(t);
		await updateVersion({ packagePath: dir });
		assert.match(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'), /^\{\n  "name": "fixture",\n/);
	});

	it('accepts the path of the package.json itself', async (t) => {
		const dir = project(t);
		await updateVersion({ packagePath: path.join(dir, 'package.json'), pi: true });
		assert.equal(readProject(dir).version, '1.2.4');
	});

	it('uses the working directory when there is no path', async (t) => {
		const dir = project(t);
		t.mock.method(process, 'cwd', () => dir);
		await updateVersion();
		assert.equal(readProject(dir).version, '1.2.3');
		assert.notEqual(readProject(dir).version_date, '01/01/2020');
	});

	it('rejects when there is no package.json', async (t) => {
		await assert.rejects(updateVersion({ packagePath: tempDir(t) }), { code: 'ENOENT' });
	});

	it('rejects when the package.json is not valid JSON', async (t) => {
		const dir = tempDir(t);
		fs.writeFileSync(path.join(dir, 'package.json'), '{ nope');
		await assert.rejects(updateVersion({ packagePath: dir }), SyntaxError);
	});

	// `if (!args.minor)` could not tell an explicit 0 from a missing value.
	it('accepts an explicit 0', async (t) => {
		const dir = project(t);
		await updateVersion({ packagePath: dir, major: 2, minor: 0, patch: 0 });
		assert.equal(readProject(dir).version, '2.0.0');
	});

	// The write was not awaited, so the try/catch around it never saw a failure.
	it('reports a failed write', async (t) => {
		const dir = project(t);
		const error = new Error('disk full');
		t.mock.method(fs.promises, 'writeFile', () => Promise.reject(error));
		assert.deepEqual(await updateVersion({ packagePath: dir }), { success: false, error });
	});
});
