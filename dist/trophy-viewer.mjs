const vertex=`attribute vec4 aColor;varying vec3 vColor;attribute vec3 aPosition;attribute vec3 aNormal;attribute vec2 aUv;varying vec2 vUv;uniform mat3 uRotation;uniform float uAspect;varying vec3 vPosition;varying vec3 vNormal;varying vec3 vLocal;void main(){vColor=aColor.rgb;vUv=aUv;vec3 p=uRotation*aPosition;vPosition=p;vLocal=aPosition;vNormal=uRotation*aNormal;float z=p.z-5.3;gl_Position=vec4(p.x*2.8/uAspect,p.y*2.8,-1.008*z-.201,-z);}`;
const fragment=`precision highp float;varying vec3 vColor;varying vec3 vPosition;varying vec3 vNormal;varying vec3 vLocal;varying vec2 vUv;uniform sampler2D uMask;uniform bool uMasked;uniform vec3 uColor;uniform vec3 uMaterial;void main(){if(uMasked&&texture2D(uMask,vUv).a<.4)discard;vec3 n=normalize(vNormal)*(gl_FrontFacing?1.0:-1.0);vec3 eye=normalize(vec3(0.,0.,5.3)-vPosition);vec3 key=normalize(vec3(-.55,.9,1.1));vec3 fill=normalize(vec3(.9,.25,.3));float kd=max(dot(n,key),0.);float fd=max(dot(n,fill),0.);float rim=pow(1.-max(dot(n,eye),0.),3.);float shine=pow(max(dot(n,normalize(key+eye)),0.),mix(85.,15.,uMaterial.y));float band=pow(max(dot(n,normalize(vec3(.75,.8,-1.))),0.),3.);vec3 base=uColor;if(uMasked)base*=pow(texture2D(uMask,vUv).rgb,vec3(2.2));if(uMaterial.z>.5&&uMaterial.z<1.5){float veins=sin(vLocal.x*17.+sin(vLocal.y*12.)*2.+vLocal.z*21.);base*=.95+.035*veins;float cloud=sin(vLocal.x*43.+vLocal.y*37.)*sin(vLocal.y*23.-vLocal.z*17.);base+=vec3(.003,.012,.007)*cloud;}if(uMaterial.z>1.5){base*=.8+.2*sin(vLocal.x*55.+sin(vLocal.y*17.)*2.);}vec3 light=base*(.2+kd*.9+fd*.2)+mix(vec3(.8),vec3(1.,.87,.64),uMaterial.x)*shine*(.25+uMaterial.x*.8)+base*band*.28+base*rim*.26;gl_FragColor=vec4(pow(clamp(light*vColor,0.,1.),vec3(1./2.2)),1.);}`;
// For limestone, leaded glass and enamel, use a low, warm studio key and
// cool skylight. This is compiled only for models with those surface types.
const architecturalFragment=`
precision highp float;
varying vec3 vColor, vPosition, vNormal, vLocal;
varying vec2 vUv;
uniform sampler2D uMask;
uniform bool uMasked;
uniform vec3 uColor, uMaterial;
void main(){
 vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
 vec3 eye=normalize(vec3(0.,0.,5.3)-vPosition);
 vec3 sun=normalize(vec3(-.88,.74,.65));
 vec3 bounce=normalize(vec3(.86,.14,.34));
 vec3 back=normalize(vec3(.5,.72,-.76));
 vec3 albedo=uColor;
 if(uMasked) albedo*=pow(texture2D(uMask,vUv).rgb,vec3(2.2));
 float facing=max(0.,dot(n,eye));
 float edge=pow(1.-facing,3.);
 float gloss=pow(max(dot(n,normalize(sun+eye)),0.),mix(82.,13.,uMaterial.y));
 float sheen=pow(max(dot(n,normalize(back+eye)),0.),32.);
 float key=max(0.,dot(n,sun)),fill=max(0.,dot(n,bounce));
 float sky=clamp(.5+.5*n.y,0.,1.);
 vec3 ambient=mix(vec3(.22,.15,.12),vec3(.28,.39,.59),sky);
 vec3 light=ambient+vec3(1.22,1.04,.81)*key+vec3(.14,.19,.27)*fill;
 light+=vec3(1.,.83,.57)*(.76*max(dot(n,back),0.)+.29*edge);
 vec3 result=albedo*light;
 if(uMaterial.z>3.5 && uMaterial.z<4.5){
  // Glowing glass is brighter away from the lead lines.
  float chroma=max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b));
  result+=albedo*(.24+1.26*chroma);
 }
 float specular=mix(.17,.029,uMaterial.y)+uMaterial.x*.48;
 result+=mix(vec3(1.,.94,.86),albedo,uMaterial.x)*specular*(gloss+sheen*.78);
 if(uMaterial.z>4.5) result+=vec3(.10,.12,.16)*edge+vec3(.24,.21,.14)*sheen;
 result*=mix(vColor,pow(vColor,vec3(.63)),step(3.5,uMaterial.z));
 // Roll off bright glints without flattening the pale ceramic faces.
 vec3 excess=max(result-.78,vec3(0.));
 result=min(result,vec3(.78))+.22*excess/(excess+.22);
 gl_FragColor=vec4(pow(result,vec3(1./2.2)),1.);
}`;

