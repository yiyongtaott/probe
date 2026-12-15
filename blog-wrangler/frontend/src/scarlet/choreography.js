// One continuous time function drives every visual pose. Stage labels are metadata.
const tau=Math.PI*2
export const blend=(time,from,to)=>{const p=Math.max(0,Math.min(1,(time-from)/(to-from)));return p*p*(3-2*p)}

export function createScarletChoreography(root) {
  const sigil=root.querySelector('.sigil'),titles=root.querySelector('.titles'),eye=root.querySelector('.eye')
  const circles=[...root.querySelectorAll('.circle')],gems=[...root.querySelectorAll('.crystal')]
  const wings=root.querySelector('.crystal-wings'),paths=[...root.querySelectorAll('.wing-bone')]
  const sights=[...root.querySelectorAll('.sight')],caption=root.querySelector('.sigil-caption'),progress=root.querySelector('.progress i')
  const fracture=root.querySelector('.fracture'),ns='http://www.w3.org/2000/svg'
  const lengths=paths.map(path=>path.getTotalLength())
  paths.forEach((path,i)=>{path.style.strokeDasharray=lengths[i]})
  const cracks=[],shards=[]
  const points=Array.from({length:19},(_,i)=>{
    const a=i/18*tau
    return [500+Math.cos(a)*640,430+Math.sin(a)*640]
  })
  for(let i=0;i<18;i++) {
    const [x,y]=points[i],mid=[500+(x-500)*.34+(i%2 ? 16 : -16),430+(y-430)*.34]
    const path=document.createElementNS(ns,'path')
    path.setAttribute('d',`M500 430L${mid[0]} ${mid[1]}L${x} ${y}`)
    path.setAttribute('class','crack');fracture.append(path)
    const length=path.getTotalLength();path.style.strokeDasharray=length
    cracks.push({path,length,delay:i*.034})
    const next=points[i+1],cx=(500+x+next[0])/3,cy=(430+y+next[1])/3
    const polygon=document.createElementNS(ns,'polygon')
    polygon.setAttribute('points',`500,430 ${x},${y} ${next[0]},${next[1]}`)
    polygon.setAttribute('class','shard');fracture.append(polygon)
    shards.push({polygon,cx,cy,a:i/18*tau})
  }
  return {
    focus() {
      const box=eye.getBoundingClientRect(),stage=root.getBoundingClientRect()
      const x=box.x+box.width/2-stage.x,y=box.y+box.height/2-stage.y
      fracture.style.transform=`translate3d(${x-stage.width*.5}px,${y-stage.height*.43}px,0)`
      return [x,y]
    },
    draw(t,reduced=false) {
      const motion=reduced ? .12 : 1,reveal=blend(t,.15,1.8),aim=blend(t,2.0,4.2),breakage=blend(t,4.35,4.9),scatter=blend(t,4.8,7.5)
      const zoom=1+.08*aim*motion-.035*scatter*motion
      sigil.style.transform=`translate3d(${Math.sin(t*.8)*5*motion}px,${Math.cos(t*.65)*4*motion}px,0) scale(${zoom})`
      titles.style.transform=`translate3d(0,${(1-blend(t,.1,1.35))*22-scatter*5}px,0) scale(${.96+.04*blend(t,.1,2.4)})`
      titles.style.opacity=.12+.88*blend(t,.1,1.6)
      paths.forEach((path,i)=>{path.style.strokeDashoffset=lengths[i]*(1-reveal)})
      gems.forEach((gem,i)=>{
        const x=i<4 ? 83+i*71 : 677-(i-4)*71,y=81+(i%4)*20,grow=blend(t,.45+i*.075,1.7+i*.075)
        const sx=x+(x-380)*scatter*.22*motion,sy=y+(1-grow)*-42+Math.sin(t*1.4+i)*3*motion
        gem.setAttribute('transform',`translate(${sx} ${sy}) rotate(${Math.sin(t*.8+i)*4*motion}) scale(${.25+.75*grow})`)
        gem.style.opacity=grow*(1-.5*scatter)
      })
      wings.style.opacity=1-.3*scatter
      circles.forEach((circle,i)=>{
        const spin=t*(i ? -13 : 9)*motion,scale=(i ? .9 : 1)*(.82+.18*reveal+.36*scatter)
        circle.style.transform=`rotate(${spin}deg) scale(${scale})`
        circle.style.opacity=(i ? .5 : .8)*reveal*(1-.82*scatter)
      })
      eye.style.transform=`scale(${(.78+.24*aim+Math.sin(t*3)*.025*motion)*(1-.9*breakage)}) rotate(${breakage*70*motion}deg)`
      eye.style.opacity=reveal*(1-breakage)
      sights.forEach((sight,i)=>{sight.style.opacity=aim*(1-breakage)*.8;sight.style.transform=`scale${i ? 'Y' : 'X'}(${.45+.55*aim})`})
      caption.style.opacity=blend(t,.7,2)*(1-blend(t,3.2,4.1))*.8
      progress.style.transform=`scaleX(${Math.min(1,t/8.5)})`
      cracks.forEach(({path,length,delay})=>{
        path.style.strokeDashoffset=length*(1-blend(t,4.35+delay,5.3+delay))
        path.style.opacity=(1-blend(t,6.7,8.5))*.72
      })
      shards.forEach(({polygon,cx,cy,a},i)=>{
        const fly=blend(t,5.0+i*.01,8.2),distance=fly*fly*170*motion
        polygon.setAttribute('transform',`translate(${Math.cos(a)*distance} ${Math.sin(a)*distance+fly*fly*55*motion}) rotate(${fly*(i%2 ? 12 : -10)*motion} ${cx} ${cy})`)
        polygon.style.opacity=blend(t,4.5,4.8)*(1-blend(t,7.6,8.5))*.38
      })
    }
  }
}
