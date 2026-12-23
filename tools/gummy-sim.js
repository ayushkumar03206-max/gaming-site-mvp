/* Measurements behind the Gummy Grid strategy guide (data/articles.json).
 * node tools/gummy-sim.js <what> <n>, using games/gummy-grid/gummy-logic.js:
 *   random | size | special | goal | both | bothlow   test players, n games on each of the 30 levels (guide: 100)
 *   rows | cells | combos                             chains by row, lines per square, special pairs (guide: 60)
 */
const path=require('path');const G=require(path.resolve(__dirname,'..','games/gummy-grid/gummy-logic.js'));
const mode=process.argv[2], K=+process.argv[3]||40, t0=Date.now();
function scored(g,rng,o){let best=null,bs=-1e9;for(const [a,b] of G.moves(g)){const A=g.grid[a],B=g.grid[b];let s=rng()*0.9;
 const rb=A.s==='rainbow'||B.s==='rainbow', two=A.s&&B.s;
 if(rb||two){s+=o.special?(two?14:9):3;}
 else{g.grid[a]=B;g.grid[b]=A;const m=G.matches(g,[b,a]);s+=m.seed.length*(o.size||0)+m.made.length*(o.special?6:0);
  if(o.goal)for(const i of m.seed){if(g.jelly&&g.jelly[i])s+=2;if(g.goals.some(q=>q.type==='collect'&&q.color===g.grid[i].c&&q.have<q.need))s+=1.5;}
  if(o.low)s+=Math.max(...m.seed.map(i=>i>>3))*o.low;
  g.grid[a]=A;g.grid[b]=B;}
 if(s>bs){bs=s;best=[a,b];}}return best;}
const P={random:{},size:{size:1},special:{size:1,special:1},goal:{size:1,goal:1},both:{size:1,special:1,goal:1},bothlow:{size:1,special:1,goal:1,low:0.3}};
if(P[mode]){const by={score:[0,0],collect:[0,0],jelly:[0,0]};let won=0,n=0,st=[0,0,0,0],shuf=0,mv=0,pts=0,early=0,late=0;
 for(let l=1;l<=30;l++)for(let k=0;k<K;k++){const g=G.createGame({level:l,seed:90000+l*1000+k}),r=G.mulberry(k+7);const t=g.goals[0].type;
  while(!g.over){const m=scored(g,r,P[mode]);const x=G.swap(g,m[0],m[1]);mv++;if(x.shuffled)shuf++;}
  n++;by[t][1]++;if(g.won){won++;by[t][0]++;st[g.stars]++;if(l<=10)early++;if(l>20)late++;}}
 console.log(mode,{n,win:(won/n*100).toFixed(1),score:(by.score[0]/by.score[1]*100).toFixed(1),collect:(by.collect[0]/by.collect[1]*100).toFixed(1),jelly:(by.jelly[0]/by.jelly[1]*100).toFixed(1),l1_10:early/(10*K),l21_30:late/(10*K),stars:st.slice(1),shuffles:shuf,moves:mv,sec:(Date.now()-t0)/1000});}
if(mode==='rows'){// same boards, plain 3-lines, by lowest row touched; replay each move on a cloned state
 const R=Array.from({length:8},()=>({n:0,chain:0,steps:0,gone:0})), H={n:0,chain:0},V={n:0,chain:0};
 for(let k=0;k<K*30;k++){const lv=4+3*(k%9);const g=G.createGame({level:lv,seed:k+1});
  for(const [a,b] of G.moves(g)){const h=G.createGame({level:lv,seed:k+1});h.movesLeft=99;h.goals=[{type:'score',need:1e9,have:0}];h.jelly=null;const sv=h.grid;const A=sv[a],B=sv[b];sv[a]=B;sv[b]=A;const m=G.matches(h,[b,a]);sv[a]=A;sv[b]=B;if(m.seed.length!==3)continue;
   const low=Math.max(...m.seed.map(i=>i>>3)),x=G.swap(h,a,b),q=R[low];q.n++;if(x.steps.length>1)q.chain++;q.steps+=x.steps.length;q.gone+=x.steps.reduce((s,y)=>s+y.gone.length,0);
   const z=(m.seed[1]-m.seed[0]===1||Math.abs(m.seed[1]-m.seed[0])===1)?H:V;z.n++;if(x.steps.length>1)z.chain++;}}
 R.forEach((q,i)=>console.log('lowest row',i+1,q.n,'chain%',(q.chain/q.n*100).toFixed(1),'avg gone',(q.gone/q.n).toFixed(2)));console.log('flat',(H.chain/H.n*100).toFixed(1),'upright',(V.chain/V.n*100).toFixed(1),(Date.now()-t0)/1000);}
