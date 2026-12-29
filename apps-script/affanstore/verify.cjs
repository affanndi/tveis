const fs=require('fs'),vm=require('vm'),assert=require('assert')
let db='',props={},auth=true
const ctx={DriveApp:{createFile:(n,v)=>{if(v)db=v;return {getId:()=>'file'}},getFileById:()=>({getBlob:()=>({getDataAsString:()=>db}),setContent:s=>db=s})},Utilities:{getUuid:require('crypto').randomUUID,newBlob:()=>1,base64Decode:()=>[]},MailApp:{getRemainingDailyQuota:()=>50,sendEmail:()=>{}},CacheService:{getScriptCache:()=>({get:k=>k.startsWith('admin')?(auth?'yes':null):null})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})}}
const ownerMail='azzamfandy6@gmail.com'
props['acct:'+ownerMail]=JSON.stringify({email:ownerMail,version:1,uid:'test'})
ctx.CacheService.getScriptCache=()=>({get:k=>k==='email:'+'a'.repeat(72)?JSON.stringify({email:ownerMail,version:1}):null})
Object.assign(ctx.Utilities,{base64Encode:b=>b.toString('base64'),computeHmacSha256Signature:(s,k)=>require('crypto').createHmac('sha256',k).update(s).digest()})
vm.runInNewContext(fs.readFileSync('Code.gs','utf8'),ctx)
const run=(action,d={})=>ctx.route({token:auth?'a'.repeat(72):'',action,...d})
run('list');run('edit',{rev:0,title:'Spotify',category:'Music',description:'',price:20000,duration:'30',stock:1,image:''});run('toggle',{rev:1})
const pid=run('list').products[0].id
auth=false
const buy=price=>run('order',{price,pid,name:'test',email:'test@example.com',note:'uji'})
assert.throws(()=>buy(1));const temp=run('order',{pid,name:'A',price:20000,email:'test@example.com',phone:'628123456789'})
assert.throws(()=>run('cancel',{id:temp.id,key:'bad'}))
assert.equal(run('cancel',temp).status,'Dibatalkan')
assert.equal(run('cancel',temp).status,'Dibatalkan')
assert.throws(()=>run('proof',{...temp,image:'data:image/jpeg;base64,/9j/AA=='}))
const o=buy(20000);assert.throws(()=>buy(20000));assert.throws(()=>run('status',{id:o.id}))
run('proof',{...o,image:'data:image/jpeg;base64,/9j/AA=='})
assert.throws(()=>run("cancel",o))
const accept=()=>run('decide',{id:o.id,accept:true})
assert.throws(accept);auth=true;accept();assert.throws(accept);assert.equal(run('list').products[0].stock,0)
vm.runInNewContext(fs.readFileSync('../../web/store/index.html','utf8').split('<script>')[1].split('async function jpeg')[0]+';assert.equal(crc16(merchant.slice(0,-4)),merchant.slice(-4));for(const n of [15000,20000,25000])assert(qrisWithAmount(merchant,n).includes("5405"+n))',{assert,window:{},sessionStorage:{},document:{querySelector:()=>({})}})
run('edit',{rev:run('list').rev,pid,title:'Spotify',category:'Music',description:'',price:20000,duration:'30',stock:2,image:''})
const order=phone=>run('order',{price:20000,pid,name:'uji',phone,note:'uji'})
assert.throws(()=>order(''));assert.throws(()=>order('abc'))
assert.equal(order('628123456789').note,'uji')
assert.throws(()=>order('628123456789'))
console.log('OK')
auth=false
assert.throws(()=>run('lookup',{number:o.number,pin:'wrong'}))
assert.equal(run('lookup',{number:o.number,pin:o.key.replaceAll('-','').slice(0,16)}).id,o.id)
let sent=0
ctx.MailApp.sendEmail=()=>sent++
const room=run('message',{text:'halo'})
assert.equal(sent,1)
assert.throws(()=>run('room',{room:room.room}))
assert.throws(()=>run('message',{room:room.room,secret:'wrong',text:'x'}))
assert.throws(()=>run('inbox'))
auth=true
assert.equal(run('inbox')[0].unread,true)
run('message',{room:room.room,text:'jawaban'})
auth=false
assert.equal(run('room',room).messages[1].from,'Admin')
assert.equal(sent,1)
new Function(fs.readFileSync('../../web/store/index.html','utf8').split('<script>')[1].split('</script>')[0])
console.log('Chat, isolation, notification mock, order lookup, JS syntax passed')
const draft=run('order',{price:20000,pid,name:'buyer',email:'buyer@example.org'})
run('proof',{...draft,image:'data:image/jpeg;base64,/9j/AA=='})
const deliver=(previous,delivery,expected='Diperiksa')=>run('delivery',{id:draft.id,previous,delivery,expected})
assert.throws(()=>deliver('','bad'))
auth=true
deliver('','https://example.org/invite')
assert.equal(run('status',draft).delivery,'')
run('decide',{id:draft.id,accept:true})
assert.throws(()=>deliver('','oops','Disetujui'))
deliver('https://example.org/invite','edited','Disetujui')
auth=false
assert.equal(run('status',draft).delivery,'edited')
assert.throws(()=>run('status',{id:draft.id,key:o.key}))
const html=fs.readFileSync('../../web/store/index.html','utf8')
const render=vm.runInNewContext(html.slice(html.indexOf('const money='),html.indexOf('let cart='))+html.slice(html.indexOf('function linkNote'),html.indexOf('function deliveryPanel'))+';linkNote',{URL})
const out=render('<img onerror=x> https://example.org/a?x=1&y=2 javascript:alert(1) https://fake@evil.org')
assert(!out.includes('<img')&&out.match(/href=/g).length===1&&out.includes('x=1&#38;y=2'))
console.log('Delivery checks passed')
auth=true
const update=(action,payload)=>run(action,{rev:run('list').rev,...payload})
const links=['https://example.org/a','https://example.org/b']
const pack={title:'Paket',category:'Private',duration:'1 bulan',description:'',image:'',price:100,normal:200,promo:'Diskon',badge:'Populer',auto:true,links}
assert.throws(()=>update('edit',{...pack,normal:99}))
assert.throws(()=>update('edit',{...pack,links:[links[0],links[0]]}))
assert.throws(()=>update('edit',{...pack,links:['javascript:alert(1)']}))
update('edit',pack)
const stockID=run('list').products.at(-1).id
auth=false
assert(!JSON.stringify(run('list')).includes(links[0]))
const reserve=email=>run('order',{pid:stockID,name:'tester',email,price:100})
const a1=reserve('1@example.org'),a2=reserve('2@example.org')
assert.throws(()=>reserve('3@example.org'))
for(const a of [a1,a2])run('proof',{...a,image:'data:image/jpeg;base64,/9j/AA=='})
assert.equal(run('status',a1).invite,'')
auth=true
run('decide',{id:a2.id,accept:true})
assert.throws(()=>run('decide',{id:a2.id,accept:true}))
assert.equal(run('status',a2).invite,links[0])
assert.throws(()=>update('edit',{...pack,pid:stockID}))
run('decide',{id:a1.id,accept:false})
assert.deepEqual([...run('list').pools[stockID]],[links[1]])
update('category',{category:'Baru'})
update('counter',{count:100,original:0,hidden:false})
auth=false
assert.throws(()=>update('counter',{count:200,original:100}))
assert.equal(run('list',{visit:true}).visits,101)
assert(run('list').categories.includes('Baru'))
console.log('Auto delivery, duplicate protection, labels, counter and category OK')
delete props['acct:'+ownerMail]
const sessions=new Map()
ctx.CacheService.getScriptCache=()=>({get:k=>sessions.get(k),put:(k,v)=>sessions.set(k,v),remove:k=>sessions.delete(k)})
let mailCode
const signin=id=>{
 const email=id===320687968?'azzamfandy6@gmail.com':id+'@example.org',proof='b'.repeat(64)
 if(!props['acct:'+email]){
  ctx.MailApp.sendEmail=m=>mailCode=m.body.match(/[0-9]{6}/)[0]
  run('register',{email})
  assert.throws(()=>run('register',{email}))
  const d={email,proof,name:'test',code:mailCode}
  assert.throws(()=>run('activate',{...d,code:'wrong'}))
  run('activate',d)
  assert.throws(()=>run('activate',d))
  assert.throws(()=>run('login',{email,proof:'d'.repeat(64)}))
 }
 return run('login',{email,proof})
}
const alice=signin(100),bob=signin(200),boss=signin(320687968)
const api=(token,action,data={})=>ctx.route({...data,action,token})
assert(api(boss,'list').admin)
assert(!api(alice,'list').admin)
assert.throws(()=>api(bob,'toggle'))
const sku=api(boss,'list').products.find(p=>p.id===stockID)
const batch=[stockID,stockID]
api(boss,'edit',{...pack,pid:stockID,links:[links[1],'https://example.org/c'],rev:api(boss,'list').rev})
api(alice,'cart',{before:[],ids:batch})
assert.equal(api(bob,'list').cart.length,0)
assert.equal(api(signin(100),'list').cart.length,2)
const msg=api(alice,'message',{text:'Hi'})
assert.throws(()=>api(bob,'room',{room:msg.room}))
assert.equal(api(signin(100),'room',{room:msg.room}).messages.length,1)
const basketOrder={name:'A',ids:batch,email:'example@sample.org',price:200}
assert.throws(()=>api(alice,'order',{...basketOrder,price:1}))
const paid=api(alice,'order',basketOrder)
assert.equal(api(alice,'list').cart.length,0)
assert.equal(api(bob,'mine').length,0)
assert.equal(api(signin(100),'mine')[0].id,paid.id)
api(alice,'proof',{...paid,image:'data:image/jpeg;base64,/9j/AA=='})
api(boss,'decide',{id:paid.id,accept:true})
assert.equal(api(alice,'status',paid).invites.length,2)
api(alice,'logout')
assert.throws(()=>api(alice,'mine'))
console.log('Account isolation, owner ID, sync, cart total and batch approval passed')
const email=ownerMail,proof='e'.repeat(64)
sessions.delete('mail:'+email)
run('reset',{email})
run('activate',{email,proof,code:mailCode})
assert(!api(boss,'list').admin)
assert(api(run('login',{email,proof}),'list').admin)
console.log('Password reset revokes previous sessions')
const buyer=signin(100)
assert.throws(()=>api(bob,'rate',{...paid,stars:5}))
assert.throws(()=>api(buyer,'rate',{...paid,stars:6}))
assert.equal(api(buyer,'rate',{...paid,stars:4}).average,4)
assert.throws(()=>api(buyer,'rate',{...paid,stars:5}))
assert.equal(api(bob,'list').ratings.count,1)
assert.equal(api(buyer,'status',paid).rating,4)
console.log('Buyer-only ratings and duplicate checks passed')
const history=api(buyer,'mine')[0]
assert.equal(history.lines.length,2)
assert.equal(history.rating,4)
assert(!history.delivery&&!history.invites)
const guestHistory=refs=>api('','guestOrders',{refs})
assert.equal(guestHistory([paid]).length,0)
assert.equal(guestHistory([{id:o.id,key:'bad'}]).length,0)
assert.equal(guestHistory([o])[0].number,o.number)
assert.throws(()=>guestHistory(Array(31).fill(o)))
console.log('Order line items, rating and guest access passed')
const manager=run('login',{email,proof})
let outgoing
ctx.MailApp.sendEmail=m=>outgoing=m
const sendOrder={id:paid.id,to:paid.email,expected:'',previous:0}
assert.throws(()=>api(buyer,'emailOrder',sendOrder))
assert.throws(()=>api(manager,'emailOrder',{...sendOrder,to:'other@example.org'}))
assert(api(buyer,'status',paid).delivered)
ctx.MailApp.getRemainingDailyQuota=()=>0
assert.throws(()=>api(manager,'emailOrder',sendOrder),/Kuota/)
ctx.MailApp.getRemainingDailyQuota=()=>10
api(manager,'emailOrder',sendOrder)
assert.equal(outgoing.to,paid.email)
assert.equal(outgoing.name,'Affan Store')
assert(outgoing.body.includes('Terima kasih')&&outgoing.htmlBody.includes('Link undangan'))
assert(!outgoing.body.includes(paid.key))
assert.throws(()=>api(manager,'emailOrder',sendOrder))
assert(api(buyer,'mine')[0].emailedAt)
assert(!ctx.validContactEmail('a,b@example.com'))
assert(!ctx.complete({status:'Diperiksa',delivery:'x'}))
assert(!ctx.complete({status:'Disetujui',delivery:'x',deliveryReady:false}))
assert(!ctx.complete({status:'Disetujui',lines:[{},{}],invites:[{}],invite:'x'}))
console.log('Order email, recipient lock, duplicate protection, delivery states OK')
const previousDrive=ctx.DriveApp
let privateData
ctx.DriveApp={createFile:(name,data)=>{privateData=data;return {getId:()=>'notes'}},getFileById:id=>id==='notes'?{getBlob:()=>({getDataAsString:()=>privateData}),setContent:s=>privateData=s}:previousDrive.getFileById(id)}
const noteData={app:'CapCut',source:'PRIVATE_SAMPLE',memo:'internal',cost:10000,url:'https://example.org/store?a=1'}
for(const t of ['',buyer,bob])for(const a of ['sources','saveSource','deleteSource'])assert.throws(()=>api(t,a,noteData))
assert.throws(()=>api(manager,'saveSource',{...noteData,url:'javascript:alert(0)'}))
const beforeNotes=db
const first=api(manager,'saveSource',noteData)[0]
assert.equal(api(manager,'sources')[0].source,noteData.source)
assert(!JSON.stringify(api(buyer,'list')).includes(noteData.source))
assert(!JSON.stringify(api('','list')).includes(noteData.source))
const updated=api(manager,'saveSource',{...first,cost:12000})[0]
assert.throws(()=>api(manager,'deleteSource',first))
assert.equal(api(manager,'deleteSource',updated).length,0)
assert.equal(beforeNotes,db)
console.log('Owner-only supplier notes, private storage, safe links, update conflicts passed')
const manage=(action,data)=>api(manager,action,{rev:api(manager,'list').rev,...data})
assert.throws(()=>api(buyer,'serviceGroup',{name:'Test'}))
manage('serviceGroup',{name:'Komunitas'})
const social={title:'Instagram',category:'Followers',duration:'per 100',description:'',price:2500,stock:5,image:'',group:'Komunitas',followers:{steps:[100,500],max:1000,custom:true}}
manage('edit',social)
manage('serviceGroup',{original:'Komunitas',name:'Media'})
const soc=api(buyer,'list').products.find(p=>p.group==='Media')
assert.throws(()=>manage('serviceGroup',{original:'Media',remove:true}))
const purchase=(qty,target,price)=>api(buyer,'order',{name:'A',email:'orders@example.org',pid:soc.id,price,picks:[{qty,target}]})
assert.throws(()=>purchase(101,'demo',2500))
assert.throws(()=>purchase(100,'',2500))
assert.throws(()=>purchase(1001,'demo',25025))
const socialOrder=purchase(101,'demo',2525)
assert(socialOrder.title.includes('101 followers · @demo'))
assert.equal(api(buyer,'list').products.find(p=>p.id===soc.id).available,4)
console.log('Category ownership, rename, order target, pricing and limits passed')
const tier={...social,group:'Media',price:3500,followers:{steps:[100,1000],prices:[3500,21000],custom:false,max:1000,unit:'Followers'}}
assert.throws(()=>manage('edit',{...tier,price:1}))
assert.throws(()=>manage('edit',{...tier,followers:{...tier.followers,prices:[3500]}}))
for(const unit of ['Followers','Views','Likes']){
 manage('edit',{...tier,title:'IG '+unit,category:unit,followers:{...tier.followers,unit}})
 const pid=api(buyer,'list').products.find(p=>p.title==='IG '+unit).id
 const target=unit==='Followers'?'@test':'https://example.org/video/1'
 const orderTier=(qty,price,value=target)=>api(buyer,'order',{pid,price,name:'test',email:unit+'@example.org',picks:[{qty,target:value,unit}]})
 assert.throws(()=>orderTier(500,17500))
 assert.throws(()=>orderTier(1000,3500))
 assert.throws(()=>orderTier(1000,21000,''))
 const result=orderTier(1000,21000)
 assert.equal(result.price,21000)
 assert(result.title.includes('1000 '+unit+' · '+target))
}
console.log('Independent tier prices and targets passed')

