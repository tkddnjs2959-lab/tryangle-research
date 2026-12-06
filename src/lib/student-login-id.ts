const surnames:Record<string,string>={김:'kim',이:'lee',박:'park',최:'choi',정:'jung',강:'kang',조:'cho',윤:'yoon',장:'jang',임:'lim',한:'han',오:'oh',서:'seo',신:'shin',권:'kwon',황:'hwang',안:'ahn',송:'song',전:'jeon',홍:'hong',유:'yoo',고:'ko',문:'moon',양:'yang',손:'son',배:'bae',백:'baek',허:'heo',남:'nam',심:'shim',노:'noh',하:'ha',곽:'kwak',성:'sung',차:'cha',주:'joo',우:'woo',민:'min',류:'ryu',진:'jin',지:'ji'};
const onset=['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const vowel=['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
function initial(char:string){const n=char.charCodeAt(0)-0xac00;if(n<0||n>=11172)return '';const lead=Math.floor(n/588),mid=Math.floor(n%588/28);return (onset[lead]||vowel[mid])[0];}
export function suggestStudentLoginId(name:string,contact:string){
 const clean=name.replace(/\s/g,'');const digits=contact.replace(/\D/g,'');
 if(clean.length<2||digits.length<4)return null;
 const surname=surnames[clean[0]];
 if(!surname)return null;
 const initials=[...clean.slice(1)].map(initial).join('');
 if(!/^[a-z]{1,12}$/.test(initials))return null;
 return `${initials}.${surname}${digits.slice(-4)}`;
}
