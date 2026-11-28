export function navigate(url:string,replace=false){
 history[replace?'replaceState':'pushState'](null,'',url);
 window.dispatchEvent(new PopStateEvent('popstate'));
}
