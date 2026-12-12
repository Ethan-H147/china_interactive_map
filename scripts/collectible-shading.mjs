// Weld only identical corners, preserving material boundaries, texture seams and
// hard edges. The viewer can use 16-bit element buffers even on WebGL 1.
export function indexSurface(part){
 const vertices=new Map(),p=[],n=[],uv=part.uv?[]:null,indices=[];
 for(let i=0;i<part.p.length;i+=3){
  const j=i/3*2,position=part.p.slice(i,i+3).map(Math.fround),normal=part.n.slice(i,i+3).map(Math.fround);
  const key=position+'|'+normal+(uv?'|'+part.uv[j]+','+part.uv[j+1]:'');
  let index=vertices.get(key);
  if(index===undefined){
   index=vertices.size;vertices.set(key,index);
   p.push(...position);n.push(...normal);
   if(uv)uv.push(part.uv[j],part.uv[j+1]);
  }
  indices.push(index);
 }
 if(vertices.size>65535)throw Error('Split the material into smaller primitives');
 return {p,n,uv,indices};
}

// Bake diffuse sky visibility in object space. Project the triangles into a
// series of orthographic depth maps distributed over the upper hemisphere.
// This gives recesses, foliage and the ground soft shadows as the model turns,
// with no shadow maps or extra passes at runtime.
export function shadeMiniature(parts){
 const size=896,samples=48,depth=new Float32Array(size*size);
 const surfaces=Object.values(parts);
 for(const part of surfaces){
  part.xyDepth=new Float32Array(part.p.length);
  part.shadow=new Float32Array(part.p.length/3);
 }
 for(let k=0;k<samples;k++){
  depth.fill(-Infinity);
  const azimuth=k*2.39996323,c=Math.cos(azimuth),s=Math.sin(azimuth);
  const y=(k+.5)/samples,r=Math.sqrt(1-y*y),scale=size/4.5;
  for(const {p,indices,xyDepth:q} of surfaces){
   for(let i=0;i<p.length;i+=3){
    const along=p[i]*s+p[i+2]*c;
    q[i]=size/2+(p[i]*c-p[i+2]*s)*scale;
    q[i+1]=size/2+(p[i+1]*r-along*y)*scale;
    q[i+2]=(p[i+1]*y+along*r)*scale;
   }
   for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,d=indices[i+2]*3;
    const x0=q[a],y0=q[a+1],z0=q[a+2],ux=q[b]-x0,uy=q[b+1]-y0,vx=q[d]-x0,vy=q[d+1]-y0;
    const det=ux*vy-uy*vx;
    if(Math.abs(det)<1e-5)continue;
    const left=Math.max(0,Math.ceil(Math.min(x0,q[b],q[d]))),right=Math.min(size-1,Math.floor(Math.max(x0,q[b],q[d])));
    const top=Math.max(0,Math.ceil(Math.min(y0,q[b+1],q[d+1]))),bottom=Math.min(size-1,Math.floor(Math.max(y0,q[b+1],q[d+1])));
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
     const u=((col-x0)*vy-(row-y0)*vx)/det,v=((row-y0)*ux-(col-x0)*uy)/det;
     if(u<0||v<0||u+v>1)continue;
     const pixel=row*size+col;
     depth[pixel]=Math.max(depth[pixel],z0+u*(q[b+2]-z0)+v*(q[d+2]-z0));
    }
   }
  }
  for(const {xyDepth:q,shadow} of surfaces){
   for(let i=0;i<q.length;i+=3){
    const dz=depth[Math.round(q[i+1])*size+Math.round(q[i])]-q[i+2];
    if(dz>1.5)shadow[i/3]+=1/(1+dz*.005);
   }
  }
 }
 for(const part of surfaces){
  // Linear RGB, with a floor for reflected light in deep cavities.
  part.colors=new Uint8Array(part.shadow.length*4);
  part.shadow.forEach((value,i)=>{
   const light=Math.round(255*Math.max(.19,1-value/samples));
   part.colors.set([light,light,light,255],4*i);
  });
  delete part.xyDepth;delete part.shadow;
 }
}
