const drawingTypes = {
  gann:'Gann Fan · AB = 1×1',short:'Short position',impulse:'Elliott Impulse',correction:'Elliott Correction',pitchfork:'Andrews Pitchfork',fibfan:'Fibonacci Fan',fibtime:'Fibonacci Time Zones',fibchannel:'Fibonacci Channel',cycles:'Cyclic Lines',dateRange:'Date Range',priceRange:'Price Range',
  extension:'Trend-Based Fibonacci Extension', channel:'Parallel Channel',
  extended:'Extended Line', triangle:'Triangle', ellipse:'Ellipse',
  xabcd:'XABCD', abcd:'ABCD',
  trendline:'Trend line', extline:'Ray', rect:'Rectangle', hline:'Horizontal line',
  vline:'Vertical line', text:'Text', rr:'Long position', fib:'Fibonacci retracement'
};
const strokeStyles = {'':'Solid','5 3':'Dashed','2 2':'Dotted','4 3':'Short dash'};
function openUniversalDrawingModal(initial) {
  const list = loadDrawingsList();
  const obj = list.find(o=>o.id===selectedDrawId);
  if (!obj || obj.locked) return;
  const chartKey = getDrawStorageKey();
  const bars = currentChartData.candles;
  const precision = +chartStyle.precision;
  const price = {min:10**-precision,step:10**-precision};
  const rr = obj.type==='rr';
  obj.opacity ??= 100;
  obj.showLabel ??= true;
  const schema = [['color','Color','color'],['width','Width','number',{min:0.5,max:8,step:0.5}],
    ['dash','Line',strokeStyles],['opacity','Opacity %','number',{min:1,max:100}]];
  if(manualPatterns[obj.type]) {
    schema.push(['pattern','Manual template',manualPatterns[obj.type].templates],['showRatios','Show ratios']);
  }
  if (obj.type==='text') schema.push(['text','Text','text',{required:true}]);
  if (['trendline','extline','extended','rect','fib','extension'].includes(obj.type)) {
    obj.extendLeft ??= obj.type==='extended' || obj.type==='extline' && resolveIndex(obj.p2)<resolveIndex(obj.p1);
    obj.extendRight ??= obj.type==='extended' || obj.type==='extline' && !obj.extendLeft;
    schema.push(['extendLeft','Extend left'],['extendRight','Extend right']);
  }
  schema.push(['label','Label','text',{maxLength:100}],['showLabel','Show label']);
  const anchors = drawingAnchors(obj);
  const tabs = {
    Style:body=>fields(body,obj,schema),
    Coordinates(body) {
      anchors.forEach((p,i)=>{
        const controls=[];
        if (obj.type!=='hline') {
          if (p.time) controls.push(['time','Date '+(i+1),'date',{required:true}]);
          else controls.push(['logical','Bar index '+(i+1),'number',{step:1}]);
        }
        if (!rr && obj.type!=='vline') controls.push(['price','Price '+(i+1),'number',price]);
        fields(body,p,controls,key=>{
          if (key==='time') p.logical=resolveIndex(p);
          if (key==='logical') p.time=bars[p.logical]?.time;
        });
      });
      if (rr) fields(body,obj,['entryPrice','tpPrice','slPrice'].map(k=>[k,k,'number',price]));
    },
    Visibility(body) {
      fields(body,obj,[['hidden','Hide object']]);
      fields(body,obj.frames,frames.map(tf=>[tf,tf.toUpperCase()]));
    }
  };
  const saveTemplate=['fib','extension'].includes(obj.type) ? setupFib(obj,tabs) : null;
  const ui=editor('universal-drawing-modal',drawingTypes[rr && obj.side==='short'?'short':obj.type],tabs,()=>{
    function invalid(msg) {ui.error.textContent=msg;return false;}
    if (chartKey!==getDrawStorageKey()) return invalid('Symbol changed. Reopen properties.');
    if (!frames.some(tf=>obj.frames[tf])) return invalid('Choose a timeframe or use Hide object.');
    if (obj.type!=='hline' && anchors.some(p=>p.time && resolveIndex(p)==null))
      return invalid('Date is outside loaded history.');
    if (obj.type!=='hline' && frames.some(tf=>tf!==activeChartTF && obj.frames[tf]) && anchors.some(p=>!p.time))
      return invalid('Select a dated bar for each anchor before sharing.');
    if (rr) {
      const side=obj.side==='short'?-1:1;
      if (!(side*(obj.entryPrice-obj.slPrice)>0 && side*(obj.tpPrice-obj.entryPrice)>0 && resolveIndex(obj.p1)<resolveIndex(obj.p2)))
        return invalid(side===1?'Require SL < entry < TP and increasing dates.':'Require TP < entry < SL and increasing dates.');
      obj.p1.price=obj.entryPrice;
      obj.p2.price=obj.tpPrice;
    }
    if (saveTemplate && !validLevels(obj)) return invalid('Enable a level and use unique ratios.');
    saveDrawingsList(list,true);
    saveTemplate?.();
    if (obj.hidden || !obj.frames[activeChartTF]) deselectDrawing();
    else selectDrawing(obj.id);
  },null,initial);
}
