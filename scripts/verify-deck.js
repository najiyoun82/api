// 덱 검증: 개수, 필수 필드, 중복, 이미지 파일 존재
const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const {cards}=JSON.parse(fs.readFileSync(path.join(root,'data/tarot-deck.json'),'utf8'));
const cnt=k=>cards.filter(c=>c.category===k).length;
const errs=[];
const ids=new Set(),shorts=new Set();
for(const c of cards){
  if(ids.has(c.id))errs.push('중복 id '+c.id);ids.add(c.id);
  if(shorts.has(c.apiShort))errs.push('중복 apiShort '+c.apiShort);shorts.add(c.apiShort);
  for(const f of ['nameKo','nameEn'])if(!c[f])errs.push(c.id+' '+f+' 누락');
  for(const o of ['up','rev']){
    if(!c.meaning[o]||!c.keywords[o]||c.keywords[o].length<1)errs.push(c.id+' 의미/키워드 누락 '+o);
    for(const g of ['morning','caution','lucky'])if(!c.guide[o][g])errs.push(c.id+' 가이드 누락 '+o+'.'+g);
  }
  if(!fs.existsSync(path.join(root,c.image)))errs.push(c.id+' 이미지 없음');
}
const suits=['wands','cups','swords','pentacles'].map(s=>`${s}:${cards.filter(c=>c.suit===s).length}`);
console.log(`메이저 ${cnt('major')}, 인물 ${cnt('court')}, 마이너 ${cnt('minor')}, 합계 ${cards.length}`,suits.join(' '));
if(cnt('major')!==22||cnt('court')!==16||cnt('minor')!==40||cards.length!==78)errs.push('개수 불일치');
if(errs.length){console.error('검증 실패\n'+errs.join('\n'));process.exit(1);}
console.log('검증 통과');
