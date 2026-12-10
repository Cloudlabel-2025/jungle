export const labPanels=['files','editor','output','terminal'];
export const defaultLabLayout={hidden:[],widths:{files:.2,editor:.44,output:.36},heights:{files:.18,editor:.5,output:.35,terminal:.25},height:760,below:false,fontSize:14,lineHeight:1.7};
export function normalizeLabLayout(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))value={};
 const bounded=(n,min,max,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
 return {...defaultLabLayout,hidden:labPanels.filter(id=>Array.isArray(value.hidden)&&value.hidden.includes(id)),below:value.below===true,
  widths:Object.fromEntries(labPanels.map(id=>[id,bounded(value.widths?.[id],.05,.95,defaultLabLayout.widths[id]||.25)])),
  heights:Object.fromEntries(labPanels.map(id=>[id,bounded(value.heights?.[id],.05,.95,defaultLabLayout.heights[id])])),
  height:bounded(value.height,360,1400,760),fontSize:bounded(value.fontSize,12,22,14),lineHeight:bounded(value.lineHeight,1.4,2.2,1.7)};
}
export function labGeometry(layout,available=labPanels,maximized=null,compact=false){
 const visible=available.filter(id=>!layout.hidden.includes(id)&&(!maximized||id===maximized));
 const rows=[],main=compact?[]:visible.filter(id=>id==='files'||id==='editor'||(!layout.below&&id==='output'));
 if(main.length)rows.push(main);
 for(const id of visible)if(!main.includes(id))rows.push([id]);
 const placements={},dividers=[],columns=[];
 const split=main.length>1;
 if(split)main.forEach((id,i)=>{if(i)columns.push('8px');columns.push(`minmax(0,${layout.widths[id]}fr)`);});
 else columns.push('minmax(0,1fr)');
 const tracks=[];
 rows.forEach((ids,row)=>{
  if(row){tracks.push('8px');const previous=rows[row-1];dividers.push({axis:'y',before:previous.includes('editor')?'editor':previous[0],after:ids.includes('editor')?'editor':ids[0],row:row*2,column:'1 / -1'});}
  tracks.push(`minmax(0,${ids.includes('editor')?layout.heights.editor:layout.heights[ids[0]]}fr)`);
  ids.forEach((id,i)=>placements[id]={gridRow:row*2+1,gridColumn:ids.length>1?i*2+1:'1 / -1'});
  if(ids.length>1)ids.slice(1).forEach((id,i)=>dividers.push({axis:'x',before:ids[i],after:id,row:row*2+1,column:i*2+2}));
 });
 return {visible,placements,dividers,columns:columns.join(' '),rows:tracks.join(' ')||'1fr'};
}
export function resizeLabPair(layout,axis,before,after,ratio){
 const field=axis==='x'?'widths':'heights',next=normalizeLabLayout(layout),r=Math.max(.08,Math.min(.92,ratio));
 const total=(next[field][before]||.25)+(next[field][after]||.25);
 next[field]={...next[field],[before]:total*r,[after]:total*(1-r)};return next;
}
