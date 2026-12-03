// Voxel art, built in code with three.js (r128, loaded as a global script).
// Engine, palette and gear models come from the approved armory proof of concept.
/* global THREE */

const C={SKIN:0xc8976f,SKIN_D:0xa47458,BLUSH:0xc27a6c,EYE:0x2b2431,HAIR:0x4a3326,LINEN:0x9b8e77,LINEN_D:0x7b705e,PANTS:0x4d4855,
  IRON:0x8d929b,IRON_D:0x62666f,CHAIN:0x74777f,STEEL:0xc3c7cd,FULLER:0xa0a5ad,BRASS:0xc49c58,LEATHER:0x7b5b41,LEATHER_D:0x573f2e,
  WOOD:0x6f5139,WOOD_D:0x523a28,BONE:0xd8cdb3,FUR:0xb5a487,CAPE:0x6e3a3c,TRIM_L:0xb59b70,FEATHER:0xc8b58e,STONE_GEM:0x8c8378,SASH:0xb89a62};
const GLOW=0xffb655;
const TIERS=[{c:0x7fae6a},{c:0x6a98cc},{c:0xa27fd0},{c:0xe8a24c}];
const shade=(h,f)=>{const r=Math.min(255,Math.round((h>>16&255)*f)),g=Math.min(255,Math.round((h>>8&255)*f)),b=Math.min(255,Math.round((h&255)*f));return (r<<16)|(g<<8)|b;};
const key=(x,y,z)=>x+','+y+','+z;
function hash(x,y,z){let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(z|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function V(){const m=new Map();m.halos=[];return m;}
function kit(m,P){
  P=P||{M:0,D:0,t:0};
  const S=(x,y,z,c,tag='gear')=>m.set(key(x,y,z),{c,tag});
  const F=(x,y,z,c,tag='gear')=>{const k=key(x,y,z),v=m.get(k);if(!v||v.tag==='hair')m.set(k,{c,tag});};
  const G=(x,y,z,c=GLOW)=>m.set(key(x,y,z),{c,tag:'glow',g:1});
  const B=(x0,x1,y0,y1,z0,z1,c,mode,tag)=>{const f=mode==='F'?F:S;for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)f(x,y,z,c,tag);};
  const BX=(sx,a,b,y0,y1,z0,z1,c,mode,tag)=>{const x0=sx>0?a:-b,x1=sx>0?b:-a;B(x0,x1,y0,y1,z0,z1,c,mode,tag);};
  const each=fn=>{for(const [k,v] of m){const p=k.split(',');fn(+p[0],+p[1],+p[2],v,k);}};
  const paint=(pred,c)=>each((x,y,z,v)=>{if(!v.g&&pred(x,y,z,v))v.c=typeof c==='function'?c(x,y,z,v):c;});
  const del=pred=>each((x,y,z,v,k)=>{if(pred(x,y,z,v))m.delete(k);});
  const halo=(x,y,z,size=6,c=GLOW)=>m.halos.push({x,y,z,size,c});
  const gem=(x,y,z)=>{if(P.t>=3){G(x,y,z);halo(x,y,z,7);}else if(P.t>=1)S(x,y,z,TIERS[P.t].c);};
  return {S,F,G,B,BX,paint,del,halo,gem,M:P.M,D:P.D,t:P.t};
}
const ITEMS={
 head:[
  {id:'helm',name:'Iron Helm',stat:'STR',base:C.IRON,fn(k){const {S,F,B,BX,paint,del,gem,G,halo,M,D,t}=k;
    B(-5,5,19,22,-4,4,M,'F');
    for(const sx of [-1,1])BX(sx,5,5,14,18,-4,2,M,'F');
    B(-4,4,14,18,-4,-4,M,'F');
    for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++)if(!(Math.abs(x)===4&&Math.abs(z)===3))F(x,23,z,M);
    for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)if(!(Math.abs(x)===2&&Math.abs(z)===2))F(x,24,z,M);
    for(const sx of [-1,1])for(const sz of [-1,1])del((x,y,z,v)=>v.tag==='gear'&&x===5*sx&&y===22&&z===4*sz);
    for(let x=-4;x<=4;x++)S(x,19,4,D);
    for(let y=16;y<=18;y++)S(0,y,4,D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&y===19&&(Math.abs(x)===5||Math.abs(z)===4),C.BRASS);gem(0,21,5);}
    if(t>=2){const pts=[[6,20,0],[6,21,0],[6,20,-1],[6,21,-1],[7,21,0],[7,22,0],[8,22,-1],[8,23,-1],[8,24,-1],[9,25,-2]];
      for(const sx of [-1,1])for(const p of pts)S(p[0]*sx,p[1],p[2],C.BONE);
      for(let z=-2;z<=2;z++)F(0,25,z,D);}
    if(t>=3){for(const sx of [-1,1]){G(9*sx,25,-2);G(9*sx,26,-2);halo(9*sx,25.5,-2,5);}}
  }},
  {id:'hood',name:'Ranger Hood',stat:'AGI',base:0x58664a,fn(k){const {S,F,B,paint,gem,G,halo,M,D,t}=k;
    for(let x=-5;x<=5;x++)for(let y=14;y<=22;y++)for(let z=-4;z<=4;z++){
      if(z===4&&Math.abs(x)<=4&&y<=20)continue;
      if(y===22&&Math.abs(x)===5&&Math.abs(z)===4)continue;
      F(x,y,z,M);}
    for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++)if(!(Math.abs(x)===4&&Math.abs(z)===3))F(x,23,z,M);
    for(const p of [[0,22,-5],[-1,22,-5],[1,22,-5],[0,21,-5],[0,20,-6],[0,19,-6],[0,18,-6]])F(p[0],p[1],p[2],D);
    B(-5,5,12,13,-3,3,M,'F');B(-4,4,11,11,3,3,M,'F');
    paint((x,y,z,v)=>v.tag==='head'&&z===3&&y>=19,C.SKIN_D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&z===4&&y>=14&&(Math.abs(x)===5||y>=21),C.TRIM_L);gem(0,12,4);}
    if(t>=2){for(const p of [[6,20,-1],[6,21,-1],[7,21,-1],[7,22,-2],[7,23,-2],[8,24,-3],[8,25,-3]])S(p[0],p[1],p[2],C.FEATHER);
      B(-4,4,5,11,-3,-3,M,'F');paint((x,y,z,v)=>v.tag==='gear'&&z===-3&&y===5,D);}
    if(t>=3){for(let x=-1;x<=1;x++)G(x,22,4);halo(0,22,4.5,7);G(8,25,-3);G(8,26,-3);halo(8,25.5,-3,5);}
  }},
  {id:'circlet',name:"Seer's Circlet",stat:'SPI',base:0xa9adb6,fn(k){const {S,F,G,halo,gem,M,D,t}=k;
    for(let x=-5;x<=5;x++)for(let z=-4;z<=4;z++)if((Math.abs(x)===5&&Math.abs(z)<=3)||(Math.abs(z)===4&&Math.abs(x)<=4))F(x,19,z,M);
    for(let x=-1;x<=1;x++)S(x,20,4,M);
    if(t===0)S(0,20,5,C.STONE_GEM);else gem(0,20,5);
    if(t>=1){for(const sx of [-1,1])gem(5*sx,19,0);}
    if(t>=2){S(0,21,4,M);S(0,22,4,M);for(const sx of [-1,1]){S(2*sx,20,4,M);S(2*sx,21,4,M);S(4*sx,20,4,M);S(5*sx,18,0,D);S(5*sx,17,0,D);}}
    if(t>=3){for(let i=0;i<32;i++){const a=i/32*Math.PI*2;G(Math.round(Math.cos(a)*4.6),26,Math.round(Math.sin(a)*4.6));}halo(0,26,0,18,0xffc779);}
  }}],
 body:[
  {id:'jerkin',name:'Padded Jerkin',stat:'AGI',base:C.LEATHER,fn(k){const {S,F,B,BX,paint,gem,G,halo,M,D,t}=k;
    paint((x,y,z,v)=>v.tag==='torso',(x,y)=>((Math.abs(x)+y)%3===0)?D:M);
    paint((x,y,z,v)=>v.tag==='arm'&&y>=11,M);
    paint((x,y,z,v)=>v.tag==='torso'&&x===0&&z===2&&y>=10&&y<=12,C.LINEN_D);
    paint((x,y,z,v)=>v.tag==='torso'&&y===13&&z===2&&Math.abs(x)<=1,C.LINEN);
    if(t>=1){for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++)if((Math.abs(x)===4||Math.abs(z)===3)&&!(Math.abs(x)===4&&Math.abs(z)===3))F(x,7,z,C.LEATHER_D);
      S(0,7,3,C.BRASS);gem(0,7,4);B(2,3,5,6,3,3,C.LEATHER_D,'F');}
    if(t>=2){B(-5,5,13,14,-3,3,C.FUR,'F');for(const sx of [-1,1])BX(sx,5,7,12,14,-2,2,C.FUR,'F');}
    if(t>=3){for(const p of [[0,12],[-1,11],[1,11],[0,10]])G(p[0],p[1],3);halo(0,11,3,9);}
  }},
  {id:'cuirass',name:'Plate Cuirass',stat:'STR',base:C.IRON,fn(k){const {S,F,B,BX,paint,gem,G,halo,M,D,t}=k;
    paint((x,y,z,v)=>v.tag==='torso',M);paint((x,y,z,v)=>v.tag==='arm',C.CHAIN);
    B(-3,3,9,13,3,3,M,'F');B(-3,3,9,13,-3,-3,M,'F');
    for(let x=-3;x<=3;x++)S(x,9,3,D);
    B(-4,4,14,14,-3,3,M,'F');
    for(let y=5;y<=6;y++)for(let x=-4;x<=4;x++)for(let z=-2;z<=2;z++)if(Math.abs(x)===4||Math.abs(z)===2)F(x,y,z,(x%2===0)?M:D);
    for(const sx of [-1,1]){BX(sx,5,7,12,13,-2,2,M,'F');BX(sx,4,7,14,14,-2,2,M,'F');}
    paint((x,y,z,v)=>v.tag==='gear'&&y===12&&Math.abs(x)>=5,D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&y===12&&Math.abs(x)>=5,C.BRASS);paint((x,y,z,v)=>v.tag==='gear'&&x===0&&z===3&&y>=9,C.BRASS);gem(0,12,4);}
    if(t>=2){for(const sx of [-1,1]){S(6*sx,15,0,C.IRON_D);S(6*sx,16,0,C.IRON_D);S(6*sx,17,0,C.IRON_D);S(7*sx,15,-1,C.IRON_D);S(7*sx,16,-1,C.IRON_D);}
      B(-4,4,4,13,-4,-4,C.CAPE,'F');paint((x,y,z,v)=>v.tag==='gear'&&z===-4&&y===4,C.BRASS);}
    if(t>=3){for(const sx of [-1,1]){G(6*sx,17,0);G(6*sx,18,0);halo(6*sx,17.5,0,5);}}
  }},
  {id:'robe',name:"Wanderer's Robe",stat:'INT',base:0x4a4e74,fn(k){const {S,F,B,BX,paint,gem,G,halo,M,D,t}=k;
    paint((x,y,z,v)=>v.tag==='torso'||v.tag==='arm',M);
    for(const sx of [-1,1])BX(sx,5,7,9,9,-2,2,M,'F');
    for(let y=2;y<=6;y++){const w=y<=3?5:4,d=y<=4?3:2;for(let x=-w;x<=w;x++)for(let z=-d;z<=d;z++){if(Math.abs(x)===w&&Math.abs(z)===d&&y<=3)continue;S(x,y,z,M);}}
    for(let y=2;y<=6;y++)S(0,y,y<=4?3:2,D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&y===2,C.SASH);
      for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++)if((Math.abs(x)===4||Math.abs(z)===3)&&!(Math.abs(x)===4&&Math.abs(z)===3))F(x,7,z,C.SASH);gem(0,7,4);}
    if(t>=2){B(-4,4,13,16,-4,-4,M,'F');for(const sx of [-1,1])BX(sx,5,5,13,16,-3,-1,M,'F');B(-5,5,13,13,-3,3,D,'F');}
    if(t>=3){for(const x of [-4,-2,2,4]){G(x,3,3);}halo(-3,3,3,6);halo(3,3,3,6);}
  }}],
 hands:[
  {id:'wraps',name:'Cloth Wraps',stat:'AGI',base:0xa89a80,fn(k){const {S,BX,paint,G,halo,M,D,t}=k;
    paint((x,y,z,v)=>v.tag==='hand',(x,y)=>y%2?M:D);
    paint((x,y,z,v)=>v.tag==='arm'&&y<=10,(x,y)=>y===10?D:M);
    if(t>=1)for(const sx of [-1,1])BX(sx,5,7,9,9,-2,2,C.BRASS,'F');
    if(t>=2)for(const sx of [-1,1])for(const x of [5,6,7])S(x*sx,7,2,C.IRON_D);
    if(t>=3)for(const sx of [-1,1]){for(const x of [5,6,7])G(x*sx,7,2);halo(6*sx,7,2.3,7);}
  }},
  {id:'gauntlets',name:'Iron Gauntlets',stat:'STR',base:C.IRON,fn(k){const {S,BX,paint,gem,G,halo,M,D,t}=k;
    paint((x,y,z,v)=>v.tag==='hand',(x,y,z)=>(z===1&&y===6)?D:M);
    for(const sx of [-1,1])BX(sx,5,8,9,10,-2,2,M,'F');
    paint((x,y,z,v)=>v.tag==='gear'&&y===10&&Math.abs(x)>=5&&Math.abs(x)<=8,D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&y===9&&Math.abs(x)>=5&&Math.abs(x)<=8,C.BRASS);for(const sx of [-1,1])gem(6*sx,10,3);}
    if(t>=2)for(const sx of [-1,1]){S(9*sx,10,0,C.IRON_D);S(10*sx,10,0,C.IRON_D);S(9*sx,9,-1,C.IRON_D);S(6*sx,7,2,C.IRON_D);}
    if(t>=3)for(const sx of [-1,1]){G(11*sx,10,0);halo(11*sx,10,0,5);}
  }},
  {id:'bracers',name:'Mage Bracers',stat:'SPI',base:C.LEATHER,fn(k){const {S,BX,paint,gem,G,halo,M,D,t}=k;
    for(const sx of [-1,1])BX(sx,4,7,9,11,-2,2,M,'F');
    paint((x,y,z,v)=>v.tag==='gear'&&(y===9||y===11)&&Math.abs(x)>=4&&Math.abs(x)<=7,D);
    if(t>=1)for(const sx of [-1,1])gem(6*sx,10,3);
    if(t>=2)for(const sx of [-1,1])for(const p of [[8,10,-1],[8,11,-1],[8,11,-2],[8,12,-2],[9,12,-2],[9,13,-3]])S(p[0]*sx,p[1],p[2],D);
    if(t>=3)for(const sx of [-1,1]){G(9*sx,13,-3);G(9*sx,14,-3);halo(9*sx,13.5,-3,5);}
  }}],
 feet:[
  {id:'boots',name:'Leather Boots',stat:'AGI',base:C.LEATHER,fn(k){const {S,BX,paint,del,G,halo,M,D,t}=k;
    del((x,y,z,v)=>v.tag==='feet');
    for(const sx of [-1,1]){BX(sx,1,3,0,3,-2,2,M);BX(sx,1,3,0,1,3,3,M);}
    paint((x,y,z,v)=>v.tag==='gear'&&y===0,D);
    for(const sx of [-1,1])BX(sx,1,4,4,t>=2?5:4,-2,2,t>=2?C.FUR:D,'F');
    if(t>=1)for(const sx of [-1,1])S(2*sx,2,3,C.BRASS);
    if(t>=2)for(const sx of [-1,1])S(2*sx,1,-3,C.IRON);
    if(t>=3)for(const sx of [-1,1]){for(const p of [[4,3,-1],[5,3,-2],[5,4,-2],[6,4,-3],[6,5,-3]])G(p[0]*sx,p[1],p[2]);halo(5*sx,4,-2,6);}
  }},
  {id:'sabatons',name:'Plate Sabatons',stat:'STA',base:C.IRON,fn(k){const {S,BX,paint,del,gem,G,halo,M,D,t}=k;
    del((x,y,z,v)=>v.tag==='feet');
    for(const sx of [-1,1]){BX(sx,1,3,0,4,-2,2,M);BX(sx,1,3,0,1,3,3,M);S(2*sx,0,4,M);BX(sx,1,3,5,6,2,2,M,'F');}
    paint((x,y,z,v)=>v.tag==='gear'&&y<=4&&(y===1||y===3),D);
    if(t>=1){paint((x,y,z,v)=>v.tag==='gear'&&y===5&&z===2,C.BRASS);for(const sx of [-1,1]){S(2*sx,0,4,C.BRASS);gem(2*sx,5,3);}}
    if(t>=2)for(const sx of [-1,1]){S(2*sx,6,3,C.IRON_D);S(2*sx,7,3,C.IRON_D);for(const p of [[4,2,-1],[4,3,-1],[4,3,-2],[5,4,-2]])S(p[0]*sx,p[1],p[2],C.IRON_D);}
    if(t>=3)for(const sx of [-1,1]){G(5*sx,5,-2);halo(5*sx,5,-2,4);}
  }}],
 weapon:[
  {id:'sword',name:'Longsword',stat:'STR',base:C.IRON_D,fn(k){const {S,B,paint,gem,G,halo,M,t}=k;
    B(0,0,-2,1,0,0,C.LEATHER_D);S(0,-3,0,t>=1?C.BRASS:M);
    B(-2,2,2,2,0,0,M);B(-1,1,2,2,-1,1,M);
    const top=t>=2?18:15;B(-1,1,3,top,0,0,C.STEEL);S(0,top+1,0,C.STEEL);
    paint((x,y)=>x===0&&y>=3&&y<=top-2,C.FULLER);
    if(t>=1){for(const sx of [-1,1]){S(3*sx,2,0,C.BRASS);S(3*sx,3,0,C.BRASS);}gem(0,2,1);gem(0,2,-1);}
    if(t>=2){for(const y of [6,10,14])for(const sx of [-1,1])S(2*sx,y,0,C.STEEL);for(const sx of [-1,1]){S(4*sx,3,0,M);S(4*sx,4,0,M);}}
    if(t>=3){for(let y=4;y<=top-1;y++)G(0,y,0);for(const y of [6,11,16])halo(0,y,0,6);}
  }},
  {id:'axe',name:'Bearded Axe',stat:'STA',base:C.IRON,fn(k){const {S,B,gem,G,halo,M,D,t}=k;
    B(0,0,-4,13,0,0,C.WOOD);B(0,0,-2,1,0,0,C.LEATHER_D);S(0,-5,0,C.IRON_D);
    B(-1,1,10,13,-1,1,D);
    const blade=sz=>{B(0,0,10,13,2*sz,3*sz,M);for(let y=9;y<=14;y++)S(0,y,4*sz,M);for(let y=8;y<=15;y++)S(0,y,5*sz,C.STEEL);};
    const blade2=()=>{B(0,0,10,13,-3,-2,M);for(let y=9;y<=14;y++)S(0,y,-4,M);for(let y=8;y<=15;y++)S(0,y,-5,C.STEEL);};
    blade(1);
    if(t<2){S(0,11,-2,M);S(0,12,-2,M);}
    if(t>=1){for(const y of [2,8])for(const p of [[1,0],[-1,0],[0,1],[0,-1]])S(p[0],y,p[1],C.BRASS);S(0,14,0,C.BRASS);gem(1,11,3);gem(-1,11,3);}
    if(t>=2){blade2();S(0,15,0,C.STEEL);S(0,16,0,C.STEEL);}
    if(t>=3){for(let y=8;y<=15;y++){G(0,y,5);G(0,y,-5);}halo(0,11.5,5,7);halo(0,11.5,-5,7);}
  }},
  {id:'staff',name:'Oak Staff',stat:'INT',base:C.WOOD,fn(k){const {S,G,halo,M,D,t}=k;
    for(let y=-7;y<=15;y++)S(0,y,0,M);S(0,-3,0,D);S(0,6,0,D);S(1,6,0,D);
    for(let x=-1;x<=1;x++)for(let y=15;y<=17;y++)for(let z=-1;z<=1;z++){if(Math.abs(x)+Math.abs(z)===2&&y!==16)continue;S(x,y,z,D);}
    const cry=(x,y,z)=>{if(t>=3)G(x,y,z);else S(x,y,z,TIERS[t].c);};
    if(t===0)S(0,18,0,0x8f948c);
    if(t>=1){for(const p of [[1,0],[-1,0],[0,1],[0,-1]])S(p[0],14,p[1],C.BRASS);}
    if(t===1)for(let y=18;y<=20;y++)cry(0,y,0);
    if(t>=2){for(const p of [[1,0],[-1,0],[0,1],[0,-1]])for(let y=17;y<=20;y++)S(2*p[0],y,2*p[1],D);
      for(let y=18;y<=22;y++)cry(0,y,0);for(const p of [[1,0],[-1,0],[0,1],[0,-1]])for(let y=19;y<=21;y++)cry(p[0],y,p[1]);}
    if(t>=3){halo(0,20,0,18);halo(0,20,0,7,0xfff0c8);}
  }}]
};

