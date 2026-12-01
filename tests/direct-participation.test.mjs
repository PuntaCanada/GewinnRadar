import test from 'node:test';
import assert from 'node:assert/strict';
import {allowsDirectParticipation as advent} from '../public/advent-daily.js';
import {allowsDirectParticipation as editorial} from '../public/editorial-links.js';
for(const check of [advent,editorial]){
 test('mandatory social participation and terms-only URLs are excluded',()=>{
  assert.equal(check({url:'https://example.org/advent',participation_type:'instagram'}),false);
  assert.equal(check({url:'https://instagram.com/example'}),false);
  assert.equal(check({url:'https://example.org/teilnahmebedingungen'}),false);
  assert.equal(check({url:'https://example.org/advent',requirements:'Instagram-Konto erforderlich'}),false);
  assert.equal(check({url:'https://example.org/advent',requirements:'Zusätzliche Instagram-Lose freiwillig'}),true);
 });
}
