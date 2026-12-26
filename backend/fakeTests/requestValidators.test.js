import { describe, it, expect } from 'vitest';
import {
  bulkReviewSchema, compareListSchema, deviceSchema, loginSchema, reasonSchema, versionSchema,
} from '../validators/requestValidators.js';

const ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const WEB = 'a'.repeat(30);
const EXPO = 'ExponentPushToken[abcdefghij12]';

describe('requestValidators', () => {
  it('login takes text only, so an object never reaches the database query', () => {
    expect(loginSchema.safeParse({ username: { $ne: null }, password: 'x' }).success).toBe(false);
    expect(loginSchema.parse({ username: ' Admin ', password: ' pw ' })).toEqual({ username: 'admin', password: 'pw' });
  });

  it('a device leaves its city as stored unless it sends one, and an unreadable one is no city', () => {
    expect(deviceSchema.parse({ platform: 'web', token: WEB })).not.toHaveProperty('city');
    expect(deviceSchema.parse({ platform: 'web', token: WEB, city: ' Pune ' }).city).toBe('Pune');
    expect(deviceSchema.parse({ platform: 'web', token: WEB, city: 7 }).city).toBeNull();
    expect(deviceSchema.safeParse({ platform: 'ios', token: EXPO }).success).toBe(false); // offers missing
    expect(deviceSchema.safeParse({ platform: 'web', token: EXPO }).success).toBe(false);
  });

  it('a review needs a version; a bulk review drops malformed ones', () => {
    expect(versionSchema.safeParse({}).success).toBe(false);
    expect(versionSchema.parse({ version: '2' }).version).toBe(2);
    expect(bulkReviewSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(bulkReviewSchema.parse({ ids: [ID] }).versions).toEqual({});
    expect(bulkReviewSchema.parse({ ids: [ID], versions: { [ID]: '3', bad: 1 } }).versions).toEqual({ [ID]: 3 });
    expect(reasonSchema.parse({}).rejectionReason).toBe('No reason provided');
  });

  it('a compare list keeps at most 4 real ids', () => {
    expect(compareListSchema.parse({ propertyIds: ['x', {}, ID, ID, ID, ID, ID] }).propertyIds).toEqual([ID, ID, ID, ID]);
    expect(compareListSchema.safeParse({ propertyIds: ID }).success).toBe(false);
  });
});
