const test=require('node:test');const assert=require('node:assert/strict');const {validateImage}=require('../middleware/residentImage');
test('valid PNG structure and truncated PNG rejection',()=>{const b=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');assert.equal(validateImage(b,'png'),true);assert.equal(validateImage(b.subarray(0,-5),'png'),false);});
test('reject fake JPEG and WebP',()=>{assert.equal(validateImage(Buffer.from([255,216,255,217]),'jpeg'),false);assert.equal(validateImage(Buffer.alloc(20),'webp'),false);});

test('short buffers and invalid signatures never throw',()=>{for(const type of ['png','jpeg','webp'])for(let n=0;n<20;n++)assert.equal(validateImage(Buffer.alloc(n),type),false);});
