// Standalone Apps Script, execute as owner. Private Drive storage.
const owner='azzamfandy6@gmail.com', site='https://affanndi.github.io/tveis/store/'
function check(ok,msg='Akses ditolak'){if(!ok)throw Error(msg)}
function uid(){return Utilities.getUuid()}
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
 const client=props.getProperty('CLIENT_ID')
 if(a==='login'){
  check(client&&/^[a-z0-9]+$/i.test(b.code))
  const auth=JSON.parse(UrlFetchApp.fetch('https://github.com/login/oauth/access_token',{method:'post',headers:{Accept:'application/json'},payload:{client_id:client,client_secret:props.getProperty('CLIENT_SECRET'),code:b.code,redirect_uri:site,code_verifier:b.verifier}}).getContentText())
  check(auth.access_token)
  const get=path=>JSON.parse(UrlFetchApp.fetch('https://api.github.com/user'+path,{headers:{Authorization:'Bearer '+auth.access_token}}).getContentText())
  check(get('').id===320687968&&get('/emails').some(x=>x.verified&&x.email.toLowerCase()===owner))
  const token=uid()+uid()
  cache.put('admin'+token,'yes',3600)
  return token
 }
 const admin=typeof b.token==='string'&&b.token.length===72&&cache.get('admin'+b.token)==='yes'
 if(a==='logout'){if(admin)cache.remove('admin'+b.token);return true}
 let id=props.getProperty('DB')
 if(!id){
  id=DriveApp.createFile('AffanStore-private.json',JSON.stringify({open:false,products:[],orders:[],rev:0})).getId()
  props.setProperty('DB',id)
 }
 const file=DriveApp.getFileById(id),db=JSON.parse(file.getBlob().getDataAsString())
 const save=()=>{db.rev++;file.setContent(JSON.stringify(db))}
 db.rooms=db.rooms||[]
 if(a==='inbox'){
  check(admin)
  return db.rooms.map(r=>({id:r.id,last:r.last,unread:r.unread,preview:r.messages[r.messages.length-1].text.slice(0,80)})).sort((x,y)=>y.last-x.last)
 }
 if(a==='room'||a==='message'){
  let room=db.rooms.find(r=>r.id===b.room)
  const fresh=!b.room&&a==='message'&&!admin
  if(fresh){
   check(db.rooms.filter(r=>r.created>now-3600000).length<25,'Bantuan sedang sibuk. Hubungi WhatsApp.')
   room={id:uid(),key:uid()+uid(),created:now,messages:[]}
   db.rooms.push(room)
  }
  check(room&&(fresh||admin||room.key===b.secret))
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
  return {room:room.id,secret:fresh?room.key:undefined,messages:room.messages,failed:room.failed}
 }
 const held=p=>db.orders.filter(o=>o.pid===p.id&&(o.status==='Diperiksa'||o.status==='Bayar'&&o.until>now)).length
 db.pools=db.pools||{}
 db.categories=[...new Set(['Private','Sharing','Invite team',...(db.categories||[]),...db.products.map(p=>p.category)])]
 db.visits=db.visits||0
 if(a==='list'&&b.visit===true&&!admin){
  db.visits++
  file.setContent(JSON.stringify(db))
 }
 const products=db.products.map(p=>({...p,available:p.stock-held(p)}))
 if(a==='list')return {categories:db.categories,visits:db.visits,adjusted:!!db.adjusted,hidden:!!db.hidden,pools:admin?db.pools:undefined,client,open:db.open,products,admin,rev:db.rev,orders:admin?db.orders:[]}
 const p=db.products.find(x=>x.id===b.pid),o=db.orders.find(x=>x.id===b.id)
 if(a==='lookup'){
  check(typeof b.number==='string'&&typeof b.pin==='string')
  const item=db.orders.find(x=>x.number&&x.number===b.number.toUpperCase())
  check(item&&item.key.replace(/-/g,'').slice(0,16)===b.pin.toLowerCase(),'Nomor atau kode akses salah.')
  return {id:item.id,key:item.key,number:item.number}
 }
 if(a==='order'){
  check(db.open&&p&&p.price===b.price&&p.stock>held(p),'Stok atau harga berubah. Muat ulang toko.')
  const {email='',phone='',note=''}=b
  check(typeof b.name==='string'&&b.name.trim()&&b.name.length<=60&&typeof note==='string'&&note.length<=300&&typeof email==='string'&&typeof phone==='string'&&
    ((/^628\d{7,12}$/.test(phone)&&!email)||(!phone&&/^[^\s@]+@[^\s@]+\.\w+$/.test(email)&&email.length<120)),'Periksa data pembeli.')
  check(!db.orders.some(x=>((phone&&x.phone===phone)||(email&&x.email.toLowerCase()===email.toLowerCase()))&&x.until>now&&x.status==='Bayar'),'Masih ada pesanan aktif. Buka Pesanan.')
  check(db.orders.filter(x=>x.time>now-60000).length<15,'Silakan coba lagi nanti.')
  const item={number:'AF-'+uid().slice(0,8).toUpperCase()+'-'+(db.orders.length+1),id:uid(),key:uid(),pid:p.id,title:p.title+' · '+p.duration,price:p.price,name:b.name,email,phone,note,status:'Bayar',time:now,until:now+900000}
  db.orders.unshift(item);save();return item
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
  return {number:o.number,status:o.status,until:o.until,title:o.title,price:o.price,mailFailed:o.mailFailed,invite:o.status==='Disetujui'?o.invite||'':'',delivery:o.status==='Disetujui'?o.delivery||'':''}
 }
 check(admin)
 if(a==='delivery'){
  check(o&&['Diperiksa','Disetujui'].includes(o.status),'Status pesanan berubah.')
  check(typeof b.delivery==='string'&&b.delivery.length<=2000,'Maksimal 2000 karakter.')
  check((o.delivery||'')===b.previous&&o.status===b.expected,'Pesanan berubah. Segarkan dashboard.')
  o.delivery=b.delivery.trim()
 }else if(a==='decide'){
  check(o&&o.status==='Diperiksa','Pesanan sudah diproses')
  if(b.accept===true){
   const product=db.products.find(x=>x.id===o.pid)
   check(product&&product.stock>0,'Stok habis')
   if(product.auto){
    const pool=db.pools[product.id]
    check(pool&&pool.length===product.stock,'Periksa stok undangan.')
    o.invite=pool.shift()
   }
   product.stock--;o.status='Disetujui'
  }else o.status='Ditolak'
 }else{
  check(db.rev===b.rev,'Data berubah. Muat ulang dashboard.')
  if(a==='category'){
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
   check(typeof auto==='boolean'&&Array.isArray(links)&&links.length<=1000,'Maksimal 1000 link.')
   check(Number.isInteger(normal)&&(normal===0||(normal>price&&normal<=100000000)),'Harga awal harus lebih tinggi dari harga jual.')
   check([promo,badge].every(x=>typeof x==='string'&&x.length<=32),'Label terlalu panjang.')
   if(p&&p.auto)check(typeof b.auto==='boolean','Muat ulang dashboard sebelum mengedit produk otomatis.')
   if(p&&held(p))check(!!p.auto===auto,'Selesaikan pesanan aktif sebelum beralih mode.')
   const stock=auto?links.length:b.stock
   if(auto){
    const used=new Set(db.orders.map(x=>x.invite).filter(Boolean))
    for(const [pid,pool] of Object.entries(db.pools))if(!p||pid!==p.id)for(const link of pool)used.add(link)
    for(const link of links){
     check(typeof link==='string'&&link.length<=2048&&/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}(?:[/?#][^\s<>"'\\]*)?$/.test(link),'Gunakan link HTTPS lengkap, satu per baris.')
     check(!used.has(link),'Ada link ganda atau sudah pernah dikirim.')
     used.add(link)
    }
   }
   check([title,category,duration].every(v=>typeof v==='string'&&v.trim()&&v.length<90)&&typeof description==='string'&&description.length<=800&&Number.isInteger(price)&&price>0&&price<=10000000&&Number.isInteger(stock)&&stock>=(p?held(p):0)&&stock<=99999,'Periksa produk dan stok yang dipesan.')
   check(image===''||(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(image)&&image.length<80000))
   const item={id:p?p.id:uid(),title,category,description,duration,price,stock,image,normal,promo,badge,auto}
   if(auto)db.pools[item.id]=links
   else delete db.pools[item.id]
   if(p)Object.assign(p,item);else db.products.push(item)
  }else check(false)
 }
 save();return true
}
