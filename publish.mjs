// Node.js 22 or newer. No third-party dependencies or background service.
import {mkdir,readFile,rename,writeFile,readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
const here=fileURLToPath(new URL('.',import.meta.url));
const rules=existsSync(join(here,'feeds.js'))?'./feeds.js':'../assets/feeds.js';
const {default:F}=await import(rules);
const {week,cutoff,stamp,dateOf,sources,codes}=F;

// Use observations that can be checked in the linked photographs. No colour,
// composition, brand or fabric is guessed from a photograph we have not seen.
const prompts=[
  {tags:['大衣','风衣','夹克','羽绒','西装'],label:'外套的长度',point:'从肩膀沿着衣身往下看。外套的下摆落在手腕、臀部，还是膝盖附近？再看下装有多长一段露在外面。',try:'用同一条裤子配两件长度不同的外套。分别敞开、扣上，留下最自然的一种穿法。'},
  {tags:['围巾','衬衫','针织','卫衣','马甲','叠穿'],label:'领口的层次',point:'先看最靠近脸的那一圈，再沿着前襟往下找。里面一层露在什么地方？它有没有在袖口或下摆再出现？',try:'选一件常穿的内搭，先收起衣领和袖口，再各露出一小截。比较哪一种在走动时更自在。'},
  {tags:['长裤','阔腿裤','牛仔','工装裤','短裤','半裙','背带裤'],label:'下摆与鞋面的距离',point:'在膝盖以下停一下，比较布料是从上方直接垂落，还是落在鞋面上折了一道。两张图里，哪一套脚下更轻？',try:'找一条裤脚可以翻折的裤子，配同一双鞋。把裤脚放下再翻一次，分别站着和坐下看一看。'},
  {tags:['运动鞋','皮鞋','靴子','包袋'],label:'配饰的分量',point:'先用手挡住鞋与包，再移开。视线最先去的地方有没有变？对比两套造型里，最深的颜色分别停在哪里。',try:'保留上装和下装，只替换鞋或包。退后几步观察全身，再决定保留哪一个。'},
  {tags:['同色系','条纹','格纹'],label:'颜色之间的停顿',point:'把照片缩小，先分出一块浅色和一块深色。放大后再看，两块颜色之间有没有过渡，纹样的大小有什么变化？',try:'把三件衣服并排放好，交换中间和最深的那一件，记下最愿意穿出门的一组顺序。'},
  {tags:['连衣裙','T 恤','通勤','旅行','户外'],label:'活动时的余量',point:'从肩、肘、膝三个地方找褶皱。看看同一件衣服处在站立与活动两种姿势时，哪里需要多留一点空间。',try:'试穿一套常用搭配，抬手取物、坐下、走几步。把最需要整理的一处换成宽松一点的单品再比较。'}
];
const defaultStudy={label:'两套衣服的轮廓',point:'先遮住照片中的细节，比较肩线、腰线和下摆。找到两套里最相似的一处，再找出改变比例的那一处。',try:'挑出家里已有的两件单品。只改变其中一件的穿法，拍下前后两张，看看轮廓哪里变了。'};
function choose(items,who,limit){
  const pool=items.filter(x=>sources[x.source].who===who).sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id));
  const choices=[],seen=new Set(),used=new Set();
  while(choices.length<limit&&pool.length){
    const score=x=>Number(!used.has(x.source))*10+x.tags.filter(t=>!seen.has(t)).length+Number(!!x.city&&!seen.has(x.city));
    pool.sort((a,b)=>score(b)-score(a));
    const p=pool.shift();
    used.add(p.source);for(const t of [...p.tags,p.city])seen.add(t);
    choices.push(p);
  }
  return choices;
}
function focusFor(items,previous){
  const ranks=prompts.map(p=>({p,n:items.filter(i=>p.tags.some(t=>i.tags.includes(t))).length})).filter(x=>x.n);
  const score=x=>x.n*2-(previous?.title.includes(x.p.label)?3:0);
  return ranks.sort((a,b)=>score(b)-score(a))[0]?.p||defaultStudy;
}
export function compose(date,rows,earlier=[],backfill=false){
  if(!F.validDate(date))throw Error('Not a publication Sunday');
  const usedIds=new Set(),usedPhotos=new Set();
  for(const issue of earlier)for(const pick of issue.picks){
    usedIds.add(pick.id);usedPhotos.add(F.coverKey(pick));
  }
  const pool=F.merge(rows.map(F.normalize).filter(p=>p&&F.inIssue(p.time,date)&&!usedIds.has(p.id)&&!usedPhotos.has(F.coverKey(p))));
  const women=choose(pool,'女装',4),men=choose(pool,'男装',4);
  if(Math.min(women.length,men.length)<2)return null;
  const study=focusFor(women.concat(men),earlier.at(-1));
  const focus=x=>Number(x.tags.some(t=>study.tags?.includes(t)));
  const picks=[];
  for(const list of [women,men])list.sort((a,b)=>focus(b)-focus(a));
  for(let i=0;i<4;i++)for(const list of [women,men])if(list[i])picks.push(list[i]);
  const first=picks[0],second=picks[1];
  const lead=first.tags.find(t=>study.tags?.includes(t))||F.caption(first);
  const counterpart=second.city?second.city+'街拍':F.caption(second);
  const title=counterpart.includes(lead)||lead.includes(counterpart)
    ?study.label+' · 两种'+lead+'穿法'
    :'从'+lead+'到'+counterpart+' · '+study.label;
  const intro='从 '+sources[first.source].name+' 的'+F.caption(first)+'看起，再翻到 '+sources[second.source].name+' 的'+counterpart+'。'+study.point;
  const reference=picks.slice(2).find(x=>x.tags.length&&!x.tags.includes(lead))||picks.at(-1);
  const day=dateOf(reference.time).slice(5).replace('-',' 月 ')+' 日';
  const cue='回看 '+day+' '+sources[reference.source].name+' 刊登的「'+F.caption(reference)+'」，记下能用现有衣物试出的一处变化。';
  const issue={date,title,intro,exercise:cue+study.try,picks,backfill};
  if(!F.readIssue(issue,stamp(date)))throw Error('Unexpected issue shape');
  return issue;
}
export function summary(issue){
  const pair=issue.picks.slice(0,2).map(x=>F.normalize({...x,photos:[x.photos[0]]}));
  return {date:issue.date,title:issue.title,pair,backfill:issue.backfill};
}
async function request(code,page,now){
  const res=await fetch(F.feedURL(code,page),{redirect:'error',signal:AbortSignal.timeout(22000),
    headers:{'User-Agent':'Guanyi-Weekly/2.0 (+https://github.com/zolicat/guanyi-weekly)','Accept':'application/rss+xml, application/xml, text/xml'}});
  if(!res.ok||!res.body)throw Error('RSS not available');
  const chunks=[];let size=0;
  for await(const chunk of res.body){
    size+=chunk.byteLength;
    if(size>3500000)throw Error('Exceeded feed size');
    chunks.push(chunk);
  }
  return F.parseRSS(Buffer.concat(chunks).toString('utf8'),code,now);
}
async function collect(code,start,now,limit){
  let entries=[];
  for(let page=1;page<=limit;page++){
    try{
      const rows=await request(code,page,now);
      if(!rows.length)break;
      const seen=new Set(entries.map(x=>x.id));
      const next=entries.concat(rows.filter(x=>!seen.has(x.id)));
      if(next.length===entries.length)break;
      entries=next;
      if(Math.min(...rows.map(x=>x.time))<=start)break;
      if(page<limit)await pause(800);
    }catch{
      console.warn('Feed unavailable:',code,'page',page);
      break;
    }
  }
  return entries;
}
async function store(file,data){
  const temp=file+'.part';
  await writeFile(temp,JSON.stringify(data)+'\n',{encoding:'utf8',flag:'wx'});
  await rename(temp,file);
}
export async function publish({root=here,now=Date.now(),weeks=3,fetchColumn=collect}={}){
  if(!Number.isInteger(weeks)||weeks<1||weeks>20)throw Error('Expected 1 to 20 weeks');
  const dir=join(root,'issues'),end=cutoff(now);
  await mkdir(dir,{recursive:true});
  const existing=[];
  for(const file of (await readdir(dir)).sort()){
    if(!/^\d{4}-\d\d-\d\d\.json$/.test(file))continue;
    const v=F.readIssue(JSON.parse(await readFile(join(dir,file),'utf8')),now);
    if(!v||file!==v.date+'.json')throw Error('Refusing to replace an invalid archive');
    existing.push(v);
  }
  const expected=new Set(existing.map(x=>x.date)),dates=[];
  for(let i=weeks-1;i>=0;i--){
    const d=dateOf(end-i*week);
    if(!expected.has(d))dates.push(d);
  }
  let written=0;
  if(dates.length){
    const start=stamp(dates[0])-week;
    const byCode={};
    // Do not fetch the two columns on the same host concurrently.
    await Promise.all([['girl','friend'],['city'],['model']].map(async column=>{
      for(const code of column)byCode[code]=await fetchColumn(code,start,now,Math.min(18,weeks+3));
    }));
    const rows=codes.flatMap(key=>byCode[key]||[]);
    const healthy=codes.filter(key=>byCode[key]?.length);
    console.log('Columns available',healthy.length,'Candidates',rows.length);
    if(healthy.length<3)throw Error('Insufficient source coverage. Existing editions are unchanged.');
    for(const date of dates){
      const issue=compose(date,rows,existing,stamp(date)<end);
      if(!issue)continue;
      const file=join(dir,date+'.json');
      await writeFile(file,JSON.stringify(issue)+'\n',{encoding:'utf8',flag:'wx'});
      existing.push(issue);written++;
    }
  }
  const issues=existing.sort((a,b)=>b.date.localeCompare(a.date)).map(summary);
  if(!issues.length)throw Error('No eligible editions. No index published.');
  const index={schema:1,issues};
  if(Object.keys(F.readIndex(index,now)).length!==issues.length)throw Error('Incomplete index');
  await store(join(root,'index.json'),index);
  console.log('New editions',written,'Archived',issues.length,'Latest',issues[0].date);
  if(issues[0].date!==dateOf(end))console.warn('No complete selection this week. Keeping the previous issue.');
  return index;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  publish({weeks:Number(process.argv[2]||3)}).catch(e=>{console.error(e.message);process.exitCode=1});
}
