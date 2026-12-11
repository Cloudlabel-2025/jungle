import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
test('Phase 20 guard denies external fetch and sockets before transport',{skip:process.env.P20_LOCAL_ONLY!=='true'},async()=>{
 await assert.rejects(fetch('https://example.invalid/not-contacted'),error=>error.code==='PHASE20_EXTERNAL_BLOCKED');
 const socket=new net.Socket();try{assert.throws(()=>socket.connect({host:'198.51.100.1',port:443}),error=>error.code==='PHASE20_EXTERNAL_BLOCKED');}finally{socket.destroy();}
});
