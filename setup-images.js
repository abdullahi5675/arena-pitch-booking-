const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');
const imgDir = path.join(publicDir, 'images');

if (!fs.existsSync(imgDir)) {
  fs.mkdirSync(imgDir, { recursive: true });
}

// Find existing image files in public
const files = fs.readdirSync(publicDir);
console.log('Public files:', files);

files.forEach(file => {
  if (file.toLowerCase().endsWith('.jpeg') || file.toLowerCase().endsWith('.jpg') || file.toLowerCase().endsWith('.png')) {
    const src = path.join(publicDir, file);
    if (file.includes('4')) {
      fs.copyFileSync(src, path.join(imgDir, 'pitch-hero.jpg'));
      console.log(`Copied ${file} -> images/pitch-hero.jpg`);
    }
    if (file.includes('5') || !file.includes('4')) {
      fs.copyFileSync(src, path.join(imgDir, 'pitch-bg.jpg'));
      console.log(`Copied ${file} -> images/pitch-bg.jpg`);
    }
  }
});
