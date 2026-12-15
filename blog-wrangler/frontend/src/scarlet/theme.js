// Tint the current palette without changing the saved day/night preference.
export function createScarletTint(isLight) {
  const root=document.documentElement
  const palette=isLight ? {
    '--page':'#f5b8bf','--top':'#ffe2e5f2','--titlebar':'#ec9ca9b8',
    '--glass-bg':'#ffd1d8e0','--glass-bg-hover':'#ffe4e9f2',
    '--surface':'#ffe1e6','--raised':'#f4b8c4','--recess':'#f3c2cc',
    '--edge':'#cb7389','--line':'#d18b9c','--track':'#eaa5b6',
    '--accent-primary':'#a9143b','--accent-arch':'#ae2147','--accent-glow':'#c21f4b59',
    '--text-main':'#4d1326','--text-muted':'#7d344b','--soft':'#733046','--tint':'#b8163c29',
  } : {
    '--page':'#240711','--top':'#330b1af0','--titlebar':'#350b1aaf',
    '--glass-bg':'#3e0d1dcc','--glass-bg-hover':'#501226e6',
    '--surface':'#3d0d20','--raised':'#5b162e','--recess':'#270916e6',
    '--edge':'#92384f','--line':'#f0a0b633','--track':'#813148',
    '--accent-primary':'#ff617f','--accent-arch':'#ff8fa7','--accent-glow':'#f438655c',
    '--text-main':'#ffe3e7','--text-muted':'#d7a2b0','--soft':'#efb8c7','--tint':'#ff4a732b',
  }
  // Sample the two palettes once. Animating inherited root variables every
  // frame invalidates the entire dashboard, including off-screen charts.
  const names=Object.keys(palette)
  const saved=names.map(name=>[name,root.style.getPropertyValue(name),root.style.getPropertyPriority(name)])
  const alreadyTinting=root.classList.contains('scarlet-tinting')
  root.classList.add('scarlet-tinting')
  const elements=[document.body,...document.querySelectorAll('.workspace *, .buddy *')].filter(el=>{
    const rect=el.getBoundingClientRect()
    return rect.width>0 && rect.height>0 && rect.bottom>0 && rect.top<innerHeight && rect.right>0 && rect.left<innerWidth
  })
  function sample(el) {
    const style=getComputedStyle(el), properties={backgroundColor:style.backgroundColor,borderColor:style.borderColor}
    // Color inheritance stays local to leaf text and icons, not whole sections.
    if(el.childElementCount===0 || el.tagName.toLowerCase()==='svg') properties.color=style.color
    return properties
  }
  const before=elements.map(sample)
  for(const [name,color] of Object.entries(palette)) root.style.setProperty(name,color)
  const after=elements.map(sample)
  for(const [name,value,priority] of saved) {
    if(value) root.style.setProperty(name,value,priority)
    else root.style.removeProperty(name)
  }
  const animations=[]
  function animate(el,from,to) {
    const animation=el.animate([from,to],{duration:8500,easing:'cubic-bezier(.42,0,.58,1)',fill:'both'})
    animation.pause();animation.currentTime=0;animations.push(animation)
  }
  elements.forEach((el,i)=>{
    const from={},to={}
    for(const key of Object.keys(before[i])) if(before[i][key]!==after[i][key]) {
      from[key]=before[i][key];to[key]=after[i][key]
    }
    if(Object.keys(from).length) animate(el,from,to)
  })
  const wash=document.createElement('div')
  wash.setAttribute('aria-hidden','true')
  wash.style.cssText=`position:fixed;inset:0;z-index:-1;pointer-events:none;background:${isLight?'#b41431':'#8b0824'}`
  document.body.append(wash)
  animate(wash,{opacity:0},{opacity:.4})
  let disposed=false
  return {
    apply(progress) {
      if(disposed) return
      const p=Math.max(0,Math.min(1,progress))
      for(const animation of animations) animation.currentTime=p*8500
      root.dataset.scarletProgress=p.toFixed(3)
    },
    restore() {
      if(disposed) return
      disposed=true
      for(const animation of animations) animation.cancel()
      wash.remove()
      if(!alreadyTinting) root.classList.remove('scarlet-tinting')
      delete root.dataset.scarletProgress
    },
  }
}