/* ---------- mesh building ---------- */
const FACES=[
  {d:[1,0,0],v:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]],sh:.88},
  {d:[-1,0,0],v:[[0,0,1],[0,1,1],[0,1,0],[0,0,0]],sh:.88},
  {d:[0,1,0],v:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]],sh:1},
  {d:[0,-1,0],v:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],sh:.72},
  {d:[0,0,1],v:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],sh:.95},
  {d:[0,0,-1],v:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],sh:.95}];
let solidMat,glowMat,haloTex;const haloMats={};const halos=[];
function initMats(){
  solidMat=new THREE.MeshLambertMaterial({vertexColors:true});
  glowMat=new THREE.MeshBasicMaterial({vertexColors:true});
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.22,'rgba(255,255,255,.5)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);
  haloTex=new THREE.CanvasTexture(c);
}
function haloMat(c,op=.75){const k=c+':'+op;if(!haloMats[k])haloMats[k]=new THREE.SpriteMaterial({map:haloTex,color:new THREE.Color(c).convertSRGBToLinear(),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:op});return haloMats[k];}
function geo(a){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(a.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(a.c,3));g.computeBoundingSphere();return g;}
function build(m,sc,opt={}){
  const A={p:[],n:[],c:[]},Gl={p:[],n:[],c:[]};const col=new THREE.Color();const jdef=opt.j??.09;
  for(const [k,v] of m){
    const p=k.split(',');const x=+p[0],y=+p[1],z=+p[2];const T=v.g?Gl:A;
    col.setHex(v.c).convertSRGBToLinear();
    const jit=v.g?1:1+(hash(x,y,z)-.5)*2*(v.j??jdef);
    for(const f of FACES){
      if(m.has(key(x+f.d[0],y+f.d[1],z+f.d[2])))continue;
      const s=v.g?1:jit*f.sh;const q=f.v;
      for(const i of [0,1,2,0,2,3]){T.p.push((x+q[i][0])*sc,(y+q[i][1])*sc,(z+q[i][2])*sc);T.n.push(f.d[0],f.d[1],f.d[2]);T.c.push(col.r*s,col.g*s,col.b*s);}
    }
  }
  const grp=new THREE.Group();
  if(A.p.length){const mesh=new THREE.Mesh(geo(A),solidMat);mesh.castShadow=opt.cast!==false;mesh.receiveShadow=true;grp.add(mesh);}
  if(Gl.p.length){grp.add(new THREE.Mesh(geo(Gl),glowMat));}
  for(const h of m.halos){const sp=new THREE.Sprite(haloMat(h.c));sp.position.set((h.x+.5)*sc,(h.y+.5)*sc,(h.z+.5)*sc);sp.userData.base=h.size*sc;sp.scale.setScalar(h.size*sc);sp.userData.ph=Math.random()*6;grp.add(sp);halos.push(sp);}
  return grp;
}
function disposeGroup(g){if(!g)return;g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.isSprite){const i=halos.indexOf(o);if(i>=0)halos.splice(i,1);}});g.parent&&g.parent.remove(g);}

