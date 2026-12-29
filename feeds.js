/* Shared by the offline reader and the independent weekly publisher.
 * Consume only the small RSS 2.0 subset supplied by these four columns.
 * Article markup never enters the DOM or the public archive. */
(function(root){
  'use strict';
  const sources={
    girl:{name:'FUDGE GIRL',who:'女装',type:'日常造型',base:'https://fudge.jp/fashion/fudge-girl/',photos:'https://fudge.jp/wp/wp-content/uploads/'},
    city:{name:"men’s FUDGE",channel:'街拍',who:'男装',type:'档案街拍',base:'https://mensfudge.jp/snap/',photos:'https://mensfudge.jp/wp-content/uploads/'},
    friend:{name:'FUDGE FRIEND',who:'女装',type:'私服日记',base:'https://fudge.jp/fashion/friend/',photos:'https://fudge.jp/wp/wp-content/uploads/'},
    model:{name:'MEN’S NON-NO',who:'男装',type:'模特私服',base:'https://www.mensnonno.jp/modelsnap/',photos:'https://www.mensnonno.jp/wp-content/uploads/'}
  };
  const codes=Object.keys(sources);
  const channel=code=>sources[code].channel||sources[code].who;
  const places={Paris:'巴黎',London:'伦敦',Milan:'米兰',Milano:'米兰',Berlin:'柏林',Tokyo:'东京',Amsterdam:'阿姆斯特丹',Stockholm:'斯德哥尔摩',Copenhagen:'哥本哈根',Osaka:'大阪',Portland:'波特兰','New York':'纽约',Helsinki:'赫尔辛基',Rome:'罗马',Florence:'佛罗伦萨',Kyoto:'京都'};
  function findCity(text){
    const name=Object.keys(places).find(key=>text.toLowerCase().includes(key.toLowerCase()));
    return places[name]||'';
  }
  const words=[
    ['风衣',/トレンチ/],['大衣',/コート/],['羽绒',/ダウンジャケット|ダウンベスト|ダウンコート/],
    ['西装',/スーツ|テーラード|ブレザー/],['夹克',/ジャケット|ブルゾン|スタジャン/],
    ['针织',/ニット|セーター|カーディガン/],['衬衫',/(?<!T|スウェット)シャツ|ブラウス/],
    ['卫衣',/スウェット|フーディー|パーカー/],['T 恤',/Tシャツ|白T|黒T/i],['马甲',/ベスト/],
    ['连衣裙',/ワンピース/],['半裙',/スカート/],['牛仔',/デニム|ジーンズ/],
    ['工装裤',/カーゴパンツ|ワークパンツ/],['阔腿裤',/ワイドパンツ/],['短裤',/ショートパンツ|ショーツ/],
    ['背带裤',/オーバーオール|サロペット/],['长裤',/チノパン|スラックス/],
    ['围巾',/マフラー|スカーフ|ストール/],['皮鞋',/革靴|ローファー/],['靴子',/ブーツ/],
    ['运动鞋',/スニーカー/],['包袋',/バッグ|リュック/],['条纹',/ボーダー|ストライプ/],
    ['格纹',/チェック/],['叠穿',/レイヤード|重ね着|重ねて/],['同色系',/ワントーン|グラデーション/],
    ['户外',/アウトドア|登山/],['通勤',/通勤|オフィス/],['旅行',/旅行|旅先/]
  ];
  const entities={quot:'"',amp:'&',apos:"'",lt:'<',gt:'>',nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',hellip:'…'};
  function decode(text){
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(match,key)=>{
      if(key[0]!=='#')return Object.prototype.hasOwnProperty.call(entities,key)?entities[key]:match;
      const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      return Number.isInteger(n)&&n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';
    });
  }
  function plain(s){
    return decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')).replace(/\s+/g,' ').trim();
  }
  function field(item,tag){
    const found=item.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>','i'));
    return found?plain(found[1]):'';
  }
  function feedURL(code,page){
    if(!codes.includes(code)||!Number.isInteger(page)||page<1||page>120)throw Error('Unexpected column');
    return sources[code].base+'feed'+(code==='city'?'':'/')+(page>1?'?paged='+page:'');
  }
  function articleId(code,url){
    if(!codes.includes(code)||typeof url!=='string'||!url.startsWith(sources[code].base))return '';
    const slug=url.slice(sources[code].base.length).replace(/\/$/,'');
    return (code==='city'?/^[a-z0-9][a-z0-9_-]{0,145}$/i:/^[1-9]\d{1,11}$/).test(slug)?code+'-'+slug:'';
  }
  function validImage(code,url){
    if(!codes.includes(code)||typeof url!=='string'||url.length>500||!url.startsWith(sources[code].photos))return false;
    const part=url.slice(sources[code].photos.length);
    return !part.startsWith('/')&&/^[A-Za-z0-9_./()%~-]+\.(?:jpe?g|png|webp)$/i.test(part)&&!/\.\.|\/\/|%(?![A-F\d]{2})|%(?:[01]\w|2[35ef]|3[fF]|5[cC]|7f)/i.test(part);
  }
  function normalize(value){
    if(!value||typeof value!=='object')return null;
    const {source,url,time}=value;
    const id=articleId(source,url);
    if(!id||!Number.isSafeInteger(time)||time<Date.UTC(1990,0)||time>Date.UTC(2200,0)||!Array.isArray(value.photos))return null;
    const photos=[...new Set(value.photos.filter(p=>validImage(source,p)))].slice(0,8);
    if(!photos.length)return null;
    const tags=[...new Set((Array.isArray(value.tags)?value.tags:[]).filter(t=>words.some(([k])=>t===k)))].slice(0,5);
    const fromSlug=source==='city'?findCity(id.slice(5).replace(/[-_]/g,' ')):'';
    const city=fromSlug||(Object.values(places).includes(value.city)?value.city:'');
    const item={id,source,url,time,photos,tags,city};
    if(Array.isArray(value.previews)){
      const previews=photos.map(url=>value.previews[value.photos.indexOf(url)])
        .map((p,i)=>p!==photos[i]&&validImage(source,p)?p:null);
      if(previews.some(Boolean))item.previews=previews;
    }
    return item;
  }
  // Use only alternatives actually listed by the publisher. Never guess filenames.
  function previewFor(tag,code,width){
    if(width&&width<=900)return null;
    const set=tag.match(/\ssrcset\s*=\s*["']([^"']+)["']/i)?.[1]||'';
    const candidates=set.split(',').map(value=>value.trim().match(/^(\S+)\s+(\d{3,4})w$/))
      .filter(m=>m&&+m[2]>=600&&+m[2]<=1024&&validImage(code,m[1]));
    return candidates.sort((a,b)=>Math.abs(a[2]-768)-Math.abs(b[2]-768))[0]?.[1]||null;
  }
  function extractImages(body,code){
    const photos=[],previews=[];
    for(const match of body.matchAll(/<img\b[^>]{1,8000}>/gi)){
      const src=match[0].match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1];
      const width=Number(match[0].match(/\swidth=["'](\d+)["']/i)?.[1]||0);
      if(!src||(width&&width<300)||!validImage(code,src)||/logo|banner|avatar|profile|icon|badge/i.test(src))continue;
      if(!photos.includes(src)){
        photos.push(src);previews.push(previewFor(match[0],code,width));
      }
      if(photos.length===8)break;
    }
    if(!photos.length){
      const enclosure=body.match(/<enclosure\b[^>]*\burl=["']([^"']+)["']/i)?.[1];
      if(validImage(code,enclosure))photos.push(enclosure);
    }
    return {photos,previews};
  }
  function parseRSS(raw,code,now=Date.now()){
    if(!codes.includes(code)||typeof raw!=='string'||raw.length>3500000||/<!DOCTYPE|<!ENTITY/i.test(raw)||
       !/<rss\b/i.test(raw)||!/<\/rss>\s*$/i.test(raw)||!/<channel>/i.test(raw))throw Error('Invalid RSS');
    const items=[],ids=new Set(),seen=new Set();
    let n=0;
    for(const match of raw.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
      if(++n>60)break;
      const body=match[1],url=field(body,'link'),time=Date.parse(field(body,'pubDate'));
      if(!articleId(code,url)||time>now)continue;
      const title=field(body,'title'),cats=Array.from(body.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi),x=>plain(x[1])).join(' ');
      if(/プレゼントキャンペーン|タイアップ|広告企画|(?:^|[【\s])PR(?:$|[】\s])/i.test(title+' '+cats))continue;
      const terms=title+' '+cats;
      const city=findCity(title)||findCity(cats);
      const tags=words.filter(([,pattern])=>pattern.test(terms)).map(([t])=>t);
      const html=field(body,'content:encoded')+' '+field(body,'description')+' '+(body.match(/<enclosure\b[^>]+>/i)?.[0]||'');
      const item=normalize({source:code,url,time,...extractImages(html,code),tags,city});
      if(!item||ids.has(item.id)||seen.has(item.photos[0]))continue;
      ids.add(item.id);seen.add(item.photos[0]);items.push(item);
    }
    if(!items.length&&n>0)throw Error('No usable entries');
    return items;
  }
  const day=86400000,week=7*day,sunday=Date.UTC(2020,0,5,10);
  const cutoff=now=>sunday+week*Math.floor((now-sunday)/week);
  const dateOf=time=>new Date(time+8*3600000).toISOString().slice(0,10);
  const stamp=date=>Date.parse(date+'T10:00:00Z');
  function validDate(date){
    if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date))return false;
    const t=stamp(date);
    return Number.isFinite(t)&&cutoff(t)===t&&dateOf(t)===date;
  }
  function inIssue(time,date){return validDate(date)&&time<=stamp(date)&&time>stamp(date)-week}
  function coverKey(item){
    const url=item.photos[0];
    // FUDGE sometimes republishes the same shoot in a later upload folder.
    // Generic file names such as 001.jpg must still retain their full path.
    const shot=url.match(/\/(\d{6}_[a-z][a-z0-9_]{3,}\d{2,})(?:-\d{1,2})?\.(?:jpg|jpeg|webp)$/i);
    return shot&&['girl','friend'].includes(item.source)?'fudge/'+shot[1].toLowerCase():url;
  }
  function merge(...groups){
    const ids=new Set(),pictures=new Set(),all=[];
    for(const group of groups)for(const x of group){
      if(!x||ids.has(x.id))continue;
      const cover=coverKey(x);
      if(pictures.has(cover))continue;
      ids.add(x.id);pictures.add(cover);all.push(x);
    }
    return all;
  }
  // Pair the two columns for each gender before interleaving. The less frequent
  // column stays visible even when another series publishes every day.
  function interleave(a,b){
    const values=[];
    for(let i=0;i<Math.max(a.length,b.length);i++){
      if(a[i])values.push(a[i]);
      if(b[i])values.push(b[i]);
    }
    return values;
  }
  function balanced(items){
    const group=k=>items.filter(x=>x.source===k).sort((a,b)=>b.time-a.time);
    return interleave(interleave(group('girl'),group('friend')),interleave(group('city'),group('model')));
  }
  function caption(item){
    const source=sources[item.source];
    if(item.tags.length)return item.tags.slice(0,2).join('与');
    return (item.city?item.city+' · ':'')+source.type;
  }
  const text=(s,n)=>typeof s==='string'&&!!s.trim()&&s.length<=n&&!/[\u0000-\u001f<>]/.test(s);
  function readIssue(input,now=Date.now()){
    if(!input||!validDate(input.date)||stamp(input.date)>now||!text(input.title,90)||!text(input.intro,340)||
      !text(input.exercise,260)||!Array.isArray(input.picks)||input.picks.length<4||input.picks.length>10)return null;
    const picks=merge(input.picks.map(normalize));
    if(picks.length!==input.picks.length||picks.some(x=>!inIssue(x.time,input.date))||
       new Set(picks.map(x=>sources[x.source].who)).size!==2)return null;
    return {date:input.date,title:input.title,intro:input.intro,exercise:input.exercise,
      backfill:input.backfill===true,picks};
  }
  function readIndex(input,now=Date.now()){
    if(input?.schema!==1||!Array.isArray(input.issues)||!input.issues.length||input.issues.length>3000)throw Error('Bad index');
    const rows={};
    for(const v of input.issues){
      if(!v||!validDate(v.date)||stamp(v.date)>now||!text(v.title,90)||!Array.isArray(v.pair)||v.pair.length!==2)continue;
      const pair=v.pair.map(normalize);
      if(pair.some(x=>!x||!inIssue(x.time,v.date))||sources[pair[0].source].who===sources[pair[1].source].who)continue;
      rows[v.date]={date:v.date,title:v.title,pair,backfill:v.backfill===true};
    }
    if(!Object.keys(rows).length)throw Error('No published editions');
    return rows;
  }
  const api={sources,codes,channel,parseRSS,articleId,feedURL,validImage,normalize,merge,balanced,caption,
    week,cutoff,dateOf,stamp,inIssue,validDate,coverKey,readIssue,readIndex};
  if(typeof module!=='undefined')module.exports=api;else root.GYFeeds=api;
})(globalThis);
