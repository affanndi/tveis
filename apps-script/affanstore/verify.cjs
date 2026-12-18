const fs=require('fs'),vm=require('vm'),assert=require('assert')
let db='',props={},auth=true
const ctx={DriveApp:{createFile:(n,v)=>{if(v)db=v;return {getId:()=>'file'}},getFileById:()=>({getBlob:()=>({getDataAsString:()=>db}),setContent:s=>db=s})},Utilities:{getUuid:require('crypto').randomUUID,newBlob:()=>1,base64Decode:()=>[]},MailApp:{sendEmail:()=>{}},CacheService:{getScriptCache:()=>({get:()=>auth?'yes':null})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})}}
vm.runInNewContext(fs.readFileSync('Code.gs','utf8'),ctx)
const run=(action,d={})=>ctx.route({token:'a'.repeat(72),action,...d})
run('list');run('edit',{rev:0,title:'Spotify',category:'Music',description:'',price:20000,duration:'30',stock:1,image:''});run('toggle',{rev:1})
const pid=run('list').products[0].id
auth=false
const buy=price=>run('order',{price,pid,name:'test',email:'test@example.com',note:'uji'})
assert.throws(()=>buy(1));const o=buy(20000);assert.throws(()=>buy(20000));assert.throws(()=>run('status',{id:o.id}))
run('proof',{...o,image:'data:image/jpeg;base64,/9j/AA=='})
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
