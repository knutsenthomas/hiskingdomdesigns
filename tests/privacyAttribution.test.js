import test from 'node:test';
import assert from 'node:assert/strict';
import { isAnalyticsAdmin } from '../src/lib/analyticsIdentity.js';
// The cookie banner now comes from Hub (hub.tk-design.no). Its behaviour tests moved to
// knutsenthomas/HUB-TK-design tests/consent-hkd-compat.test.cjs on 10 December 2026.
test('only authenticated login identity or configured member ID matches admin',()=>{
 assert.equal(isAnalyticsAdmin({loginEmail:' THOMAS@TK-DESIGN.NO '}),true);assert.equal(isAnalyticsAdmin({_id:'18cf516e-0caa-430c-9bb5-6150854fcd6f'}),true);assert.equal(isAnalyticsAdmin({loginEmail:'customer@example.test',contactDetails:{emails:['thomas@tk-design.no']}}),false);assert.equal(isAnalyticsAdmin({role:'admin'}),false);assert.equal(isAnalyticsAdmin(null),false);
});
