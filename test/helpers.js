import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../index.js', import.meta.url));

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Every test works in its own temporary folder, so this package's own
// package.json is never the one that gets updated.
export function tempDir(t) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'library-cli-'));
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
	return dir;
}

export function project(t, overrides = {}) {
	const dir = tempDir(t);
	const json = {
		name: 'fixture',
		version: '1.2.3',
		version_major: 1,
		version_minor: 2,
		version_patch: 3,
		version_date: '01/01/2020',
		license: 'MIT',
		...overrides
	};
	fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(json, null, 2));
	return dir;
}

export function readProject(dir) {
	return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
}

export function run(cwd, args = [], input = '') {
	const result = spawnSync(process.execPath, [ CLI, ...args ], { cwd, input, encoding: 'utf8', timeout: 20000 });
	if (result.error)
		throw result.error;
	return result;
}
