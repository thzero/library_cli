import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { project, readProject, run, tempDir, UUID_V4 } from './helpers.js';

// These run index.js as a child process, the way the library-cli bin does.
function lines(result) {
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim().split('\n');
}

describe('help and version', () => {
	it('prints the help', (t) => {
		const dir = project(t);
		for (const flag of [ '--help', '--h', '-h' ]) {
			const result = run(dir, [ flag ]);
			assert.equal(result.status, 0, result.stderr);
			assert.match(result.stdout, /library-cli <options>/, flag);
		}
	});

	it('prints the version', (t) => {
		const dir = project(t);
		for (const flag of [ '--version', '--v', '-v' ])
			assert.match(run(dir, [ flag ]).stdout, /library-cli version '\d+\.\d+\.\d+'/, flag);
	});

	it('help wins over the other commands, and changes nothing', (t) => {
		const dir = project(t);
		assert.match(run(dir, [ '--help', '--version', '--updateversion', '--pi', '--silent' ]).stdout, /library-cli <options>/);
		assert.equal(readProject(dir).version, '1.2.3');
	});

	// package.json was read from the working directory instead of the package.
	it('prints its own version, not that of the current project', (t) => {
		const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
		const dir = project(t, { version: '99.98.97' });
		assert.equal(run(dir, [ '--version' ]).stdout.trim(), `library-cli version '${version}'`);
	});

	it('runs in a folder without a package.json', (t) => {
		assert.equal(run(tempDir(t), [ '--generate' ]).status, 0);
	});
});

describe('generate', () => {
	it('generates one UUID v4 by default', (t) => {
		const dir = project(t);
		for (const args of [ [], [ '--generate' ], [ '--generate', '--long' ] ]) {
			const ids = lines(run(dir, args));
			assert.equal(ids.length, 1);
			assert.match(ids[0], UUID_V4);
		}
	});

	it('generates the requested number, one per line', (t) => {
		const dir = project(t);
		for (const flag of [ '--number', '--n' ])
			assert.equal(new Set(lines(run(dir, [ '--generate', flag, '5' ]))).size, 5, flag);
	});

	it('generates each type of id', (t) => {
		const dir = project(t);
		const cases = [
			[ [ '--nano' ], /^[A-Za-z0-9_-]{21}$/ ],
			[ [ '--nanoshort' ], /^[A-Za-z0-9_-]{16}$/ ],
			[ [ '--ns' ], /^[A-Za-z0-9_-]{16}$/ ],
			[ [ '--short' ], /^[A-Za-z0-9]{22}$/ ],
			[ [ '--nano', '--length', '30' ], /^[A-Za-z0-9_-]{30}$/ ],
			[ [ '--nano', '--l', '30' ], /^[A-Za-z0-9_-]{30}$/ ],
			[ [ '--nano', '--custom', 'ABCD' ], /^[A-D]{21}$/ ],
			[ [ '--nano', '--c', 'ABCD', '--l', '30' ], /^[A-D]{30}$/ ],
			// long enough that the default alphabet's _ and - would show up
			[ [ '--nano', '--alphanum', '--l', '2000' ], /^[A-Za-z0-9]{2000}$/ ],
			[ [ '--nano', '--a', '--l', '2000' ], /^[A-Za-z0-9]{2000}$/ ]
		];
		for (const [ args, expected ] of cases)
			assert.match(lines(run(dir, [ '--generate', ...args ]))[0], expected, args.join(' '));
	});

	// minimist turned an all digit value into a number, and nanoid then never returned.
	it('accepts a custom alphabet of digits', (t) => {
		const dir = project(t);
		for (const flag of [ '--custom', '--c' ])
			assert.match(lines(run(dir, [ '--generate', '--nano', flag, '0123456789' ]))[0], /^[0-9]{21}$/, flag);
	});

	it('generates at most 100 ids', (t) => {
		assert.equal(lines(run(project(t), [ '--generate', '--n', '101' ])).length, 100);
	});
});

describe('updateversion', () => {
	it('increments the patch without a prompt when silent', (t) => {
		for (const args of [ [ '--pi', '--silent' ], [ '--patch_inc', '--s' ] ]) {
			const dir = project(t);
			const result = run(dir, [ '--updateversion', ...args ]);
			assert.equal(result.status, 0, result.stderr);
			assert.match(result.stdout, /^Updated version with '1\.2\.4'/);
			assert.equal(readProject(dir).version, '1.2.4');
		}
	});

	it('sets the version and date from the long and short options', (t) => {
		for (const args of [
			[ '--updateversion', '--major', '4', '--minor', '5', '--patch', '6', '--date', '07/15/2020' ],
			[ '--uv', '--ma', '4', '--mi', '5', '--p', '6', '--d', '07/15/2020' ]
		]) {
			const dir = project(t);
			const result = run(dir, [ ...args, '--silent' ]);
			assert.equal(result.status, 0, result.stderr);
			const json = readProject(dir);
			assert.equal(json.version, '4.5.6');
			assert.equal(json.version_major, 4);
			assert.equal(json.version_minor, 5);
			assert.equal(json.version_patch, 6);
			assert.equal(json.version_date, '07/15/2020');
		}
	});

	it('updates when the prompt is answered with y', (t) => {
		const dir = project(t);
		const result = run(dir, [ '--updateversion', '--pi' ], 'y\n');
		assert.match(result.stdout, /Updating with version '1\.2\.4'/);
		assert.match(result.stdout, /Do you want to proceed\? \[y\/n\]/);
		assert.equal(readProject(dir).version, '1.2.4');
	});

	// CI relies on the exit code to stop before it publishes.
	// root can write to a read-only file, so the write would not fail.
	it('exits with 1 when the write fails', { skip: process.getuid?.() === 0 }, (t) => {
		const dir = project(t);
		const file = path.join(dir, 'package.json');
		fs.chmodSync(file, 0o444);
		try {
			const result = run(dir, [ '--updateversion', '--pi', '--silent' ]);
			assert.equal(result.status, 1);
			assert.match(result.stdout, /EPERM|EACCES/);
			assert.equal(readProject(dir).version, '1.2.3');
		}
		finally {
			fs.chmodSync(file, 0o644);
		}
	});

	it('exits with 1 when there is no package.json', (t) => {
		assert.equal(run(tempDir(t), [ '--updateversion', '--pi', '--silent' ]).status, 1);
	});

	it('changes nothing for any other answer, or when input ends', (t) => {
		for (const input of [ 'n\n', 'yes\n', '\n', '' ]) {
			const dir = project(t);
			const before = readProject(dir);
			const result = run(dir, [ '--updateversion', '--pi' ], input);
			assert.equal(result.status, 0, result.stderr);
			assert.match(result.stdout, /No updates applied\./, JSON.stringify(input));
			assert.deepEqual(readProject(dir), before, JSON.stringify(input));
		}
	});

	it('accepts an explicit 0', (t) => {
		const dir = project(t);
		run(dir, [ '--updateversion', '--major', '2', '--minor', '0', '--patch', '0', '--silent' ]);
		assert.equal(readProject(dir).version, '2.0.0');
	});
});
