export type AvatarOption={id:number;key:string;name:string;nb:string;family:'poo'};
export const avatarOptions:readonly AvatarOption[]=[
 {id:0,key:'classic',name:'Classic',nb:'Originalen',family:'poo'},
 {id:1,key:'royal',name:'Royal',nb:'Kongen',family:'poo'},
 {id:2,key:'cool',name:'Cool',nb:'Solbriller',family:'poo'},
 {id:3,key:'pirate',name:'Pirate',nb:'Sjørøveren',family:'poo'},
 {id:4,key:'wizard',name:'Wizard',nb:'Trollmannen',family:'poo'},
 {id:5,key:'mohawk',name:'Mohawk',nb:'Hanekammen',family:'poo'},
 {id:6,key:'cowboy',name:'Cowboy',nb:'Cowboyen',family:'poo'},
 {id:7,key:'rainbow',name:'Rainbow',nb:'Regnbuen',family:'poo'},
 {id:8,key:'hero',name:'Hero',nb:'Helten',family:'poo'},
 {id:9,key:'alien',name:'Alien',nb:'Romvesenet',family:'poo'},
 {id:10,key:'astronaut',name:'Astronaut',nb:'Astronauten',family:'poo'},
 {id:11,key:'viking',name:'Viking',nb:'Vikingen',family:'poo'},
 {id:12,key:'chef',name:'Chef',nb:'Kokken',family:'poo'},
 {id:13,key:'ninja',name:'Ninja',nb:'Ninjaen',family:'poo'},
 {id:14,key:'disco',name:'Disco',nb:'Diskodanseren',family:'poo'},
 {id:15,key:'robot',name:'Robot',nb:'Roboten',family:'poo'},
 {id:16,key:'vampire',name:'Vampire',nb:'Vampyren',family:'poo'},
 {id:17,key:'bee',name:'Bee',nb:'Bien',family:'poo'},
 {id:18,key:'dragon',name:'Dragon',nb:'Dragen',family:'poo'},
 {id:19,key:'knight',name:'Knight',nb:'Ridderen',family:'poo'},
 {id:20,key:'doctor',name:'Doctor',nb:'Legen',family:'poo'},
 {id:21,key:'detective',name:'Detective',nb:'Detektiven',family:'poo'},
 {id:22,key:'dj',name:'DJ',nb:'DJ-en',family:'poo'},
 {id:23,key:'octopus',name:'Octopus',nb:'Blekkspruten',family:'poo'},
 {id:24,key:'samurai',name:'Samurai',nb:'Samuraien',family:'poo'},
 {id:25,key:'clown',name:'Clown',nb:'Klovnen',family:'poo'},
 {id:26,key:'rockstar',name:'Rockstar',nb:'Rockestjernen',family:'poo'},
 {id:27,key:'snowman',name:'Snowman',nb:'Snømannen',family:'poo'},
];
export const isAvatarId=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<avatarOptions.length;
export function getAvatar(id?:number|null,slot=0):AvatarOption{
 const n=typeof id==='number'&&Number.isSafeInteger(id)&&id>=0?id:Math.max(0,slot);
 // Map old face/builder IDs consistently without changing stored games.
 return avatarOptions[n<avatarOptions.length?n:n%10];
}
export function pickAvatarOptions(selected:number|null,random:()=>number=Math.random):AvatarOption[]{
 const shuffled=[...avatarOptions];
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 const choices=shuffled.slice(0,8);
 if(isAvatarId(selected)&&!choices.some(a=>a.id===selected))choices[choices.length-1]=getAvatar(selected);
 return choices;
}
