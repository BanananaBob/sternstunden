const g=require(process.argv[2]+'/x_geo/package/index.js'),m=g.model(new Date('2028-01-01')),o=[];
for(let la=-90;la<=90;la+=10)for(let lo=-180;lo<=180;lo+=10)o.push(Math.round(m.point([Math.max(-89,Math.min(89,la)),lo]).decl));
require('fs').writeFileSync(process.argv[3],'/* Missweisung in Grad (Ost positiv), 10-Grad-Raster, berechnet aus dem Weltmagnetmodell WMM 2025 für 2028 */\nwindow.MISS=['+o+'];\n');
console.log(o.length,m.point([51,10]).decl,m.point([-34,18]).decl);
