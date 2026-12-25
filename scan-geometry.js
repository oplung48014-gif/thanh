/* Scan PDF: local document edge detection and perspective rectification.
   No dependencies, network access, storage, or user image uploads. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScanGeometry = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const full = () => [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
  const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function area(p){let s=0; for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a.x*b.y-a.y*b.x;}return s/2;}
  function valid(q, minArea=.002) {
    if (!q || q.length!==4 || q.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)) return false;
    return area(q)>minArea && q.every((p,i)=>cross(p,q[(i+1)%4],q[(i+2)%4])>1e-5 && dist(p,q[(i+1)%4])>.014);
  }
  function hull(points){
    points.sort((a,b)=>a.x-b.x||a.y-b.y);
    const L=[],R=[];
    for(const p of points){while(L.length>1&&cross(L[L.length-2],L[L.length-1],p)<=0)L.pop();L.push(p);}
    for(let i=points.length-1;i>=0;i--){const p=points[i];while(R.length>1&&cross(R[R.length-2],R[R.length-1],p)<=0)R.pop();R.push(p);}
    L.pop(); R.pop();return L.concat(R);
  }
  function cornersFromHull(h){
    if(h.length<4)return null;
    const q=h.slice();
    // Reduce convex outline to four corners by lowest local triangle loss.
    while(q.length>4){let k=0,best=Infinity;for(let i=0;i<q.length;i++){
      const v=Math.abs(cross(q[(i+q.length-1)%q.length],q[i],q[(i+1)%q.length]));
      if(v<best){best=v;k=i;}
    }q.splice(k,1);}
    if(area(q)<0)q.reverse();
    // Start at top-left along the clockwise outline. Avoid reordering into
    // crossed edges on strong perspective.
    let start=0;for(let i=1;i<4;i++){if(q[i].x+q[i].y<q[start].x+q[start].y)start=i;}
    return q.slice(start).concat(q.slice(0,start));
  }
  function grayOf(data,w,h){
    const g=new Uint8Array(w*h),hist=new Uint32Array(256);
    for(let i=0;i<g.length;i++){
      const j=i*4,alpha=data[j+3]/255;
      g[i]=Math.round((data[j]*.299+data[j+1]*.587+data[j+2]*.114)*alpha+255*(1-alpha));hist[g[i]]++;
    }
    return {g,hist};
  }
  function percentile(hist,n,p){
    let a=0;for(let i=0;i<hist.length;i++){a+=hist[i];if(a>=n*p)return i;}return hist.length-1;
  }
  function otsu(hist,n){
    let total=0;for(let i=0;i<256;i++)total+=i*hist[i];
    let before=0,count=0,best=-1,th=127;
    for(let i=0;i<255;i++){
      count+=hist[i];if(!count||count===n)continue;before+=i*hist[i];
      const d=before/count-(total-before)/(n-count),v=count*(n-count)*d*d;
      if(v>best){best=v;th=i;}
    }return th;
  }
  function sample(g,w,h,x,y){return g[clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1)];}
  function sideEvidence(g,w,h,q) {
    const cx=q.reduce((v,p)=>v+p.x,0)/4,cy=q.reduce((v,p)=>v+p.y,0)/4;
    const pad=Math.max(2.5,Math.min(w,h)*.009);
    return q.map((a,i)=>{
      const b=q[(i+1)%4],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);
      let nx=-dy/l,ny=dx/l;
      if((cx-(a.x+b.x)/2)*nx+(cy-(a.y+b.y)/2)*ny<0){nx=-nx;ny=-ny;}
      let strong=0, sum=0,n=0;
      for(let j=2;j<19;j++){
        const t=j/20,x=a.x+dx*t,y=a.y+dy*t;
        // Allow slight localization error from downsample/contour fitting.
        let strongest=0;
        for(const off of [-pad*.65,0,pad*.65]){
          const x0=x+nx*off,y0=y+ny*off;
          const v=sample(g,w,h,x0+nx*pad,y0+ny*pad)-sample(g,w,h,x0-nx*pad,y0-ny*pad);
          strongest=Math.max(strongest,v);
        }
        if(strongest>10)strong++;sum+=strongest;n++;
      }
      return {mean:sum/n,fraction:strong/n};
    });
  }
  function scoreQuad(q,hullArea,componentSize,w,h,g,kind){
    if(!q)return null;
    const qa=area(q),ratio=qa/(w*h),hq=qa/Math.max(1,hullArea);
    if(ratio<.09||ratio>.94||hq<.77||hq>1.001)return null;
    const qs=q.map(p=>({x:p.x/(w-1),y:p.y/(h-1)}));
    if(!valid(qs,.08))return null;
    const sides=q.map((p,i)=>dist(p,q[(i+1)%4]));
    if(Math.min(...sides)<Math.min(w,h)*.15||Math.max(...sides)/Math.min(...sides)>6)return null;
    for(let i=0;i<4;i++){
      const a=q[(i+3)%4],b=q[i],c=q[(i+1)%4];
      const cosine=((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(dist(a,b)*dist(c,b));
      if(Math.abs(cosine)>.91)return null;
    }
    let touched=0;for(const [axis,k] of [['x',0],['x',w-1],['y',0],['y',h-1]]){
      if(q.some(p=>Math.abs(p[axis]-k)<Math.max(2,Math.min(w,h)*.005)))touched++;
    }
    if(touched>=2)return null; // Most likely background/frame, prefer manual.
    const support=sideEvidence(g,w,h,q);
    // All four sides must provide enough signed local edge evidence. Avoid
    // guessing on low-contrast or partially out-of-frame images.
    const good=support.filter(s=>s.mean>=14 && s.fraction>.44).length;
    const average=support.reduce((a,s)=>a+s.mean,0)/4;
    if(good<3 || support.some(s=>s.mean<4||s.fraction<.18) || average<19) return null;
    if(kind==='bright' && componentSize/qa<.47)return null;
    const confidence=clamp(.4*(good/4)+.3*Math.min(1,average/55)+.15*hq+.15*ratio,0,1);
    const rank=confidence+.2*ratio+.05*hq;
    return {corners:qs,confidence,rank,source:kind};
  }
  function components(mask,w,h,kind,g) {
    const n=w*h,queue=new Int32Array(n),seen=new Uint8Array(n),res=[];
    const min=kind==='bright' ? n*.04 : Math.max(24,Math.min(w,h)*.38);
    for(let s=0;s<n;s++){
      if(seen[s]||!mask[s])continue;
      let start=0,end=0,pts=[],minX=w,maxX=0,minY=h,maxY=0;
      queue[end++]=s;seen[s]=1;
      while(start<end){
        const v=queue[start++],x=v%w,y=(v/w)|0;
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
        let boundary=false;
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          if(!dx&&!dy)continue;
          const xx=x+dx,yy=y+dy;
          if(xx<0||xx>=w||yy<0||yy>=h){boundary=true;continue;}
          const i=yy*w+xx;
          if(!mask[i]){boundary=true;continue;}
          if(!seen[i]){seen[i]=1;queue[end++]=i;}
        }
        if(boundary)pts.push({x,y});
      }
      if(end<min||((maxX-minX)*(maxY-minY))<n*.09||pts.length<4)continue;
      const hpoly=hull(pts),ha=area(hpoly);
      if(ha<=0)continue;
      const score=scoreQuad(cornersFromHull(hpoly),ha,end,w,h,g,kind);
      if(score)res.push(score);
    }
    return res;
  }
  function detectFromPixels(data,w,h){
    if(w<20||h<20)return null;
    const n=w*h,{g,hist}=grayOf(data,w,h);
    const p05=percentile(hist,n,.05),p95=percentile(hist,n,.95);
    if(p95-p05<25)return null;
    const th=otsu(hist,n);
    const levels=[th,th+10,th-12,percentile(hist,n,.48),percentile(hist,n,.70),p05+(p95-p05)*.65]
      .map(x=>clamp(Math.round(x),15,250)).filter((v,i,a)=>a.indexOf(v)===i);
    const all=[];
    for(const level of levels){
      const mask=new Uint8Array(n);
      for(let i=0;i<n;i++)mask[i]=g[i]>level?1:0;
      all.push(...components(mask,w,h,'bright',g));
    }
    // If thresholding misses a shaded paper, inspect connected strong edges.
    const edge=new Uint16Array(n),eh=new Uint32Array(2041);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=y*w+x;
      const gx=g[i-w+1]+2*g[i+1]+g[i+w+1]-g[i-w-1]-2*g[i-1]-g[i+w-1];
      const gy=g[i+w-1]+2*g[i+w]+g[i+w+1]-g[i-w-1]-2*g[i-w]-g[i-w+1];
      const v=Math.abs(gx)+Math.abs(gy);edge[i]=v;eh[v]++;
    }
    const eth=Math.max(58,percentile(eh,(w-2)*(h-2),.88));
    let edgeMask=new Uint8Array(n);
    for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
      const i=y*w+x;if(edge[i]<=eth)continue;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)edgeMask[(y+dy)*w+x+dx]=1;
    }
    all.push(...components(edgeMask,w,h,'edge',g));
    all.sort((a,b)=>b.rank-a.rank);
    const best=all[0];
    return best && best.confidence>=.62 ? {corners:best.corners,confidence:best.confidence,source:best.source} : null;
  }
  function selectDimensions(q,sw,sh,format,orientation,maxEdge=2400){
    // Infer paper's orientation from the average length of opposite sides.
    const p=q.map(v=>({x:v.x*(sw-1),y:v.y*(sh-1)}));
    const horizontal=dist(p[0],p[1])+dist(p[2],p[3]),vertical=dist(p[1],p[2])+dist(p[3],p[0]);
    const land=orientation==='landscape'||(orientation!=='portrait'&&horizontal>vertical);
    const ratio=format==='letter'?279.4/215.9:297/210;
    // Respect output quality without needlessly growing very small images.
    const long=Math.max(2,Math.min(maxEdge,Math.round(Math.max(horizontal,vertical)/2)));
    const short=Math.max(2,Math.round(long/ratio));
    return land?[long,short]:[short,long];
  }
  function homography(q){
    const [p0,p1,p2,p3]=q;
    const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x,
      dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
    const denominator=dx1*dy2-dx2*dy1;
    let g=0,h=0;
    if(Math.abs(dx3)+Math.abs(dy3)>1e-9){
      if(Math.abs(denominator)<1e-12)throw new Error('Khung ảnh không hợp lệ.');
      g=(dx3*dy2-dx2*dy3)/denominator;h=(dx1*dy3-dx3*dy1)/denominator;
    }
    const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+h*p3.x,c=p0.x;
    const d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+h*p3.y,f=p0.y;
    if([1,1+g,1+h,1+g+h].some(v=>v<.015))throw new Error('Khung phối cảnh quá méo.');
    return [a,b,c,d,e,f,g,h];
  }
  function project(h,u,v) {const k=h[6]*u+h[7]*v+1;return {x:(h[0]*u+h[1]*v+h[2])/k,y:(h[3]*u+h[4]*v+h[5])/k};}
  function warpPixels(source,q,dw,dh){
    if(!valid(q)||dw<2||dh<2||dw*dh>6400000)throw new Error('Khung hoặc độ phân giải không hợp lệ.');
    const H=homography(q),{data,width:sw,height:sh}=source,dest=new Uint8ClampedArray(dw*dh*4);
    const sxmax=sw-1,symax=sh-1;
    for(let y=0;y<dh;y++){
      const v=y/(dh-1), ax=H[1]*v+H[2],ay=H[4]*v+H[5],base=H[7]*v+1;
      for(let x=0;x<dw;x++){
        const u=x/(dw-1),z=H[6]*u+base;
        const sx=clamp((H[0]*u+ax)/z*sxmax,0,sxmax),sy=clamp((H[3]*u+ay)/z*symax,0,symax);
        const ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy,rx=Math.min(ix+1,sxmax),ry=Math.min(iy+1,symax);
        const i0=(iy*sw+ix)*4,i1=(iy*sw+rx)*4,i2=(ry*sw+ix)*4,i3=(ry*sw+rx)*4,o=(y*dw+x)*4;
        for(let k=0;k<3;k++){
          dest[o+k]=Math.round((data[i0+k]*(1-fx)+data[i1+k]*fx)*(1-fy)+(data[i2+k]*(1-fx)+data[i3+k]*fx)*fy);
        }
        dest[o+3]=255;
      }
    }
    return dest;
  }
  function drawSource(img,maxEdge){
    const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
    if(!sw||!sh)throw new Error('Không đọc được kích thước ảnh.');
    const scale=Math.min(1,maxEdge/Math.max(sw,sh)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(sw*scale));c.height=Math.max(1,Math.round(sh*scale));
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
    return {canvas:c,ctx};
  }
  function detect(img){
    const {canvas:c,ctx}=drawSource(img,640);
    return detectFromPixels(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height);
  }
  function rectify(img,q,format,orientation,maxEdge=2400){
    const {canvas:c,ctx}=drawSource(img,Math.min(3000,Math.max(640,maxEdge*1.25)));
    const [w,h]=selectDimensions(q,c.width,c.height,format,orientation,maxEdge);
    const data=warpPixels(ctx.getImageData(0,0,c.width,c.height),q,w,h);
    const out=document.createElement('canvas');out.width=w;out.height=h;
    out.getContext('2d').putImageData(new ImageData(data,w,h),0,0);
    c.width=c.height=1;
    return out;
  }
  return {full,valid,detectFromPixels,selectDimensions,homography,project,warpPixels,detect,rectify};
});