assert.throws(()=>api(buyer,'announce',{previous:'',text:'test'}))
api(manager,'announce',{previous:'',text:'Halo'})
const news=api(buyer,'list').announcement
assert.equal(news.text,'Halo')
api(manager,'announce',{previous:news.id,text:''})
assert.equal(api(buyer,'list').announcement,null)
console.log('Cancellation, quota, broadcast OK')

const bannerImage='data:image/jpeg;base64,/9j/AA=='
assert.equal(api(buyer,'list').banner,null)
assert.throws(()=>api(buyer,'banner',{previous:'',image:bannerImage,alt:'Promo'}))
assert.throws(()=>api(manager,'banner',{previous:'',image:'https://example.org/ad.jpg',alt:'Promo'}))
assert.throws(()=>api(manager,'banner',{previous:'',image:'data:image/svg+xml;base64,PHN2Zz4=',alt:''}))
assert.throws(()=>api(manager,'banner',{previous:'',image:bannerImage+'A'.repeat(280000),alt:''}))
api(manager,'banner',{previous:'',image:bannerImage,alt:'Promo terbaru'})
const banner=api(buyer,'list').banner
assert.equal(banner.image,bannerImage)
assert.equal(banner.alt,'Promo terbaru')
assert.throws(()=>api(manager,'banner',{previous:'',image:'',alt:''}))
api(manager,'banner',{previous:banner.id,image:'',alt:''})
assert.equal(api(buyer,'list').banner,null)
console.log('Banner validation, owner permission, public loading, conflict protection and rollback passed')

