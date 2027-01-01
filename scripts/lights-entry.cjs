// Apply after shared-build.cjs to a staging COPY of the shared map.
// node lights-entry.cjs shared/lights/index.html review.html
// Refuse unknown builds instead of partially changing the publication flow.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [src,out] = process.argv.slice(2);
assert(src && out && !fs.existsSync(out), 'Specify an input and a new output file');
let html = fs.readFileSync(src,'utf8');
function edit(from,to) {
  assert.equal(html.split(from).length,2,'Check build at '+from.slice(0,60));
  html = html.replace(from,()=>to);
}
function activeAreas(rows,now) {
  return new Set(rows.filter(row=>row.area && row.time<=now && now<row.expiresAt).map(row=>row.area));
}
const start = html.indexOf('function z1(e=ge())');
const end = html.indexOf('var Wn=',start);
assert(start>0 && end>start && end-start<500);
edit(html.slice(start,end),activeAreas.toString()+'\nfunction z1(e=ge()){return activeAreas(e,Gt())}');
edit('e.area&&C1.format(e.litAt??e.time)===L1()', 'e.area&&e.time<=Gt()&&Gt()<e.expiresAt');
edit(">Lit today<",">Lit now<");
edit('areas lit today','areas lit now');
edit('+" today. Find an area"','+" now. Find an area"');
edit('R=(t=>(0,Mi.openingPick)(t,Gt(),C1))(ge())||R,','');
edit('||(first?(0,Mi.openingPick)(Sa(Gt()),Gt(),C1):null)||null','||null');
edit('Ln.includes(R)||(R=Gn()[0]||null)','Ln.includes(R)||(R=null)');
edit('N=null,R=Gn()[0]||null,nt=null','N=null,R=null,nt=null');
edit('ge().includes(e)?e:Gn()[0]||null','ge().includes(e)?e:null');
edit('||(N?null:t[0]);syncCommunityActions(a);','||null;syncCommunityActions(a);');
edit('pinReady?"Leave a message"', 'pinReady?"Leave a post"');
edit('const label=_e?qt(_e):"Tap a spot"', 'const label=_e?qt(_e):"Choose an area"');
edit('(a||n)&&o.append(a?Pi(a):Ai());',`
  y("#stream").classList.toggle("postFirst",!a);
  if(a) o.append(Pi(a));
  else {
    const hint=le("div","postHint",N?Be(N)+" · Public for 24 hours":"Choose an area or tap a + on the map");
    o.append(hint);
  }
`);
edit('</style>',`
.aerial:not(.pickingPin) #stream.postFirst #cardFoot {display:flex;justify-content:center}
#stream.postFirst #cardFoot .stepNote {display:none!important}
.aerial #stream.postFirst #cardFoot #addPin {
  width:100%!important;min-height:46px;flex-direction:row;gap:8px;
  justify-content:center;background:#ffda83;color:#132d40;border-radius:14px;
}
#stream.postFirst #cardFoot #addPin span {color:#132d40;font-size:16px}
#stream.postFirst .postHint {text-align:center;padding:8px 0;font-size:15px;line-height:1.3}
</style>`);
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(script);
const day=86400000;
const row={area:'Palmer',time:0,expiresAt:day};
for(const t of [-1,0,day/2,day-1,day])
  assert.equal(activeAreas([row,row],t).size,Number(t>=0&&t<day));
assert(html.includes('/lights/write-check')&&html.includes('/lights/api/notes'));
fs.writeFileSync(out,html,{flag:'wx'});
