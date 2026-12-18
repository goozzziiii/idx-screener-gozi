const drawingTypes = {
  trendline:'Trend line', extline:'Ray', rect:'Rectangle', hline:'Horizontal line',
  vline:'Vertical line', text:'Text', rr:'Long position', fib:'Fibonacci retracement'
};
const strokeStyles = {'':'Solid','5 3':'Dashed','2 2':'Dotted','4 3':'Short dash'};
function openUniversalDrawingModal() {
  const list = loadDrawingsList();
  const obj = list.find(o=>o.id===selectedDrawId);
  if (!obj || obj.locked) return;
  const schema = [['color','Color','color'],['width','Width','number',{min:0.5,max:8,step:0.5}],
    ['dash','Line',strokeStyles]];
  if (obj.type==='text') schema.push(['text','Text','text',{required:true}]);
  editor('universal-drawing-modal',drawingTypes[obj.type],{
    Style:body=>fields(body,obj,schema)
  },()=>{
    saveDrawingsList(list,true);
    selectDrawing(obj.id);
  });
}