/* ---------- hero with a random default look ---------- */
const SKINS=[[0xe3b896,0xc4977a],[0xc8976f,0xa47458],[0xa87454,0x8a5c41],[0x7a5038,0x623f2c],[0xf0cdb0,0xd2ab8e]];
const HAIRS=[0x4a3326,0x2a211c,0x8a5a32,0xc9a066,0x6b2f22,0x9c968c];
const PANTS=[0x4d4855,0x4a5546,0x5a4a3e,0x3f4a5c];
export function lookFromSeed(seed){
  let s=(seed>>>0)||1;const r=()=>((s=Math.imul(s^(s>>>15),2246822507)+0x6b43a9b5>>>0)/4294967296);
  const sk=SKINS[Math.floor(r()*SKINS.length)];
  return {skin:sk[0],skinD:sk[1],hair:HAIRS[Math.floor(r()*HAIRS.length)],pants:PANTS[Math.floor(r()*PANTS.length)],style:Math.floor(r()*3)};
}
function baseHero(L){
  const m=V();const {B,S}=kit(m);
  for(const sx of [-1,1]){
    const a=sx>0?1:-3,b=sx>0?3:-1;
    B(a,b,0,2,-1,2,C.LINEN_D,'S','feet');
    B(a,b,3,6,-1,1,L.pants,'S','legs');
  }
  B(-3,3,6,6,-1,1,L.pants,'S','legs');
  B(-3,3,7,9,-2,2,C.LINEN,'S','torso');B(-4,4,10,13,-2,2,C.LINEN,'S','torso');
  B(-6,-5,9,13,-1,1,C.LINEN,'S','arm');B(5,6,9,13,-1,1,C.LINEN,'S','arm');
  B(-7,-5,5,8,-1,1,L.skin,'S','hand');B(5,7,5,8,-1,1,L.skin,'S','hand');
  for(let x=-4;x<=4;x++)for(let y=14;y<=21;y++)for(let z=-3;z<=3;z++){
    const ex=Math.abs(x)===4,ez=Math.abs(z)===3;
    if(ex&&ez)continue;if((y===21||y===14)&&(ex||ez))continue;
    S(x,y,z,L.skin,'head');
  }
  for(const sx of [-1,1]){S(2*sx,17,3,C.EYE,'head');S(2*sx,18,3,C.EYE,'head');S(3*sx,16,3,C.BLUSH,'head');}
  S(0,16,4,L.skinD,'head');S(0,15,3,shade(L.skinD,.85),'head');
  const H=L.hair;
  for(let x=-4;x<=4;x++)for(let y=19;y<=22;y++)for(let z=-4;z<=3;z++){
    if(y===22&&(Math.abs(x)===4&&Math.abs(z)>=3))continue;
    if(z===-4||y>=21||Math.abs(x)===4)S(x,y,z,H,'hair');
  }
  for(let x=-4;x<=-1;x++)S(x,20,3,H,'hair');
  for(let x=-3;x<=3;x++)for(let y=15;y<=18;y++)S(x,y,-4,H,'hair');
  if(L.style===0){S(0,18,-5,H,'hair');S(0,17,-5,H,'hair');S(0,16,-6,H,'hair');S(0,15,-6,H,'hair');}
  if(L.style===1){for(let x=-3;x<=3;x++)for(let y=12;y<=14;y++)S(x,y,-4,H,'hair');}
  if(L.style===2){for(let x=-3;x<=3;x++)S(x,14,3,H,'hair');for(let x=-2;x<=2;x++)S(x,13,3,H,'hair');S(-1,15,4,H,'hair');S(1,15,4,H,'hair');}
  return m;
}
function practiceClub(m){const {S,B}=kit(m);B(0,0,-3,9,0,0,C.WOOD);B(-1,1,6,10,-1,1,C.WOOD_D);S(0,-4,0,C.LEATHER_D);S(0,11,0,C.WOOD_D);}

