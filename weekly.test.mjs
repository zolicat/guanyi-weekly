import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {existsSync} from 'node:fs';
import {publish,compose} from './publish.mjs';
const {default:F}=await import(existsSync(new URL('./feeds.js',import.meta.url))?'./feeds.js':'../assets/feeds.js');
const sunday=Date.parse('2026-12-27T10:00:00Z');
function sample(week){
  return F.codes.flatMap(code=>[0,1,2,3].map(i=>{
    const id=2000+week*10+i;
    return {url:F.sources[code].base+id+'/',photos:[F.sources[code].photos+code+id+'.jpg'],
      source:code,time:sunday+F.week*week-i*86400000,city:code==='city'?'伦敦':'',
      tags:code==='city'?[]:['衬衫','夹克']};
  }));
}
test('no rotation after the first year, with distinct articles and no recycled pictures',()=>{
  const history=[];
  for(let i=0;i<=106;i++){
    const date=F.dateOf(sunday+F.week*i);
    const group=sample(i);
    assert.equal(compose(date,sample(i-1),history),null);
    assert.equal(compose(date,group.filter(x=>F.sources[x.source].who==='女装'),history),null);
    const issue=compose(date,group,history);
    assert.equal(issue.picks.length,8);
    assert.deepEqual(new Set(issue.picks.map(x=>x.source)),new Set(F.codes));
    history.push(issue);
    assert.equal(compose(date,issue.picks,history),null);
  }
  const all=history.flatMap(doc=>doc.picks);
  assert.equal(new Set(all.map(p=>p.url)).size,all.length);
  assert.equal(new Set(all.map(p=>p.photos[0])).size,all.length);
});
test('index replenishment, partial outages, immutable issues and missing weeks',async t=>{
  const root=await mkdtemp(join(tmpdir(),'guanyi-weekly-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  let rows=[...sample(0),...sample(2),...sample(3)];
  const fetchColumn=async code=>rows.filter(x=>x.source===code);
  const run=(week,n)=>publish({root,now:sunday+F.week*week,weeks:n,fetchColumn});
  const initial=await run(2,3);
  assert.deepEqual(initial.issues.map(x=>x.date),['2027-01-10','2026-12-27']);
  const dir=join(root,'issues'),read=day=>readFile(join(dir,day+'.json'),'utf8');
  const first=await read('2026-12-27');
  assert.equal(JSON.parse(first).backfill,true);
  rows=[...sample(1),...sample(3)];
  const more=await run(3,4);
  assert.equal(more.issues.length,4);
  assert.equal(await read('2026-12-27'),first);
  assert.deepEqual(await run(3,4),more);
  const before=await readFile(join(root,'index.json'),'utf8');
  rows=[];
  await assert.rejects(run(4,1),/Insufficient/);
  assert.equal(await readFile(join(root,'index.json'),'utf8'),before);
  assert.equal((await readdir(dir)).length,4);
});

test('one shoot under two monthly paths appears once without merging generic filenames',()=>{
  const first=sample(0),second=sample(1);
  const old=first.find(x=>x.source==='friend'),later=second.find(x=>x.source==='friend');
  const host=F.sources.friend.photos;
  old.photos=[host+'2026/11/260711_ff1298.jpg'];
  later.photos=[host+'2026/12/260711_ff1298-2.jpg'];
  assert.equal(F.coverKey(old),F.coverKey(later));
  const original=compose('2026-12-27',[...second,...first]);
  assert.ok(original.picks.some(x=>x.url===old.url));
  const next=compose('2027-01-03',second,[original]);
  assert.ok(next&&!next.picks.some(x=>x.url===later.url));
  assert.notEqual(F.coverKey({...old,photos:[host+'2026/11/001.jpg']}),F.coverKey({...later,photos:[host+'2026/12/001.jpg']}));
});
