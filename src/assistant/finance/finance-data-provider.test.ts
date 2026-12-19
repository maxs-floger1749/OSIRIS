import { describe, expect, it } from 'vitest';
import { validateProviderResult } from './finance-data-provider';
describe('financial data provider contract',()=>{
 it('accepts a correctly attributed provider result',()=>{expect(validateProviderResult({providerId:'provider-a',retrievedAt:'2026-12-19T12:00:00Z',warnings:[],observations:[{assetClass:'equities',metric:'price',value:100,unit:'EUR',observedAt:'2026-12-19T11:59:00Z',sourceName:'Exchange feed',verified:true,delayed:false}]},'provider-a')).toEqual([]);});
 it('rejects identity mismatch and invalid retrieval timestamps',()=>{expect(validateProviderResult({providerId:'provider-b',retrievedAt:'invalid',warnings:[],observations:[]},'provider-a')).toEqual(['Provider identity mismatch.','Provider retrieval timestamp is invalid.']);});
 it('rejects missing source attribution and non-finite values',()=>{expect(validateProviderResult({providerId:'provider-a',retrievedAt:'2026-12-19T12:00:00Z',warnings:[],observations:[{assetClass:'equities',metric:'price',value:Number.NaN,unit:'EUR',observedAt:'2026-12-19T11:59:00Z',sourceName:'',verified:false,delayed:false}]},'provider-a')).toContain('Provider returned a non-finite observation value.');});
});
