// The icons share an outline palette and the same horizon as the panorama.
import { canvas } from './pixel.mjs'

const ink = 0x0d1026, shade = 0x393355, mid = 0x777097, steel = 0xb4afce
const paper = 0xffefda, sun = 0xffe2a3

function device(name, palette) {
  const {dot,rect,line,disk,save} = canvas(48,40)
  const [deep,shadow,accent,glint] = palette
  function box(x,y,w,h,c) {
    rect(x+1,y,w-2,h,c)
    rect(x,y+1,w,h-2,c)
  }
  function frame(x,y,w,h) {
    box(x,y,w,h,ink)
    box(x+1,y+1,w-2,h-2,mid)
    box(x+1,y+1,w-4,h-4,steel)
    rect(x+2,y+1,w-5,1,paper)
    rect(x+2,y+2,w-4,h-5,ink)
  }
  function screen(x,y,w,h) {
    rect(x,y,w,h,deep)
    rect(x,y+2,w,h-2,shadow)
    rect(x,y+Math.floor(h/2),w,Math.ceil(h/2),accent)
    disk(x+Math.floor(w*.62),y+Math.floor(h*.46),3,sun)
    line(x+2,y+4,x+4,y+4,glint)
    dot(x+w-3,y+3,paper)
    for(let i=0;i<w;i++) {
      const n=Math.floor(h*(.24+.19*Math.sin(i*.34-1.3)))
      rect(x+i,y+h-n,1,n,shadow)
      const j=Math.floor(h*(.16+.16*Math.sin(i*.26+1.1)))
      rect(x+i,y+h-j,1,j,deep)
    }
    rect(x+1,y+1,2,1,glint)
  }
  function star(x,y) {
    rect(x-2,y,5,1,accent)
    rect(x,y-2,1,5,accent)
    dot(x,y,paper)
  }
  function base(x,y,w) {
    box(x,y,w,5,ink)
    rect(x+1,y+1,w-2,2,mid)
    rect(x+2,y+1,w-6,1,steel)
  }
  if(name==='desktop') {
    // Monitor, stand, tower and keyboard.
    box(29,6,15,27,ink)
    rect(30,7,13,25,mid)
    rect(30,7,9,25,steel)
    rect(30,7,12,1,paper)
    rect(39,8,3,23,shade)
    rect(32,10,6,2,ink)
    rect(32,14,5,1,shade)
    rect(35,18,3,2,deep)
    rect(35,18,2,1,accent)
    for(let i=0;i<3;i++) rect(32,25+2*i,5,1,shade)
    rect(13,26,7,6,ink)
    rect(14,27,5,4,mid)
    rect(14,29,4,2,steel)
    base(8,31,18)
    frame(2,8,29,20)
    screen(5,11,23,13)
    rect(26,25,2,1,accent)
    base(21,32,18)
    for(let i=0;i<7;i++) dot(23+i*2,33,shade)
    star(9,4)
    dot(24,4,glint)
    dot(45,25,glint)
  } else if(name==='notebook'){
    frame(7,6,34,22)
    screen(10,9,28,15)
    for(let i=0;i<7;i++){
      rect(7-Math.floor(i*.8),27+i,34+Math.floor(i*.8)*2,1,ink)
      rect(9-Math.floor(i*.8),27+i,30+Math.floor(i*.8)*2,1,steel)
    }
    rect(3,33,42,3,ink)
    rect(5,36,38,1,ink)
    rect(4,33,40,2,mid)
    rect(4,33,40,1,paper)
    rect(20,33,8,1,mid)
    for(let i=0;i<2;i++) for(let j=0;j<10;j++) rect(10+j*3-i,28+i*2,2,1,shade)
    rect(21,31,6,1,mid)
    star(4,12)
    star(43,4)
    dot(45,17,glint)
    dot(5,21,accent)
  } else {
    box(14,2,21,36,ink)
    box(15,3,19,34,shadow)
    rect(16,3,15,1,paper)
    rect(15,5,1,29,steel)
    box(16,4,17,32,ink)
    screen(17,5,15,30)
    rect(20,5,9,1,ink)
    rect(21,6,7,1,ink)
    rect(21,33,7,1,paper)
    rect(13,10,1,5,shade)
    rect(35,11,1,7,shade)
    if(name==='baby') {
      const heart=['0110110','1111111','1111111','0111110','0011100','0001000']
      heart.forEach((row,j)=>[...row].forEach((c,i)=>{if(c==='1')rect(18+i*2,13+j*2,2,2,glint)}))
    }
    star(8,14)
    star(39,7)
    star(40,30)
    dot(10,28,glint)
    dot(5,22,accent)
    dot(42,17,accent)
  }
  save(name)
}
device('desktop',[0x18445c,0x168385,0x52e8ac,0xa2ffd0])
device('notebook',[0x552e56,0xb85856,0xff9553,0xffd296])
device('phone',[0x262957,0x4259bc,0x64baff,0xe7faff])
device('baby',[0x512c74,0x8448bc,0xb99afa,0xfdd6fa])
