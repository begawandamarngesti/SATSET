const {db,isAdmin,getStore,pfx}=require('./_lib');
const {syncOrder}=require('./_sheet');
const T=['clusters','products'],OF='id,created_at,name,phone,items,status,prodi,gugus,store';
const IMG='product_images'; // ganti kalau nama tabel foto lu beda

/* data edit pesanan, stok, centang distribusi, dan supply monitor (dipakai bersama) disimpan di tabel settings: key eo:/stk:/dst:/sup: */
async function getState(P){
 const out={eo:{},stk:{},dst:{},sup:{}};
 for(const p of ['eo','stk','dst','sup']){
  for(let f=0;;f+=1000){
   const r=await db.from('settings').select('key,value').like('key',P+p+':%').range(f,f+999);
   const d=r.data||[];
   d.forEach(x=>{try{out[p][x.key.slice(P.length+p.length+1)]=typeof x.value==='string'?JSON.parse(x.value):x.value}catch(e){}});
   if(d.length<1000)break;
  }
 }
 return out;
}

/* rekap per produk & varian (pesanan batal tidak dihitung) */
async function getRecap(status,st){
 const sts=status==='lunas'?['lunas']:['menunggu','lunas'];
 let os=[];
 for(let f=0;;f+=1000){
  const r=await db.from('orders').select('id,items').in('status',sts).eq('store',st).order('id').range(f,f+999);
  const d=r.data||[];os=os.concat(d);if(d.length<1000)break;
 }
 const [p,v]=await Promise.all([db.from('products').select('id,name'),db.from('variants').select('id,product_id,model,size,color,price')]);
 const pm=new Map((p.data||[]).map(x=>[x.id,x])),vm=new Map((v.data||[]).map(x=>[x.id,x]));
 const out=new Map(),inc=(o,k,n)=>{o[k]=(o[k]||0)+n};
 for(const o of os)for(const l of o.items||[]){
  const q=+l.qty||0,pr=+l.price||0,va=vm.get(l.variant_id),pd=va&&pm.get(va.product_id),key=pd?'p'+pd.id:'n'+l.name;
  let e=out.get(key);
  if(!e){e={name:pd?pd.name:String(l.name),qty:0,rev:0,model:{},size:{},color:{},c:{}};out.set(key,e)}
  e.qty+=q;e.rev+=q*pr;
  if(va){
   if(va.model)inc(e.model,va.model,q);if(va.size)inc(e.size,va.size,q);if(va.color)inc(e.color,va.color,q);
   inc(e.c,[va.model,va.size,va.color].filter(Boolean).join(' / ')||'Standar',q);
  }else inc(e.c,String(l.name),q);
 }
 const products=[...out.values()].map(e=>({name:e.name,qty:e.qty,rev:e.rev,model:e.model,size:e.size,color:e.color,combos:Object.entries(e.c).sort((a,b)=>b[1]-a[1]).map(([label,qty])=>({label,qty}))})).sort((a,b)=>b.qty-a.qty);
 return {orders:os.length,products};
}

