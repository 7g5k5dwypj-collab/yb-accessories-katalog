const PDF = require('pdfkit');
const sharp = require('sharp');
const money = n => (n/100).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' TL';
const mint='A8D9C7', dark='25382F';
async function photo(url){
 if(!url) return null;
 try {
  const u=new URL(url), base=new URL(process.env.SUPABASE_URL);
  if(u.origin!==base.origin || !u.pathname.startsWith('/storage/v1/object/public/')) return null;
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok) return null;
  const reader=r.body.getReader(); let size=0, chunks=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>12000000){await reader.cancel();return null;}chunks.push(Buffer.from(value));}
  return await sharp(Buffer.concat(chunks),{limitInputPixels:40000000}).rotate().resize(600,600,{fit:'contain',background:'#ffffff',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:92}).toBuffer();
 }catch{return null;}
}
async function images(rows){const result=[];for(let i=0;i<rows.length;i+=8)result.push(...await Promise.all(rows.slice(i,i+8).map(r=>photo(r.image))));return result;}
// PDF uses embedded Unicode fonts supplied with the deployment.
async function pdf(rows){
 const pics=await images(rows), doc=new PDF({size:'A4',margin:32,bufferPages:true}), chunks=[];
 const done=new Promise((resolve,reject)=>{doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);});
 const vfs=require('pdfmake/build/vfs_fonts.js'); const fonts=vfs.pdfMake?.vfs || vfs; doc.registerFont('body',Buffer.from(fonts['Roboto-Regular.ttf'],'base64'));doc.registerFont('title',Buffer.from(fonts['Roboto-Medium.ttf'],'base64'));
 const widths=[83,204,50,94,100], xs=[32];widths.forEach(w=>xs.push(xs.at(-1)+w));let y;
 function header(){doc.font('title').fontSize(23).fillColor('#'+dark).text('YILMAZ BİJUTERİ',32,32,{width:531,align:'center'});doc.fontSize(16).text('Sipariş Listesi',32,64,{width:531,align:'center'});doc.font('body').fontSize(11).text('WhatsApp İletişim: +90 535 717 22 92',32,88,{width:531,align:'center'});y=112;doc.rect(32,y,531,25).fill('#'+mint);doc.font('body').fontSize(10).fillColor('#'+dark);['Ürün görseli','Ürün adı','Adet','Birim fiyat','Toplam'].forEach((t,i)=>doc.text(t,xs[i]+3,y+7,{width:widths[i]-6,align:'center'}));y+=25;}
 header();rows.forEach((r,i)=>{doc.font('body').fontSize(10);const h=Math.max(77,doc.heightOfString(String(r.name),{width:194})+14);if(y+h>780){doc.addPage();header();}if(pics[i])doc.image(pics[i],xs[0]+7,y+4,{fit:[69,69],align:'center',valign:'center'});else doc.text('Görsel yok',xs[0]+4,y+30,{width:75,align:'center'});doc.fillColor('#'+dark).text(String(r.name),xs[1]+5,y+8,{width:194});[String(r.quantity),money(r.unitCents),money(r.quantity*r.unitCents)].forEach((t,j)=>doc.text(t,xs[j+2]+3,y+30,{width:widths[j+2]-6,align:'right'}));y+=h;doc.moveTo(32,y).lineTo(563,y).strokeColor('#E0E6E2').stroke();});
 if(y+40>780){doc.addPage();header();}doc.rect(32,y+5,531,30).fill('#'+mint);doc.font('body').fillColor('#'+dark).fontSize(11).text('Toplam adet: '+rows.reduce((a,r)=>a+r.quantity,0),40,y+15,{width:220});doc.text('Genel toplam: '+money(rows.reduce((a,r)=>a+r.quantity*r.unitCents,0)),270,y+15,{width:285,align:'right'});
 const range=doc.bufferedPageRange();for(let i=0;i<range.count;i++){doc.switchToPage(i);doc.font('body').fontSize(9).text(`${i+1} / ${range.count}`,32,799,{width:531,align:'center',lineBreak:false});}doc.end();return done;
}
module.exports={pdf};