const listOwner=()=>api(manager,'list')
const addResellerProduct=()=>api(manager,'edit',{rev:listOwner().rev,title:'Reseller test',category:'Private',duration:'1 bulan',description:'',price:10000,resellerPrice:7000,stock:10,image:''})
addResellerProduct()
const rp=listOwner().products.find(p=>p.title==='Reseller test')
const getR=(session)=>api(session,'list').products.find(p=>p.id===rp.id)
assert.equal(getR('').price,10000)
assert.equal(getR('').resellerPrice,undefined)
assert.equal(getR(buyer).price,10000)
assert.throws(()=>api('','resellerApply'))
assert.throws(()=>api(buyer,'resellerDecide',{uid:'x',status:'approved'}))
api(buyer,'resellerApply')
assert.equal(api(buyer,'list').resellerStatus,'pending')
assert.equal(getR(buyer).price,10000)
assert.equal(api(buyer,'list').resellers,undefined)
const request=listOwner().resellers.find(r=>r.status==='pending')
api(manager,'resellerDecide',{uid:request.uid,version:request.version,status:'approved'})
assert.equal(getR(buyer).price,7000)
assert.equal(getR(buyer).retailPrice,10000)
assert.equal(getR(bob).price,10000)
const resOrder={name:'R',pid:rp.id,email:'reseller@example.com',price:7000}
assert.throws(()=>api(bob,'order',resOrder))
assert.throws(()=>api(buyer,'order',{...resOrder,price:10000}))
const cartBefore=api(buyer,'list').cart
api(buyer,'cart',{before:cartBefore,ids:[rp.id,rp.id]})
const discounted=api(buyer,'order',{...resOrder,pid:undefined,ids:[rp.id,rp.id],price:14000})
assert.equal(discounted.reseller,true)
assert.equal(discounted.lines.length,2)
assert.equal(discounted.lines[1].price,7000)
assert.equal(getR('').sold,0)
api(buyer,'proof',{...discounted,image:'data:image/jpeg;base64,/9j/AA=='})
api(manager,'decide',{id:discounted.id,accept:true})
assert.equal(getR('').sold,2)
const updatedReseller=listOwner().resellers.find(r=>r.uid===request.uid)
api(manager,'resellerDecide',{uid:updatedReseller.uid,version:updatedReseller.version,status:'rejected'})
assert.equal(getR(buyer).price,10000)
assert.throws(()=>api(buyer,'order',{...resOrder,email:'another@example.com'}))
console.log('Reseller approval, price privacy, bulk checkout, sales history and revocation OK')

