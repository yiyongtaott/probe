// Original 600 x 136 panorama. All artwork is pre-rendered. No canvas or timers in the client.
import { canvas, mix } from './pixel.mjs'

function render(day) {
  const W = 600, H = 136, horizon = 94, sunX = 378, sunY = 52
  const {dot,rect,line,disk,int,random,save} = canvas(W,H)
  const color = (night,light) => day ? light : night
  const sky = day
    ? [0x5399d4,0x87d1ef,0xb5ebf4,0xfff4c5,0xffc999]
    : [0x101637,0x253570,0x5b5db5,0xce80ba,0xffbc99]
  function fade(colors, position) {
    const p = Math.min(colors.length-1.0001, Math.max(0,position)*(colors.length-1))
    return mix(colors[Math.floor(p)], colors[Math.ceil(p)],p%1)
  }
  const soft = color(0xff95a6,0xfff3bf)
  const shade = color(0x0b1125,0x226798)
  const glow = color(0xffdea1,0xffec93)
  const light = color(0xfff5d4,0xfffdeb)
  const water = day ? [0xffeab2,0x86d2e3,0x478bbb] : [0xfca291,0x736bc6,0x243969]
  const quantize = x => Math.round(x*24)/24
  for(let y=0;y<H;y++) {
    for(let x=0;x<W;x++) {
      const skyStep = y/90 + .03*Math.sin(x/78)
      const seaStep = (y-horizon)/42
      const under = y>=horizon
      const backdrop = under ? fade(water,quantize(seaStep)) : fade(sky,quantize(skyStep))
      const distance = Math.hypot((x-sunX)*.55,y-sunY)
      const rim = Math.max(0,1-distance/68)
      const tint = under ? mix(backdrop,soft,Math.max(0,.5-Math.abs(x-sunX)/180))
        : mix(mix(backdrop,soft,quantize(rim*rim)*.95),glow,quantize(rim**6)*.9)
      dot(x,y,mix(tint,shade,quantize(Math.max(0,(337-x)/355))*.68))
    }
  }
  function sparkle(x,y,c) {
    line(x-1,y,x+1,y,c)
    line(x,y-2,x,y+2,c)
  }
  if(!day) {
    for(let i=0;i<295;i++){
      const x=int(1,W),y=int(0,69)
      if(Math.hypot(x-sunX,y-sunY)>31) dot(x,y,mix(sky[1],0xffeff2,random()*.92+.08))
    }
    for(const [x,y] of [[53,9],[245,13],[291,39],[341,20],[405,13],[449,32],[554,17],[485,11]]) sparkle(x,y,0xfff5d2)
    for(const [x,y,n] of [[311,24,14],[248,42,8],[455,7,9]]) {
      for(let i=0;i<n;i++) dot(x-i,y+Math.floor(i/2),mix(0x334080,0xf9feff,(i/n)**2))
    }
  }
  // The disc is intentionally flat against quantized bands of reflected light.
  disk(sunX,sunY,24,color(0xffcd9a,0xffec9a))
  disk(sunX,sunY-1,23,light)
  disk(sunX-4,sunY-4,16,color(0xfff9e4,0xffffff))
  if(!day) {
    for(const [dx,dy,r] of [[13,-7,3],[-5,14,2],[8,-12,1],[17,0,1],[-14,4,3],[-11,8,1]]) disk(sunX+dx,sunY+dy,r,0xffebba)
  }
  // Wind-swept pixel clouds with bright, broken undersides.
  function cloud(x,y,w,h,base,edge) {
    const heights = Array(w).fill(0)
    for(let n=0;n<w/2;n++) {
      const cx=int(1,w-1),radius=int(3,Math.max(6,Math.floor(w*.17)))
      const peak = (1-Math.abs(cx/w-.5)*1.7)*int(h*.35,h)
      for(let i=0;i<w;i++) {
        const top = Math.sqrt(Math.max(0,1-((i-cx)/radius)**2))*peak
        heights[i]=Math.max(heights[i],Math.round(top))
      }
    }
    heights.forEach((t,i) => {
      for(let j=0;j<t;j++) dot(x+i,y-j,mix(base,edge,(j<=1?.48:j<h*.35?.16:0)))
    })
    for(let n=0;n<8;n++) {
      const dx=int(-9,w-5)
      rect(x+dx,y+int(1,4),int(2,Math.max(3,w/3)),1,n%2?edge:base)
    }
  }
  const clouds = day ? [0xfffbef,0xffe9ce,0xe9f9fa,0xcdeff4] : [0x373d83,0xe68eb2,0x6965b5,0xb27ab8]
  for(const [x,y,w,h,t] of [[35,26,111,12,0],[145,39,76,9,0],[219,18,64,7,0],
    [267,51,74,9,2],[216,61,73,11,2],[304,59,55,5,2],[389,56,42,4,2],
    [403,43,81,10,0],[529,23,82,12,0],[497,56,70,8,2]]) {
    cloud(x,y,w,h,clouds[t],clouds[t+1])
  }
  rect(338,60,30,1,glow)
  rect(384,64,47,1,glow)
  for(const [x,y] of [[412,37],[419,34],[424,38],[455,52],[446,55]]) {
    const c=color(0x272451,0x304d70)
    rect(x,y,2,1,c)
    dot(x+2,y+1,c)
    rect(x+3,y,2,1,c)
  }
  // Reflections under the ridges and ripples underneath the setting sun.
  for(let i=0;i<620;i++) {
    const x=int(155,555),y=int(94,135)
    const c=fade(water,(y-horizon)/42)
    rect(x,y,int(1,13),1,mix(c,random()<.52?soft:color(0x29295d,0x22629e),random()*.53))
  }
  for(let i=0;i<105;i++) {
    const y=int(94,135),w=int(1,Math.max(3,Math.floor((135-y)/2)))
    const offset=int(-24,24)+int(-12,12)
    const x=sunX+offset-w/2
    rect(x,y,w,1,mix(random()<.5?light:glow,soft,Math.min(.92,.15+Math.abs(offset)/35)))
  }
  function profile(control,x) {
    const i=control.findIndex(a=>a[0]>x)
    if(i<=0)return control.at(-1)[1]
    const [ax,ay]=control[i-1],[bx,by]=control[i]
    return ay+(by-ay)*(x-ax)/(bx-ax)
  }
  function ridge(pts,base,edge,bottom,snow) {
    let step=0
    for(let x=pts[0][0];x<=pts.at(-1)[0];x++){
      if(x%2===0) step=Math.max(-2, Math.min(2,step+int(-1,1)))
      const y=Math.round(profile(pts,x)+step)
      const left=profile(pts,x-1)>profile(pts,x)
      if(y>bottom)continue
      rect(x,y,1,bottom-y+1,base)
      const brim=int(0,2)+(left?int(1,4):0)
      rect(x,y,1,Math.min(brim,bottom-y+1),edge)
      if(snow && y<65) {
        const n=Math.max(0,int(62,72)-y)
        for(let h=0;h<n;h++){
          if(random()>.7 && h>3)continue
          dot(x+(left?-1:1)*h*.6,y+h,mix(edge,light,left?.65:.24))
        }
      }
    }
  }
  ridge([[0,59],[118,67],[191,52],[235,66],[273,48],[284,57],[296,46],[315,68],[330,59],[355,77],[374,83],[391,76],[402,79],[429,60],[440,69],[468,45],[490,75],[551,57],[600,66]],
    color(0x7760a7,0x83adcf),color(0xca8fb8,0xc0e1e7),93,true)
  ridge([[0,66],[130,60],[212,79],[244,55],[279,75],[299,64],[332,80],[342,77],[362,85],[373,86],[397,80],[421,82],[469,63],[500,78],[600,42]],
    color(0x4e4b90,0x4b88ad),color(0x7f68ac,0x70b1c1),93)
  ridge([[0,48],[130,68],[249,70],[310,88],[339,85],[370,94],[382,94],[430,80],[446,83],[501,66],[600,72]],
    color(0x323872,0x317697),color(0x494885,0x41849e),93)
  // Strips of mist hugging the far shore.
  for(let i=0;i<37;i++){
    const x=int(299,455),y=int(89,94)
    rect(x,y,int(3,28),1,mix(color(0x8373b7,0x86bed1),soft,random()*.5))
  }
  function pine(x,y,h,ink,highlight) {
    rect(x,y-h,1,h+1,ink)
    for(let i=2;i<h*.9;i++) {
      const branch=Math.floor(i/4)
      const w=(h*.025+branch*.85)*(.54+.46*((i%4)/3))
      const shade=Math.round(w*int(6,12)/10)
      rect(x-shade,y-h+i,2*shade+1,1,ink)
      if(highlight && random()<.56) rect(x-shade,y-h+i,Math.max(1,Math.floor(shade/2)),1,highlight)
    }
  }
  function wood(points,bottom,ink,h,highlight) {
    for(let x=points[0][0];x<=points.at(-1)[0];x++) {
      const y=Math.round(profile(points,x))+int(-1,1)
      rect(x,y,1,bottom-y+1,ink)
      if(random()<.46) pine(x,y+1,int(h/3,h),ink,highlight)
    }
  }
  const hill=color(0x212958,0x1e617b)
  wood([[0,64],[192,83],[248,80],[312,94],[338,97]],97,hill,10)
  wood([[397,97],[451,89],[529,84],[600,64]],97,hill,8)
  const forest=color(0x151e40,0x194964)
  wood([[0,75],[147,93],[193,82],[242,94],[305,103]],104,forest,16)
  wood([[434,102],[492,82],[552,80],[600,53]],102,forest,17)
  // A lookout on a bluff. Warm, individual panes contrast with the dark structural timber.
  const ink=color(0x0c122c,0x102e4b), beam=color(0x222347,0x293f57), rim=color(0xba7287,0xe8754c)
  const x=498
  rect(x-1,15,2,23,ink)
  rect(x,11,1,9,ink)
  rect(x-3,20,7,1,ink)
  rect(x-2,17,5,1,ink)
  dot(x,10,0xff7757)
  rect(x+10,23,2,12,ink)
  for(let i=0;i<11;i++) {
    rect(x-8-i,yRoof(i),17+i*2,1,ink)
    rect(x-7-i,yRoof(i),6+i,1,beam)
    rect(x-8-i,yRoof(i),3,1,rim)
  }
  function yRoof(i) {return 27+i}
  rect(x-20,37,41,2,ink)
  rect(x-15,39,31,14,ink)
  for(let i=0;i<5;i++) {
    rect(x-13+i*6,40,4,8,i<3?0xffb85f:0xdf7251)
    rect(x-13+i*6,41,3,5,i<3?0xffeca1:0xffbb6c)
  }
  rect(x-13,49,27,2,beam)
  rect(x-21,53,43,3,ink)
  rect(x-21,47,43,1,ink)
  rect(x-21,52,43,1,rim)
  for(let i=-20;i<=20;i+=5) rect(x+i,46,1,7,ink)
  for(const sign of [-1,1]) {
    for(let k=-1;k<=1;k++) line(x+sign*10+k,55,x+sign*14+k,94,ink)
    line(x+sign*8,56,x-sign*11,70,beam)
    line(x+sign*11,71,x-sign*13,87,ink)
    line(x+sign*19,56,x+sign*11,62,ink)
  }
  rect(x-12,70,25,2,ink)
  rect(x-13,86,28,2,ink)
  for(let i=0;i<=18;i++) {
    rect(x-18+i,56+i,5,1,ink)
    rect(x-18+i,54+i,1,2,ink)
  }
  for(let i=0;i<18;i++) {
    rect(x-i,74+i,5,1,ink)
  }
  // Power line to a utility pole and a winding path down the rock face.
  rect(552,48,2,40,ink)
  rect(548,51,10,1,ink)
  for(let i=0;i<=35;i++) dot(517+i,49+Math.sin(i/35*Math.PI)*12+i*.07,ink)
  const bluff=[[409,128],[439,116],[455,99],[472,96],[482,89],[519,89],[549,80],[579,86],[600,71]]
  ridge(bluff,ink,beam,H-1)
  for(let i=0;i<230;i++){
    const px=int(448,580),py=profile(bluff,px)+int(2,21)
    rect(px,py,int(1,5),int(1,4),random()<.35?beam:ink)
  }
  rect(479,89,40,2,ink)
  rect(481,88,31,1,rim)
  for(let i=0;i<6;i++) {
    rect(478-i*5,90+i*2,9,1,rim)
    rect(480-i*5,91+i*2,5,1,beam)
  }
  for(const [px,py,height] of [[451,106,19],[466,99,32],[472,97,24],[532,93,26],[542,95,36],[562,86,31],[573,93,56],[585,86,38],[599,96,74],[267,114,29],[244,115,42],[210,111,34],[171,91,50]]) {
    pine(px,py,height,ink,beam)
  }
  const front=color(0x070e22,0x102940)
  wood([[0,66],[105,108],[215,101],[256,104],[307,123],[342,136]],136,ink,12)
  wood([[0,101],[165,131],[220,110],[327,143]],136,front,18,ink)
  wood([[387,143],[450,120],[502,125],[573,104],[600,88]],136,front,13,ink)
  for(const [px,py,h] of [[15,131,110],[36,121,61],[114,149,61],[212,132,71],[229,131,56],[263,128,47],[282,126,26],[305,141,30],[430,139,27],[525,143,41],[571,144,79],[591,141,98]]) pine(px,py,h,front,ink)
  // Glints and fireflies.
  for(let i=0;i<68;i++) {
    const px=int(233,565),py=int(95,134)
    if(px<315 || px>454) dot(px,py,random()<.65?rim:glow)
  }
  save(day?'daylight':'twilight')
}
render(false)
render(true)
