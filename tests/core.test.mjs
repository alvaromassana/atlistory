import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUrl, buildSearch } from '../src/core/url.js';
import { matchesTheme } from '../src/map/palette.js';
import { requiredList } from '../src/data/fetch.js';
import { addYears, clampYear } from '../src/shared.js';

const camera = {lon:2.178961,lat:41.389777,zoom:4};
const base = {camera,year:1492,lang:'es'};
test('private camera and points never serialize, including chooser and indirect views', () => {
  for (const type of ['place','chooser','here']) {
    for (const geo of [false,true]) {
      const view = {type,geo,...camera,name:'secret'};
      const search = buildSearch({...base,privateCamera:true,view});
      assert.doesNotMatch(search,/secret|here=|place=|lon=|lat=|z=|41\.39/);
    }
    assert.doesNotMatch(buildSearch({...base,view:{type,...camera,geo:true}}),/here=|place=|lon=|lat=/);
  }
});
test('explicit place after GPS shares only the chosen location', () => {
  const view={type:'place',manual:true,lon:12,lat:40,name:'A & B',radius:100};
  const url=buildSearch({...base,view,privateCamera:true});
  assert.deepEqual(parseUrl(url).view,view);
  assert.doesNotMatch(url,/lon=|lat=/);
});
test('a paused tour, topic and language survive a round trip', () => {
  const view={type:'story',step:1,id:'columbus',paused:true};
  const url=buildSearch({...base,year:2020,view,theme:'people'});
  const data=parseUrl(url);
  assert.deepEqual(data.view,view);
  assert.equal(data.year,2020);
  assert.equal(data.theme,'people');
  assert.equal(data.lang,'es');
});
test('bounds, precision and input validation', () => {
  assert.equal(parseUrl('?y=-9050').year,-3400);
  assert.equal(clampYear(5000),2026);
  assert.equal(addYears(-1,1),1);
  assert.equal(parseUrl('?story=rome&step=2.2').view.step,1);
  assert.equal(parseUrl('?here=192,4').view,null);
  assert.equal(parseUrl('?place=1,2&km=3000').view.radius,undefined);
  assert.equal(parseUrl('?theme=unknown').theme,'');
});
test('theme filters apply to both dots and relationships', () => {
  assert.ok(matchesTheme({k:'born'},'people'));
  assert.ok(matchesTheme({k:'war'},'conflict'));
  assert.ok(!matchesTheme({k:'war'},'agreement'));
  assert.ok(!matchesTheme({k:'war'},'borders'));
});
test('missing, corrupt and offline indexes fail explicitly and can be retried',async t=>{
  const responses=[new Response('',{status:404}),new Response('{}'),new Response('['),new Error('offline'),new Response('[1,2]')];
  t.mock.method(globalThis,'fetch',async()=>{const r=responses.shift(); if(r instanceof Error) throw r; return r;});
  for(let i=0;i<4;i++) await assert.rejects(requiredList('data/search/index.json'));
  assert.deepEqual(await requiredList('data/search/index.json'),[1,2]);
});
