// Standalone Apps Script, execute as owner. Private Drive storage.
const owner='azzamfandy6@gmail.com', site='https://affanndi.github.io/tveis/store/'
function check(ok,msg='Akses ditolak'){if(!ok)throw Error(msg)}
function uid(){return Utilities.getUuid()}
function customerEmail(to,title,body){
 const safe=v=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
 const htmlBody='<div style="background:#f3f5fc;padding:22px;font:15px/1.6 Arial;color:#17213c"><div style="max-width:540px;margin:auto;background:white;padding:24px;border-radius:18px"><b style="font-size:22px;color:#2845dc">Affan Store</b><h2>'+safe(title)+'</h2><div style="overflow-wrap:anywhere">'+safe(body).replace(/\n/g,'<br>')+'</div><p><a href="'+site+'" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#2845dc;color:white;text-decoration:none">Buka Affan Store</a></p><small>Butuh bantuan? Hubungi kami melalui Ruang bantuan di website.</small></div></div>'
 MailApp.sendEmail({to,name:'Affan Store',subject:'Affan Store • '+title,body:body+'\n\n'+site,htmlBody})
}
function validContactEmail(v){
 return typeof v==='string'&&v.length<120&&/^[a-z0-9_+.-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v)
}
function complete(o){
 return o.status==='Disetujui'&&!!((o.delivery&&o.deliveryReady!==false)||(o.invites?.length&&o.invites.length>=(o.lines?.length||1))||(!o.invites?.length&&o.invite))
}
function doPost(e){
 const lock=LockService.getScriptLock()
 let result
 try{
  check(e.postData.length<600000,'Berkas terlalu besar')
  const b=JSON.parse(e.postData.contents)
  lock.waitLock(10000)
  result={data:route(b)}
 }catch(err){result={error:err.message}}
 finally{if(lock.hasLock())lock.releaseLock()}
 return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON)
}
function route(b){
 const props=PropertiesService.getScriptProperties(),cache=CacheService.getScriptCache(),a=b.action,now=Date.now()
 const googleClient=props.getProperty('GOOGLE_CLIENT_ID'),googleSecret=props.getProperty('GOOGLE_CLIENT_SECRET')
 if(a==='googleStart'){
  check(googleClient&&googleSecret,'Login Google belum diaktifkan oleh pemilik toko.')
  // Browser-generated PKCE challenge plus server nonce and single-use state.
  check(typeof b.challenge==='string'&&/^[A-Za-z0-9_-]{43}$/.test(b.challenge),'Permintaan Google tidak valid.')
  const state=uid()+uid()
  cache.put('google:'+state,JSON.stringify({challenge:b.challenge,until:now+600000}),600)
  const params={client_id:googleClient,redirect_uri:site,response_type:'code',scope:'openid email profile',state,code_challenge:b.challenge,code_challenge_method:'S256',prompt:'select_account'}
  return {state,url:'https://accounts.google.com/o/oauth2/v2/auth?'+Object.entries(params).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')}
 }
 if(a==='googleFinish'){
  check(googleClient&&googleSecret,'Login Google belum diaktifkan.')
  check(typeof b.state==='string'&&b.state.length===72&&typeof b.verifier==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(b.verifier)&&typeof b.code==='string'&&b.code.length<4096,'Permintaan Google tidak valid.')
  const pending=JSON.parse(cache.get('google:'+b.state)||'null')
  const challenge=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,b.verifier)).replace(/=+$/,'')
  check(pending&&pending.until>now&&pending.challenge===challenge,'Sesi Google kedaluwarsa. Silakan ulangi.')
  cache.remove('google:'+b.state)
  const exchange=UrlFetchApp.fetch('https://oauth2.googleapis.com/token',{method:'post',payload:{code:b.code,client_id:googleClient,client_secret:googleSecret,redirect_uri:site,grant_type:'authorization_code',code_verifier:b.verifier},muteHttpExceptions:true,followRedirects:false})
  check(exchange.getResponseCode()===200,'Google menolak login. Periksa konfigurasi atau ulangi.')
  const {access_token}=JSON.parse(exchange.getContentText())
  check(typeof access_token==='string'&&access_token.length<4096,'Google tidak mengembalikan token.')
  const response=UrlFetchApp.fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token},muteHttpExceptions:true,followRedirects:false})
  check(response.getResponseCode()===200,'Profil Google tidak tersedia.')
  const profile=JSON.parse(response.getContentText()),email=String(profile.email||'').toLowerCase()
  check(profile.email_verified===true&&validContactEmail(email)&&typeof profile.sub==='string'&&profile.sub.length<=128,'Email Google belum terverifikasi.')
  const key='acct:'+email
  let account=JSON.parse(props.getProperty(key)||'null')
  const authoritative=email.endsWith('@gmail.com')||(typeof profile.hd==='string'&&email.endsWith('@'+profile.hd.toLowerCase()))
  check(account?.googleSub===profile.sub||authoritative,'Gunakan login email untuk alamat non-Gmail yang tidak terhubung.')
  check(!account?.googleSub||account.googleSub===profile.sub,'Akun Google berbeda dari akun terhubung.')
  if(!account)account={uid:email===owner?'gh-320687968':uid(),login:String(profile.name||email.split('@')[0]).slice(0,50),email,version:uid()}
  account.googleSub=profile.sub
  props.setProperty(key,JSON.stringify(account))
  const token=uid()+uid()
  cache.put('email:'+token,JSON.stringify({email,version:account.version}),3600)
  return token
 }
 if(['register','reset','activate','login'].includes(a)){
  const email=String(b.email||'').trim().toLowerCase()
  check(email.length<=200&&/^[a-z0-9_+.-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email),'Email tidak valid.')
  const key='acct:'+email,account=JSON.parse(props.getProperty(key)||'null')
  const pin='otp:'+email,fail='fail:'+email
  if(a==='register'||a==='reset'){
   const limit='mail:'+email,rate=JSON.parse(cache.get(limit)||'{}')
   if(!rate.until||rate.until<=now)Object.assign(rate,{until:now+3600000,count:0})
   check(!rate.last||now-rate.last>=60000,'Tunggu 60 detik sebelum meminta kode lagi.')
   check(rate.count<3,'Batas 3 kode per jam. Coba lagi nanti.')
   rate.count++;rate.last=now
   cache.put(limit,JSON.stringify(rate),3600)
   if((a==='register')===!!account)return true
   const n=Number(cache.get('mailTotal')||0)
   check(n<30,'Batas pengiriman tercapai. Coba lagi nanti.')
   cache.put('mailTotal',String(n+1),3600)
   const code=String(parseInt(uid().slice(0,8),16)%1000000).padStart(6,'0')
   customerEmail(email,account?'Atur ulang kata sandi':'Verifikasi pendaftaran',(account?'Gunakan kode berikut untuk mengatur ulang kata sandi akunmu.':'Selamat datang di Affan Store! Gunakan kode berikut untuk menyelesaikan pendaftaran.')+'\n\n'+code+'\n\nKode berlaku 10 menit dan hanya bisa digunakan sekali. Jangan bagikan kode ini kepada siapa pun, termasuk admin. Jika kamu tidak meminta kode, abaikan email ini.')
   cache.put(pin,JSON.stringify({code,reset:!!account,tries:3,expires:now+600000}),600)
   return true
  }
  check(typeof b.proof==='string'&&/^[0-9a-f]{64}$/.test(b.proof),'Kredensial tidak valid.')
  let pepper=props.getProperty('AUTH_SECRET')
  if(!pepper){pepper=uid()+uid();props.setProperty('AUTH_SECRET',pepper)}
  const hash=Utilities.base64Encode(Utilities.computeHmacSha256Signature(email+'|'+b.proof,pepper))
  if(a==='activate'){
   const otp=JSON.parse(cache.get(pin)||'null')
   const error='Kode salah atau kedaluwarsa. Periksa pilihan Daftar atau Lupa kata sandi.'
   check(otp&&otp.expires>now&&otp.reset===!!account,error)
   if(otp.code!==b.code){
    if(--otp.tries)cache.put(pin,JSON.stringify(otp),600)
    else cache.remove(pin)
    throw Error(error)
   }
   const login=account?account.login:String(b.name||'').trim()
   check(login&&login.length<=50,'Isi nama maksimal 50 karakter.')
   props.setProperty(key,JSON.stringify({...account,uid:account?account.uid:email===owner?'gh-320687968':uid(),login,email,hash,version:uid()}))
   cache.remove(pin);cache.remove(fail)
   return true
  }
  const attempts=Number(cache.get(fail)||0)
  check(attempts<5,'Tunggu 15 menit atau atur ulang kata sandi.')
  if(!account||account.hash!==hash){
   cache.put(fail,String(attempts+1),900)
   throw Error('Email atau kata sandi salah. Daftar dulu jika belum punya akun.')
  }
  cache.remove(fail)
  const token=uid()+uid()
  cache.put('email:'+token,JSON.stringify({email,version:account.version}),3600)
  return token
 }
 const session=typeof b.token==='string'&&b.token.length===72?JSON.parse(cache.get('email:'+b.token)||'null'):null
 const record=session&&JSON.parse(props.getProperty('acct:'+session.email)||'null')
 const user=record&&session.version===record.version?{uid:record.uid,email:record.email,login:record.login}:null
 const admin=!!user&&user.email===owner
 const accountId=user?user.uid:null
 if(a==='googleConfig'){
  check(admin)
  check(typeof b.client==='string'&&/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(b.client)&&b.client.length<=200&&typeof b.secret==='string'&&b.secret.length>=10&&b.secret.length<=200,'Periksa OAuth Client ID dan Client Secret.')
  props.setProperty('GOOGLE_CLIENT_SECRET',b.secret)
  props.setProperty('GOOGLE_CLIENT_ID',b.client)
  return true
 }
 if(a==='logout'){if(session)cache.remove('email:'+b.token);return true}
 if(b.token&&!admin&&!user&&a!=='list')check(false,'Sesi habis. Silakan masuk lagi.')
 if(['sources','saveSource','deleteSource'].includes(a)){
  check(admin)
  let fileId=props.getProperty('SUPPLIER_NOTES')
  const privateFile=fileId?DriveApp.getFileById(fileId):null
  const notes=privateFile?JSON.parse(privateFile.getBlob().getDataAsString()):[]
  if(a==='sources')return notes
  const index=notes.findIndex(n=>n.id===b.id)
  if(b.id||a==='deleteSource')check(index>=0&&notes[index].version===b.version,'Catatan berubah. Buka ulang Catatan pemasok.')
  if(a==='deleteSource')notes.splice(index,1)
  else{
   const clean=(value,max)=>{
    check(typeof value==='string'&&value.length<=max,'Periksa panjang isian.')
    return value.trim()
   }
   const app=clean(b.app,100),source=clean(b.source,120),url=clean(b.url,600),memo=clean(b.memo,2000)
   check(app&&source,'Isi aplikasi dan nama pemasok.')
   check(!url||/^https:\/\/(?:[a-z0-9-]+\.)+[a-z0-9-]+(?:[/?#][^\s<>"]*)?$/i.test(url),'Gunakan tautan https:// yang valid.')
   check(b.cost===null||(Number.isSafeInteger(b.cost)&&b.cost>=0&&b.cost<=1000000000),'Periksa harga modal.')
   if(index>=0)notes.splice(index,1)
   notes.unshift({id:b.id||uid(),version:uid(),app,source,url,memo,cost:b.cost,updated:now})
  }
  const data=JSON.stringify(notes)
  if(privateFile)privateFile.setContent(data)
  else props.setProperty('SUPPLIER_NOTES',DriveApp.createFile('AffanStore-sumber-pribadi.json',data).getId())
  return notes
 }
 let id=props.getProperty('DB')
 if(!id){
  id=DriveApp.createFile('AffanStore-private.json',JSON.stringify({open:false,products:[],orders:[],rev:0})).getId()
  props.setProperty('DB',id)
 }
 const file=DriveApp.getFileById(id),db=JSON.parse(file.getBlob().getDataAsString())
 const save=()=>{db.rev++;file.setContent(JSON.stringify(db))}
 db.rooms=db.rooms||[]
 db.carts=db.carts||{}
 db.resellers=db.resellers||[]
 const membership=db.resellers.find(r=>r.uid===accountId)
 const reseller=!!accountId&&membership?.status==='approved'
 if(a==='resellerApply'){
  check(user&&!admin,'Masuk dengan akun pelanggan.')
  check(!membership||membership.status==='rejected','Permohonan sudah ada.')
  const entry={uid:accountId,email:user.email,name:user.login,status:'pending',time:now,version:uid()}
  if(membership)Object.assign(membership,entry);else db.resellers.push(entry)
  save();return 'pending'
 }
 if(a==='resellerDecide'){
  check(admin)
  const r=db.resellers.find(x=>x.uid===b.uid)
  check(r&&r.version===b.version&&['approved','rejected'].includes(b.status),'Permohonan berubah. Segarkan dashboard.')
  r.status=b.status;r.version=uid();r.updated=now
  save();return true
 }
 const cart=accountId?db.carts[accountId]||[]:[]
 const summary=o=>({delivered:complete(o),emailedAt:o.emailedAt||0,id:o.id,key:o.key,title:o.title,price:o.price,number:o.number,time:o.time,rating:o.rating||0,
  lines:(o.lines||[]).map(x=>({title:x.title,price:x.price,pid:x.pid,category:x.category||''})),
  status:o.status==='Bayar'&&o.until<=now?'Kedaluwarsa':o.status})
 const mine=()=>db.orders.filter(o=>accountId&&o.accountId===accountId).map(summary)
 if(a==='guestOrders'){
  check(Array.isArray(b.refs)&&b.refs.length<=30)
  return b.refs.map(ref=>db.orders.find(o=>!o.accountId&&o.id===ref.id&&o.key===ref.key)).filter(Boolean).map(summary)
 }
 if(a==='cart'){
  check(user&&Array.isArray(b.ids)&&b.ids.length<=30&&b.ids.every(pid=>db.products.some(x=>x.id===pid&&!x.external)),'Keranjang tidak valid.')
  check(JSON.stringify(b.before)===JSON.stringify(cart),'Keranjang berubah. Muat ulang halaman.')
  db.carts[accountId]=b.ids
  file.setContent(JSON.stringify(db));return b.ids
 }
 if(a==='mine'){check(user);return mine()}
 if(a==='inbox'){
  check(admin)
  return db.rooms.map(r=>({id:r.id,last:r.last,unread:r.unread,preview:r.messages[r.messages.length-1].text.slice(0,80)})).sort((x,y)=>y.last-x.last)
 }
 if(a==='room'||a==='message'){
  let room=db.rooms.find(r=>user&&!admin?r.accountId===accountId:r.id===b.room)
  const fresh=!room&&!b.room&&a==='message'&&!admin
  if(fresh){
   check(db.rooms.filter(r=>r.created>now-3600000).length<25,'Bantuan sedang sibuk. Hubungi WhatsApp.')
   room={accountId,id:uid(),key:uid()+uid(),created:now,messages:[]}
   db.rooms.push(room)
  }
  check(room&&(fresh||admin||(room.accountId?room.accountId===accountId:room.key===b.secret)))
  if(a==='message'){
   check(typeof b.text==='string'&&b.text.trim()&&b.text.length<=700,'Pesan harus 1–700 karakter.')
   check(admin||!room.last||now-room.last>=3000,'Tunggu 3 detik.')
   room.messages.push({from:admin?'Admin':'Pelanggan',text:b.text.trim(),time:now})
   room.last=now;room.unread=!admin
   const notify=!admin&&(!room.notified||now-room.notified>=600000)
   if(notify)room.notified=now
   file.setContent(JSON.stringify(db))
   if(notify){
    try{MailApp.sendEmail({to:owner,subject:'AffanStore • Chat baru #'+room.id.slice(0,8),body:'Balas melalui Dashboard → Chat di '+site+'\n\nPesan pelanggan:\n'+b.text});room.failed=false}
    catch(err){room.failed=true}
    file.setContent(JSON.stringify(db))
   }
  }else if(admin&&room.unread){room.unread=false;file.setContent(JSON.stringify(db))}
  return {room:room.id,secret:fresh&&!user?room.key:undefined,messages:room.messages,failed:room.failed}
 }
 const items=o=>o.lines||[{pid:o.pid,title:o.title}]
 const held=p=>db.orders.filter(o=>o.status==='Diperiksa'||o.status==='Bayar'&&o.until>now).reduce((sum,o)=>sum+items(o).filter(x=>x.pid===p.id).length,0)
 db.pools=db.pools||{}
 db.categories=[...new Set(['Private','Sharing','Invite team',...(db.categories||[]),...db.products.map(p=>p.category)])]
 db.visits=db.visits||0
 if(a==='list'&&b.visit===true&&!admin){
  db.visits++
  file.setContent(JSON.stringify(db))
 }
 db.groups=db.groups||['Aplikasi Premium','Sosial Media','Layanan Lainnya']
 for(const item of db.products)if(!item.group)item.group=db.groups[0]
 const soldCounts={}
 for(const order of db.orders)if(order.status==='Disetujui')for(const line of items(order))soldCounts[line.pid]=(soldCounts[line.pid]||0)+1
 const products=db.products.map(p=>{
  const {resellerPrice=0,resellerPrices=[],...visible}=p
  const out={...visible,available:p.stock-held(p),sold:soldCounts[p.id]||0}
  if(admin){out.resellerPrice=resellerPrice;out.resellerPrices=resellerPrices}
  if(reseller){
   if(p.followers?.prices){
    const prices=p.followers.prices.map((v,i)=>resellerPrices[i]||v)
    if(prices.some((v,i)=>v!==p.followers.prices[i])){
     out.retailPrice=p.price;out.resellerActive=true;out.retailTiers=p.followers.prices;out.followers={...p.followers,prices};out.price=Math.min(...prices)
    }
   }else if(resellerPrice){out.retailPrice=p.price;out.resellerActive=true;out.price=resellerPrice}
  }
  return out
 })
 const ratings=()=>{
  const votes=db.orders.filter(x=>x.status==='Disetujui'&&x.rating)
  return {count:votes.length,average:votes.length?votes.reduce((sum,x)=>sum+x.rating,0)/votes.length:0}
 }
 if(a==='list')return {googleEnabled:!!(googleClient&&googleSecret),resellerStatus:membership?.status||'',resellers:admin?db.resellers:undefined,banner:db.banner||null,announcement:db.announcement||null,groups:db.groups,ratings:ratings(),user,cart,mine:mine(),room:accountId&&!admin?(db.rooms.find(r=>r.accountId===accountId)||{}).id:null,categories:db.categories,visits:db.visits,adjusted:!!db.adjusted,hidden:!!db.hidden,pools:admin?db.pools:undefined,open:db.open,products,admin,rev:db.rev,orders:admin?db.orders.map(o=>({...o,delivered:complete(o)})):[]}
 const p=db.products.find(x=>x.id===b.pid),o=db.orders.find(x=>x.id===b.id)
 if(a==='lookup'){
  check(typeof b.number==='string'&&typeof b.pin==='string')
  const item=db.orders.find(x=>x.number&&x.number===b.number.toUpperCase())
  check(item&&item.key.replace(/-/g,'').slice(0,16)===b.pin.toLowerCase(),'Nomor atau kode akses salah.')
  return {id:item.id,key:item.key,number:item.number}
 }
 if(a==='order'){
  const ids=b.ids||[b.pid]
  check(db.open&&Array.isArray(ids)&&ids.length&&ids.length<=30,'Keranjang kosong atau toko tutup.')
  if(b.ids&&user)check(JSON.stringify(ids)===JSON.stringify(cart),'Keranjang berubah. Segarkan halaman.')
  let needEmail=false,needPhone=false
  const lines=ids.map((pid,index)=>{
   const product=db.products.find(x=>x.id===pid)
   check(product&&!product.external,'Produk tautan tidak dapat dibeli melalui kasir.')
   if(product.contact==='email'||product.contact==='both')needEmail=true
   if(product.contact==='phone'||product.contact==='both')needPhone=true
   check(product&&product.stock-held(product)>=ids.filter(x=>x===pid).length,'Stok berubah. Muat ulang toko.')
   if(product.followers){
    const pick=(b.picks||[])[index],cfg=product.followers
    if(cfg.prices){
     const idx=cfg.steps.indexOf(pick?.qty)
     check(idx>=0&&pick.unit===cfg.unit,'Paket berubah. Silakan pilih ulang.')
     const profile=cfg.unit==='Followers'
     check(typeof pick.target==='string'&&(profile?/^@?[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(pick.target):/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}\/[^\s<>"'\\]{1,400}$/i.test(pick.target)),profile?'Periksa username tujuan.':'Masukkan link HTTPS postingan atau video.')
     const target=profile?'@'+pick.target.replace(/^@/,''):pick.target
     return {pid,category:cfg.unit,warranty:product.warranty||'',title:product.title+' · '+pick.qty+' '+cfg.unit+' · '+target,price:reseller&&(product.resellerPrices||[])[idx]||cfg.prices[idx]}
    }
    check(pick&&Number.isInteger(pick.qty)&&pick.qty>=cfg.steps[0]&&pick.qty<=cfg.max&&(cfg.custom||cfg.steps.includes(pick.qty)),'Periksa jumlah followers.')
    check(typeof pick.target==='string'&&/^@?[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(pick.target),'Masukkan username tujuan tanpa tautan.')
    const handle='@'+pick.target.replace(/^@/,'')
    return {pid,category:product.category,warranty:product.warranty||'',title:product.title+' · '+pick.qty+' followers · '+handle,price:Math.ceil((reseller&&product.resellerPrice||product.price)*pick.qty/cfg.steps[0])}
   }
   check(!b.picks?.[index],'Produk berubah. Segarkan halaman.')
   return {pid,category:product.category,warranty:product.warranty||"",title:product.title+' · '+product.duration,price:reseller&&product.resellerPrice||product.price}
  })
  const total=lines.reduce((sum,x)=>sum+x.price,0)
  check(total===b.price&&total<=10000000,'Periksa harga atau batas pembayaran Rp10 juta.')
  const {email='',phone='',note=''}=b
  check(typeof b.name==='string'&&b.name.trim()&&b.name.length<=60&&typeof note==='string'&&note.length<=300&&typeof email==='string'&&typeof phone==='string'&&
    ((/^628\d{7,12}$/.test(phone)&&(!email||validContactEmail(email)))||(!phone&&validContactEmail(email))),'Periksa data pembeli.')
  check(!needEmail||validContactEmail(email),'Isi alamat email untuk produk ini.')
  check(!needPhone||phone,'Isi nomor WhatsApp untuk produk ini.')
  check(!db.orders.some(x=>((phone&&x.phone===phone)||(email&&(x.email||'').toLowerCase()===email.toLowerCase()))&&x.until>now&&x.status==='Bayar'),'Masih ada pesanan aktif. Buka Pesanan.')
  check(db.orders.filter(x=>x.time>now-60000).length<15,'Silakan coba lagi nanti.')
  const item={number:'AF-'+uid().slice(0,8).toUpperCase()+'-'+(db.orders.length+1),id:uid(),key:uid(),accountId,reseller,lines,pid:lines[0].pid,title:lines.map(x=>x.title).join(' + '),price:total,name:b.name,email:email||(!needPhone&&user&&validContactEmail(user.email)?user.email:''),phone,note,status:'Bayar',time:now,until:now+900000}
  if(user&&b.ids)db.carts[accountId]=[]
  db.orders.unshift(item);save();return item
 }
 if(a==='cancel'){
  check(o&&o.key&&o.key===b.key&&(!o.accountId||o.accountId===accountId),'Periksa kode akses atau masuk dengan akun pembeli.')
  if(o.status==='Dibatalkan')return summary(o)
  check(o.status==='Bayar'&&o.until>now&&!o.proof,'Pesanan sudah berubah. Periksa status terbaru.')
  o.status='Dibatalkan'
  o.cancelledAt=now
  save()
  return summary(o)
 }
 if(a==='rate'){
  check(o&&o.key===b.key&&o.status==='Disetujui'&&(!o.accountId||o.accountId===accountId),'Masuk dengan akun pembeli atau periksa pesanan.')
  check(!o.rating&&Number.isInteger(b.stars)&&b.stars>=1&&b.stars<=5,'Pesanan sudah dinilai atau nilai tidak valid.')
  o.rating=b.stars
  file.setContent(JSON.stringify(db))
  return ratings()
 }
 if(a==='status'||a==='proof'){
  check(o&&o.key===b.key)
  if(o.status==='Bayar'&&o.until<=now)o.status='Kedaluwarsa'
  if(a==='proof'){
   check(o.status==='Bayar','Pesanan sudah diproses atau kedaluwarsa. Hubungi admin jika sudah bayar.')
   check(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(b.image)&&b.image.length<540000,'Bukti tidak valid')
   const blob=Utilities.newBlob(Utilities.base64Decode(b.image.split(',')[1]),'image/jpeg',o.id+'.jpg')
   o.proof=DriveApp.createFile(blob).getId();o.status='Diperiksa';save()
   try{MailApp.sendEmail({to:owner,subject:'Periksa pembayaran '+(o.number||o.id),body:[o.title,'Rp'+o.price,o.name,o.phone||o.email,'Catatan: '+(o.note||'-'),'Cek mutasi sebelum ACC di '+site].join('\n'),attachments:[blob]})}catch(e){o.mailFailed=true;save()}
  }
  return {...summary(o),warranties:(o.lines||[]).filter(x=>x.warranty).map(x=>x.title+" · "+x.warranty),number:o.number,status:o.status,until:o.until,title:o.title,price:o.price,mailFailed:o.mailFailed,invites:o.status==='Disetujui'?o.invites||[]:[],invite:o.status==='Disetujui'?o.invite||'':'',delivery:o.status==='Disetujui'?o.delivery||'':''}
 }
 check(admin)
 if(a==='banner'){
  check((db.banner?.id||'')===b.previous,'Banner berubah. Segarkan dashboard.')
  check(typeof b.image==='string'&&b.image.length<=280000&&(!b.image||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b.image)),'Gambar banner tidak valid atau terlalu besar.')
  check(typeof b.alt==='string'&&b.alt.trim().length<=120,'Deskripsi gambar maksimal 120 karakter.')
  db.banner=b.image?{id:uid(),image:b.image,alt:b.alt.trim()||'Banner Affan Store'}:null
  save()
  return true
 }
 if(a==='announce'){
  check((db.announcement?.id||'')===b.previous,'Pengumuman berubah. Segarkan dashboard.')
  check(typeof b.text==='string'&&b.text.length<=420,'Maksimal 420 karakter.')
  const heading=b.heading===undefined?'':b.heading
  check(typeof heading==='string'&&heading.length<=70,'Judul pengumuman maksimal 70 karakter.')
  db.announcement=b.text.trim()?{id:uid(),heading:heading.trim(),text:b.text.trim(),time:now}:null
  save()
  return true
 }
 if(a==='emailOrder'){
  check(o&&complete(o)&&validContactEmail(o.email),'Periksa email, pembayaran, dan data akun.')
  check(o.email===b.to&&(o.emailedAt||0)===b.previous&&(o.delivery||'')===b.expected,'Pesanan berubah. Segarkan Dashboard.')
  check(!o.emailedAt||now-o.emailedAt>=60000,'Tunggu satu menit untuk mengirim ulang.')
  const detail=items(o).map(x=>[x.title,x.category,x.warranty?'Garansi · '+x.warranty:''].filter(Boolean).join(' · ')).join('\n')
  const links=o.invites?.length?o.invites.map(x=>x.title+'\n'+x.url).join('\n\n'):o.invite
  const body=['Pembayaran berhasil. Data akun sudah tersedia di Pesanan Saya.', 'Nomor pesanan · '+(o.number||o.id), detail,'Total · Rp'+o.price.toLocaleString('id-ID'),links?'Link undangan\n'+links:'',o.delivery?'Data akun dan petunjuk aktivasi\n'+o.delivery:'','Simpan informasi ini untukmu sendiri. Jangan bagikan link undangan, kata sandi, atau kode verifikasi.','Terima kasih sudah mempercayai Affan Store untuk berlangganan aplikasi pilihanmu. Semoga layanannya bermanfaat!'].filter(Boolean).join('\n\n')
  check(MailApp.getRemainingDailyQuota()>0,'Kuota email Google habis. Coba lagi setelah kuota tersedia.')
  try{customerEmail(o.email,'Pesanan '+(o.number||o.id)+' berhasil dikirim',body)}
  catch(err){
   const msg=String(err.message)
   if(/authorization|permission/i.test(msg))throw Error('Periksa izin pengiriman email Apps Script.')
   if(/quota|limit|too many/i.test(msg))throw Error('Batas pengiriman Google tercapai. Coba lagi nanti.')
   throw Error('Google gagal memproses email. Periksa alamat tujuan lalu coba lagi.')
  }
  o.emailedAt=now
  save();return {emailedAt:now,to:o.email}
 }else if(a==='delivery'){
  check(o&&['Diperiksa','Disetujui'].includes(o.status),'Status pesanan berubah.')
  check(typeof b.delivery==='string'&&b.delivery.length<=2000,'Maksimal 2000 karakter.')
  check((o.delivery||'')===b.previous&&o.status===b.expected,'Pesanan berubah. Segarkan dashboard.')
  const next=b.delivery.trim(),ready=!!next&&b.ready!==false
  if(next!==(o.delivery||'')||ready!==(o.deliveryReady!==false&&!!o.delivery))o.emailedAt=0
  o.delivery=next;o.deliveryReady=ready
  save();return {emailedAt:o.emailedAt||0}
 }else if(a==='decide'){
  check(o&&o.status==='Diperiksa','Pesanan sudah diproses')
  if(b.accept===true){
   o.invites=[]
   for(const line of items(o)){
   const product=db.products.find(x=>x.id===line.pid)
   check(product&&product.stock>0,'Stok habis')
   if(product.auto){
    const pool=db.pools[product.id]
    check(pool&&pool.length===product.stock,'Periksa stok undangan.')
    o.invites.push({title:line.title,url:pool.shift()})
   }
   product.stock--
   }
   if(o.invites.length)o.invite=o.invites.map(x=>x.url).join('\n')
   o.status='Disetujui'
  }else o.status='Ditolak'
 }else{
  check(db.rev===b.rev,'Data berubah. Muat ulang dashboard.')
  if(a==='serviceGroup'){
   const name=typeof b.name==='string'?b.name.trim():''
   const index=db.groups.indexOf(b.original)
   if(b.original)check(index>=0,'Kategori tidak ditemukan.')
   if(b.remove){
    check(index>=0&&db.groups.length>1&&!db.products.some(x=>x.group===b.original),'Pindahkan produk dahulu dan sisakan minimal satu kategori.')
    db.groups.splice(index,1)
   }else{
    check(name&&name.length<=40&&name.toLowerCase()!=='semua'&&!db.groups.some((x,i)=>i!==index&&x.toLowerCase()===name.toLowerCase()),'Nama kategori kosong, terlalu panjang, atau sudah digunakan.')
    if(index<0)db.groups.push(name)
    else{
     db.groups[index]=name
     for(const product of db.products)if(product.group===b.original)product.group=name
    }
   }
  }else if(a==='category'){
   check(typeof b.category==='string'&&b.category.trim()&&b.category.length<90,'Nama kategori tidak valid.')
   if(!db.categories.some(c=>c.toLowerCase()===b.category.trim().toLowerCase()))db.categories.push(b.category.trim())
  }else if(a==='counter'){
   check(Number.isSafeInteger(b.count)&&b.count>=0&&b.count<=999999999,'Jumlah tidak valid.')
   if(b.count!==b.original){
    check(db.visits===b.original,'Kunjungan bertambah. Segarkan dashboard.')
    db.visits=b.count;db.adjusted=true
   }
   db.hidden=b.hidden===true
  }else if(a==='toggle')db.open=!db.open
  else if(a==='remove'){check(p&&!held(p),'Ada pesanan aktif');delete db.pools[p.id];db.products.splice(db.products.indexOf(p),1)}
  else if(a==='edit'){
   const {title,category,description,duration,price,image,normal=0,promo='',badge='',auto=false,links=[]}=b
   check(!b.pid||p,'Produk sudah dihapus. Segarkan dashboard.')
   if(b.external){
    const {label,url}=b.external,group=b.group||db.groups[0]
    check(!p||(!held(p)&&!db.pools[p.id]?.length),'Selesaikan pesanan dan kosongkan stok undangan dahulu.')
    check(typeof title==='string'&&title.trim()&&title.length<90&&typeof description==='string'&&description.length<=800&&db.groups.includes(group),'Periksa nama, kategori, dan deskripsi.')
    check(typeof label==='string'&&label.trim()&&label.length<=36,'Isi teks tombol maksimal 36 karakter.')
    check(typeof url==='string'&&url.length<=2048&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?:[/?#][^\s<>"'\\]*)?$/i.test(url),'Gunakan tautan HTTPS lengkap.')
    check(image===''||(typeof image==='string'&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(image)&&image.length<80000),'Gambar tidak valid.')
    const entry={id:p?p.id:uid(),title:title.trim(),image,description,group,category:'Tautan',duration:'',price:0,stock:0,external:{url,label:label.trim()}}
    if(p)db.products[db.products.indexOf(p)]=entry
    else db.products.push(entry)
    save();return true
   }
   const contact=b.contact??p?.contact??'either'
   check(['email','phone','both','either'].includes(contact),'Pilih kontak pembeli.')
   check(typeof auto==='boolean'&&Array.isArray(links)&&links.length<=1000,'Maksimal 1000 link.')
   check(Number.isInteger(normal)&&(normal===0||(normal>price&&normal<=100000000)),'Harga awal harus lebih tinggi dari harga jual.')
   check([promo,badge].every(x=>typeof x==='string'&&x.length<=32),'Label terlalu panjang.')
   if(p&&p.auto)check(typeof b.auto==='boolean','Muat ulang dashboard sebelum mengedit produk otomatis.')
   if(p&&held(p))check(!!p.auto===auto,'Selesaikan pesanan aktif sebelum beralih mode.')
   const stock=auto?links.length:b.stock
   if(auto){
    const used=new Set(db.orders.flatMap(x=>x.invites?x.invites.map(y=>y.url):[x.invite]).filter(Boolean))
    for(const [pid,pool] of Object.entries(db.pools))if(!p||pid!==p.id)for(const link of pool)used.add(link)
    for(const link of links){
     check(typeof link==='string'&&link.length<=2048&&/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}(?:[/?#][^\s<>"'\\]*)?$/.test(link),'Gunakan link HTTPS lengkap, satu per baris.')
     check(!used.has(link),'Ada link ganda atau sudah pernah dikirim.')
     used.add(link)
    }
   }
   check([title,category,duration].every(v=>typeof v==='string'&&v.trim()&&v.length<90)&&typeof description==='string'&&description.length<=800&&Number.isInteger(price)&&price>0&&price<=10000000&&Number.isInteger(stock)&&stock>=(p?held(p):0)&&stock<=99999,'Periksa produk dan stok yang dipesan.')
   check(image===''||(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(image)&&image.length<80000))
   const warranty=b.warranty===undefined?(p&&p.warranty||''):b.warranty
   check(typeof warranty==='string'&&warranty.length<=200,'Garansi maksimal 200 karakter.')
   const group=b.group||p?.group||db.groups[0]
   check(db.groups.includes(group),'Kategori layanan tidak tersedia.')
   let followers=null
   if(b.followers){
    const {steps,custom,max,prices,unit}=b.followers
    check(!auto&&Array.isArray(steps)&&steps.length&&steps.length<=12&&steps.every((v,i)=>Number.isInteger(v)&&v>0&&(!i||v>steps[i-1]))&&typeof custom==='boolean'&&Number.isInteger(max)&&max>=steps[steps.length-1]&&max<=1000000&&(prices||Math.ceil(price*max/steps[0])<=10000000),'Periksa paket sosial media, batas jumlah dan harga maksimal Rp10 juta.')
    if(prices){
     check(['Followers','Views','Likes'].includes(unit)&&category===unit&&!custom&&max===steps[steps.length-1]&&Array.isArray(prices)&&prices.length===steps.length&&prices.every(v=>Number.isInteger(v)&&v>0&&v<=10000000)&&price===Math.min(...prices),'Periksa harga setiap paket.')
     followers={steps,prices,unit,custom:false,max}
    }else{
     check(!p?.followers?.prices,'Segarkan dashboard sebelum mengedit paket.')
     followers={steps,custom,max}
    }
   }
   if(p&&held(p))check(!!p.followers===!!followers,'Selesaikan pesanan aktif sebelum berganti jenis produk.')
   let resellerPrice=0,resellerPrices=[]
   if(followers?.prices){
    resellerPrices=b.resellerPrices===undefined?(p?.resellerPrices||[]):b.resellerPrices
    check(Array.isArray(resellerPrices)&&(resellerPrices.length===0||resellerPrices.length===followers.prices.length)&&resellerPrices.every((v,i)=>Number.isInteger(v)&&v>=0&&v<followers.prices[i]),'Harga reseller tiap paket harus di bawah harga jual.')
   }else{
    resellerPrice=b.resellerPrice===undefined?(p?.resellerPrice||0):b.resellerPrice
    check(Number.isInteger(resellerPrice)&&resellerPrice>=0&&resellerPrice<price,'Harga reseller harus di bawah harga jual.')
   }
   const item={id:p?p.id:uid(),external:null,contact,resellerPrice,resellerPrices,group,followers,warranty:warranty.trim(),title,category,description,duration,price,stock,image,normal,promo,badge,auto}
   if(auto)db.pools[item.id]=links
   else delete db.pools[item.id]
   if(p)Object.assign(p,item);else db.products.push(item)
  }else check(false)
 }
 save();return true
}