const cache=new Map();
export function parseTrophyGlb(buffer){
 const view=new DataView(buffer);if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)throw Error('Invalid trophy model');const length=view.getUint32(12,true);if(view.getUint32(16,true)!==0x4e4f534a)throw Error('Missing glTF JSON');const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));const binOffset=20+length+8;if(view.getUint32(20+length+4,true)!==0x004e4942)throw Error('Missing model geometry');
 const attribute=(index,dimensions=3)=>{const a=json.accessors[index],v=json.bufferViews[a.bufferView];if(a.componentType!==5126||a.type!==(dimensions===3?'VEC3':'VEC2'))throw Error('Unsupported trophy geometry');return new Float32Array(buffer,binOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*dimensions);};
 function packed(index,color){
  if(index===undefined)return null;
  const a=json.accessors[index],v=json.bufferViews[a.bufferView];
  if(a.type!==(color?'VEC4':'SCALAR')||a.componentType!==(color?5121:5123)||!!a.normalized!==color)throw Error('Unsupported trophy attribute');
  const offset=binOffset+(v.byteOffset||0)+(a.byteOffset||0);
  return color?new Uint8Array(buffer,offset,a.count*4):new Uint16Array(buffer,offset,a.count);
 }
 return json.meshes[0].primitives.map(p=>{const m=json.materials[p.material],material=m.pbrMetallicRoughness;const image=m.pbrMetallicRoughness.baseColorTexture===undefined?null:json.images[json.textures[m.pbrMetallicRoughness.baseColorTexture.index].source],imageView=image?json.bufferViews[image.bufferView]:null;return{view:json.extras?.view,colors:packed(p.attributes.COLOR_0,true),indices:packed(p.indices,false),positions:attribute(p.attributes.POSITION),normals:attribute(p.attributes.NORMAL),uv:p.attributes.TEXCOORD_0===undefined?null:attribute(p.attributes.TEXCOORD_0,2),mask:imageView?buffer.slice(binOffset+(imageView.byteOffset||0),binOffset+(imageView.byteOffset||0)+imageView.byteLength):null,color:material.baseColorFactor.slice(0,3),material:[material.metallicFactor,material.roughnessFactor,m.extras?.pattern||0]};});
}
function model(file){if(!cache.has(file))cache.set(file,fetch(file).then(r=>{if(!r.ok)throw Error('Model unavailable');return r.arrayBuffer();}).then(parseTrophyGlb).catch(error=>{cache.delete(file);throw error;}));return cache.get(file);}
export async function createTrophyViewer(canvas,file,{onError=()=>{}}={}){
 const geometry=await model(file),bitmaps=await Promise.all(geometry.map(p=>p.mask?createImageBitmap(new Blob([p.mask],{type:'image/png'})):null)),gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:true});if(!gl){for(const bitmap of bitmaps)bitmap?.close();throw Error('3D preview unavailable');}
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;},vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,geometry[0].material[2]>=3?architecturalFragment:fragment),program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('3D program unavailable');
 const locations=Object.fromEntries(['uRotation','uAspect','uColor','uMaterial','uMask','uMasked'].map(n=>[n,gl.getUniformLocation(program,n)])),position=gl.getAttribLocation(program,'aPosition'),normal=gl.getAttribLocation(program,'aNormal'),uv=gl.getAttribLocation(program,'aUv'),color=gl.getAttribLocation(program,'aColor');
 const buffer=(data,target=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;},parts=geometry.map((p,i)=>{let texture=null;if(bitmaps[i]){texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmaps[i]);if(p.material[2]>=3){
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   }else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);bitmaps[i].close();}return{...p,p:buffer(p.positions),n:buffer(p.normals),t:p.uv?buffer(p.uv):null,c:p.colors?buffer(p.colors):null,i:p.indices?buffer(p.indices,gl.ELEMENT_ARRAY_BUFFER):null,texture};});
 const {yaw:startYaw=-.42,pitch:startPitch=.18}=geometry[0].view||{};
 let yaw=startYaw,pitch=startPitch,frame=0,disposed=false,drag=null,draws=0;
 function draw(){frame=0;if(disposed||gl.isContextLost()||!canvas.getClientRects().length)return;const rect=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2);const width=Math.round(rect.width*ratio),height=Math.round(rect.height*ratio);if(!width||!height)return;if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}gl.viewport(0,0,width,height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(program);const c=Math.cos(yaw),s=Math.sin(yaw),x=Math.cos(pitch),y=Math.sin(pitch);gl.uniformMatrix3fv(locations.uRotation,false,new Float32Array([c,y*s,-x*s,0,x,y,s,-y*c,x*c]));gl.uniform1f(locations.uAspect,width/height);for(const p of parts){gl.bindBuffer(gl.ARRAY_BUFFER,p.p);gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,p.n);gl.enableVertexAttribArray(normal);gl.vertexAttribPointer(normal,3,gl.FLOAT,false,0,0);gl.uniform1i(locations.uMasked,!!p.texture);if(p.texture){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,p.texture);gl.uniform1i(locations.uMask,0);gl.bindBuffer(gl.ARRAY_BUFFER,p.t);gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);}else{gl.disableVertexAttribArray(uv);gl.vertexAttrib2f(uv,0,0);}gl.uniform3fv(locations.uColor,p.color);gl.uniform3fv(locations.uMaterial,p.material);
  if(p.c){
   gl.bindBuffer(gl.ARRAY_BUFFER,p.c);gl.enableVertexAttribArray(color);
   gl.vertexAttribPointer(color,4,gl.UNSIGNED_BYTE,true,0,0);
  }else{gl.disableVertexAttribArray(color);gl.vertexAttrib4f(color,1,1,1,1);}
  if(p.i){
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,p.i);
   gl.drawElements(gl.TRIANGLES,p.indices.length,gl.UNSIGNED_SHORT,0);
  }else gl.drawArrays(gl.TRIANGLES,0,p.positions.length/3);
 }draws++;canvas.dataset.draws=String(draws);}
 const schedule=()=>{if(!disposed&&!frame)frame=requestAnimationFrame(draw);};
 const down=e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.dataset.dragging='true';canvas.focus({preventScroll:true});};
 const move=e=>{if(!drag||e.pointerId!==drag.id)return;yaw+=(e.clientX-drag.x)*.012;pitch=Math.max(-.6,Math.min(.8,pitch+(e.clientY-drag.y)*.008));drag.x=e.clientX;drag.y=e.clientY;schedule();};
 const up=e=>{if(drag?.id!==e.pointerId)return;drag=null;delete canvas.dataset.dragging;};
 const key=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){yaw=startYaw;pitch=startPitch;}else{yaw+=e.key==='ArrowRight'?.14:e.key==='ArrowLeft'?-.14:0;pitch=Math.max(-.6,Math.min(.8,pitch+(e.key==='ArrowDown'?.1:e.key==='ArrowUp'?-.1:0)));}schedule();};
 const lost=e=>{e.preventDefault();if(!disposed)onError();};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('keydown',key);canvas.addEventListener('webglcontextlost',lost);const observer=new ResizeObserver(schedule);observer.observe(canvas);draw();
 return{draw,reset(){yaw=startYaw;pitch=startPitch;schedule();},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('keydown',key);canvas.removeEventListener('webglcontextlost',lost);for(const p of parts){gl.deleteBuffer(p.p);gl.deleteBuffer(p.n);if(p.t)gl.deleteBuffer(p.t);if(p.c)gl.deleteBuffer(p.c);if(p.i)gl.deleteBuffer(p.i);if(p.texture)gl.deleteTexture(p.texture);}gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext();}};
}
