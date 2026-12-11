const fs = require('fs');
const path = 'src/components/VehicleManagement.tsx';
let s = fs.readFileSync(path, 'utf8');
const replacements = [
  [/VeÃ­culos/g, 'Veículos'],
  [/veÃ­culos/g, 'veículos'],
  [/VeÃ­culo/g, 'Veículo'],
  [/veÃ­culo/g, 'veículo'],
  [/excluÃ­do/g, 'excluído'],
  [/permissÃ£o/g, 'permissão'],
  [/AÃ§Ãµes/g, 'Ações'],
  [/VersÃ£o/g, 'Versão'],
  [/â€"/g, '—'],
];
for (const [from, to] of replacements) {
  s = s.replace(from, to);
}
fs.writeFileSync(path, s, 'utf8');
console.log('encoding fixed');