/* ---------- boars ---------- */
const HIDES=[[0x6b5444,0x54402f,0x3d2e22],[0x5e6270,0x4a4d59,0x34363f],[0x7d4a36,0x633827,0x4a281b],[0x8e8a80,0x726e66,0x55524c],[0x56603f,0x434c31,0x313822],[0x3b3540,0x2d2832,0x1f1b23]];
export const hideCss=loop=>'#'+HIDES[loop%HIDES.length][0].toString(16).padStart(6,'0');
function boar(m,o){
  const {S,B,G,halo}=kit(m);
  const [h1,h2,h3]=o.hide;const a=o.a,b=o.b,c=o.c,cy=o.cy;
  for(let x=-a;x<=a;x++)for(let y=cy-b;y<=cy+b;y++)for(let z=-c;z<=c;z++){
    const e=(x/(a+.4))**2+((y-cy)/(b+.4))**2+(z/(c+.4))**2;if(e>1)continue;
    let col=hash(x,y,z)>.5?h1:h2;
    if(y>=cy+b-2&&Math.abs(x)<=1)col=h3;
    if(y<=cy-b+1)col=shade(h2,.8);
    S(x,y,z,col);
  }
  // bristle ridge
  for(let z=-c+1;z<=c-1;z++){if(hash(0,z,1)>.35)S(0,cy+b+1,z,h3);if(hash(1,z,2)>.6)S(0,cy+b+2,z,h3);}
  // legs
  const lw=o.leg;
  for(const sx of [-1,1])for(const sz of [-1,1]){const lx=sx*Math.round(a*.5),lz=sz*Math.round(c*.55);B(lx-lw+1,lx+lw-1,0,cy-b+2,lz-lw+1,lz+lw-1,h3);S(lx,0,lz+lw-1,0x2a2420);}
  // head
  const hz=c-1,hw=o.hw;
  B(-hw,hw,cy-b+1,cy+1,hz,hz+o.hl,h1);
  B(-hw+1,hw-1,cy-b+1,cy-b+3,hz+o.hl+1,hz+o.hl+2,0xa2786a);
  S(-1,cy-b+2,hz+o.hl+3,0x4a3330);S(1,cy-b+2,hz+o.hl+3,0x4a3330);
  for(const sx of [-1,1]){
    G(sx*(hw-1),cy,hz+o.hl+1,o.eye);halo(sx*(hw-1),cy,hz+o.hl+1.3,o.boss?5:3,o.eye);
    S(sx*hw,cy+2,hz+1,h3);S(sx*hw,cy+3,hz+1,h3);
    // tusks
    const tx=sx*(hw-1),tz=hz+o.hl+2;
    for(let i=0;i<o.tusk;i++)S(tx+sx*(i>1?1:0),cy-b+2+i,tz+(i>2?1:0),C.BONE);
  }
  if(o.crown){
    const cy2=cy+2,cz=hz+2;
    for(let x=-hw;x<=hw;x++)for(const z of [cz-2,cz+2])S(x,cy2,z,C.BRASS);
    for(let z=cz-2;z<=cz+2;z++)for(const x of [-hw,hw])S(x,cy2,z,C.BRASS);
    for(const [x,z] of [[-hw,cz-2],[hw,cz-2],[-hw,cz+2],[hw,cz+2],[0,cz+2],[0,cz-2]]){S(x,cy2+1,z,C.BRASS);S(x,cy2+2,z,C.BONE);}
    G(0,cy2+1,cz+2,0xff7a3a);halo(0,cy2+1,cz+2.4,5,0xff7a3a);
    // mane
    for(let x=-a+1;x<=a-1;x++)for(let y=cy;y<=cy+b+1;y++)for(const z of [c-3,c-2])if(hash(x,y,z)>.3&&(x/(a))**2+((y-cy)/(b+1.5))**2<1.05)S(x,y+1,z,h3);
    // scar
    for(let i=0;i<4;i++)S(hw+1-i%2,cy+1-i,hz+2+i,0xb8a08a);
  }
}