module.exports=async(req,res)=>{
 if(!isAdmin(req))return res.status(401).json({error:'Password salah'});
 const st=getStore(req),P=pfx(st);
 if(req.method==='GET'){
  const w=req.query.w;
  if(w==='state')return res.json(await getState(P));
  if(w==='recap')return res.json(await getRecap(req.query.status,st));
  if(w==='orders'){
   let q=db.from('orders').select(OF+',total,sheet_ok').eq('store',st).order('id',{ascending:false}).limit(40);
   if(req.query.status)q=q.eq('status',req.query.status);
   if(req.query.before)q=q.lt('id',+req.query.before);
   const cnt=req.query.before?null:await Promise.all(['menunggu','lunas','batal'].map(s=>db.from('orders').select('id',{count:'exact',head:true}).eq('store',st).eq('status',s)));
   const o=await q;
   return res.json({orders:o.data||[],counts:cnt&&{menunggu:cnt[0].count,lunas:cnt[1].count,batal:cnt[2].count}});
  }
  if(w==='proof'){const o=await db.from('orders').select('proof').eq('id',+req.query.id).single();return res.json({proof:o.data&&o.data.proof})}
  const [c,p,v,s,im]=await Promise.all([db.from('clusters').select('*').eq('store',st).order('sort'),db.from('products').select('id,cluster_id,name,description,active,image_v,size_v').eq('store',st).order('id'),db.from('variants').select('*').order('id'),db.from('settings').select('key,value').in('key',[P+'wa_link',P+'qris_v']),db.from(IMG).select('id,product_id,pos').order('pos').order('id')]);
  const ids=new Set((p.data||[]).map(x=>x.id));
  return res.json({clusters:c.data||[],products:p.data||[],variants:(v.data||[]).filter(x=>ids.has(x.product_id)),images:(im.data||[]).filter(x=>ids.has(x.product_id)),settings:Object.fromEntries((s.data||[]).map(x=>[x.key.slice(P.length),x.value]))});
 }
 const {a,t,row,id,rows,del,product_id}=req.body||{};
 if(a==='state_set'||a==='state_bulk'){
  const K=['eo','stk','dst','sup'],list=a==='state_bulk'?(req.body.items||[]):[{kind:req.body.kind,k:req.body.k,v:req.body.v}];
  const ups=[],dels=[];
  for(const x of list){
   if(!K.includes(x.kind)||typeof x.k!=='string'||!x.k||x.k.length>180)return res.status(400).json({error:'Data tidak valid'});
   const key=P+x.kind+':'+x.k;
   if(x.v==null)dels.push(key);else ups.push({key,value:JSON.stringify(x.v)});
  }
  if(dels.length){const r=await db.from('settings').delete().in('key',dels);if(r.error)return res.status(400).json({error:r.error.message})}
  if(ups.length){const r=await db.from('settings').upsert(ups);if(r.error)return res.status(400).json({error:r.error.message})}
  return res.json({ok:true});
 }
 if(a==='save'&&T.includes(t)){const r=await db.from(t).upsert({...row,store:st}).select('id').single();return r.error?res.status(400).json({error:r.error.message}):res.json(r.data)}
 if(a==='del'&&T.includes(t)){await db.from(t).delete().eq('id',id).eq('store',st);return res.json({ok:true})}
 if(a==='settings'){
  const wa=String(req.body.wa_link||'').trim();
  if(wa&&!/^https:\/\//.test(wa))return res.status(400).json({error:'Link grup harus diawali https://'});
  const rs=[{key:P+'wa_link',value:wa}];
  if(req.body.qris){if(!/^data:image\//.test(req.body.qris))return res.status(400).json({error:'File QRIS tidak valid'});rs.push({key:P+'qris',value:req.body.qris},{key:P+'qris_v',value:String(Date.now())})}
  const r=await db.from('settings').upsert(rs);
  return r.error?res.status(400).json({error:r.error.message}):res.json({ok:true});
 }
 if(a==='variants'){
  const pid=+product_id,clean=r=>({model:r.model||null,size:r.size||null,color:r.color||null,price:Math.max(0,Math.floor(+r.price)||0),stock:Math.max(0,Math.floor(+r.stock)||0),active:!!r.active,product_id:pid});
  const ups=(rows||[]).filter(r=>r.id).map(r=>({...clean(r),id:r.id})),ins=(rows||[]).filter(r=>!r.id).map(clean);
  const ops=[];
  if(del&&del.length)ops.push(db.from('variants').delete().in('id',del).eq('product_id',pid));
  if(ups.length)ops.push(db.from('variants').upsert(ups));
  if(ins.length)ops.push(db.from('variants').insert(ins));
  const rs=await Promise.all(ops),e=rs.find(x=>x.error);
  return e?res.status(400).json({error:e.error.message}):res.json({ok:true});
 }
 /* foto produk: add = base64 baru, del = id dihapus, order = urutan (id lama atau 'n0','n1' untuk foto baru) */
 if(a==='images'){
  const pid=+product_id;
  if(!pid)return res.status(400).json({error:'Produk tidak valid'});
  const add=Array.isArray(req.body.add)?req.body.add:[],dels=(Array.isArray(req.body.del)?req.body.del:[]).map(Number).filter(Boolean),order=Array.isArray(req.body.order)?req.body.order:[];
  if(add.some(d=>typeof d!=='string'||!/^data:image\//.test(d)))return res.status(400).json({error:'File foto tidak valid'});
  if(dels.length){const r=await db.from(IMG).delete().in('id',dels).eq('product_id',pid);if(r.error)return res.status(400).json({error:r.error.message})}
  const newIds=[];
  for(const d of add){
   const r=await db.from(IMG).insert({product_id:pid,data:d,pos:999}).select('id').single();
   if(r.error)return res.status(400).json({error:r.error.message});
   newIds.push(r.data.id);
  }
  const final=order.map(o=>typeof o==='string'&&o[0]==='n'?newIds[+o.slice(1)]:+o).filter(Boolean);
  const rs=await Promise.all(final.map((fid,i)=>db.from(IMG).update({pos:i}).eq('id',fid).eq('product_id',pid)));
  const e=rs.find(x=>x.error);
  if(e)return res.status(400).json({error:e.error.message});
  // foto pertama jadi foto utama: naikkan image_v supaya cache gambar utama diperbarui
  const first=final[0];
  if(first){
   const f=await db.from(IMG).select('data').eq('id',first).single();
   if(f.data&&f.data.data)await db.from('products').update({image:f.data.data,image_v:Date.now()}).eq('id',pid);
  }
  return res.json({ok:true});
 }
 if(a==='paid'||a==='cancel'){
  // klaim atomik: hanya satu request yang bisa mengubah status
  const lunas=a==='paid';
  let q=db.from('orders').update({status:lunas?'lunas':'batal'}).eq('id',id).eq('store',st);
  q=lunas?q.eq('status','menunggu'):q.in('status',['menunggu','lunas']);
  const {data:o}=await q.select(OF).single();
  if(!o)return res.json({ok:true});
  if(!lunas)await Promise.all(o.items.map(l=>db.rpc('add_stock',{vid:l.variant_id,q:l.qty}))); // kembalikan stok
  let sheet='ok',err='';
  try{await syncOrder(o);await db.from('orders').update({sheet_ok:true}).eq('id',id)}catch(e){sheet='gagal';err=String(e.message||e).slice(0,300);await db.from('orders').update({sheet_ok:false}).eq('id',id)}
  return res.json({ok:true,sheet,err});
 }
 if(a==='resync'){
  const {data:os}=await db.from('orders').select(OF).eq('sheet_ok',false).eq('store',st).order('id').limit(10);
  let ok=0,fail=0,err='';
  for(const o of os||[]){try{await syncOrder(o);await db.from('orders').update({sheet_ok:true}).eq('id',o.id);ok++}catch(e){fail++;err=String(e.message||e).slice(0,300)}}
  const {count}=await db.from('orders').select('id',{count:'exact',head:true}).eq('sheet_ok',false).eq('store',st);
  return res.json({ok,fail,left:count||0,err});
 }
 res.status(400).json({error:'Aksi tidak dikenal'});
};
