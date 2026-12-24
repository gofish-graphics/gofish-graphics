import { chart, layer, spread, rect, text, bestFit } from "../lib";
import * as lib from "../lib";
import { runLayout } from "../ast/gofish";
import { finishedCharge } from "../ast/choice/finishedCost";
const fish = [["Bluegill",46],["Largemouth bass",31],["Channel catfish",24],["Yellow perch",38],["Rainbow trout",17],["Northern pike",9]].map(([species,count])=>({species,count}));
const lay = async (b:any,o:any)=>{ const {node,meta}= await b.resolveForRender?.() ?? {}; return runLayout({...o}, node ?? await b.resolve()); };
async function main(){
 console.log(Object.getOwnPropertyNames(Object.getPrototypeOf(chart(fish))));
}
main();