/* ---------- the stage ---------- */
let renderer,scene,camera,hemi,sun,rim,clock,motes,moteGeo,forest,heroRoot,heroBody,weaponPivot,heroMesh,weaponMesh,guardFx,enemyLayer;
let host=null,mode='portrait',running=false,aspect=1,ro=null;
let yaw=0,pitch=.25,dist=3.2,dragYaw=0,lastTouch=0;
const enemies=[];const tweens=[];const fx=[];
const SLOT_POS={1:[[3.4,-.8]],2:[[3.0,-1.7],[3.8,.3]],3:[[2.8,-2.0],[3.9,-.5],[3.2,.9]]};

export function available(){return !!window.THREE;}

function init(){
  initMats();
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000,0);
  renderer.domElement.className='stage-canvas';
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(36,1,.1,100);
  hemi=new THREE.HemisphereLight(0x8aa2aa,0x33281e,.68);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffb070,.92);sun.position.set(5,4,2);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:24});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
  sun.target.position.set(1,0,-.3);scene.add(sun,sun.target);
  rim=new THREE.DirectionalLight(0x5f8a78,.45);rim.position.set(-4,3,-5);scene.add(rim);
  scene.fog=new THREE.FogExp2(0x223029,.035);
  buildTerrain();buildForest();buildMotes();
  heroRoot=new THREE.Group();scene.add(heroRoot);
  heroBody=new THREE.Group();heroRoot.add(heroBody);
  weaponPivot=new THREE.Group();weaponPivot.position.set(-5.5*.1,7*.1,.5*.1);heroBody.add(weaponPivot);
  guardFx=new THREE.Sprite(haloMat(0x7fb6ff,.45));guardFx.scale.setScalar(1.9);guardFx.position.set(0,1.1,0);guardFx.visible=false;heroRoot.add(guardFx);
  enemyLayer=new THREE.Group();scene.add(enemyLayer);
  clock=new THREE.Clock();tgt=new THREE.Vector3();
  const cv=renderer.domElement;const ptrs=new Map();
  cv.addEventListener('pointerdown',e=>{ptrs.set(e.pointerId,{x:e.clientX});lastTouch=performance.now();});
  cv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p||mode==='portrait')return;dragYaw-=(e.clientX-p.x)*.006;dragYaw=Math.max(-.9,Math.min(.9,dragYaw));p.x=e.clientX;lastTouch=performance.now();});
  const up=e=>ptrs.delete(e.pointerId);cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',up);
}

