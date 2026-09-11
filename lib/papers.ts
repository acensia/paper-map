export type Paper = { id: string; title: string; authors: string; year: number; area: string; tags: string[]; status: string; url: string; notes: string };
export const areas = ['VLA', 'World model', 'Embodied AI'];
export const colors: Record<string,string> = {'VLA':'#b9a0ef','World model':'#88c9b4','Embodied AI':'#e7b477'};
export const features = ['reasoning','memory','geometric','language-conditioned','video prediction','planning','generalist','3D representation','action generation'];
export const demo: Paper[] = [
 ['Language-guided robot policy','VLA',['language-conditioned','action generation','generalist']],
 ['Reasoning before acting','VLA',['reasoning','planning','language-conditioned']],
 ['Spatial action representations','VLA',['geometric','3D representation','action generation']],
 ['A generalist manipulation agent','VLA',['generalist','action generation']],
 ['Remembering long-horizon tasks','VLA',['memory','planning','language-conditioned']],
 ['Learning to imagine dynamics','World model',['video prediction','planning']],
 ['Geometry-aware scene prediction','World model',['geometric','3D representation','video prediction']],
 ['A world model with memory','World model',['memory','video prediction']],
 ['Planning in latent worlds','World model',['planning','reasoning','video prediction']],
 ['Interactive environment generation','World model',['generalist','video prediction']],
 ['Spatial memory for navigation','Embodied AI',['memory','geometric','3D representation']],
 ['Grounded embodied reasoning','Embodied AI',['reasoning','language-conditioned']],
 ['Learning from interaction','Embodied AI',['generalist','action generation']],
 ['Object-centric planning','Embodied AI',['3D representation','planning','geometric']],
].map((row,i)=>({id:`demo-${i}`,title:row[0] as string,area:row[1] as string,tags:row[2] as string[],authors:'Illustrative paper · replace with your own',year:2025,status:i%4===0?'To read':i%4===1?'Reading':'Read',url:'',notes:'This is a fictional example to demonstrate the map. Add your own papers and describe the ideas you want to remember.'}));
export function shared(a:Paper,b:Paper){return a.tags.filter(t=>b.tags.includes(t));}
export function validPaper(p:unknown):p is Paper { if(!p||typeof p!=='object')return false; const v=p as Paper;return typeof v.id==='string'&&v.id.length>0&&v.id.length<100&&typeof v.title==='string'&&v.title.trim().length>0&&v.title.length<=500&&typeof v.authors==='string'&&Number.isInteger(v.year)&&v.year>=1900&&v.year<=2100&&areas.includes(v.area)&&Array.isArray(v.tags)&&v.tags.length<=30&&v.tags.every(t=>typeof t==='string'&&t.trim().length>0&&t.length<=60)&&new Set(v.tags).size===v.tags.length&&['Read','Reading','To read'].includes(v.status)&&typeof v.notes==='string'&&v.notes.length<=20000&&typeof v.url==='string'&&(!v.url||/^https?:\/\//i.test(v.url)); }
