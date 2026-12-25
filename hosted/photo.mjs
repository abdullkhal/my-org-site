import {Buffer} from "node:buffer";
import {readFileSync} from "node:fs";
// Only a single, metadata-free lossy VP8 frame is accepted. The browser
// re-encodes from a canvas, then the server bounds and decodes independently.
let decoder;
async function loadDecoder(){
 const mod=await import("@jsquash/webp/decode.js");
 const bytes=readFileSync("node_modules/@jsquash/webp/codec/dec/webp_dec.wasm");
 await mod.init(await WebAssembly.compile(bytes));
 return mod.default;
}
export async function processPhoto(file){
 const b=file.buffer;
 if(file.mimetype!=="image/webp"||b.length>350000||b.length<30||
 b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,16)!=="WEBPVP8 "||
 b.readUInt32LE(4)!==b.length-8||b.readUInt32LE(16)+(b.readUInt32LE(16)%2)!==b.length-20||
 b.readUIntBE(23,3)!==0x9d012a)throw Error("Invalid frame");
 const w=b.readUInt16LE(26),h=b.readUInt16LE(28);
 if(w>1440||h>1080||Math.min(w,h)<96)throw Error("Invalid dimensions");
 decoder??=loadDecoder();
 const image=await (await decoder)(Uint8Array.from(b).buffer);
 if(image.width!==w||image.height!==h)throw Error("Invalid image");
 return b;
}