assert.equal(api('','list').googleEnabled,false)
assert.throws(()=>api('','googleStart',{challenge:'a'.repeat(43)}))
assert.throws(()=>api(buyer,'googleConfig',{client:'mock.apps.googleusercontent.com',secret:'mock-secret-not-real'}))
api(manager,'googleConfig',{client:'mock.apps.googleusercontent.com',secret:'mock-secret-not-real'})
assert.equal(api('','list').googleEnabled,true)
assert(!JSON.stringify(api('','list')).includes('mock-secret-not-real'))
const cryptoTest=require('crypto'),verifier='x'.repeat(43),challenge=cryptoTest.createHash('sha256').update(verifier).digest('base64url')
ctx.Utilities.DigestAlgorithm={SHA_256:'SHA256'}
ctx.Utilities.computeDigest=(a,v)=>cryptoTest.createHash('sha256').update(v).digest()
ctx.Utilities.base64EncodeWebSafe=v=>Buffer.from(v).toString('base64url')
const google=api('','googleStart',{challenge})
assert(google.url.startsWith('https://accounts.google.com/'))
assert.throws(()=>api('','googleFinish',{state:google.state,code:'mock',verifier:'z'.repeat(43)}))
ctx.UrlFetchApp={fetch:(url,options)=>({
 getResponseCode:()=>200,getContentText:()=>url.includes('/token')?JSON.stringify({access_token:'mock-token'}):JSON.stringify({email:'mock-user@gmail.com',sub:'mock-sub',email_verified:true,name:'Mock'})
})}
const googleSession=api('','googleFinish',{state:google.state,code:'mock',verifier})
assert.equal(api(googleSession,'list').user.email,'mock-user@gmail.com')
assert.throws(()=>api('','googleFinish',{state:google.state,code:'mock',verifier}))
console.log('Google configuration, OAuth state, PKCE, verified profile and one-time exchange OK (mocked Google)')

