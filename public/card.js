import {parseProfile} from "./core.js";

export const productUrl="https://unai.mehrad-connect.workers.dev/";
export function voiceCard(profile,includeName=false){
  const p=parseProfile(profile), m=p.metrics;
  const sentence=m.sentenceLength<=12?"Shorter sentences":m.sentenceLength<=23?"Mid-length sentences":"Longer sentences";
  return {
    name:p.demo?"Demo writing sample":includeName?p.name:"My writing voice",
    headline:sentence,
    facts:[
      ["Words per sentence",m.sentenceLength.toFixed(1)],
      ["Commas per 100 words",m.commas.toFixed(1)],
      ["Words per paragraph",m.paragraphLength.toFixed(1)]
    ],
    sampleSize:p.words,
    demo:p.demo===true,
    disclaimer:"Descriptive writing statistics, not a personality or authorship assessment.",
    url:productUrl
  };
}
export function shareText(card){
  return (card.demo?"I tried UNAI’s demo writing sample. ":"I explored my writing style with UNAI. ")+card.headline.toLowerCase()+" · "+card.facts[0][1]+" words per sentence. Create your own free Voice Card: "+card.url;
}
export function drawCard(canvas,card){
  canvas.width=1200;canvas.height=1200;
  const c=canvas.getContext("2d");if(!c)throw Error("Image export unavailable.");
  c.fillStyle="#101413";c.fillRect(0,0,1200,1200);
  const grad=c.createLinearGradient(650,0,1200,700);grad.addColorStop(0,"#25382a");grad.addColorStop(1,"#101413");c.fillStyle=grad;c.fillRect(720,0,480,1200);
  c.fillStyle="#c8f89d";c.font="bold 80px system-ui";c.fillText("unai.",72,122);
  c.fillStyle="#a5b1a6";c.font="600 27px system-ui";c.fillText("YOUR VOICE CARD",76,196);
  const fit=(str,max,start)=>{let size=start;do{c.font="bold "+size+"px system-ui";if(c.measureText(str).width<=max)break;size-=2;}while(size>24);};
  c.fillStyle="#f5f8ee";fit(card.name,1040,62);c.fillText(card.name,76,290);
  c.fillStyle="#c8f89d";fit(card.headline,1040,57);c.fillText(card.headline,76,372);
  card.facts.forEach(([label,value],i)=>{const y=475+i*165;c.strokeStyle="#425447";c.lineWidth=2;c.strokeRect(76,y,1048,138);c.fillStyle="#a5b1a6";c.font="32px system-ui";c.fillText(label,105,y+56);c.fillStyle="#f5f8ee";c.font="bold 45px system-ui";c.fillText(value,105,y+111);});
  c.fillStyle="#a5b1a6";c.font="25px system-ui";c.fillText("Based on "+card.sampleSize.toLocaleString("en-US")+" sample words.",76,1040);c.font="20px system-ui";c.fillText(card.disclaimer,76,1080);
  c.fillStyle="#c8f89d";c.font="600 25px system-ui";c.fillText(card.url.replace("https://",""),76,1140);
}
