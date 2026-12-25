import { FAN_PARAMS, KEY, PARAMS } from "./state";

/**
 * Runs before first paint. The page is sent showing the default fan, so when this visitor has a link or
 * saved teams it marks the page as waiting, and globals.css shows a quiet stand-in until the app has
 * the right one: "card" when there are teams and so a result, "years" when there are only years.
 * If the app has still not taken over ten seconds after everything loaded, the page as sent is shown.
 * It never reads names or scores, only which of the two is coming.
 */
export const BOOT_SCRIPT = `try{var q=new URLSearchParams(location.search),h=function(k){return q.has(k)},v=${JSON.stringify(PARAMS)}.some(h);if(!${JSON.stringify(FAN_PARAMS)}.some(h)){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)})||"{}").q;if(s){v=v||s!=="?y=2005";q=new URLSearchParams(s)}}catch(e){}}if(v){var d=document.documentElement;d.dataset.boot=q.get("t")?"card":"years";addEventListener("load",function(){setTimeout(function(){delete d.dataset.boot},1e4)})}}catch(e){}`;
