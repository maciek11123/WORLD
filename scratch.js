const fs = require('fs');
const path = require('path');

const buf = fs.readFileSync(path.join(__dirname, 'public/assets/grass-scene.glb'));
const str = buf.toString('utf8');
const match = str.match(/"name":"([^"]+)"/g);
if (match) {
  const names = Array.from(new Set(match)).map(s => s.replace(/"name":"|"/g, ''));
  console.log('Mesh/Node Names:');
  console.log(names.join(', '));
}

const matMatch = str.match(/"materials":\[(.*?)\]/);
if (matMatch) {
  console.log('Materials JSON snippet:', matMatch[0].slice(0, 500));
}
