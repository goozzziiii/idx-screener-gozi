const assert=require('node:assert/strict');
const brief=require('../src/app/brief.js'),news=require('../src/app/news.js');
const date='2026-01-01',base={ticker:'TEST',sector:'Banks',last_date:date,change_pct:2,tx_miliar:20,rsi14:70};
const rows=Array(20).fill(base);
assert.equal(brief.summary(base,rows,40).up,20);
assert.equal(brief.summary(base,rows,41).groups.length,0);
assert.equal(brief.summary(base,[{...base,change_pct:-2}],1).down,1);
assert.deepEqual(brief.rank([base,{...base,last_date:'2025-12-31'},{...base,tx_miliar:null}],'Momentum Leaders',date),[base]);
assert.equal(brief.rank([{...base,patterns:[{stage:'CONFIRMED',breakout:'2025-12-30'}]}],'Confirmed Breakouts',date).length,0);
const item={title:'TEST earnings',source:'Example',published_at:date+'T18:00:00Z',url:'https://example.org/1'};
const articles=news.classify([item,{...item,url:item.url+'?utm_source=test'},{...item,url:'javascript:bad'},
  {...item,url:'https://other.example/',source:'Other'},
  {...item,title:'IDX:TEST dividen',url:'https://example.org/2'},
  {...item,url:'https://example.org/3',published_at:'2099-01-01T00:00:00Z'}],[base],Date.parse('2026-01-03'));
assert.equal(articles.length,3);
assert.equal(articles[0].day,'2026-01-02');
assert.equal(articles[0].key,articles[1].key);
assert.deepEqual(articles[0].symbols,[]);
assert.deepEqual(articles[2].sectors,['Banks']);
assert.equal(articles[2].category,'Corporate');
console.log('Daily brief and news fixtures passed');
for(const [change,up,down,tone] of [[2,14,6,'bull'],[-1,4,16,'bear'],[1,8,12,'mixed'],[0,10,10,'mixed']]){
  const index={...base,change_pct:change};
  const summary=brief.summary(index,rows.map((row,i)=>({...row,change_pct:i<up?1:-1})),20);
  assert.equal(summary.down,down);
  assert.equal(brief.commentary(index,summary).tone,tone);
  assert.equal(brief.commentary(index,{...summary,enough:false}).tone,'mixed');
}
assert.equal(brief.commentary(null,{}).tone,'mixed');
