import { FAN_PARAMS, KEY, PARAMS } from "./state";

/**
 * Runs before first paint. The page is sent showing the default fan, so when this visitor has a link or
 * saved teams it marks the page as waiting, and globals.css shows a quiet stand-in until the app has
 * the right one: "card" when there are teams and so a result, "years" when there are only years. On a first
 * visit it is "setup", or "friend" from a friend's result: the first question's sheet is up from the start,
 * rather than landing on a page someone has begun to use.
 * If the app has still not taken over ten seconds after everything loaded, the page as sent is shown.
 * It never reads names or scores, only which of them is coming.
 */
export const BOOT_SCRIPT = `try{var q=new URLSearchParams(location.search),h=function(k){return q.has(k)},v=${JSON.stringify(PARAMS)}.some(h),n=!v,f=h("vs");if(!${JSON.stringify(FAN_PARAMS)}.some(h)){try{var k=localStorage.getItem(${JSON.stringify(KEY)});n=n&&k===null;var s=JSON.parse(k||"{}").q;if(s){v=v||s!=="?y=2005";q=new URLSearchParams(s)}}catch(e){if(k===undefined)n=false}}var b=q.get("t")?"card":f?"friend":n?"setup":v?"years":"";if(b){var d=document.documentElement;d.dataset.boot=b;addEventListener("load",function(){setTimeout(function(){delete d.dataset.boot},1e4)})}}catch(e){}`;