const TS=.2,TC={x:1.3,z:-.3};
function buildTerrain(){
  // A wide meadow: voxel ground well past the edges of the view, then a flat plane out to the fog, so there is no island edge.
  const m=V();const {S}=kit(m);const R=44;
  for(let x=-R;x<=R;x++)for(let z=-R;z<=R;z++){
    if(Math.hypot(x,z)>R+(hash(x,0,z)-.5)*4)continue;
    S(x,-1,z,[0x6f7f4e,0x67774a,0x76854f,0x60704a][Math.floor(hash(x,2,z)*4)]);
    if(hash(x,9,z)>.965)S(x,0,z,0x67774a);
  }
  { const ox=-5,oz=-7; // standing stone, back left of the fight
  for(let x=-6;x<=-3;x++)for(let z=-12;z<=-9;z++)S(x+ox,0,z+oz,0x7b7682);
  for(let x=-5;x<=-4;x++)for(let z=-11;z<=-10;z++)for(let y=1;y<=7;y++){if(y>=6&&hash(x,y,z)>.45)continue;S(x+ox,y,z+oz,y%3===0?0x6e6a75:0x85808a);}
  S(-5+ox,4,-10+oz,0x6f7f4e);S(-4+ox,2,-11+oz,0x6f7f4e); }
  S(10,0,6,0x7b7682);S(11,0,6,0x85808a);S(11,1,6,0x7b7682);S(-11,0,5,0x7b7682);S(-12,0,4,0x85808a);
  const g=build(m,TS,{j:.12});g.position.set(TC.x,0,TC.z);scene.add(g);
  const far=new THREE.Mesh(new THREE.CircleGeometry(160,48),new THREE.MeshLambertMaterial({color:new THREE.Color(0x67774a).convertSRGBToLinear()}));
  far.rotation.x=-Math.PI/2;far.position.set(TC.x,-.012,TC.z);far.receiveShadow=true;scene.add(far);
  // grass and mushrooms
  const pm=V();const k=kit(pm);const P=.1;let n=0,i=0;
  while(n<80&&i<900){i++;const a=hash(i,5,1)*Math.PI*2,r=Math.sqrt(hash(i,6,2))*6.5;const wx=TC.x+Math.cos(a)*r,wz=TC.z+Math.sin(a)*r;
    if(Math.hypot(wx,wz)<.8||Math.hypot(wx-3.8,wz+1)<1.9)continue;n++;
    const vx=Math.round(wx/P),vz=Math.round(wz/P);
    if(hash(i,8,3)<.12){k.S(vx,0,vz,0xd8cdb3);k.S(vx,1,vz,0xd8cdb3);for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)k.S(vx+x,2,vz+z,(x===0&&z===0)?0xa86452:0x9a5a48);k.S(vx,3,vz,0x9a5a48);}
    else{const c=hash(i,9,4)>.5?0x8b9a5c:0x7a8a52;k.S(vx,0,vz,c);k.S(vx,1,vz,c);if(hash(i,1,1)>.4)k.S(vx+1,0,vz,c);}}
  scene.add(build(pm,P,{j:.1}));
}
function buildForest(){
  forest=new THREE.Group();scene.add(forest);
  const m=V();const {S,G,halo}=kit(m);
  const tree=(tx,tz,h,r)=>{
    for(let y=0;y<h;y++)for(let x=0;x<=1;x++)for(let z=0;z<=1;z++)S(tx+x,y,tz+z,hash(tx+x,y,tz+z)>.5?0x4a3628:0x553e2d);
    S(tx-1,0,tz,0x4a3628);S(tx+2,0,tz+1,0x4a3628);S(tx,0,tz+2,0x4a3628);S(tx+1,0,tz-1,0x4a3628);
    const cy=h+2;
    for(let x=-r;x<=r;x++)for(let y=-3;y<=4;y++)for(let z=-r;z<=r;z++){const e=(x/(r+.4))**2+(y/3.8)**2+(z/(r+.4))**2;if(e>1||hash(tx+x,y*7,tz+z)>.93)continue;
      S(tx+x,cy+y,tz+z,[0x2f4a33,0x37553a,0x29402e,0x3e5f3d][Math.floor(hash(x+tx,y,z+tz)*4)]);}
  };
  tree(-17,-6,7,4);tree(2,-19,9,5);tree(20,-15,6,4);tree(-10,-16,8,4); // back rim and sides only, never between the camera and the fight
  // deeper woods behind and to the sides, fading into the fog
  const cx=Math.sin(.95),cz=Math.cos(.95);let placed=0;
  for(let i=0;i<400&&placed<26;i++){
    const a=hash(i,3,11)*Math.PI*2,r=24+hash(i,4,12)*34;const x=Math.round(Math.cos(a)*r),z=Math.round(Math.sin(a)*r);
    const fwd=x*cx+z*cz,side=Math.abs(x*cz-z*cx);
    if(fwd>-8&&!(side>26&&fwd<14))continue; // behind the fight, or well off to the sides
    tree(x,z,6+Math.floor(hash(i,5,13)*6),3+Math.floor(hash(i,6,14)*3));placed++;
  }
  const lx=-11,lz=6;
  for(let y=0;y<=9;y++)S(lx,y,lz,0x4a3628);S(lx+1,9,lz,0x4a3628);S(lx+2,9,lz,0x4a3628);
  S(lx+2,8,lz,0x2b2420);G(lx+2,7,lz,0xffb050);G(lx+2,6,lz,0xffb050);S(lx+2,5,lz,0x2b2420);halo(lx+2,6.5,lz,7,0xffa040);
  const bx=6,bz=-16;
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){S(bx+x,0,bz+z,0x55525c);if(x||z)S(bx+x,1,bz+z,0x67646e);}
  G(bx,1,bz,0xff8a30);G(bx,2,bz,0xffb050);G(bx+1,2,bz,0xff8a30);G(bx,2,bz-1,0xff8a30);G(bx,3,bz,0xffd080);halo(bx,2.5,bz,9,0xff8a30);
  const g=build(m,TS,{j:.12});g.position.set(TC.x,0,TC.z);forest.add(g);
  const L1=new THREE.PointLight(0xff9a40,3,7,2);L1.position.set(TC.x+(lx+2.5)*TS,6.5*TS,TC.z+(lz+.5)*TS);forest.add(L1);
  const L2=new THREE.PointLight(0xff8a30,2.2,5,2);L2.position.set(TC.x+(bx+.5)*TS,3*TS,TC.z+(bz+.5)*TS);forest.add(L2);
  forest.userData.lights=[L1,L2];
}
const MN=36;
function buildMotes(){
  moteGeo=new THREE.BufferGeometry();const mp=new Float32Array(MN*3);
  for(let i=0;i<MN;i++){mp[i*3]=TC.x+(Math.random()-.5)*10;mp[i*3+1]=Math.random()*3.2;mp[i*3+2]=TC.z+(Math.random()-.5)*8;}
  moteGeo.setAttribute('position',new THREE.BufferAttribute(mp,3));
  motes=new THREE.Points(moteGeo,new THREE.PointsMaterial({size:.07,map:haloTex,color:new THREE.Color(0xffa850).convertSRGBToLinear(),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));
  scene.add(motes);
}

let curLook=null,curGear='';
export function setHero(look,gear){
  if(!renderer)init();
  const sig=JSON.stringify([look,gear]);if(sig===curGear&&heroMesh)return;curGear=sig;curLook=look;
  const m=baseHero(look);
  for(const slot of ['feet','hands','body','head']){const g=gear[slot];if(!g)continue;const it=ITEMS[slot].find(i=>i.id===g);if(it)it.fn(kit(m,{M:it.base,D:shade(it.base,.72),t:0}));}
  disposeGroup(heroMesh);heroMesh=build(m,.1);heroBody.add(heroMesh);
  const w=V();
  if(gear.weapon){const it=ITEMS.weapon.find(i=>i.id===gear.weapon);it.fn(kit(w,{M:it.base,D:shade(it.base,.72),t:0}));}else practiceClub(w);
  disposeGroup(weaponMesh);weaponMesh=build(w,.1);weaponMesh.position.set(-.05,0,-.05);weaponPivot.add(weaponMesh);
  cheer();
}

// list: [{kind:'boarling'|'gristle', loop}]
export function setEnemies(list){
  if(!renderer)init();
  for(const e of enemies)disposeGroup(e.root);enemies.length=0;
  const pos=SLOT_POS[Math.min(3,Math.max(1,list.length))]||SLOT_POS[1];
  list.forEach((d,i)=>{
    const m=V();const brute=d.kind==='brute';const boss=d.kind==='gristle'||brute;
    boar(m,brute?{a:6,b:5,c:8,cy:8,leg:2,hw:4,hl:3,tusk:5,hide:HIDES[2%HIDES.length],eye:0xff8a3a}
         :boss?{a:8,b:7,c:11,cy:10,leg:2,hw:5,hl:4,tusk:6,hide:HIDES[(d.loop||0)%HIDES.length],eye:0xff7a3a,crown:true,boss:true}
                :{a:4,b:4,c:6,cy:6,leg:1,hw:3,hl:3,tusk:3,hide:HIDES[i%2?0:3].map(h=>shade(h,1.05)),eye:0xffa04a});
    const root=new THREE.Group();const body=new THREE.Group();root.add(body);
    const sc=boss?.1:.09;const g=build(m,sc);body.add(g);
    const p=boss?[4.2,-1.3]:pos[i];root.position.set(p[0],0,p[1]);
    root.rotation.y=Math.atan2(1.4-p[0],2.6-p[1]); // face between the hero and the camera so faces read
    enemyLayer.add(root);
    const top=brute?(8+5+4)*sc:boss?(10+7+4)*sc:(6+4+3)*sc;
    const intent=new THREE.Mesh(new THREE.OctahedronGeometry(boss?.12:.08,0),new THREE.MeshBasicMaterial({color:new THREE.Color(0xe0704f).convertSRGBToLinear()}));
    intent.position.set(0,top+.25,0);root.add(intent);
    enemies.push({root,body,intent,top,boss,home:{x:p[0],z:p[1]},dead:false});
  });
  aimHero();
}
function aimHero(){
  let x=3.4,z=-.8;const live=enemies.filter(e=>!e.dead);
  if(live.length){x=live.reduce((a,e)=>a+e.home.x,0)/live.length;z=live.reduce((a,e)=>a+e.home.z,0)/live.length;}
  heroRoot.rotation.y=Math.atan2(x,z);
}
export function setIntent(i,big){const e=enemies[i];if(!e)return;e.intent.visible=!e.dead;e.intent.material.color.set(big?0xff4a2a:0xe0b04f).convertSRGBToLinear();e.intent.scale.setScalar(big?1.6:1);}

/* ---------- mounting and camera ---------- */
export function mount(el,m){
  if(!available())return false;
  if(!renderer)init();
  host=el;mode=m;el.prepend(renderer.domElement);
  if(ro)ro.disconnect();ro=new ResizeObserver(resize);ro.observe(el);resize();
  enemyLayer.visible=m==='battle';
  heroBody.position.set(0,0,0);heroBody.rotation.set(0,0,0); // a fall from the last run must not carry into the next
  if(m!=='battle'){for(const e of enemies)disposeGroup(e.root);enemies.length=0;heroRoot.rotation.y=.62;heroBody.position.set(0,0,0);heroBody.rotation.set(0,0,0);}
  dragYaw=0;
  if(!running){running=true;clock.getDelta();requestAnimationFrame(frame);}
  return true;
}
export function unmount(){running=false;if(ro)ro.disconnect();ro=null;if(renderer&&renderer.domElement.parentNode)renderer.domElement.remove();host=null;}
function resize(){if(!host)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);aspect=w/h;camera.aspect=aspect;camera.updateProjectionMatrix();}