if(mode==='cells'){// how often each cell is part of an available line on a fresh 6-colour board; share of clears in random play
 const av=new Array(64).fill(0),cl=new Array(64).fill(0);let n=0,mv=0;
 for(let k=0;k<K*20;k++){const g=G.createGame({level:5,seed:k+1}),r=G.mulberry(k);const s=new Set();for(const [a,b] of G.moves(g)){const A=g.grid[a],B=g.grid[b];g.grid[a]=B;g.grid[b]=A;G.matches(g,[b,a]).seed.forEach(i=>s.add(i));g.grid[a]=A;g.grid[b]=B;}s.forEach(i=>av[i]++);n++;
  g.goals=[{type:'score',need:1e9,have:0}];g.movesLeft=10;while(!g.over){const ms=G.moves(g),m=ms[Math.floor(r()*ms.length)];G.swap(g,m[0],m[1]).steps.forEach(s=>s.gone.forEach(x=>cl[x.i]++));mv++;}}
 const show=(x,d)=>{for(let r=0;r<8;r++)console.log(x.slice(r*8,r*8+8).map(v=>(v/d*100).toFixed(0).padStart(4)).join(''));};
 console.log('% boards where cell is in an available line');show(av,n);console.log('% of random moves clearing the cell');show(cl,mv);
 for(let l=3;l<=30;l+=3){const d=G.levelDef(l);const rows=[...new Set(d.jelly.map((v,i)=>v?i>>3:-1).filter(x=>x>=0))].map(x=>x+1);console.log('L'+l,'squares',d.jelly.filter(Boolean).length,'layers',d.goals[0].need,'rows',rows.join(','),'moves',d.moves);}}
if(mode==='combos'){// average gummies cleared by the first step and whole move for each special use
 const T={};const add=(n,x)=>{const q=T[n]=T[n]||{n:0,f:0,a:0,p:0};q.n++;q.f+=x.steps[0].gone.length;q.a+=x.steps.reduce((s,y)=>s+y.gone.length,0);};
 const C=[['row','col'],['row','row'],['row','bomb'],['bomb','bomb'],['rainbow',null],['rainbow','row'],['rainbow','bomb'],['rainbow','rainbow']];
 for(let k=0;k<K*20;k++)for(const c of C){const g=G.createGame({level:5,seed:k+1});g.goals=[{type:'score',need:1e9,have:0}];const a=18+(k%4)+8*(k%3),b=a+1;g.grid[a].s=c[0];if(c[0]==='rainbow')g.grid[a].c=-1;g.grid[b].s=c[1];if(c[1]==='rainbow')g.grid[b].c=-1;add(c.join('+'),G.swap(g,a,b));}
 for(let k=0;k<K*20;k++){const g=G.createGame({level:5,seed:k+1});g.goals=[{type:'score',need:1e9,have:0}];const m=G.findMove(g);add('plain first move',G.swap(g,m[0],m[1]));}
 for(const n in T)console.log(n.padEnd(18),'first',(T[n].f/T[n].n).toFixed(1),'whole',(T[n].a/T[n].n).toFixed(1));}
