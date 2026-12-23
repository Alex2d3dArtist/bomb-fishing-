import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
let html=fs.readFileSync('index.html','utf8')
const js=(await build({entryPoints:['src/game.js'],loader:{".wav":"dataurl"},bundle:true,write:false,minify:true})).outputFiles[0].text
html=html.replace(/<script type="importmap">[\s\S]*?<\/script>/,'').replace(/<link rel="stylesheet".*?>/,()=>'<style>'+fs.readFileSync('style.css','utf8')+'</style>').replace(/<script type="module".*?<\/script>/,()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script>')
const out=process.argv[2]||'standalone_bomb_fishing.html'
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,html)