let tgt=null;
function placeCamera(){
  if(mode==='battle'){
    tgt.set(2.1,1.0,-.65);const y=.95+dragYaw,p=.3;const d=10.6*Math.max(1,1.0/aspect);
    camera.position.set(tgt.x+d*Math.cos(p)*Math.sin(y),tgt.y+d*Math.sin(p),tgt.z+d*Math.cos(p)*Math.cos(y));
  }else{
    const big=mode==='hero';tgt.set(0,big?1.15:1.35,0);const y=heroRoot.rotation.y+.35,p=big?.2:.12;const d=(big?4.6:2.6)*Math.max(1,(big?.8:1.2)/aspect);
    camera.position.set(tgt.x+d*Math.cos(p)*Math.sin(y),tgt.y+d*Math.sin(p),tgt.z+d*Math.cos(p)*Math.cos(y));
  }
  camera.lookAt(tgt);
}

/* ---------- animation ---------- */
const now=()=>performance.now()/1000;
function tween(dur,fn,done){return new Promise(res=>tweens.push({t0:now(),dur,fn,done:()=>{done&&done();res();}}));}
const ease=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
function heroToward(i){const e=enemies[i]||enemies.find(x=>!x.dead);if(!e)return {x:0,z:0};const d=Math.hypot(e.home.x,e.home.z);return {x:e.home.x/d,z:e.home.z/d,d};}

