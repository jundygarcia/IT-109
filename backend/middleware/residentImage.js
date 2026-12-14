// Structural validation, not a full image decoder or malware scanner.
function validateImage(b,type){
 if(!Buffer.isBuffer(b)||b.length<12)return false;
 if(type==='png'&&!b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return false;
 if(type==='jpeg'&&(b[0]!==255||b[1]!==216))return false;
 if(type==='webp'&&(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'))return false;
 if(type==='png'){let pos=8, first=true, data=false;while(pos+12<=b.length){const n=b.readUInt32BE(pos),tag=b.toString('ascii',pos+4,pos+8);if(n>b.length-pos-12)return false;if(first){if(tag!=='IHDR'||n!==13)return false;const w=b.readUInt32BE(pos+8),h=b.readUInt32BE(pos+12);if(!w||!h||w*h>40000000)return false;first=false;}if(tag==='IDAT')data=true;pos+=12+n;if(tag==='IEND')return n===0&&data&&pos===b.length;}return false;}
 if(type==='webp'){if(b.readUInt32LE(4)+8!==b.length)return false;let pos=12, data=false;while(pos+8<=b.length){const tag=b.toString('ascii',pos,pos+4),n=b.readUInt32LE(pos+4);if(n>b.length-pos-8)return false;if(tag==='VP8 '){if(n<10||!b.subarray(pos+11,pos+14).equals(Buffer.from([157,1,42])))return false;const w=b.readUInt16LE(pos+14)&16383,h=b.readUInt16LE(pos+16)&16383;if(!w||!h||w*h>40000000)return false;data=true;}if(tag==='VP8L'){if(n<5||b[pos+8]!==47)return false;const bits=b.readUInt32LE(pos+9),w=(bits&16383)+1,h=((bits>>>14)&16383)+1;if(w*h>40000000||(bits>>>29)!==0)return false;data=true;}pos+=8+n+(n%2);}return data&&pos===b.length;}
 if(type==='jpeg'){let pos=2,frame=false;while(pos+4<=b.length){if(b[pos++]!==255)return false;while(b[pos]===255)pos++;const tag=b[pos++];if(pos+2>b.length)return false;const n=b.readUInt16BE(pos);if(n<2||pos+n>b.length)return false;if([192,193,194].includes(tag)){if(n<8)return false;const h=b.readUInt16BE(pos+3),w=b.readUInt16BE(pos+5);if(!w||!h||w*h>40000000)return false;frame=true;}if(tag===218)return frame&&pos+n<b.length-2&&b.at(-2)===255&&b.at(-1)===217;pos+=n;} }return false;
}
module.exports={validateImage};