{
 const add=(title,contact,more={})=>api(manager,'edit',{title,category:'Private',description:'',stock:9,duration:'7 hari',image:'',price:1000,contact,rev:listOwner().rev,...more})
 const pick=title=>listOwner().products.find(p=>p.title===title).id
 const details={name:'Test',email:'checkout@example.com',phone:'6281200000999'}
 db=JSON.stringify({...JSON.parse(db),orders:[]})
 for(const contact of ['email','phone','both']){
  add(contact,contact)
  const pid=pick(contact)
  const submit=(data)=>api('','order',{...data,pid,price:1000})
  if(contact!=='email')assert.throws(()=>submit({...details,phone:''}))
  if(contact!=='phone')assert.throws(()=>submit({...details,email:''}))
  const o=submit({...details,email:contact==='phone'?'':details.email,phone:contact==='email'?'':details.phone})
  api('','cancel',o)
 }
 const mixed={...details,ids:[pick('email'),pick('phone')],price:2000}
 assert.throws(()=>api('','order',{...mixed,email:''}))
 assert.throws(()=>api('','order',{...mixed,phone:''}))
 api('','cancel',api('','order',mixed))
 const link={url:'https://affanndi.github.io/fayles/',label:'Download sekarang'}
 assert.throws(()=>add('Unsafe','either',{external:{...link,url:'javascript:void(0)'}}))
 add('Fayles','either',{external:link})
 const pid=pick('Fayles')
 assert.throws(()=>api('','order',{pid,...details,price:0}))
 assert.throws(()=>api(buyer,'cart',{before:[],ids:[pid]}))
 assert.equal(api('','list').products.find(x=>x.id===pid).external.url,link.url)
 add('Fayles','phone',{pid})
 assert(!listOwner().products.find(x=>x.id===pid).external)
 api(manager,'announce',{previous:'',text:'Halo',heading:'Promo hari ini'})
 assert.equal(api('','list').announcement.heading,'Promo hari ini')
 console.log('Contact combinations, mixed cart, HTTPS links, conversion and announcements passed')
}