export function heroAttack(i,kind){
  if(!heroBody)return Promise.resolve();
  if(kind==='fire')return castBolt(i);
  const dir=heroToward(i);const reach=Math.max(0,(dir.d||2.8)-(enemies[i]?.boss?1.5:1.0));
  // heroBody is inside heroRoot, which already faces the target: move along local +z
  return tween(.42,p=>{const k=p<.5?ease(p*2):ease((1-p)*2);heroBody.position.z=k*reach;weaponPivot.rotation.x=.42-k*(kind==='heavy'?2.2:1.4);heroBody.position.y=kind==='heavy'?Math.sin(p*Math.PI)*.25:0;},()=>{heroBody.position.set(0,0,0);});
}
function castBolt(i){
  const e=enemies[i]||enemies[0];if(!e)return Promise.resolve();
  const sp=new THREE.Sprite(haloMat(0xff8a30,.95));sp.scale.setScalar(.5);scene.add(sp);
  const core=new THREE.Sprite(haloMat(0xffe0a0,1));core.scale.setScalar(.22);sp.add(core);
  const a=new THREE.Vector3(0,1.0,0),b=new THREE.Vector3(e.home.x,e.top*.6,e.home.z);
  return tween(.45,p=>{sp.position.lerpVectors(a,b,p);sp.position.y+=Math.sin(p*Math.PI)*.4;},()=>{scene.remove(sp);burst(b,0xff8a30);});
}
function burst(pos,c){const s=new THREE.Sprite(haloMat(c,.9));s.position.copy(pos);scene.add(s);tween(.35,p=>{s.scale.setScalar(.3+p*1.4);s.material.opacity=.9*(1-p);},()=>{scene.remove(s);});}
export function enemyHurt(i,killed){
  const e=enemies[i];if(!e)return Promise.resolve();
  burst(new THREE.Vector3(e.home.x,e.top*.5,e.home.z),0xfff0d0);
  return tween(.3,p=>{e.body.position.x=Math.sin(p*40)*.04*(1-p);e.body.scale.y=1-.12*Math.sin(p*Math.PI);},()=>{e.body.position.x=0;e.body.scale.y=1;if(killed)enemyDie(i);});
}
function enemyDie(i){const e=enemies[i];e.dead=true;e.intent.visible=false;tween(.6,p=>{e.body.rotation.z=ease(p)*1.4;e.body.position.y=-ease(p)*.15;e.body.scale.setScalar(1-p*.3);},()=>{e.root.visible=false;});}
export function enemyAttack(i){
  const e=enemies[i];if(!e)return Promise.resolve();const d=Math.hypot(e.home.x,e.home.z);const reach=d-(e.boss?1.6:1.1);
  const ux=-e.home.x/d,uz=-e.home.z/d;
  return tween(.4,p=>{const k=p<.5?ease(p*2):ease((1-p)*2);e.root.position.x=e.home.x+ux*k*reach;e.root.position.z=e.home.z+uz*k*reach;},()=>{e.root.position.x=e.home.x;e.root.position.z=e.home.z;});
}
export function enemyRoar(i){const e=enemies[i];if(!e)return Promise.resolve();return tween(.5,p=>{e.body.rotation.x=-Math.sin(p*Math.PI)*.25;e.body.position.y=Math.sin(p*Math.PI)*.08;},()=>{e.body.rotation.x=0;e.body.position.y=0;});}
export function heroHurt(){
  if(!heroBody)return Promise.resolve();
  return tween(.32,p=>{heroBody.position.z=-Math.sin(p*Math.PI)*.15;heroBody.position.x=Math.sin(p*36)*.03*(1-p);},()=>{heroBody.position.set(0,0,0);});
}
export function heroDodge(){return tween(.36,p=>{heroBody.position.x=Math.sin(p*Math.PI)*.45;},()=>{heroBody.position.x=0;});}
export function heroHeal(){
  for(let k=0;k<6;k++){const s=new THREE.Sprite(haloMat(0x8fe08a,.8));const a=k/6*Math.PI*2;s.position.set(Math.cos(a)*.4,.3,Math.sin(a)*.4);s.scale.setScalar(.25);heroRoot.add(s);
    tween(.9,p=>{s.position.y=.3+p*1.6;s.material.opacity=.8*(1-p);},()=>heroRoot.remove(s));}
  return tween(.5,()=>{});
}
export function setGuard(on){if(guardFx)guardFx.visible=on;}
export function heroFall(){return tween(.7,p=>{heroBody.rotation.x=-ease(p)*1.3;heroBody.position.y=-ease(p)*.1;});}
export function bossRetreat(){const e=enemies[0];if(!e)return Promise.resolve();e.intent.visible=false;return tween(1.1,p=>{e.root.rotation.y+=.05;e.root.position.x=e.home.x+p*3;e.root.position.z=e.home.z-p*2.5;e.body.scale.setScalar(1-p*.5);},()=>{e.root.visible=false;});}
export function cheer(){if(!heroBody)return Promise.resolve();return tween(.5,p=>{heroBody.position.y=Math.sin(p*Math.PI)*.22;heroBody.rotation.y=p*Math.PI*2;},()=>{heroBody.position.y=0;heroBody.rotation.y=0;});}

// Screen position of an enemy (index) or the hero ('hero'), relative to the host element.
export function project(which){
  if(!host||!camera)return null;
  const v=new THREE.Vector3();
  if(which==='hero')v.set(0,2.2,0);else{const e=enemies[which];if(!e)return null;v.set(e.home.x,e.top+.1,e.home.z);}
  v.project(camera);
  return {x:(v.x+1)/2*host.clientWidth,y:(1-v.y)/2*host.clientHeight};
}

function frame(){
  if(!running)return;
  const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
  placeCamera();
  const tn=now();
  for(let i=tweens.length-1;i>=0;i--){const w=tweens[i];const p=Math.min(1,(tn-w.t0)/w.dur);w.fn(p);if(p>=1){tweens.splice(i,1);w.done();}}
  if(!tweens.length)heroBody.position.y=Math.sin(t*2.2)*.012;
  weaponPivot.rotation.z=.32;if(!tweens.length)weaponPivot.rotation.x=.42+Math.sin(t*2.2)*.03;
  for(const e of enemies){if(e.dead)continue;if(!tweens.length)e.body.scale.y=1+Math.sin(t*1.7+e.home.x)*.025;e.intent.rotation.y+=dt*1.6;e.intent.position.y=e.top+.25+Math.sin(t*2.5)*.05;}
  const pa=moteGeo.attributes.position.array;for(let i=0;i<MN;i++){pa[i*3+1]+=dt*.12;pa[i*3]+=Math.sin(t+i)*dt*.04;if(pa[i*3+1]>3.4)pa[i*3+1]=0;}moteGeo.attributes.position.needsUpdate=true;
  glowMat.color.setScalar(.88+.12*Math.sin(t*3));
  for(const h of halos)h.scale.setScalar(h.userData.base*(1+.14*Math.sin(t*3+h.userData.ph)));
  forest.userData.lights.forEach((L,i)=>L.intensity=(i?2.2:3)*(.9+.1*Math.sin(t*9+i*2)+.05*Math.sin(t*23+i)));
  if(guardFx&&guardFx.visible)guardFx.material.opacity=.35+.1*Math.sin(t*5);
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
