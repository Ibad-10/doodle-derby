// node tools/prof-top.cjs <file.cpuprofile> : self time per function
const fs = require('fs')
const p = JSON.parse(fs.readFileSync(process.argv[2]))
const byId = {}, self = {}
for (const n of p.nodes) byId[n.id] = n
p.samples.forEach((s, i) => {
  const f = byId[s].callFrame, k = `${f.functionName} ${f.url.split('/').pop()}:${f.lineNumber}`
  self[k] = (self[k] || 0) + p.timeDeltas[i] / 1000
})
console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => v.toFixed(0) + 'ms ' + k).join('\n'))
