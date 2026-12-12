'use strict';

// All stored sale amounts and shares are integer cents.
function splitSale(sale){
  const net=sale.price-sale.shipping-sale.fee;
  const mine=Math.trunc(net/2);
  return {net,mine,company:net-mine};
}
function cents(value){
  const raw=String(value??'').trim();
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw))return null;
  const [units,fraction='']=raw.split('.');
  return Number(units)*100+Number(fraction.padEnd(2,'0'));
}
const cash=c=>fmt(c/100);
function partMoney(label,value){return row(label,cash(value))}
function partSummary(parts){
  const total={net:0,mine:0,company:0,price:0,shipping:0,fee:0};
  for(const {sale} of parts){
    if(!sale)continue;
    const shares=splitSale(sale);
    for(const key of ['net','mine','company'])total[key]+=shares[key];
    for(const key of ['price','shipping','fee'])total[key]+=sale[key];
  }
  return total;
}
function partStage(p){
  if(p.sale)return '已成交';
  if(p.order?.shipped)return '待收货';
  return p.order?'待发货':'库存';
}
function saleDate(p){return p.sale?.date||p.order?.shipped||p.order?.date||p.date}
function partsPage(){
  if(tab==='分成'){
    const t=partSummary(db.parts);
    return `<div class="hero"><small>已成交净利润</small><h2>${cash(t.net)}</h2><small>已确认成交 ${db.parts.filter(p=>p.sale).length} 件</small></div>
      <div class="metrics">${metric('我的分成',cash(t.mine))}${metric('公司分成',cash(t.company))}</div>
      <section class="panel"><h3>销售汇总</h3>${partMoney('成交总额',t.price)}${partMoney('运费',t.shipping)}${partMoney('平台手续费',t.fee)}</section>`;
  }
  const stock=tab==='库存',sold=tab==='已售';
  const items=db.parts.filter(p=>stock?partStage(p)==='库存':sold?Boolean(p.sale):p.order&&!p.sale)
    .sort((a,b)=>saleDate(b).localeCompare(saleDate(a)));
  const heading=stock?'待售配件':sold?'已成交配件':'进行中的订单';
  return `<div class="row"><h3>${heading} · ${items.length}</h3>${stock?'<button class="button" onclick="editPart()">＋ 登记配件</button>':''}</div>
    ${items.map(partCard).join('')||`<div class="panel center muted">暂无${heading}</div>`}`;
}
function partCard(p){
  const stage=partStage(p),id=esc(p.id),o=p.order;
  const action=(handler,label,secondary=false)=>`<button class="button${secondary?' alt':''}" data-id="${id}" onclick="${handler}(this.dataset.id)">${label}</button>`;
  const actions={
    '库存':()=>action('editPart','编辑配件',true)+action('openOrder','登记下单'),
    '待发货':()=>action('cancelOrder','取消订单',true)+action('openShipment','登记发货'),
    '待收货':()=>action('cancelOrder','退回入库',true)+action('editSale','买家确认收货'),
    '已成交':()=>action('editPart','编辑配件',true)+action('editSale','查看 / 修改成交')
  };
  return `<section class="panel part-card"><div class="between"><b>${esc(p.name)}</b><span class="status">${stage==='库存'?'待售':stage}</span></div>
    ${p.model?`<p>${esc(p.model)}</p>`:''}
    ${o?`<small>下单 · ${esc(o.date)}</small>`:''}
    ${o?.shipped?`<small>发货 · ${esc(o.shipped)}</small>`:''}
    ${o?.tracking?`<small>物流单号 · ${esc(o.tracking)}</small>`:''}
    ${p.sale?`<small>成交 · ${esc(p.sale.date)}</small>`:''}
    ${stage==='库存'?`<small>登记 · ${esc(p.date)}</small>`:''}
    ${p.note?`<p class="muted">${esc(p.note)}</p>`:''}
    ${p.sale?partMoney('成交价',p.sale.price)+partMoney('我的分成',splitSale(p.sale).mine):o?partMoney('订单金额',o.price):''}
    <div class="wrap">${actions[stage]()}</div></section>`;
}
function partField(label,name,value,required=false){
  return `<div class="field"><label for="part-${name}">${label}</label><input id="part-${name}" name="${name}" class="input" value="${esc(value)}" maxlength="160" ${required?'required':''}></div>`;
}
function partDate(label,value,min,max){
  return `<div class="field"><label for="part-date">${label}</label><span class="picker-control"><input id="part-date" type="date" name="date" value="${esc(value)}" ${min?'min="'+esc(min)+'"':''} ${max?'max="'+esc(max)+'"':''} required></span></div>`;
}
function partActions(label){return `<div class="dialog-actions"><button type="button" class="button alt" onclick="closeModal()">取消</button><button type="submit" class="button">${label}</button></div>`}
function editPart(id){
  const p=db.parts.find(x=>x.id===id);
  openModal(`<h3>${p?'编辑配件':'登记拆机配件'}</h3><form data-id="${esc(p?.id||'')}" onsubmit="savePart(event)">
    ${partField('配件名称','name',p?.name||'',true)}${partField('型号 / 规格','model',p?.model||'')}
    ${partDate('登记日期',p?.date||today)}${partField('备注','note',p?.note||'')}${partActions('保存配件')}</form>`);
}
function savePart(event){
  event.preventDefault();
  const form=event.currentTarget,f=new FormData(form);
  const name=f.get('name').trim(),date=f.get('date');
  if(!name||!date){form.elements.name.focus();return}
  const id=form.dataset.id,old=db.parts.find(p=>p.id===id);
  const part={...old,id:old?.id||crypto.randomUUID(),name,date,model:f.get('model').trim(),note:f.get('note').trim()};
  if(old)db.parts=db.parts.map(p=>p.id===id?part:p);
  else db.parts.unshift(part);
  if(save()){closeModal();renderView();toast('配件已保存')}
}
function moneyField(name,label,value){
  return `<div class="field"><label for="sale-${name}">${label}（元）</label><input class="input" id="sale-${name}" name="${name}" type="number" inputmode="decimal" min="${name==='price'?'0.01':'0'}" max="999999999.99" step="0.01" value="${value===undefined?'':(value/100).toFixed(2)}" required></div>`;
}
function saleAmounts(form){
  const result={};
  for(const key of ['price','shipping','fee']){
    result[key]=cents(form.elements[key].value);
    if(result[key]===null)return null;
  }
  return result.price>0?result:null;
}
function updateSale(form){
  const amounts=saleAmounts(form);
  if(!amounts){$('#sale-totals').innerHTML='';return}
  const s=splitSale(amounts);
  $('#sale-totals').innerHTML=partMoney('净利润',s.net)+partMoney('我的分成',s.mine)+partMoney('公司分成',s.company);
}
function orderForm(id,title,handler,fields,submit){
  const p=db.parts.find(x=>x.id===id);
  openModal(`<h3>${title} · ${esc(p.name)}</h3><form data-id="${esc(id)}" onsubmit="${handler}(event)">
    ${fields}${partActions(submit)}</form>`);
}
function finishOrderChange(destination,message){
  if(!save())return;
  closeModal();tab=destination;render();toast(message);
}
function openOrder(id){
  const p=db.parts.find(x=>x.id===id);
  if(!p||partStage(p)!=='库存')return;
  const date=localDate();
  orderForm(id,'买家下单','saveOrder',partDate('下单日期',date,null,date)+moneyField('price','订单金额'),'保存订单');
}
function saveOrder(event){
  event.preventDefault();
  const form=event.currentTarget,p=db.parts.find(x=>x.id===form.dataset.id);
  const price=cents(form.elements.price.value),date=form.elements.date.value;
  if(!p||partStage(p)!=='库存'||!date||date>localDate()||!price)return;
  p.order={date,price};
  finishOrderChange('订单','订单已保存，等待发货');
}
function openShipment(id){
  const p=db.parts.find(x=>x.id===id);
  if(!p||partStage(p)!=='待发货')return;
  const date=localDate();
  orderForm(id,'登记发货','saveShipment',partDate('发货日期',date,p.order.date,date)+
    partField('物流单号（选填）','tracking','')+moneyField('shipping','卖家承担运费',0),'确认已发货');
}
function saveShipment(event){
  event.preventDefault();
  const form=event.currentTarget,p=db.parts.find(x=>x.id===form.dataset.id);
  if(!p||partStage(p)!=='待发货')return;
  const date=form.elements.date.value,shipping=cents(form.elements.shipping.value);
  if(date<p.order.date||date>localDate()||shipping===null)return;
  Object.assign(p.order,{shipped:date,tracking:form.elements.tracking.value.trim(),shipping});
  finishOrderChange('订单','已发货，等待买家确认收货');
}
async function cancelOrder(id){
  const p=db.parts.find(x=>x.id===id);
  if(!p?.order||p.sale)return;
  const question=p.order.shipped?'已收到退回的配件，确认重新放入待售库存？':'确认取消此订单，并将配件放回待售库存？';
  if(!await confirmAction(question))return;
  delete p.order;
  finishOrderChange('库存','配件已回到待售库存');
}
function editSale(id){
  const p=db.parts.find(x=>x.id===id);
  if(!p||(!p.sale&&!p.order?.shipped))return;
  const sale=p.sale,o=p.order,date=localDate();
  openModal(`<h3>${sale?'成交明细':'买家确认收货'} · ${esc(p.name)}</h3>
    <form id="saleForm" data-id="${esc(id)}" oninput="updateSale(this)" onsubmit="saveSale(event)">
    ${partDate(sale?'成交日期':'确认收货日期',sale?.date||date,o?.shipped,date)}${moneyField('price','成交价',sale?.price??o?.price)}
    <div class="field-pair salary-fields">${moneyField('shipping','卖家承担运费',sale?.shipping??o?.shipping??0)}${moneyField('fee','平台手续费',sale?.fee??0)}</div>
    <div id="sale-totals" aria-live="polite"></div>${partActions(sale?'保存修改':'确认成交并计入分成')}</form>`);
  updateSale($('#saleForm'));
}
function saveSale(event){
  event.preventDefault();
  const form=event.currentTarget,amounts=saleAmounts(form),date=form.elements.date.value;
  const p=db.parts.find(x=>x.id===form.dataset.id);
  if(!p||(!p.sale&&!p.order?.shipped)||!amounts||!date||date>localDate()||(p.order?.shipped&&date<p.order.shipped))return;
  p.sale={...amounts,date};
  finishOrderChange('已售','成交已保存，分成已更新');
}
