// Static Assets and the Worker bundle have independent limits. Check the latter with Wrangler.
import { readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const sizes = []
function visit(dir) {
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    const file = join(dir,entry.name)
    if (entry.isDirectory()) visit(file)
    else sizes.push({name:entry.name, bytes:statSync(file).size})
  }
}
visit(root)
const largest = sizes.sort((a,b)=>b.bytes-a.bytes)[0]
assert.ok(largest && sizes.length<=20000, 'Check the number of static assets for Workers Free')
assert.ok(largest.bytes<=25*1024*1024, largest.name+' exceeds the 25 MiB static file limit')
const kib = bytes => (bytes/1024).toFixed(2)+' KiB'
console.log(sizes.length+' static assets, '+kib(sizes.reduce((n,s)=>n+s.bytes,0))+' total. Largest file '+largest.name+' at '+kib(largest.bytes)+'.')
