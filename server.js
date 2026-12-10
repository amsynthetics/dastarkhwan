const http=require('http'),fs=require('fs'),crypto=require('crypto');
const rnd=n=>crypto.randomBytes(n).toString('hex'),FILE=process.env.DATA||'data.json';
const PINS={};for(const r of ['owner','kitchen','waiter','cashier']){PINS[r]=process.env[r.toUpperCase()+'_PIN']||String(crypto.randomInt(100000,1000000));console.log(r,'PIN:',PINS[r])}
const M=(id,cat,name,price,use)=>({id,cat,name,price,use,on:true});
let db=fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE)):{
tables:[1,2,3,4,5].map(n=>({n,token:rnd(12),session:rnd(8),cleaning:false})),
menu:[M(1,'Mains','Chicken karahi (half)',1100,{chicken:500}),M(2,'Mains','Chicken biryani',450,{chicken:200,rice:200}),M(3,'Mains','Daal fry',350,{daal:150}),M(4,'Breads','Tandoori roti',30,{flour:100}),M(5,'Breads','Naan',50,{flour:120}),M(6,'Drinks','Soft drink',100,{bottles:1}),M(7,'Drinks','Doodh patti',120,{milk:200}),M(8,'Dessert','Kheer',220,{milk:150,rice:30})],
stock:{chicken:[10000,2000],rice:[10000,2000],daal:[5000,1000],flour:[20000,4000],milk:[8000,2000],bottles:[48,12]},
orders:[],requests:[],payments:[],next:1};
const save=()=>{fs.writeFileSync(FILE+'.tmp',JSON.stringify(db));fs.renameSync(FILE+'.tmp',FILE)};save();
const sessions=new Map(),clients=new Set(),hits=new Map();
const fail=(m,c=400)=>{throw Object.assign(Error(m),{c})};
const limit=(k,max)=>{const now=Date.now(),a=(hits.get(k)||[]).filter(t=>now-t<60000);if(a.length>=max)fail('Too many tries. Wait a minute.',429);hits.set(k,[...a,now])};
const table=t=>db.tables.find(x=>x.token===t)||fail('Invalid table QR code',403);
const open=s=>db.orders.filter(o=>o.session===s&&!o.cancelled);
function view(role,t){
 if(t){const x=table(t);return{table:x.n,cleaning:x.cleaning,menu:db.menu.map(({use,...m})=>m),orders:db.orders.filter(o=>o.session===x.session)}}
 if(!role)fail('Sign in required',401);
 const base={role,tables:db.tables.map(x=>({n:x.n,cleaning:x.cleaning,total:open(x.session).reduce((a,o)=>a+o.total,0)})),orders:db.orders.filter(o=>db.tables.some(x=>x.session===o.session)),requests:db.requests.filter(r=>!r.done)};
 if(role!=='owner')return base;
 const day=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'Asia/Karachi'});
 return{...base,menu:db.menu,stock:db.stock,sales:db.payments.filter(p=>day(p.at)===day(Date.now())).reduce((a,p)=>a+p.amount,0),qr:db.tables.map(x=>({n:x.n,token:x.token}))}}
