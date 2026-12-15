// Small, integer-coordinate drawing primitives used only when rebuilding the artwork.
import { writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'

export const mix = (a,b,t) => {
  const rgb = n => [n>>16,(n>>8)&255,n&255]
  const from = rgb(a), to = rgb(b)
  return from.reduce((n,c,i) => (n<<8) | Math.round(c+(to[i]-c)*Math.max(0, Math.min(1,t))), 0)
}

export function canvas(width, height) {
  const bitmap = new PNG({width, height})
  let seed = 189
  const random = () => {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  const int = (lo,hi) => Math.floor(lo + random()*(hi+1-lo))
  function dot(x,y,c) {
    x = Math.round(x)
    y = Math.round(y)
    if (x<0 || x>=width || y<0 || y>=height) return
    const offset = (y*width+x)*4
    bitmap.data.writeUInt32BE(c*256+255,offset)
  }
  function rect(x,y,w,h,c) {
    for(let i=0;i<w;i++) for(let j=0;j<h;j++) dot(x+i,y+j,c)
  }
  function line(x,y,endX,endY,c) {
    const n=Math.max(1,Math.abs(endX-x),Math.abs(endY-y))
    for(let i=0;i<=n;i++) dot(x+(endX-x)*i/n,y+(endY-y)*i/n,c)
  }
  function disk(x,y,r,c) {
    for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++)
      if(dx*dx+dy*dy<=r*r+r*.45) dot(x+dx,y+dy,c)
  }
  function save(name) {
    writeFileSync(new URL('../src/assets/'+name+'.png',import.meta.url), PNG.sync.write(bitmap,{deflateLevel:9}))
  }
  return {dot,rect,line,disk,random,int,save}
}
