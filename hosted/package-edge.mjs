// Generate deployment input only. The calling deployment tool injects a
// capability digest into edge.mjs. No application credentials in this tree.
import {readFileSync as read} from "node:fs";
const packages=JSON.parse(read("package.json")).dependencies;
const names="auth business core crm extras forms guest ops posts public services ui assist provider-policy".split(" ").map(n=>"market/"+n+".mjs");
const files=[...names,"hosted/edge.mjs","hosted/routes.mjs","hosted/photo.mjs"].map(name=>{
 let content=read(name,"utf8").replace(/(from |import\()\x22([^"]+)"/g,(all,prefix,spec)=>{
  const key=Object.keys(packages).find(k=>spec===k||spec.startsWith(k+"/"));
  if(!key)return all;
  return prefix+'"npm:'+key+'@'+packages[key]+spec.slice(key.length)+'"';
 });
 if(name==="hosted/photo.mjs")content=content.replace(/readFileSync\("node_modules\/@jsquash\/webp\/codec\/dec\/webp_dec.wasm"\)/,'Buffer.from("'+read("node_modules/@jsquash/webp/codec/dec/webp_dec.wasm").toString("base64")+'","base64")');
 return {name,content};
});
const icons=Object.fromEntries("arrow-right arrow-up-right banknote calculator chevron-down house map-pin menu plus search share-2 shield-check store".split(" ").map(icon=>[icon,read("node_modules/lucide-static/icons/"+icon+".svg","utf8")]));
files.push({name:"hosted/icons.mjs",content:"export default "+JSON.stringify(icons)});
console.log(JSON.stringify(files));
