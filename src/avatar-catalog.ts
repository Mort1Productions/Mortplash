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
// Stable identities, with a deliberately different reaction mix for each person.
// IDs 30000..30011 fit the existing validator; never reassign them to another person.
const colleagues:AvatarOption[]=[
 {id:30000,key:'brown-shocked',name:'Brown-haired · Shocked',nb:'Brunhåret · Sjokkert',family:'brown'},
 {id:30001,key:'brown-skeptical',name:'Brown-haired · Not Sure If',nb:'Brunhåret · Mistenksom',family:'brown'},
 {id:30002,key:'brown-smug',name:'Brown-haired · Smug',nb:'Brunhåret · Luringen',family:'brown'},
 {id:30003,key:'brown-rage',name:'Brown-haired · Rage',nb:'Brunhåret · Rasende',family:'brown'},
 {id:30004,key:'silver-eye-roll',name:'Silver-haired · Eye Roll',nb:'Sølvblond · Himler med øynene',family:'silver'},
 {id:30005,key:'silver-skeptical',name:'Silver-haired · Not Sure If',nb:'Sølvblond · Mistenksom',family:'silver'},
 {id:30006,key:'silver-laughing',name:'Silver-haired · Laughing',nb:'Sølvblond · Latterkrampe',family:'silver'},
 {id:30007,key:'silver-hide-the-pain',name:'Silver-haired · Hide the Pain',nb:'Sølvblond · Det går fint',family:'silver'},
 {id:30008,key:'beard-shocked',name:'Bearded · Shocked',nb:'Skjeggete · Sjokkert',family:'beard'},
 {id:30009,key:'beard-crying',name:'Bearded · Crying',nb:'Skjeggete · Gråtefjes',family:'beard'},
 {id:30010,key:'beard-gigachad',name:'Bearded · Gigachad',nb:'Skjeggete · Gigachad',family:'beard'},
 {id:30011,key:'beard-rage',name:'Bearded · Rage',nb:'Skjeggete · Rasende',family:'beard'},
];
export const avatarOptions:readonly AvatarOption[]=[...classic,...colleagues];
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
