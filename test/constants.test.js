import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import LibraryConstants from '../constants.js';

describe('constants', () => {
	// A duplicate would make one service silently replace another in the injector.
	it('gives every injector key its own name', () => {
		const names = Object.values(LibraryConstants.InjectorKeys);
		assert.ok(names.length > 0);
		assert.equal(new Set(names).size, names.length);
	});

	it('keeps the header names that clients and servers share', () => {
		assert.deepEqual(LibraryConstants.Headers, {
			AuthKeys: { API: 'x-api-key', AUTH: 'Authorization', AUTH_BEARER: 'Bearer' },
			CorrelationId: 'CorrelationId'
		});
	});
});
