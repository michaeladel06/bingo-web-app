const fs = require('fs');
const path = require('path');

const files = fs.readdirSync('public').filter(f => f.endsWith('.html')).map(f => path.join('public', f));
let replacedCount = 0;

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  
  const newContent = content.replace(/<button class="add-friend-btn"[\s\S]*?<\/button>/g, '');
  if (content !== newContent) {
    fs.writeFileSync(file, newContent, 'utf8');
    replacedCount++;
    console.log('Removed btn from ' + file);
  }
}
console.log('Total files updated: ' + replacedCount);
