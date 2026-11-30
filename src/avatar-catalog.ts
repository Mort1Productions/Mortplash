export type AvatarOption={id:number;key:string;name:string;nb:string;family:'mort1'|'brown'|'silver'|'beard'};
const classic:AvatarOption[]=[
 {id:0,key:'hide-the-pain',name:'Hide the Pain',nb:'Det går fint',family:'mort1'},
 {id:1,key:'shocked',name:'Shocked',nb:'Sjokkert',family:'mort1'},
 {id:2,key:'skeptical',name:'Not Sure If',nb:'Mistenksom',family:'mort1'},
 {id:3,key:'gigachad',name:'Gigachad',nb:'Gigachad',family:'mort1'},
 {id:4,key:'laughing',name:'Laughing',nb:'Latterkrampe',family:'mort1'},
 {id:5,key:'crying',name:'Crying',nb:'Gråtefjes',family:'mort1'},
 {id:6,key:'smug',name:'Smug',nb:'Luringen',family:'mort1'},
 {id:7,key:'rage',name:'Rage',nb:'Rasende',family:'mort1'},
];
const expressions=[['shocked','Shocked','Sjokkert'],['skeptical','Not Sure If','Mistenksom'],['laughing','Laughing','Latterkrampe'],['rage','Rage','Rasende']] as const;
const families=[['brown','Brown-haired','Brunhåret'],['silver','Silver-haired','Sølvblond'],['beard','Bearded','Skjeggete']] as const;
// IDs 30000..30011 were unused in rooms and highscores when assigned. Keep
// these stable; they fit the existing server validator without a data migration.
export const avatarOptions:readonly AvatarOption[]=[...classic,...families.flatMap(([family,en,nb],i)=>expressions.map(([expression,name,label],j)=>({id:30000+i*4+j,key:family+'-'+expression,name:en+' · '+name,nb:nb+' · '+label,family})))];
const byId=new Map(avatarOptions.map(a=>[a.id,a]));
export const isAvatarId=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&byId.has(value);
export function getAvatar(id?:number|null,slot=0):AvatarOption{
 const n=typeof id==='number'&&Number.isSafeInteger(id)&&id>=0?id:slot;
 // Preserve how all previous classic/builder IDs were displayed.
 return byId.get(n)??classic[((n%classic.length)+classic.length)%classic.length];
}
export function pickAvatarOptions(selected:number|null,random:()=>number=Math.random):AvatarOption[]{
 const shuffled=[...avatarOptions];
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 const choices=shuffled.slice(0,8);
 if(isAvatarId(selected)&&!choices.some(a=>a.id===selected))choices[choices.length-1]=getAvatar(selected);
 return choices;
}