const need=(role,...ok)=>{if(role!=='owner'&&!ok.includes(role))fail('Not allowed',403)};
const act={
 order(b){const x=table(b.t);if(x.cleaning)fail('This table is being cleaned');
  if(typeof b.key!=='string'||!b.key)fail('Missing order key');
  if(db.orders.some(o=>o.key===b.key&&o.session===x.session))return;
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>30)fail('Cart is empty or too large');
  const items=b.items.map(i=>{const m=db.menu.find(m=>m.id===i.id&&m.on)||fail('An item is sold out. Remove it and try again.');if(!Number.isInteger(i.q)||i.q<1||i.q>20)fail('Quantity must be 1 to 20');return{id:m.id,name:m.name,price:m.price,q:i.q,note:String(i.note||'').slice(0,100),status:'Received'}});
  db.orders.push({no:db.next++,table:x.n,session:x.session,key:b.key,at:Date.now(),items,total:items.reduce((a,i)=>a+i.price*i.q,0)})},
 request(b){const x=table(b.t);if(!['Waiter','Water','Bill','Help'].includes(b.type))fail('Unknown request');if(!db.requests.some(r=>!r.done&&r.table===x.n&&r.type===b.type))db.requests.push({id:rnd(4),table:x.n,type:b.type})},
 advance(b,role){const o=db.orders.find(o=>o.no===b.no&&!o.cancelled)||fail('Order not found'),i=o.items[b.i]||fail('Item not found');
  if(i.status!==b.from)return;
  const to={Received:'Preparing',Preparing:'Ready',Ready:'Served'}[i.status]||fail('Already served');
  need(role,to==='Served'?'waiter':'kitchen');i.status=to;
  if(to==='Preparing'){o.started??=Date.now();const m=db.menu.find(m=>m.id===i.id);for(const k in m.use)db.stock[k][0]-=m.use[k]*i.q}},
 cancel(b,role){need(role);const o=db.orders.find(o=>o.no===b.no)||fail('Order not found');if(o.items.some(i=>i.status!=='Received'))fail('Cooking has started');if(!b.reason)fail('Give a reason');o.cancelled=String(b.reason).slice(0,100)},
 done(b,role){need(role,'waiter','cashier');const r=db.requests.find(r=>r.id===b.id);if(r)r.done=true},
 pay(b,role){need(role,'cashier');const x=db.tables[b.n-1]||fail('No such table'),list=open(x.session);if(!list.length)fail('Nothing to pay');
  if(list.some(o=>o.items.some(i=>i.status!=='Served')))fail('Serve all items before payment');
  if(!['Cash','Card','Digital'].includes(b.method))fail('Choose a payment method');
  const amount=list.reduce((a,o)=>a+o.total,0);if(amount!==b.amount)fail('Bill changed. Check the new total.');
  db.payments.push({table:x.n,amount,method:b.method,at:Date.now(),orders:list.map(o=>o.no)});x.session=rnd(8);x.cleaning=true;db.requests.forEach(r=>{if(r.table===x.n)r.done=true})},
 clean(b,role){need(role,'waiter');(db.tables[b.n-1]||fail('No such table')).cleaning=false},
 stock(b,role){need(role);const s=db.stock[b.k];if(!s||!Number.isFinite(b.add))fail('Enter a number');s[0]+=b.add},
 toggle(b,role){need(role);const m=db.menu.find(m=>m.id===b.id)||fail('No such item');m.on=!m.on}};
http.createServer(async(req,res)=>{
 const send=(c,d,h={})=>{res.writeHead(c,{'Content-Type':'application/json','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cache-Control':'no-store',...h});res.end(typeof d==='string'?d:JSON.stringify(d))};
 try{const u=new URL(req.url,'http://x'),ip=req.socket.remoteAddress,sid=/sid=(\w+)/.exec(req.headers.cookie||'')?.[1],s=sessions.get(sid),role=s&&s.exp>Date.now()?s.role:null;
  if(u.pathname==='/')return send(200,fs.readFileSync(__dirname+'/index.html','utf8'),{'Content-Type':'text/html; charset=utf-8'});
  if(u.pathname==='/api/state')return send(200,view(role,u.searchParams.get('t')));
  if(u.pathname==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.write('retry: 2000\n\n');clients.add(res);return req.on('close',()=>clients.delete(res))}
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')fail('Not found',404);
  let raw='';for await(const c of req){raw+=c;if(raw.length>10000)fail('Too large',413)}
  const b=JSON.parse(raw),name=u.pathname.slice(5);
  if(name==='login'){limit('l'+ip,5);if(!Object.hasOwn(PINS,b.role)||PINS[b.role]!==b.pin)fail('Wrong PIN',401);const id=rnd(24);sessions.set(id,{role:b.role,exp:Date.now()+43200000});return send(200,{},{'Set-Cookie':`sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`})}
  if(!Object.hasOwn(act,name))fail('Not found',404);
  if(name==='order'||name==='request')limit('g'+b.t,20);
  act[name](b,role);save();clients.forEach(c=>c.write('data: 1\n\n'));send(200,{})
 }catch(e){send(e.c||400,{error:e.message})}
}).listen(process.env.PORT||3000);
